import "server-only";
import { unstable_cache } from "next/cache";
import { NO_STATE } from "./coverage";
import { query } from "./db";
import { SAMPLE_EIN } from "./format";
import { VISIBLE } from "./org";
import { kept } from "./release-fact";

export type Release = {
  id: number; bmf_date: string; epostcard_date: string; revocation_date: string; efile_date: string | null;
  as_of: string; built_at: string; counts: Record<string, number>;
};

export const LEDGER = {
  published_on: "2026-12-13",
  sha256: "fbfd6d22f1bb0108fad48b1ec0eb8e3325a649cef74e9257a24c9af89a39ec89",
  release_url: "https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13",
};

export function latestRelease(): Promise<Release | null> {
  return unstable_cache(
    async () => {
      const rows = await query<Release>(
        `select id, bmf_date::text, epostcard_date::text, revocation_date::text, efile_date::text, as_of::text, built_at::text, counts
         from public.data_release order by id desc limit 1`,
      );
      return rows[0] ?? null;
    },
    ["latest-release"],
    { tags: ["release"] },
  )();
}

export type StatusCounts = { total: number; by_status: Record<string, number>; by_visible: Record<string, number> };

// The relation the counts read, aliased "g" in the query: any relation with ein, state and status columns works here,
// such as GROUPS from ./org.
const COUNTED = "public.org";

/** Counts for one loaded state (Georgia by default, the state loaded in full and the one /proof and the README use). */
export function statusCounts(state = "GA"): Promise<StatusCounts> {
  return unstable_cache(
    () => kept(`status-counts:${state}`, async () => {
      // The made-up sample group (EIN 00-1234567) is left out, so public counts match /proof and the README.
      // NO_STATE ("XX") is the load table's code for groups whose IRS record gives no state: their rows hold no state.
      const rows = await query<{ status: string; n: string }>(
        `select g.status, count(*)::text as n from ${COUNTED} g
          where g.ein <> $1 and (g.state = $2 or ($3::boolean and g.state is null)) group by g.status`,
        [SAMPLE_EIN, state, state === NO_STATE],
      );
      const by_status: Record<string, number> = {};
      const by_visible: Record<string, number> = {};
      let total = 0;
      for (const r of rows) {
        const n = Number(r.n);
        by_status[r.status] = n;
        const v = VISIBLE[r.status] ?? "All good";
        by_visible[v] = (by_visible[v] ?? 0) + n;
        total += n;
      }
      return { total, by_status, by_visible };
    }),
    ["status-counts-no-sample", state],
    { tags: ["release"] },
  )();
}

/**
 * Groups with two years missing, across every loaded state. The national load keeps every such group, so this is the
 * count for the whole country, and it is the same number the per-state counts of /api/v1/stats add up to.
 */
export function twoMissingEverywhere(): Promise<number> {
  return unstable_cache(
    () => kept("two-missing-everywhere", async () => {
      const rows = await query<{ n: string }>(
        `select count(*)::text as n from public.org g where g.ein <> $1 and g.status in ('two', 'two_recent')`,
        [SAMPLE_EIN],
      );
      return Number(rows[0]?.n ?? 0);
    }),
    ["two-missing-everywhere"],
    { tags: ["release"] },
  )();
}

/** Groups the IRS cancelled that are in no master file: kept in their own table and counted apart from the totals. */
export type CancelledCounts = { total: number; backdating_open: number; posted_since: string | null };

/** For one code from /api/v1/coverage, or for every state when no code is given. */
export function cancelledCounts(state?: string): Promise<CancelledCounts> {
  return unstable_cache(
    () => kept(`cancelled-counts:${state ?? "all"}`, async () => {
      const rows = await query<{ total: number; open: number; since: string | null }>(
        `select count(c.ein)::int as total,
                count(c.ein) filter (where c.window_end >= (now() at time zone 'America/New_York')::date)::int as open,
                min(c.posted_on)::text as since
           from public.cancelled_group c
          where $1::text is null or c.state = $1::bpchar or ($2::boolean and c.state is null)`,
        [state ?? null, state === NO_STATE],
      );
      const r = rows[0];
      return { total: Number(r?.total ?? 0), backdating_open: Number(r?.open ?? 0), posted_since: r?.since ?? null };
    }, { maxAgeSeconds: 3600 }),
    ["cancelled-counts", state ?? "all"],
    // The open count moves by the day, so it is read again each hour.
    { tags: ["release"], revalidate: 3600 },
  )();
}

export const CANCELLED_NOTE =
  "Groups the IRS cancelled, with no reinstatement on file, posted in the 36 months before the IRS file date and found in no master file. Counted apart from total and from the counts by status.";
