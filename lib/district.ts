import "server-only";
import { unstable_cache } from "next/cache";
import { query, queryLong } from "./db";
import { SAMPLE_EIN } from "./format";
import { clearlySchool, countyCandidate, schoolKind } from "./school-group";

// "For school districts": every school parent group and booster in the ZIP codes a district serves, gathered from the
// IRS file so the office starts from a full list instead of a blank spreadsheet. The office then confirms each match.

export const MAX_ZIPS = 40;
export const MAX_GROUPS = 500;
/** A set of DeKalb County, Georgia ZIP codes, for trying the page without a list of one's own. */
export const SAMPLE_ZIPS = ["30002", "30030", "30032", "30033", "30034", "30035", "30058", "30083", "30084", "30087", "30088"];

// NTEE B94 is "Parent/Teacher Group". The name test catches the many school groups filed without that code.
const SCHOOL_NAME = String.raw`\mPTA\M|\mPTO\M|\mPTSA\M|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night`;

export type DistrictRow = { name: string; city: string; zip: string; ein: string; kind: string; sure: boolean };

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
        `select distinct split_part(public.ts_unaccent(lower(display_name)), ' county ', 1) p
           from public.org
          where state = $1 and public.ts_unaccent(lower(display_name)) like '% county %'`,
        [state],
      );
      return rows.map((r) => r.p).filter((p) => p && p.length <= 40);
    },
    ["county-names-v1", state],
    { tags: ["release"], revalidate: 86400 },
  )();
}

export function districtGroups(zips: string[]): Promise<DistrictRow[]> {
  return unstable_cache(
    async () => {
      // zip5 is char(5): the list is cast to the same type so Postgres reads the ZIP index for it. Cast to text[], the
      // column is what gets cast, the index goes unused and some ZIP sets scan every group.
      const rows = await query<{ name: string; city: string; zip: string; ein: string; ntee: string | null; state: string }>(
        `select display_name name, coalesce(initcap(lower(city)), '') city, zip5 zip, lpad(ein::text, 9, '0') ein, ntee, state
           from public.org
          where ein <> $3 and zip5 = any($1::bpchar[])
            and (ntee like 'B94%' or display_name ~* $2 or name ~* $2)
          order by zip5, display_name
          limit ${MAX_GROUPS}`,
        [zips, SCHOOL_NAME, SAMPLE_EIN],
      );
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
      return rows.map(({ ntee, state, ...r }) => ({
        ...r,
        kind: schoolKind(r.name, ntee, r.city, counties.get(state)),
        sure: clearlySchool(r.name, ntee, r.city, counties.get(state)),
      }));
    },
    ["district-v5", ...zips],
    { tags: ["release"], revalidate: 86400 },
  )();
}
