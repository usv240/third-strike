// A test set for name matching that nobody had to label: the "doing business as" names on the IRS e-Postcard file.
// Each small group that files Form 990-N may give up to three other names it goes by. The EIN on the same line is the
// right answer, so "type the other name, expect this EIN" is a labelled pair that comes straight from an IRS file.
// Pure, so it is tested without a file or a database. scripts/other-names-eval.ts reads the file and runs the pairs.

import { confidenceFor, normName, type Candidate, type Confidence } from "./match-confidence";

/** The same test lib/district.ts and the national build use for a school parent group or booster. */
export const SCHOOL_LIKE = /\bPTA\b|\bPTO\b|\bPTSA\b|parent.teacher|booster|band parents|athletic (association|club)|school foundation|education foundation|project graduation|grad night/i;

export type OtherNamePair = { ein: number; legal: string; other: string; city: string; state: string };

type Latest = { year: string; legal: string; others: string[]; city: string; state: string };

/**
 * Reads e-Postcard lines (pipe separated: 0 EIN, 1 tax year, 2 legal name, 18 mailing city, 20 mailing state, 11 and 13
 * the street address city and state, 23 to 25 other names) and keeps, for each EIN, the other names on its latest
 * tax year. A pair is kept when the group is school-like by either name and the other name is a different name once
 * spellings are folded. A group that gives the same other name twice counts once.
 */
export function otherNamePairs(lines: Iterable<string>): OtherNamePair[] {
  const latest = new Map<string, Latest>();
  for (const line of lines) {
    const p = line.replace(/\r$/, "").split("|");
    if (p.length < 24 || !/^\d{9}$/.test(p[0])) continue;
    const cur = latest.get(p[0]);
    if (cur && cur.year >= p[1]) continue;
    latest.set(p[0], {
      year: p[1],
      legal: p[2].trim(),
      others: [p[23], p[24], p[25]].map((s) => (s ?? "").trim()).filter(Boolean),
      city: (p[18] || p[11] || "").trim(),
      state: (p[20] || p[13] || "").trim().slice(0, 2).toUpperCase(),
    });
  }
  const out: OtherNamePair[] = [];
  for (const [ein, r] of latest) {
    const legal = normName(r.legal);
    const seen = new Set<string>([legal]);
    for (const other of r.others) {
      const n = normName(other);
      if (n.length < 4 || seen.has(n)) continue;
      seen.add(n);
      if (!SCHOOL_LIKE.test(r.legal) && !SCHOOL_LIKE.test(other)) continue;
      out.push({ ein: Number(ein), legal: r.legal, other, city: r.city, state: r.state });
    }
  }
  return out;
}

/** A fixed, repeatable sample: every k-th pair, so two runs with the same file test the same names. */
export function everyKth<T>(rows: T[], want: number): T[] {
  if (want <= 0 || want >= rows.length) return rows;
  const step = rows.length / want;
  return Array.from({ length: want }, (_, i) => rows[Math.floor(i * step)]);
}

/**
 * The same name with one slip of the fingers: the two middle letters of its longest word change places
 * ("Lincoln" becomes "Licnoln"). Empty when no word is long enough to carry a slip.
 */
export function withTypo(name: string): string {
  const words = name.trim().split(/\s+/);
  let at = -1;
  words.forEach((w, k) => { if (/^[A-Za-z]{5,}$/.test(w) && (at < 0 || w.length > words[at].length)) at = k; });
  if (at < 0) return "";
  const w = words[at];
  const m = Math.floor(w.length / 2);
  if (w[m - 1].toLowerCase() === w[m].toLowerCase()) return "";
  words[at] = w.slice(0, m - 1) + w[m] + w[m - 1] + w.slice(m + 1);
  return words.join(" ");
}

export type Ranked = Candidate & { ein: number };
export type Answer = { truth: number; typed: string; city?: string | null; hits: Ranked[] };

export type Score = {
  pairs: number;
  /** The first candidate is the right group. */
  firstRight: number;
  /** The right group is among the candidates shown (up to four). */
  shownRight: number;
  /** The rules called it a match on their own ("high" or "medium"). */
  answered: number;
  /** Called a match, and it was the wrong group. */
  answeredWrong: number;
  /** Called "high", and it was the wrong group. */
  highWrong: number;
  high: number;
  byConfidence: Record<Confidence, number>;
};

/** Scores a run with the same rule the site uses to decide how sure a match is (confidenceFor). */
export function scoreRun(answers: Answer[]): Score {
  const s: Score = { pairs: answers.length, firstRight: 0, shownRight: 0, answered: 0, answeredWrong: 0, highWrong: 0, high: 0, byConfidence: { exact: 0, high: 0, medium: 0, low: 0, none: 0 } };
  for (const a of answers) {
    const best = a.hits[0];
    const conf: Confidence = best ? confidenceFor(best, a.hits[1], { name: a.typed, city: a.city }) : "none";
    s.byConfidence[conf]++;
    const right = best?.ein === a.truth;
    if (right) s.firstRight++;
    if (a.hits.slice(0, 4).some((h) => h.ein === a.truth)) s.shownRight++;
    if (conf === "high" || conf === "medium") {
      s.answered++;
      if (!right) s.answeredWrong++;
    }
    if (conf === "high") {
      s.high++;
      if (!right) s.highWrong++;
    }
  }
  return s;
}

export const share = (n: number, of: number) => (of ? Math.round((1000 * n) / of) / 10 : 0);
