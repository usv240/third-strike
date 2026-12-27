import "server-only";
import pg from "pg";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import { addDbTime } from "./telemetry";

// Server-only connection. db-js logs in as the admin role, which row level
// security does not filter, so this module is the site's only door to the data.
// Every query below is parameterised.

let poolPromise: Promise<pg.Pool> | null = null;

// Postgres `date` columns come back as plain YYYY-MM-DD strings, never shifted by time zone.
pg.types.setTypeParser(1082, (v: string) => v);

export function pool(): Promise<pg.Pool> {
  if (!poolPromise) {
    poolPromise = (async () => {
      const db = createDatabaseConnector();
      // Amplify starts more server instances as traffic rises (39 in a 100-visitor load test), and the database takes 150
      // connections in all. Two per instance leaves room for about 70 instances. An idle connection closes after
      // 5 seconds, so an instance that has gone quiet hands its two back while newer instances are still asking: the
      // December 23 load test met "too many connections" 174 times in two minutes with a 10 second hold. A request
      // waits at most 3 seconds for a connection before the wait is tried once more (see shouldRetry).
      const p = new pg.Pool({ ...(await db.pgConfig()), max: 2, idleTimeoutMillis: 5_000, connectionTimeoutMillis: 3000, statement_timeout: 2500 });
      p.on("error", () => {
        poolPromise = null;
      });
      return p;
    })().catch((e) => {
      poolPromise = null;
      throw e;
    });
  }
  return poolPromise;
}

// "too many connections" (53300) and "cannot connect now" (57P03) pass within moments as other instances hand
// connections back, so a query waits and tries again rather than failing the page. Four waits add up to about
// 3 seconds, which is as long as a connection is held idle by a quiet instance and then some.
const RETRY_CODES = new Set(["53300", "57P03"]);
export const RETRY_WAITS_MS = [150, 400, 900, 1600];
// pg-pool's own message when both of this instance's connections stayed busy for the whole connection wait. Nothing
// was sent to Postgres, so asking again is safe for a write too. One more wait, not four: the visitor has already
// waited 3 seconds.
const POOL_WAIT = /timeout exceeded when trying to connect/i;
export const POOL_WAIT_RETRIES = 1;

/** Statement timeout (57014): the query ran past its limit. Callers use this to fall back to a smaller answer. */
export const isTimeout = (e: unknown): boolean => (e as { code?: string })?.code === "57014";
export const isPoolWait = (e: unknown): boolean => POOL_WAIT.test((e as Error)?.message ?? "");

export function shouldRetry(e: unknown): boolean {
  return RETRY_CODES.has((e as { code?: string })?.code ?? "") || /too many connections/i.test((e as Error)?.message ?? "") || isPoolWait(e);
}

/** Runs `run`, and again after a short wait when the failure is one that passes by itself. Exported for its test. */
export async function withRetry<T>(run: () => Promise<T>, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  let poolWaits = 0;
  let attempt = 0;
  for (;;) {
    try {
      return await run();
    } catch (e) {
      if (isPoolWait(e)) {
        if (poolWaits++ >= POOL_WAIT_RETRIES) throw e;
        continue;
      }
      if (attempt >= RETRY_WAITS_MS.length || !shouldRetry(e)) throw e;
      // Jitter spreads the retries of many instances so they do not all come back in the same millisecond.
      await sleep(RETRY_WAITS_MS[attempt++] * (0.6 + Math.random() * 0.8));
    }
  }
}

export async function query<T extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  const t0 = performance.now();
  try {
    const p = await pool();
    const r = await withRetry(() => p.query<T>(text, values));
    return r.rows;
  } finally {
    addDbTime(performance.now() - t0);
  }
}

export type QueryOptions = {
  /** This query's own time limit in milliseconds, in place of the pool's 2.5 seconds. */
  ms: number;
  /** pg_trgm.similarity_threshold for this query: how close a spelling the `%` operator accepts (Postgres default 0.3). */
  similarity?: number;
};

/** The settings a query runs under, as one statement so they cost one trip to the database, not one each. */
export function settingsSql({ ms, similarity }: QueryOptions): string {
  const limit = Math.max(1, Math.round(ms));
  const close = similarity === undefined ? "" : `; set local pg_trgm.similarity_threshold = ${Math.min(1, Math.max(0, similarity)).toFixed(2)}`;
  return `begin; set local statement_timeout = ${limit}${close}`;
}

/**
 * A query with its own time limit, and for a close-spelling search its own similarity threshold. Both hold for this
 * query only: they are set inside a transaction that ends with it.
 */
export async function queryWith<T extends pg.QueryResultRow>(text: string, values: unknown[], options: QueryOptions): Promise<T[]> {
  const t0 = performance.now();
  try {
    const p = await pool();
    const c = await withRetry(() => p.connect());
    try {
      await c.query(settingsSql(options));
      const r = await c.query<T>(text, values);
      await c.query("commit");
      return r.rows;
    } catch (e) {
      await c.query("rollback").catch(() => {});
      throw e;
    } finally {
      c.release();
    }
  } finally {
    addDbTime(performance.now() - t0);
  }
}

/**
 * A query allowed more time than the pool's 2.5 seconds, for name matching on a list: with every state loaded a
 * trigram search can wait behind others on the free plan's single compute unit. The limit holds for this query only.
 */
export function queryLong<T extends pg.QueryResultRow>(text: string, values: unknown[], ms = 8000): Promise<T[]> {
  return queryWith<T>(text, values, { ms });
}
