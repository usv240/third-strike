// How sure a name match is. Pure, so it is tested without a database.
//
// Two rules keep a wrong group from reading as "found":
// 1. A matching city helps rank the candidates but never lifts a match to "high" on its own.
// 2. Every distinctive word in the typed name (the school, town or team, not words like "high school band
//    boosters") has to appear in the candidate's IRS names. If one is missing, the row goes to the pick step.

import { STATE_NAME } from "./states";

export type Confidence = "exact" | "high" | "medium" | "low" | "none";

/**
 * How close a spelling the trigram search accepts (pg_trgm.similarity_threshold). The search runs at CLOSE_FIRST, and
 * only when that finds nothing runs again at CLOSE_THEN, the Postgres default. Measured on December 25, 2026 with
 * scripts/other-names-eval.ts on 600 Georgia parent group and booster names, each with two letters swapped: the right
 * group came first for 594 at 0.3 alone, 549 at 0.45 alone, and 588 with the two passes, where 41 names needed the
 * second pass. The first pass reads about a third of the rows the second does, so most searches finish sooner.
 */
export const CLOSE_FIRST = 0.45;
export const CLOSE_THEN = 0.3;

// No name in the IRS files carries an apostrophe: St. Mary's is ST MARYS and O'Brien is OBRIEN. A typed one is dropped,
// so the word stays whole instead of breaking into "mary" and "s".
export const noApostrophe = (s: string) => s.replace(/['`\u2018\u2019\u201b\u02bc\u00b4]/g, "");

export const normName = (s: string) =>
  noApostrophe(s)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/parent teacher student association/g, "ptsa")
    .replace(/parent teacher association/g, "pta")
    .replace(/parent teacher organi[sz]ation/g, "pto")
    .replace(/\bboosters\b/g, "booster")
    // The IRS writes school levels short ("Decatur Hs PTSA", "Redan Ms PTSA", "Poole Es PTA"); people type them in full.
    .replace(/\b(?:high school|high)\b/g, "hs")
    .replace(/\b(?:middle school|middle)\b/g, "ms")
    .replace(/\b(?:elementary school|elementary|elem)\b\.?/g, "es")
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
  hs: "(hs | high)",
  ms: "(ms | middle)",
  es: "(es | elementary | elem)",
};

/** A to_tsquery text that needs every word of a normalised name, in any spelling the IRS name may use. */
export function wordQuery(normalised: string): string | null {
  const words = normalised.split(" ").filter((w) => /^[a-z0-9]+$/.test(w));
  return words.length ? words.map((w) => SPELLINGS[w] ?? w).join(" & ") : null;
}

type Named = { display_name: string; city?: string | null; state?: string | null };

/**
 * True when the group's own name accounts for what was typed. With `city`, the typed text may also end with the
 * group's city or state ("Lincoln Elementary PTA Springfield"); a city word in front is part of a school's name,
 * so it has to be in the name.
 */
export function nameHolds(typed: string, h: Named, city = false): boolean {
  const want = normName(typed).split(" ").filter(Boolean);
  const have = new Set(normName(h.display_name).split(" "));
  let i = 0;
  while (i < want.length && have.has(want[i])) i++;
  if (i === want.length) return want.length > 0;
  if (!city || i === 0) return false;
  const code = (h.state ?? "").toUpperCase();
  const place = new Set([...normName(h.city ?? "").split(" "), code.toLowerCase(), ...(STATE_NAME[code] ?? "").toLowerCase().split(" ")].filter(Boolean));
  return want.slice(i).every((w) => place.has(w));
}

export type Pick = "one" | "twins" | "several" | "none";

/**
 * Which search hit, if any, is clear enough to open without asking. A group opens on its own only when its name
 * accounts for what was typed: the same name once the spellings are folded, or the one hit whose name holds every
 * typed word (with its city after the name, when a city was typed), or a close spelling that stands well clear of
 * the rest. A hit that matched through its city alone stays in the list for the visitor to pick.
 */
export function clearPick<T extends Named & { matched?: string; sim?: number }>(typed: string, hits: T[]): { hit: T | null; why: Pick } {
  const top = hits[0];
  if (!top) return { hit: null, why: "none" };
  if (top.matched === "ein") return { hit: top, why: "one" };
  const want = normName(typed);
  const same = hits.filter((h) => normName(h.display_name) === want);
  if (same.length === 1) return { hit: same[0], why: "one" };
  if (same.length > 1) return { hit: null, why: "twins" };
  for (const city of [false, true]) {
    const holds = hits.filter((h) => nameHolds(typed, h, city));
    if (holds.length === 1) return { hit: holds[0], why: "one" };
    if (holds.length > 1) {
      const names = new Set(holds.map((h) => normName(h.display_name)));
      return { hit: null, why: names.size < holds.length ? "twins" : "several" };
    }
  }
  const next = Math.max(0, ...hits.slice(1).map((h) => h.sim ?? 0));
  const sim = top.sim ?? 0;
  return sim >= 0.75 && sim - next >= 0.2 ? { hit: top, why: "one" } : { hit: null, why: "several" };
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
