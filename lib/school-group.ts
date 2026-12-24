// Whether a group in a district's ZIP codes reads clearly as a school's own group. Pure, so it is tested without a
// database. A clear one starts ticked on the district list; any other starts unticked for the office to decide.
//
// Measured on every Georgia candidate and a national sample of 4,000 (docs/agent-log.md, December 22):
// - "Education foundation" alone also names medical, trade, church and fraternity funds ("Cardiovascular Education
//   Foundation", "Shriners Education Foundation"). A school district's fund names its place instead: its own city,
//   a county or the district ("Smyrna Education Foundation", "Klein ISD Education Foundation"). The IRS activity code
//   helps only one way: a school-support code (B11, B12, B20 to B29) confirms it, but many real district funds carry
//   another code or none, and the wider education codes also cover scholarships and trade societies.
// - "School of gymnastics" and "academy of dance" are private classes, not a public school.
// - IRS names shorten "high school" to "Hs" and "middle school" to "Ms", or run them together ("Highschool").

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** A parent and teacher group, band parents or a graduation night says school on its own. */
const STRONG = /\bpt(s)?a\b|\bpto\b|\bptso\b|parent teacher|band parents|graduation|grad night/;
/** A school level or the word school, once any "school of gymnastics" has been taken out. */
const SCHOOL = /\bschools?\b|\b(high|middle)school\b|\belementary\b|\belem\b|\bmiddle\b|\bhigh\b|\bacademy\b|\bmagnet\b|\b(hs|ms|es)\b/;
const PRIVATE_CLASS =
  /\b(school|academy) of (the )?(gymnastics?|dance|ballet|karate|martial arts|tae ?kwon ?do|swim(ming)?|music|cheer|tumbling|performing arts|fine arts|art)\b/g;
const EDU_FUND = /\b(education|school|schools) foundation\b/;
/** Words that end a place's name in a district fund: "Douglas County", "Klein ISD", "Fort Bend I S D". */
const PLACE_END = /\b(county|parish|city|town|township|village|borough|area|valley|isd|i s d|usd|cisd|district|public schools|schools|school district)$/;
const FILLER = /\b(the|inc|incorporated|corp|of|for)\b/g;
/** IRS codes for a fund that supports a school (B11, B12) or for a school itself (B20 to B29). B82 is scholarships. */
const SCHOOL_FUND_CODE = /^B(1[12]|2\d)/;
/** Words that say the fund is for a field, a trade, a faith, a club or a person, whatever its activity code. */
const NOT_A_SCHOOL_FUND =
  /\b(chamber|commerce|extension|chemical|christian|catholic|jewish|muslim|islamic|church|medical|medicine|research|health|hospital|dental|nursing|law|bar|rotary|kiwanis|lions|elks|family|memorial|scholarship|leadership|financial|real estate|insurance|safety|environmental|conservation|agricultural|farm)\b/;

/** A state on its own ("Georgia Education Foundation") is a statewide fund, never one district's. */
const STATES = new Set(
  [
    "alabama", "alaska", "arizona", "arkansas", "california", "colorado", "connecticut", "delaware", "florida", "georgia",
    "hawaii", "idaho", "illinois", "indiana", "iowa", "kansas", "kentucky", "louisiana", "maine", "maryland",
    "massachusetts", "michigan", "minnesota", "mississippi", "missouri", "montana", "nebraska", "nevada", "new hampshire",
    "new jersey", "new mexico", "new york", "north carolina", "north dakota", "ohio", "oklahoma", "oregon", "pennsylvania",
    "rhode island", "south carolina", "south dakota", "tennessee", "texas", "utah", "vermont", "virginia", "washington",
    "west virginia", "wisconsin", "wyoming", "district columbia", "america", "american", "national", "international",
    "united states", "us", "usa",
  ],
);

const tidy = (s: string) => s.replace(FILLER, " ").replace(/\s+/g, " ").trim();

/** The words before (or, in "Education Foundation of Bridgewater", after) "education foundation", tidied. */
function fundWords(n: string): { before: string; after: string } | null {
  const m = n.match(EDU_FUND);
  if (!m || m.index === undefined) return null;
  return { before: tidy(n.slice(0, m.index)), after: tidy(n.slice(m.index + m[0].length).replace(/^\s*of\b/, "")) };
}

/**
 * The words a district fund might be named for, when the name alone cannot say whether they are a place: "Bartow"
 * in "Bartow Education Foundation" is a county, "Thillen" is a family. The district query then asks whether any group
 * in the same state is named "<words> County", and passes the answers back in as `counties`.
 */
