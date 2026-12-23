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

// normName folds a few spellings together so names compare fairly. The word index keeps each IRS name's own spelling,
// so a word search has to ask for every spelling the fold stands for.
const SPELLINGS: Record<string, string> = {
  booster: "(booster | boosters)",
  pta: "(pta | parent & teacher & association)",
  ptsa: "(ptsa | parent & teacher & student & association)",
  pto: "(pto | parent & teacher & organization | parent & teacher & organisation)",
};

/** A to_tsquery text that needs every word of a normalised name, in any spelling the IRS name may use. */
export function wordQuery(normalised: string): string | null {
  const words = normalised.split(" ").filter((w) => /^[a-z0-9]+$/.test(w));
  return words.length ? words.map((w) => SPELLINGS[w] ?? w).join(" & ") : null;
}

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

// 3. Kind words say which group at a school it is. When both names carry a school level, or both carry an
//    activity, they have to agree: the football boosters are not the baseball boosters, and a middle school's
//    band is not the high school's. A typed kind word the candidate lacks keeps the row at "confirm".
const KINDS: Record<string, string>[] = [
  { elementary: "elementary", es: "elementary", primary: "primary", middle: "middle", ms: "middle", high: "high", hs: "high" },
  Object.fromEntries(
    ("band bands:band football basketball baseball softball soccer volleyball wrestling cheer cheerleading:cheer swim tennis " +
      "track golf lacrosse chorus:choir choir orchestra drama pta pto ptsa ptso")
      .split(" ").map((w) => { const [k, v] = w.split(":"); return [k, v ?? k]; }),
  ),
];

function kindsOf(names: (string | null | undefined)[], table: Record<string, string>): Set<string> {
  return new Set(names.filter(Boolean).flatMap((n) => normName(n as string).split(" ")).filter((w) => w in table).map((w) => table[w]));
}

/** "clash" when both names name a kind and none agree; "missing" when the typed kind is absent from the candidate. */
export function kindCheck(typed: string, candidateNames: (string | null | undefined)[]): "ok" | "missing" | "clash" {
  let out: "ok" | "missing" = "ok";
  for (const table of KINDS) {
    const t = kindsOf([typed], table);
    if (!t.size) continue;
    const c = kindsOf(candidateNames, table);
    if (!c.size) { out = "missing"; continue; }
    if (![...t].some((k) => c.has(k))) return "clash";
  }
  return out;
}

export type Candidate = { display_name: string; name: string; sort_name?: string | null; city: string | null; score: number; cityBonus: number };

export function confidenceFor(best: Candidate, second: Candidate | undefined, input: { name?: string | null; city?: string | null }): Confidence {
  const typed = input.name ?? "";
  const names = [best.display_name, best.name, best.sort_name];
  // A name made only of shared words ("football boosters") says what kind of group, not which one: never a match.
  if (!distinctiveWords(typed).length) return "low";
  if (!keepsDistinctiveWords(typed, names)) return "low";
  const kind = kindCheck(typed, names);
  if (kind === "clash") return "low";
  const sameName = names.some((n) => n && normName(n) === normName(typed));
  const cityOk = !input.city || (best.city ?? "").toLowerCase() === input.city.trim().toLowerCase();
  // The name alone decides "high"; the city bonus only orders the list.
  const nameScore = best.score - best.cityBonus;
  // The gap to the runner-up is measured on the names too, so a matching city cannot widen it into "high".
  const gap = second ? nameScore - (second.score - second.cityBonus) : 1;
  if (sameName && cityOk && gap > 0.05) return "high";
  // 4. Twins: when the runner-up carries exactly the same name, the typed city is what tells them apart. The exact name in
  //    the one city typed is a match; the same name in two groups of that city still goes to the pick step.
  const typedCity = input.city?.trim().toLowerCase();
  const secondSame = !!second && [second.display_name, second.name, second.sort_name].some((n) => n && normName(n) === normName(typed));
  if (sameName && typedCity && cityOk && secondSame && (second!.city ?? "").trim().toLowerCase() !== typedCity) return "high";
  if (nameScore >= 0.6 && cityOk && gap >= 0.15 && kind === "ok") return "high";
  if (nameScore >= 0.4) return "medium";
  return "low";
}
