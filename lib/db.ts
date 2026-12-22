import "server-only";
import pg from "pg";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";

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
      const p = new pg.Pool({ ...(await db.pgConfig()), max: 4, idleTimeoutMillis: 20_000, statement_timeout: 2500 });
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

export async function query<T extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  const p = await pool();
  const r = await p.query<T>(text, values);
  return r.rows;
}

/**
 * A query allowed more time than the pool's 2.5 seconds, for name matching on a list: with every state loaded a
 * trigram search can wait behind others on the free plan's single compute unit. The limit holds for this query only.
 */
export async function queryLong<T extends pg.QueryResultRow>(text: string, values: unknown[], ms = 8000): Promise<T[]> {
  const c = await (await pool()).connect();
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
  }
}
