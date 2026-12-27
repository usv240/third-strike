import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { NO_STATE } from "./coverage";
import { queryLong } from "./db";
import { SAMPLE_EIN } from "./format";
import { VISIBLE } from "./org";
import { latestRelease } from "./release";
import { kept, lastKnown, remember } from "./release-fact";
import type { ReleaseSummary } from "./release-diff";

const SLOW_MS = 20_000;
export const LIVE_SITE = "https://third-strike.amplify.app";
export const PREVIEW_SITE = "https://preview-tdma--third-strike.amplify.app";

/**
 * What this site has loaded, in one small object: the IRS file date, the counts, and a checksum over every row.
 * The checksum adds up a hash of each group's EIN, status, missing years and dates, so the order of rows does not
 * matter and two sites with the same value hold the same card for every group. Worked out once per release and kept
 * in the database, so a copy of the server code that starts later reads one row and does not add every row up again.
 */
export function ownSummary(): Promise<ReleaseSummary | null> {
  return unstable_cache(
    () => kept<ReleaseSummary | null>("release-summary", async () => {
      const rel = await latestRelease();
      if (!rel) return null;
      // One after another, so the reading holds one of the pool's two connections, with room for a first run on a cold cache.
      const [sums] = await queryLong<{ groups: number; cancelled: number; org_sum: string; gone_sum: string }>(
          `select (select count(*)::int from public.org where ein <> $1) as groups,
                  (select count(*)::int from public.cancelled_group) as cancelled,
                  (select coalesce(sum(('x' || substr(md5(ein::text || ':' || status::text || ':' || missing::text || ':' || coalesce(file_by::text, '') || ':' || coalesce(cancel_on::text, '')), 1, 8))::bit(32)::int::bigint), 0)::text
                     from public.org) as org_sum,
                  (select coalesce(sum(('x' || substr(md5(ein::text || ':' || revoked_on::text || ':' || coalesce(posted_on::text, '')), 1, 8))::bit(32)::int::bigint), 0)::text
                     from public.cancelled_group) as gone_sum`,
          [SAMPLE_EIN], SLOW_MS);
      const labels = await queryLong<{ status: string; n: number }>(`select status::text as status, count(*)::int as n from public.org where ein <> $1 group by 1`, [SAMPLE_EIN], SLOW_MS);
      const states = await queryLong<{ state: string; n: number }>(`select coalesce(state::text, $2) as state, count(*)::int as n from public.org where ein <> $1 group by 1`, [SAMPLE_EIN, NO_STATE], SLOW_MS);
      const by_label: Record<string, number> = {};
      for (const r of labels) {
        const label = VISIBLE[r.status] ?? "All good";
        by_label[label] = (by_label[label] ?? 0) + r.n;
      }
      return {
        as_of: rel.as_of,
        built_at: rel.built_at,
        groups: sums.groups,
        cancelled: sums.cancelled,
        by_label,
        by_state: Object.fromEntries(states.map((s) => [s.state, s.n])),
        checksum: createHash("sha256").update(`${rel.as_of}:${sums.org_sum}:${sums.gone_sum}`).digest("hex").slice(0, 16),
      };
    }),
    ["release-summary-v1"],
    { tags: ["release"], revalidate: 3600 },
  )();
}

const looksRight = (s: unknown): s is ReleaseSummary => {
  const r = s as ReleaseSummary;
  return !!r && typeof r.as_of === "string" && typeof r.groups === "number" && typeof r.checksum === "string" && typeof r.by_label === "object" && typeof r.by_state === "object";
};

/** Another environment's summary, read over HTTPS from its public endpoint. Null while that site is waking up. */
export async function summaryOf(site: string): Promise<ReleaseSummary | null> {
  try {
    const r = await fetch(`${site}/api/app/release-summary`, {
      headers: { "user-agent": "third-strike-status/1.0", accept: "application/json" },
      // Long enough for a site that has been idle to start and add up every row once.
      signal: AbortSignal.timeout(20_000),
      next: { revalidate: 300 },
    });
    if (!r.ok) return null;
    const body: unknown = await r.json();
    return looksRight(body) ? body : null;
  } catch {
    return null;
  }
}

export type OtherSite = { summary: ReleaseSummary; /** Set when this is an earlier reading: the time it was stored. */ readAt: string | null };
const REMEMBER_EVERY_MS = 3_600_000;

/**
 * Another environment's summary, or the last one this site read from it when it does not answer (an idle site takes
 * a while to wake). The last good reading is kept in the database with its time, so the Status page can still show
 * the comparison and say how old the other side of it is.
 */
export async function summaryOrLast(site: string, now: () => number = Date.now): Promise<OtherSite | null> {
  const key = `other-site:${new URL(site).host}`;
  const [fresh, last] = await Promise.all([summaryOf(site), lastKnown<ReleaseSummary>(key)]);
  if (fresh) {
    const age = last ? now() - new Date(last.at).getTime() : Infinity;
    // Stored again only when it changed or the stored copy is an hour old, so a busy page writes at most once an hour.
    if (!last || last.value?.checksum !== fresh.checksum || !(age < REMEMBER_EVERY_MS)) await remember(key, fresh);
    return { summary: fresh, readAt: null };
  }
  return last && looksRight(last.value) ? { summary: last.value, readAt: last.at } : null;
}
