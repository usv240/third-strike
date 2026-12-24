import "server-only";
import { unstable_cache } from "next/cache";
import { query } from "./db";

// Which states are loaded and how much of each (public.state_load, written by the seed files). Georgia is loaded in
// full; every other state carries the groups pipeline/build_national.py keeps.

export type StateLoad = { state: string; scope: "full" | "part"; groups: number; in_irs_file: number };
export type Coverage = {
  full: StateLoad[];
  part: StateLoad[];
  /** The rows the IRS file gives no state ("XX"): counted in partGroups, not as a state. */
  loose: StateLoad[];
  partGroups: number;
  total: number;
  partAsOf: string | null;
  /** The IRS file date each state was loaded from, by state code ("XX" included). */
  asOf: Record<string, string>;
};

/**
 * The code public.state_load files a group under when its IRS record gives no US state. The group's own row holds no
 * state at all (null), so a count for this code reads the rows with no state.
 */
export const NO_STATE = "XX";
/** What the code stands for, in words, for API replies. */
export const NO_STATE_LABEL = "No US state on file";

/** The rule for the states loaded in part, in one sentence for pages and API replies. */
export const PART_RULE =
  "school parent groups, booster clubs and youth leagues, and every other group with two years missing or past its last day";

export function coverage(): Promise<Coverage> {
  return unstable_cache(
    async () => {
      const rows = await query<{ state: string; scope: "full" | "part"; groups: number; in_irs_file: number; as_of: string }>(
        `select state, scope, groups, in_irs_file, as_of::text as as_of from public.state_load order by state`,
      );
      const full = rows.filter((r) => r.scope === "full");
      // "XX" holds the few rows the IRS file gives no state; they count as groups, not as a state.
      const loose = rows.filter((r) => r.scope === "part" && r.state === NO_STATE);
      const part = rows.filter((r) => r.scope === "part" && r.state !== NO_STATE);
      const partGroups = [...part, ...loose].reduce((n, r) => n + r.groups, 0);
      // The date of the national files behind the states loaded in part: the oldest, so a newer IRS posting always shows.
      const partAsOf = part.map((r) => r.as_of).sort()[0] ?? null;
      const strip = ({ as_of: _a, ...r }: (typeof rows)[number]): StateLoad => r;
      const asOf = Object.fromEntries(rows.map((r) => [r.state, r.as_of]));
      return { full: full.map(strip), part: part.map(strip), loose: loose.map(strip), partGroups, total: partGroups + full.reduce((n, r) => n + r.groups, 0), partAsOf, asOf };
    },
    ["state-coverage"],
    { tags: ["release"] },
  )();
}

/** One row of the load table by its code: a state or territory, or NO_STATE for the groups with no state on file. */
export async function stateLoad(state: string): Promise<StateLoad | null> {
  const c = await coverage();
  return [...c.full, ...c.part, ...c.loose].find((r) => r.state === state.toUpperCase()) ?? null;
}

/** "Every Georgia group, and 210,036 groups in 58 more states and territories: ..." (the count includes the few with no state). */
export function coverageLine(c: Coverage): string {
  if (!c.part.length) return "Every Georgia group is loaded.";
  return `Every Georgia group, and ${c.partGroups.toLocaleString("en-US")} groups in ${c.part.length} more states and territories: the ${PART_RULE}.`;
}

// The IRS master file that carries a state's groups, for the "Check it with the IRS" links. The IRS posts one file per state, plus DC and Puerto Rico; the other territories and military post offices sit in the
// regional files listed on the extract page.
const STATE_FILES = new Set("AK AL AR AZ CA CO CT DC DE FL GA HI IA ID IL IN KS KY LA MA MD ME MI MN MO MS MT NC ND NE NH NJ NM NV NY OH OK OR PA PR RI SC SD TN TX UT VA VT WA WI WV WY".split(" "));
export function masterFileUrl(state: string | null): string {
  if (state && STATE_FILES.has(state)) return `https://www.irs.gov/pub/irs-soi/eo_${state.toLowerCase()}.csv`;
  return "https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf";
}
