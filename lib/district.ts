import "server-only";
import { unstable_cache } from "next/cache";
import { query, queryLong } from "./db";
import { SAMPLE_EIN } from "./format";
import { clearlySchool, countyCandidate, mergeDistrict, schoolKind } from "./school-group";
import { shownName, tidyName } from "./shown-name";

// "For school districts": every school parent group and booster in the ZIP codes a district serves, gathered from the
// IRS file so the office starts from a full list instead of a blank spreadsheet. The office then confirms each match.

export const MAX_ZIPS = 40;
// A safety cap, set well above what forty ZIP codes of a large metro area hold, so a full set comes back whole.
// When a set does pass it, the count per ZIP code is still taken before the cap and the page says how many were left out.
export const MAX_GROUPS = 3000;
/** A set of DeKalb County, Georgia ZIP codes, for trying the page without a list of one's own. */
export const SAMPLE_ZIPS = ["30002", "30030", "30032", "30033", "30034", "30035", "30058", "30083", "30084", "30087", "30088"];

// NTEE B94 is "Parent/Teacher Group". The name test catches the many school groups filed without that code.
const SCHOOL_NAME = String.raw`\mPTA\M|\mPTO\M|\mPTSA\M|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night`;

export type DistrictRow = { name: string; city: string; zip: string; ein: string; kind: string; sure: boolean };
/** `total` and `perZip` count every group in the ZIP codes, before the cap; `groups` holds at most MAX_GROUPS of them. */
export type DistrictResult = { groups: DistrictRow[]; total: number; perZip: Record<string, number> };

/** A row as a source hands it over, before its kind and its tick are worked out. */
type SourceRow = { name: string; city: string; zip: string; ein: string; ntee: string | null; state: string; legal?: string };
/**
 * One place district rows come from. `counts` is the number of groups per ZIP code with no cap; `rows` is the groups
 * themselves in ZIP code then name order, at most MAX_GROUPS. A second table is a second Source in SOURCES below: its
 * two queries return these same shapes, and mergeDistrict adds the counts and merges the rows.
 */
type Source = { counts: (zips: string[]) => Promise<{ zip: string; n: number }[]>; rows: (zips: string[]) => Promise<SourceRow[]> };

// Which rows start ticked lives in ./school-group, a pure module with its own tests.
export { clearlySchool, schoolKind } from "./school-group";

/** Five-digit ZIP codes from whatever was typed: commas, spaces or new lines between them; duplicates dropped. */
// The lowest US ZIP code is 00501. The IRS file writes 00000 for groups abroad, so that and anything below it is left out.
const isZip = (t: string) => /^\d{5}$/.test(t) && t >= "00501";

export function parseZips(raw: string): string[] {
  return [...new Set((raw.match(/\b\d{5}\b/g) ?? []).filter(isZip))].slice(0, MAX_ZIPS).sort();
}

/** Entries in what was typed that are not US ZIP codes, so the page can say they were left out. */
export function notZips(raw: string): string[] {
  return [...new Set(raw.split(/[\s,;]+/).map((t) => t.trim()).filter((t) => t && !isZip(t)))].slice(0, 20);
}

/**
 * The names that come before "County" in a state's group names ("bartow" from "Bartow County Farm Bureau"), read
 * once per state and kept for a day. One pass over the name index answers every "is this a county" question for
 * that state, however many ZIP codes a district sends.
 */
function countyNames(state: string): Promise<string[]> {
  return unstable_cache(
    async () => {
      const rows = await queryLong<{ p: string }>(
        `select distinct split_part(fold, ' county ', 1) p
           from public.org
          where state = $1 and fold like '% county %'`,
        [state],
      );
      return rows.map((r) => r.p).filter((p) => p && p.length <= 40);
    },
    ["county-names-v1", state],
    { tags: ["release"], revalidate: 86400 },
  )();
}

