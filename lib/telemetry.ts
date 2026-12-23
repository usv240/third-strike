import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { after } from "next/server";
import { requestLine } from "./metrics-format";

// Every API route runs inside observed(). For each request it measures the time the server took and the part of it
// spent waiting on Postgres, then writes it two ways, after the reply has gone:
//  1. one row in public.request_metric, which /status reads for its percentiles, error rate and error budget;
//  2. one JSON line in the runtime log in CloudWatch Logs, which CloudWatch Logs Insights can query by route.
// Only the route pattern is kept: never the URL, its query, an address or anything a visitor typed.

type Span = { dbMs: number };
const span = new AsyncLocalStorage<Span>();

/** Called by the database helper: adds a query's wait to the request it belongs to. */
export function addDbTime(ms: number) {
  const s = span.getStore();
  if (s) s.dbMs += ms;
}

let writes = 0;

async function record(route: string, method: string, status: number, ms: number, dbMs: number) {
  console.log(requestLine(route, method, status, ms, dbMs));
  try {
    const { query } = await import("./db");
    await query(`insert into public.request_metric (route, method, status, ms, db_ms) values ($1, $2, $3, $4, $5)`, [route, method, status, ms, dbMs]);
    // Keep 30 days: about one write in 200 clears older rows, so the table stays small without a scheduled job.
    if (++writes % 200 === 1) await query(`delete from public.request_metric where created_at < now() - interval '30 days'`);
  } catch {
    // A metric is never worth failing a request over.
  }
}

/** Wraps a route handler so each request is timed and counted. The handler's own signature is kept. */
export function observed<A extends unknown[]>(route: string, fn: (req: Request, ...rest: A) => Response | Promise<Response>) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    const t0 = performance.now();
    const s: Span = { dbMs: 0 };
    let status = 500;
    try {
      const res = await span.run(s, () => fn(req, ...rest));
      status = res.status;
      return res;
    } finally {
      // A route Next.js renders at build time has no real request to measure, and its request must not be read.
      if (process.env.NEXT_PHASE !== "phase-production-build" && !synthetic(req)) measure(req, route, status, t0, s);
    }
  };
}

function measure(req: Request, route: string, status: number, t0: number, s: Span) {
  const ms = Math.round(performance.now() - t0);
  const dbMs = Math.round(s.dbMs);
  let method = "GET";
  try {
    method = (req?.method ?? "GET").toUpperCase();
  } catch {
    // Some prerender requests refuse to be read; GET is the only method they serve.
  }
  try {
    after(() => record(route, method, status, ms, dbMs));
  } catch {
    void record(route, method, status, ms, dbMs);
  }
}

/** The site's own load test names itself, and is left out so it cannot move the error rate or the percentiles. */
function synthetic(req: Request): boolean {
  try {
    return /third-strike-load-test/.test(req.headers.get("user-agent") ?? "");
  } catch {
    return false;
  }
}
