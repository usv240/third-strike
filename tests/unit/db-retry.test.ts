import { beforeEach, describe, expect, it, vi } from "vitest";

// How the site's one database module behaves when Postgres is busy. Three real failures are replayed here:
//  - "too many connections" (53300): 174 of them in two minutes of the December 23, 2026 load test on preview;
//  - "timeout exceeded when trying to connect": both of a server copy's connections busy for the whole 3 second wait,
//    which turned one release summary request into a 503 on December 24 and failed three page renders on December 25;
//  - a statement stopped at its time limit (57014), which is never run again here: the caller gives a smaller answer.
// Postgres and the Amplify connector are stood in for, so this runs with no database.
const h = vi.hoisted(() => {
  const client = { query: vi.fn(async (_text: string, _values?: unknown[]): Promise<{ rows: unknown[] }> => ({ rows: [] })), release: vi.fn() };
  const state = {
    options: null as Record<string, unknown> | null,
    connect: vi.fn(async () => client),
    query: vi.fn(async (_text: string, _values?: unknown[]): Promise<{ rows: unknown[] }> => ({ rows: [] })),
  };
  class Pool {
    constructor(options: Record<string, unknown>) { state.options = options; }
    on() { return this; }
    connect() { return state.connect(); }
    query(text: string, values?: unknown[]) { return state.query(text, values); }
  }
  return { client, state, Pool };
});
vi.mock("server-only", () => ({}));
vi.mock("pg", () => ({ default: { types: { setTypeParser: () => {} }, Pool: h.Pool } }));
vi.mock("@aws-amplifygen3/db-js", () => ({ createDatabaseConnector: () => ({ pgConfig: async () => ({ host: "db.test" }) }) }));
vi.mock("@/lib/telemetry", () => ({ addDbTime: () => {} }));

import { POOL_WAIT_RETRIES, RETRY_WAITS_MS, isPoolWait, isTimeout, query, queryLong, queryWith, settingsSql, shouldRetry, withRetry } from "@/lib/db";

const FULL = Object.assign(new Error('too many connections for database "amplify"'), { code: "53300" });
const POOL_WAIT = new Error("timeout exceeded when trying to connect");
const SLOW = Object.assign(new Error("canceling statement due to statement timeout"), { code: "57014" });
const DROPPED = new Error("Connection terminated unexpectedly");

/** A stand-in for `run` that fails with each error in turn and then answers "ok". */
function failing(...errors: Error[]) {
  const left = [...errors];
  return vi.fn(async () => {
    const e = left.shift();
    if (e) throw e;
    return "ok";
  });
}
const waits: number[] = [];
const sleep = async (ms: number) => { waits.push(ms); };

beforeEach(() => {
  waits.length = 0;
  h.client.query.mockReset();
  h.client.query.mockImplementation(async () => ({ rows: [] }));
  h.client.release.mockReset();
  h.state.connect.mockReset();
  h.state.connect.mockImplementation(async () => h.client);
  h.state.query.mockReset();
  h.state.query.mockImplementation(async () => ({ rows: [] }));
});

describe("which failures pass by themselves", () => {
  it("too many connections and a pool wait do; a time limit and a dropped connection do not", () => {
    expect(shouldRetry(FULL)).toBe(true);
    expect(shouldRetry(Object.assign(new Error("the database system is starting up"), { code: "57P03" }))).toBe(true);
    expect(shouldRetry(POOL_WAIT)).toBe(true);
    expect(isPoolWait(POOL_WAIT)).toBe(true);
    expect(shouldRetry(SLOW)).toBe(false);
    expect(isTimeout(SLOW)).toBe(true);
    expect(isTimeout(FULL)).toBe(false);
    // A statement may have run when the connection dropped, so a write is never sent twice.
    expect(shouldRetry(DROPPED)).toBe(false);
  });
});