// The school groups of the IRS file. Both queries share one WHERE, so the counts and the rows always agree.
// zip5 is char(5): the list is cast to the same type so Postgres reads the ZIP index for it. Cast to text[], the
// column is what gets cast, the index goes unused and some ZIP sets scan every group.
const ORG_WHERE = `ein <> $3 and zip5 = any($1::bpchar[])
            and (ntee like 'B94%' or display_name ~* $2 or name ~* $2)`;
const fromOrg: Source = {
  counts: (zips) =>
    query<{ zip: string; n: number }>(
      `select zip5 zip, count(*)::int n
           from public.org
          where ${ORG_WHERE}
          group by zip5`,
      [zips, SCHOOL_NAME, SAMPLE_EIN],
    ),
  rows: (zips) =>
    query<SourceRow>(
      `select display_name name, name legal, coalesce(initcap(lower(city)), '') city, zip5 zip, lpad(ein::text, 9, '0') ein, ntee, state
           from public.org
          where ${ORG_WHERE}
          order by zip5, display_name
          limit ${MAX_GROUPS}`,
      [zips, SCHOOL_NAME, SAMPLE_EIN],
    ),
};
// School groups the IRS cancelled in the last three years. They have left the master file, so they sit in their own
// table, and a district wants them most: these are the groups to help back. The table's guard keeps every EIN out of
// public.org, so no group is counted twice. The revocation list carries no NTEE code, so the name test finds them.
const CANCELLED_WHERE = `zip5 = any($1::bpchar[]) and (display_name ~* $2 or name ~* $2)`;
const fromCancelled: Source = {
  counts: (zips) =>
    query<{ zip: string; n: number }>(
      `select zip5 zip, count(*)::int n
           from public.cancelled_group
          where ${CANCELLED_WHERE}
          group by zip5`,
      [zips, SCHOOL_NAME],
    ),
  rows: (zips) =>
    query<SourceRow>(
      `select display_name name, name legal, coalesce(initcap(lower(city)), '') city, zip5 zip, lpad(ein::text, 9, '0') ein, null::text ntee, state
           from public.cancelled_group
          where ${CANCELLED_WHERE}
          order by zip5, display_name
          limit ${MAX_GROUPS}`,
      [zips, SCHOOL_NAME],
    ),
};
const SOURCES: Source[] = [fromOrg, fromCancelled];

export function districtGroups(zips: string[]): Promise<DistrictResult> {
  return unstable_cache(
    async () => {
      // One source after another, so a request holds one of the pool's two connections at a time.
      const counts: { zip: string; n: number }[][] = [];
      const lists: SourceRow[][] = [];
      for (const source of SOURCES) {
        counts.push(await source.counts(zips));
        lists.push((await source.rows(zips)).map(({ legal, ...r }) => ({ ...r, name: shownName(r.name, legal ?? r.name), city: tidyName(r.city) })));
      }
      const { rows, perZip, total } = mergeDistrict(counts, lists, MAX_GROUPS);
      // "Bartow Education Foundation": whether "Bartow" is a county is answered by the IRS file itself, by asking
      // whether any group in the same state is named "Bartow County ...". One query for the whole list.
      const ask = [...new Map(
        rows
          .filter((r) => !clearlySchool(r.name, r.ntee, r.city))
          .map((r) => [r.state, countyCandidate(r.name)] as const)
          .filter((x): x is readonly [string, string] => Boolean(x[1]))
          .map(([st, p]) => [`${st}|${p}`, [st, p]] as const),
      ).values()];
      const counties = new Map<string, Set<string>>();
      for (const st of new Set(ask.map(([s]) => s))) {
        const known = new Set(await countyNames(st));
        counties.set(st, new Set(ask.filter(([s, p]) => s === st && known.has(p)).map(([, p]) => p)));
      }
      const groups = rows.map(({ ntee, state, ...r }) => ({
        ...r,
        kind: schoolKind(r.name, ntee, r.city, counties.get(state)),
        sure: clearlySchool(r.name, ntee, r.city, counties.get(state)),
      }));
      return { groups, total, perZip };
    },
    ["district-v8", ...zips],
    { tags: ["release"], revalidate: 86400 },
  )();
}
