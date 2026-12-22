import "server-only";
import { unstable_cache } from "next/cache";
import { query } from "./db";
import { SAMPLE_EIN } from "./format";
import { VISIBLE } from "./org";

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

/** Counts for one loaded state (Georgia by default, the state loaded in full and the one /proof and the README use). */
export function statusCounts(state = "GA"): Promise<StatusCounts> {
  return unstable_cache(
    async () => {
      // The made-up sample group (EIN 00-1234567) is left out, so public counts match /proof and the README.
      const rows = await query<{ status: string; n: string }>(
        `select status, count(*)::text as n from public.org where ein <> $1 and state = $2 group by status`,
        [SAMPLE_EIN, state],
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
    },
    ["status-counts-no-sample", state],
    { tags: ["release"] },
  )();
}