export function countyCandidate(name: string): string | null {
  const w = fundWords(norm(name));
  const p = w?.before || w?.after || "";
  if (!p || p.split(" ").length > 3 || /\d/.test(p) || NOT_A_SCHOOL_FUND.test(p) || PLACE_END.test(p) || STATES.has(p)) return null;
  return p;
}

/** True when the words around "education foundation" name the group's own place rather than a field or a club. */
export function namesItsPlace(name: string, city: string | null | undefined, counties?: ReadonlySet<string>): boolean {
  const w = fundWords(norm(name));
  if (!w) return false;
  const town = city ? norm(city) : "";
  const isPlace = (p: string) => Boolean(p) && ((town !== "" && p === town) || PLACE_END.test(p) || Boolean(counties?.has(p)));
  return isPlace(w.before) || isPlace(w.after);
}

export function clearlySchool(name: string, ntee: string | null | undefined, city?: string | null, counties?: ReadonlySet<string>): boolean {
  if (ntee?.startsWith("B94")) return true;
  const n = norm(name);
  if (STRONG.test(n)) return true;
  if (SCHOOL.test(n.replace(PRIVATE_CLASS, " "))) return true;
  if (EDU_FUND.test(n)) {
    if (namesItsPlace(name, city, counties)) return true;
    return Boolean(ntee && SCHOOL_FUND_CODE.test(ntee)) && !NOT_A_SCHOOL_FUND.test(n);
  }
  return false;
}

/** A parent and teacher group written out in full, with the IRS shortenings ("Assn", "Org", "Organiz"). */
const SPELLED_OUT = /\bparents? (?:and )?teachers? (?:and )?(students? )?(?:and )?(ass|org)/;

/**
 * Which of the four parent and teacher names a group carries: by its letters ("PTO"), or written out ("Parent Teacher
 * Organization" is a PTO, "Parent Teacher Student Association" a PTSA). Null when the name has neither.
 */
function parentTeacherKind(name: string): string | null {
  const n = norm(name);
  const letters = n.match(/\b(ptsa|ptso|pto|pta)\b/);
  if (letters) return letters[1].toUpperCase();
  const m = n.match(SPELLED_OUT);
  if (!m) return null;
  return `PT${m[1] ? "S" : ""}${m[2] === "org" ? "O" : "A"}`;
}

/** What sort of school group a name reads as, for the list's "kind" column. */
export function schoolKind(name: string, ntee: string | null | undefined, city?: string | null, counties?: ReadonlySet<string>): string {
  const pt = parentTeacherKind(name);
  if (pt) return pt;
  // "Parent Teacher Club", "Parent Teacher Fellowship": a parent group, though neither an association nor an organization.
  if (/\bparents? (and )?teachers?\b/.test(norm(name))) return "Parent group";
  if (/band/i.test(name)) return "Band boosters";
  if (/booster|athletic/i.test(name)) return "Boosters";
  if (/foundation/i.test(name)) return clearlySchool(name, ntee, city, counties) ? "School foundation" : "Foundation";
  if (/graduation|grad night/i.test(name)) return "Graduation night";
  // The IRS code B94 is "Parent/Teacher Group". A name with none of the words above keeps the code's own meaning.
  if (ntee?.startsWith("B94")) return "Parent group";
  return "School group";
}

/**
 * Puts a district's rows together from one or more sources. Each source gives its count of groups per ZIP code, taken
 * before any cap, and its rows in ZIP code then name order. The counts are added up, so the total and the list of ZIP
 * codes with no group are true even when the rows are cut; the rows are merged in the same order and cut at `cap`.
 * Pure, so the cap is tested without a database.
 */
export function mergeDistrict<R extends { zip: string; name: string }>(
  counts: { zip: string; n: number }[][],
  lists: R[][],
  cap: number,
): { rows: R[]; perZip: Record<string, number>; total: number } {
  const perZip: Record<string, number> = {};
  for (const { zip, n } of counts.flat()) perZip[zip] = (perZip[zip] ?? 0) + Number(n);
  const total = Object.values(perZip).reduce((a, b) => a + b, 0);
  // One source arrives in the database's own order and is left in it. Two or more are put in one order here.
  const all = lists.length === 1 ? lists[0] : lists.flat().sort((a, b) => (a.zip < b.zip ? -1 : a.zip > b.zip ? 1 : a.name.localeCompare(b.name)));
  return { rows: all.slice(0, cap), perZip, total };
}
