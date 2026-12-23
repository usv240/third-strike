// Pure helpers for the site's own metrics: the structured log line for each request, the targets and the error budget.
// Kept free of server-only imports so the unit tests can check them.

/** One request as a single JSON line in the runtime log (CloudWatch Logs), queryable with CloudWatch Logs Insights. */
export function requestLine(route: string, method: string, status: number, ms: number, dbMs: number): string {
  return JSON.stringify({ metric: "request", route, method, status, ms, db_ms: dbMs, error: status >= 500 });
}

/** The targets the site holds itself to, over a rolling 30 days. */
export const SLO = { availability: 0.995, fastShare: 0.95, fastMs: 1000 } as const;

/** The share of the 30-day error budget still unspent: 1 means no server error yet, 0 or less means it is used up. */
export function budgetLeft(total: number, errors: number, target: number = SLO.availability): number | null {
  if (!total) return null;
  const allowed = total * (1 - target);
  return allowed > 0 ? 1 - errors / allowed : null;
}

/** Google's "good" line for each Core Web Vital at the 75th percentile (CLS is unitless). */
export const VITAL_GOOD: Record<string, number> = { LCP: 2500, INP: 200, CLS: 0.1, FCP: 1800, TTFB: 800 };
