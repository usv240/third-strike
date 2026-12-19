// How sure a name match is. Pure, so it is tested without a database.
//
// Two rules keep a wrong group from reading as "found":
// 1. A matching city helps rank the candidates but never lifts a match to "high" on its own.
// 2. Every distinctive word in the typed name (the school, town or team, not words like "high school band
//    boosters") has to appear in the candidate's IRS names. If one is missing, the row goes to the pick step.

export type Confidence = "exact" | "high" | "medium" | "low" | "none";

export const normName = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/parent teacher student association/g, "ptsa")
    .replace(/parent teacher association/g, "pta")
    .replace(/parent teacher organi[sz]ation/g, "pto")
    .replace(/\bboosters\b/g, "booster")
    .replace(/\b(inc|incorporated|corp|co|the)\b\.?/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Words shared by thousands of group names. They say what kind of group it is, not which one. */
const GENERIC = new Set(
  (
    "a an and at for in of on to by with " +
    "high middle elementary primary junior senior school schools academy charter county city community " +
    "hs ms es jr sr " +
    "pta pto ptsa ptso parent parents teacher teachers student students association assn assoc organization org " +
    "booster club clubs band bands athletic athletics sports football basketball baseball softball soccer " +
    "volleyball wrestling cheer cheerleading swim tennis track golf lacrosse chorus choir orchestra music drama arts " +
    "foundation fund friends society league youth council group chapter auxiliary inc llc corp ltd " +
    "georgia ga"
  ).split(" "),
);

export function distinctiveWords(name: string): string[] {
  return normName(name).split(" ").filter((w) => w.length > 1 && !GENERIC.has(w));
}

/** True when every distinctive word of the typed name appears in at least one of the candidate's names. */
export function keepsDistinctiveWords(typed: string, candidateNames: (string | null | undefined)[]): boolean {
  const words = distinctiveWords(typed);
  if (!words.length) return true;
  const have = new Set(candidateNames.filter(Boolean).flatMap((n) => normName(n as string).split(" ")));
  return words.every((w) => have.has(w));
}

export type Candidate = { display_name: string; name: string; sort_name?: string | null; city: string | null; score: number; cityBonus: number };

export function confidenceFor(best: Candidate, second: Candidate | undefined, input: { name?: string | null; city?: string | null }): Confidence {
  const typed = input.name ?? "";
  const names = [best.display_name, best.name, best.sort_name];
  if (!keepsDistinctiveWords(typed, names)) return "low";
  const sameName = names.some((n) => n && normName(n) === normName(typed));
  const cityOk = !input.city || (best.city ?? "").toLowerCase() === input.city.trim().toLowerCase();
  // The name alone decides "high"; the city bonus only orders the list.
  const nameScore = best.score - best.cityBonus;
  const gap = second ? best.score - second.score : 1;
  if (sameName && cityOk && gap > 0.05) return "high";
  if (nameScore >= 0.6 && cityOk && gap >= 0.15) return "high";
  if (nameScore >= 0.4) return "medium";
  return "low";
}
