import "server-only";
import { unstable_cache } from "next/cache";
import { query } from "./db";
import { SAMPLE_EIN } from "./format";

// "For school districts": every school parent group and booster in the ZIP codes a district serves, gathered from the
// IRS file so the office starts from a full list instead of a blank spreadsheet. The office then confirms each match.

export const MAX_ZIPS = 40;
export const MAX_GROUPS = 500;
/** A set of DeKalb County, Georgia ZIP codes, for trying the page without a list of one's own. */
export const SAMPLE_ZIPS = ["30002", "30030", "30032", "30033", "30034", "30035", "30058", "30083", "30084", "30087", "30088"];

// NTEE B94 is "Parent/Teacher Group". The name test catches the many school groups filed without that code.
const SCHOOL_NAME = String.raw`\mPTA\M|\mPTO\M|\mPTSA\M|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night`;

export type DistrictRow = { name: string; city: string; zip: string; ein: string; kind: string; sure: boolean };

// A name that says school, or a parent and teacher group, or the IRS parent and teacher code, reads clearly as a school
// group. "Booster club", "athletic association" or "foundation" alone could be a church team or a city league.
const CLEARLY_SCHOOL = /\bPT(S)?A\b|\bPTO\b|parent.teacher|band parents|school|elementary|middle|high\b|academy|magnet|graduation|grad night|education foundation/i;
export const clearlySchool = (name: string, ntee: string | null) => Boolean(ntee?.startsWith("B94")) || CLEARLY_SCHOOL.test(name);

/** Five-digit ZIP codes from whatever was typed: commas, spaces or new lines between them; duplicates dropped. */
export function parseZips(raw: string): string[] {
  return [...new Set(raw.match(/\b\d{5}\b/g) ?? [])].slice(0, MAX_ZIPS).sort();
}

/** Entries in what was typed that are not five-digit ZIP codes, so the page can say they were left out. */
export function notZips(raw: string): string[] {
  return [...new Set(raw.split(/[\s,;]+/).map((t) => t.trim()).filter((t) => t && !/^\d{5}$/.test(t)))].slice(0, 20);
}

/** What sort of school group a name reads as, for the list's "kind" column. */
export function schoolKind(name: string, ntee: string | null): string {
  if (/\bPTSA\b/i.test(name)) return "PTSA";
  if (/\bPTO\b/i.test(name)) return "PTO";
  if (/\bPTA\b|parent.teacher/i.test(name) || ntee?.startsWith("B94")) return "PTA";
  if (/band/i.test(name)) return "Band boosters";
  if (/booster|athletic/i.test(name)) return "Boosters";
  if (/foundation/i.test(name)) return "School foundation";
  if (/graduation|grad night/i.test(name)) return "Graduation night";
  return "School group";
}

export function districtGroups(zips: string[]): Promise<DistrictRow[]> {
  return unstable_cache(
    async () => {
      const rows = await query<{ name: string; city: string; zip: string; ein: string; ntee: string | null }>(
        `select display_name name, coalesce(initcap(lower(city)), '') city, zip5 zip, lpad(ein::text, 9, '0') ein, ntee
           from public.org
          where state = 'GA' and ein <> $3 and zip5 = any($1::text[])
            and (ntee like 'B94%' or display_name ~* $2 or name ~* $2)
          order by zip5, display_name
          limit ${MAX_GROUPS}`,
        [zips, SCHOOL_NAME, SAMPLE_EIN],
      );
      return rows.map(({ ntee, ...r }) => ({ ...r, kind: schoolKind(r.name, ntee), sure: clearlySchool(r.name, ntee) }));
    },
    ["district-v2", ...zips],
    { tags: ["release"], revalidate: 86400 },
  )();
}
