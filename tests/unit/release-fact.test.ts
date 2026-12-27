import { beforeEach, describe, expect, it, vi } from "vitest";

// Figures that only change when an IRS file loads are worked out once and kept in public.release_fact, so a copy of
// the server code that starts later reads one row. In the seven days to December 25, 2026 the row checksum behind
// /status ran 88 times at about 2.9 seconds each, because each copy keeps its own memory. The database is stood in
// for here: each test says what the table holds.
const db = vi.hoisted(() => ({ query: vi.fn(async (_text: string, _values?: unknown[]): Promise<unknown[]> => []) }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/db", () => ({ query: db.query, queryLong: db.query, queryWith: db.query, isTimeout: () => false }));

import { kept, lastKnown, remember } from "@/lib/release-fact";
import { statusCounts, twoMissingEverywhere } from "@/lib/release";

const STAMP = "7:2026-12-17 09:30:00+00";
const isRead = (text: string) => /left join public\.release_fact/.test(text);
const isWrite = (text: string) => /insert into public\.release_fact/.test(text);
const writes = () => db.query.mock.calls.filter(([text]) => isWrite(text));
const MISSING_TABLE = Object.assign(new Error('relation "public.release_fact" does not exist'), { code: "42P01" });

/** The table as a test wants it: a stored value for the latest release, an empty row, no release at all, or no table. */
function table(state: { stored?: unknown; release?: boolean; missing?: boolean; refuseWrite?: boolean }) {
  db.query.mockImplementation(async (text) => {
    if (isRead(text)) {
      if (state.missing) throw MISSING_TABLE;
      if (state.release === false) return [];
      return [{ stamp: STAMP, value: state.stored ?? null, computed_at: state.stored === undefined ? null : "2026-12-25 10:00:00+00" }];
    }
    if (isWrite(text)) {
      if (state.refuseWrite) throw new Error("permission denied");
      return [];
    }
    if (/from public\.release_fact where key/.test(text)) return state.stored === undefined ? [] : [{ value: state.stored, computed_at: "2026-12-25 10:00:00+00", release: STAMP }];
    return [];
  });
}

beforeEach(() => { db.query.mockReset(); });

describe("a kept figure", () => {
  it("is read from the table when the latest release has one, and nothing is added up", async () => {
    table({ stored: { total: 12 } });
    const compute = vi.fn(async () => ({ total: 99 }));
    expect(await kept("k", compute)).toEqual({ total: 12 });
    expect(compute).not.toHaveBeenCalled();
    expect(db.query).toHaveBeenCalledTimes(1);
    expect(db.query.mock.calls[0][1]).toEqual(["k", null]);
  });

  it("is worked out once and stored under the release it was read from", async () => {
    table({});
    const order: string[] = [];
    db.query.mockImplementationOnce(async () => { order.push("read"); return [{ stamp: STAMP, value: null, computed_at: null }]; });
    const compute = vi.fn(async () => { order.push("compute"); return { total: 99 }; });
    expect(await kept("k", compute)).toEqual({ total: 99 });
    // The release is read before the figure is worked out: a file that loads meanwhile cannot get the old figure.
    expect(order).toEqual(["read", "compute"]);
    expect(writes()).toHaveLength(1);
    expect(writes()[0][1]).toEqual(["k", STAMP, JSON.stringify({ total: 99 })]);
  });

  it("stores a plain number and a list as JSON text", async () => {
    table({});
    await kept("n", async () => 41);
    await kept("l", async () => [1, 2]);
    expect(writes().map(([, values]) => (values as unknown[])[2])).toEqual(["41", "[1,2]"]);
  });

  it("asks for a figure no older than the age given", async () => {
    table({ stored: 3 });
    await kept("open", async () => 4, { maxAgeSeconds: 3600 });
    expect(db.query.mock.calls[0][0]).toContain("make_interval(secs => $2::int)");
    expect(db.query.mock.calls[0][1]).toEqual(["open", 3600]);
  });

  it("is still worked out when the table is not there yet", async () => {
    table({ missing: true });
    expect(await kept("k", async () => 5)).toBe(5);
    expect(writes()).toHaveLength(0);
  });

  it("is not stored when no release is loaded or there is nothing to store", async () => {
    table({ release: false });
    expect(await kept("k", async () => 5)).toBe(5);
    table({});
    expect(await kept("k", async () => null)).toBeNull();
    expect(writes()).toHaveLength(0);
  });

  it("is still returned when the table refuses the write", async () => {
    table({ refuseWrite: true });
    expect(await kept("k", async () => 5)).toBe(5);
  });

  it("passes on a failure to work the figure out, and stores nothing", async () => {
    table({});
    await expect(kept("k", async () => { throw new Error("stopped"); })).rejects.toThrow("stopped");
    expect(writes()).toHaveLength(0);
  });
});

describe("the last reading under a key", () => {
  it("comes back with the time it was stored, from any release", async () => {
    table({ stored: { checksum: "abc" } });
    expect(await lastKnown("other-site")).toEqual({ value: { checksum: "abc" }, at: "2026-12-25 10:00:00+00" });
  });

  it("is null when there is none or the table cannot be read", async () => {
    table({});
    expect(await lastKnown("other-site")).toBeNull();
    db.query.mockImplementation(async () => { throw MISSING_TABLE; });
    expect(await lastKnown("other-site")).toBeNull();
  });

  it("is stored under the latest release and never throws", async () => {
    table({});
    await remember("other-site", { checksum: "abc" });
    expect(writes()[0][1]).toEqual(["other-site", STAMP, JSON.stringify({ checksum: "abc" })]);
    table({ missing: true });
    await expect(remember("other-site", { checksum: "abc" })).resolves.toBeUndefined();
  });
});

describe("the counts the pages read", () => {
  it("come from the table when it holds them: no count over every group runs", async () => {
    table({ stored: { total: 5, by_status: { two: 5 }, by_visible: { "Two years missing": 5 } } });
    expect((await statusCounts("GA")).total).toBe(5);
    table({ stored: 1234 });
    expect(await twoMissingEverywhere()).toBe(1234);
    expect(db.query.mock.calls.some(([text]) => /count\(\*\)/.test(text))).toBe(false);
  });

  it("are counted and stored on the first reading after a load", async () => {
    db.query.mockImplementation(async (text) => {
      if (isRead(text)) return [{ stamp: STAMP, value: null, computed_at: null }];
      if (/group by g\.status/.test(text)) return [{ status: "two", n: "3" }, { status: "clear", n: "7" }];
      return [];
    });
    expect((await statusCounts("GA")).total).toBe(10);
    expect(writes()).toHaveLength(1);
    expect((writes()[0][1] as unknown[])[0]).toBe("status-counts:GA");
  });
});
