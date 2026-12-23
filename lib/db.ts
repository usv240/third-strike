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
      // connections in all. Two per instance leaves room for about 70 instances, and an idle connection closes after
      // 10 seconds, so instances that have gone quiet hand theirs back. A request waits at most 3 seconds for one, so an
      // overload answers "resting, try again" quickly instead of leaving the visitor waiting.
      const p = new pg.Pool({ ...(await db.pgConfig()), max: 2, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 3000, statement_timeout: 2500 });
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
// connections back, so a query waits and tries again rather than failing the page.
const RETRY_CODES = new Set(["53300", "57P03"]);
export const RETRY_WAITS_MS = [120, 300, 700];

export function shouldRetry(e: unknown): boolean {
  return RETRY_CODES.has((e as { code?: string })?.code ?? "") || /too many connections/i.test((e as Error)?.message ?? "");
}

async function withRetry<T>(run: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await run();
    } catch (e) {
      if (attempt >= RETRY_WAITS_MS.length || !shouldRetry(e)) throw e;
      // Jitter spreads the retries of many instances so they do not all come back in the same millisecond.
      await new Promise((r) => setTimeout(r, RETRY_WAITS_MS[attempt] * (0.6 + Math.random() * 0.8)));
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

/**
 * A query allowed more time than the pool's 2.5 seconds, for name matching on a list: with every state loaded a
 * trigram search can wait behind others on the free plan's single compute unit. The limit holds for this query only.
 */
export async function queryLong<T extends pg.QueryResultRow>(text: string, values: unknown[], ms = 8000): Promise<T[]> {
  const t0 = performance.now();
  const p = await pool();
  const c = await withRetry(() => p.connect());
  try {
    await c.query("begin");
    await c.query(`set local statement_timeout = ${Math.round(ms)}`);
    const r = await c.query<T>(text, values);
    await c.query("commit");
    return r.rows;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
    addDbTime(performance.now() - t0);
  }
}
