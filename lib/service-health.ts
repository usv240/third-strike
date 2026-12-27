import "server-only";
import { query } from "./db";
import { SLO } from "./metrics-format";
export { budgetLeft, SLO, VITAL_GOOD } from "./metrics-format";

// What /status shows about the site's own speed and errors, from public.request_metric and public.web_vital.

export type RouteHealth = { route: string; n: number; p50: number; p95: number; p99: number; errors: number; dbShare: number | null };
export type Vital = { name: string; device: string; n: number; p75: number; good: number };
export type Health = {
  since: string | null;
  total30: number;
  errors30: number;
  fast30: number;
  /** The same three counts for the last 7 days, shown beside the 30 day figures the targets are held against. */
  total7: number;
  errors7: number;
  fast7: number;
  /** The day of the most recent server error in the 30 days, or null when there was none. */
  lastErrorOn: string | null;
  /** API requests answered since that error. */
  sinceLastError: number;
  routes: RouteHealth[];
  vitals: Vital[];
  lastHour: number;
};

export async function health(): Promise<Health | null> {
  try {
    const [[t], routes, vitals] = await Promise.all([
      query<{ since: string | null; total: number; errors: number; fast: number; hour: number; total7: number; errors7: number; fast7: number; last_error: string | null; since_error: number }>(
        `select min(created_at)::text as since, count(*)::int as total,
                count(*) filter (where status >= 500)::int as errors,
                count(*) filter (where ms < $1)::int as fast,
                count(*) filter (where created_at > now() - interval '1 hour')::int as hour,
                count(*) filter (where created_at > now() - interval '7 days')::int as total7,
                count(*) filter (where status >= 500 and created_at > now() - interval '7 days')::int as errors7,
                count(*) filter (where ms < $1 and created_at > now() - interval '7 days')::int as fast7,
                (max(created_at) filter (where status >= 500) at time zone 'America/New_York')::date::text as last_error,
                count(*) filter (where created_at > (select max(e.created_at) from public.request_metric e
                                                      where e.status >= 500 and e.created_at > now() - interval '30 days'))::int as since_error
           from public.request_metric where created_at > now() - interval '30 days' and route <> '/api/app/vitals'`,
        [SLO.fastMs],
      ),
      query<RouteHealth>(
        `select route, count(*)::int as n,
                round(percentile_cont(0.5) within group (order by ms))::int as p50,
                round(percentile_cont(0.95) within group (order by ms))::int as p95,
                round(percentile_cont(0.99) within group (order by ms))::int as p99,
                count(*) filter (where status >= 500)::int as errors,
                round((sum(least(db_ms, ms))::numeric / nullif(sum(ms), 0)), 2)::float as "dbShare"
           from public.request_metric where created_at > now() - interval '7 days' and route <> '/api/app/vitals'
          group by route order by count(*) desc limit 14`,
      ),
      query<Vital>(
        `select name, device, count(*)::int as n,
                percentile_cont(0.75) within group (order by value)::float as p75,
                count(*) filter (where rating = 'good')::int as good
           from public.web_vital where created_at > now() - interval '30 days'
          group by name, device order by name, device`,
      ),
    ]);
    return {
      since: t.since, total30: t.total, errors30: t.errors, fast30: t.fast,
      total7: t.total7, errors7: t.errors7, fast7: t.fast7, lastErrorOn: t.last_error, sinceLastError: t.since_error,
      routes, vitals, lastHour: t.hour,
    };
  } catch {
    return null;
  }
}