describe("withRetry", () => {
  it("waits and asks again while the database is full, then answers", async () => {
    const run = failing(FULL, FULL, FULL);
    expect(await withRetry(run, sleep)).toBe("ok");
    expect(run).toHaveBeenCalledTimes(4);
    expect(waits).toHaveLength(3);
    waits.forEach((ms, i) => {
      expect(ms).toBeGreaterThanOrEqual(RETRY_WAITS_MS[i] * 0.6);
      expect(ms).toBeLessThanOrEqual(RETRY_WAITS_MS[i] * 1.4);
    });
  });

  it("gives up after its last wait and passes the error on", async () => {
    const run = failing(...Array.from({ length: 10 }, () => FULL));
    await expect(withRetry(run, sleep)).rejects.toBe(FULL);
    expect(run).toHaveBeenCalledTimes(RETRY_WAITS_MS.length + 1);
    expect(waits).toHaveLength(RETRY_WAITS_MS.length);
  });

  it("waits in all about as long as a quiet server copy holds a connection", () => {
    // Idle connections are handed back after 5 seconds; the waits and the 3 second connection wait cover that.
    const total = RETRY_WAITS_MS.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(3000);
    expect(total).toBeLessThanOrEqual(4000);
  });

  it("asks once more for a connection when both were busy, with no added wait", async () => {
    const run = failing(POOL_WAIT);
    expect(await withRetry(run, sleep)).toBe("ok");
    expect(run).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([]);
  });

  it("stops at the second pool wait: the visitor has waited long enough", async () => {
    expect(POOL_WAIT_RETRIES).toBe(1);
    const run = failing(POOL_WAIT, POOL_WAIT, POOL_WAIT);
    await expect(withRetry(run, sleep)).rejects.toBe(POOL_WAIT);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it("does not spend a wait on a pool wait", async () => {
    const run = failing(POOL_WAIT, FULL, FULL, FULL, FULL);
    expect(await withRetry(run, sleep)).toBe("ok");
    expect(waits).toHaveLength(RETRY_WAITS_MS.length);
  });

  it("runs a stopped or dropped statement once only", async () => {
    for (const e of [SLOW, DROPPED]) {
      const run = failing(e);
      await expect(withRetry(run, sleep)).rejects.toBe(e);
      expect(run).toHaveBeenCalledTimes(1);
    }
    expect(waits).toEqual([]);
  });
});

describe("the pool", () => {
  it("holds two connections, hands idle ones back after 5 seconds and stops a statement at 2.5 seconds", async () => {
    await query("select 1");
    expect(h.state.options).toMatchObject({ host: "db.test", max: 2, idleTimeoutMillis: 5000, connectionTimeoutMillis: 3000, statement_timeout: 2500 });
  });

  it("answers a plain query that met a full database once", async () => {
    h.state.query.mockImplementationOnce(async () => { throw FULL; });
    h.state.query.mockImplementationOnce(async () => ({ rows: [{ n: 1 }] }));
    expect(await query("select 1 as n")).toEqual([{ n: 1 }]);
    expect(h.state.query).toHaveBeenCalledTimes(2);
  });
});

describe("a query with its own settings", () => {
  it("writes the settings as one statement", () => {
    expect(settingsSql({ ms: 1500 })).toBe("begin; set local statement_timeout = 1500");
    expect(settingsSql({ ms: 1500, similarity: 0.45 })).toBe("begin; set local statement_timeout = 1500; set local pg_trgm.similarity_threshold = 0.45");
    // Out of range values are brought back inside it, so nothing typed can reach the statement.
    expect(settingsSql({ ms: 0.2, similarity: 7 })).toBe("begin; set local statement_timeout = 1; set local pg_trgm.similarity_threshold = 1.00");
    expect(settingsSql({ ms: 8000, similarity: -1 })).toContain("similarity_threshold = 0.00");
  });

  it("sets them, runs the query and ends the transaction on one connection, then hands it back", async () => {
    h.client.query.mockImplementation(async (text: string) => ({ rows: text === "select $1::int as n" ? [{ n: 7 }] : [] }));
    expect(await queryWith("select $1::int as n", [7], { ms: 1500, similarity: 0.45 })).toEqual([{ n: 7 }]);
    expect(h.client.query.mock.calls.map(([text]) => text)).toEqual([
      "begin; set local statement_timeout = 1500; set local pg_trgm.similarity_threshold = 0.45",
      "select $1::int as n",
      "commit",
    ]);
    expect(h.client.query.mock.calls[1][1]).toEqual([7]);
    expect(h.client.release).toHaveBeenCalledTimes(1);
  });

  it("rolls back and hands the connection back when the query is stopped", async () => {
    h.client.query.mockImplementation(async (text: string) => {
      if (text.startsWith("select")) throw SLOW;
      return { rows: [] };
    });
    await expect(queryWith("select pg_sleep(9)", [], { ms: 1500 })).rejects.toBe(SLOW);
    expect(h.client.query.mock.calls.map(([text]) => text)).toEqual(["begin; set local statement_timeout = 1500", "select pg_sleep(9)", "rollback"]);
    expect(h.client.release).toHaveBeenCalledTimes(1);
  });

  it("asks once more for a connection when both were busy", async () => {
    h.state.connect.mockImplementationOnce(async () => { throw POOL_WAIT; });
    await queryWith("select 1", [], { ms: 1500 });
    expect(h.state.connect).toHaveBeenCalledTimes(2);
    expect(h.client.release).toHaveBeenCalledTimes(1);
  });

  it("gives a long query 8 seconds unless told otherwise", async () => {
    await queryLong("select 1", []);
    await queryLong("select 1", [], 20_000);
    const settings = h.client.query.mock.calls.map(([text]) => text).filter((t) => t.startsWith("begin"));
    expect(settings).toEqual(["begin; set local statement_timeout = 8000", "begin; set local statement_timeout = 20000"]);
  });
});
