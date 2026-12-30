// The code checks every AI sentence faces, in one place: a point in the second opinion, the referee's summary and each
// sentence of the handover note. Pure, with no AWS client and no Node built-in, so the same functions run on the server
// and in a visitor's browser ("Try to fool the note" on /change-the-answer). lib/ai/debate.ts and lib/ai/handover.ts
// re-export them, so there is one copy of every check.
import type { Fact } from "../facts";

export type Side = "file_now" | "check_first";

const ID = /^F\d{1,2}$/;

/** Keeps prompt tags and fact IDs out of text a treasurer reads. */
export function scrub(s: string): string {
  return s
    .replace(/\s*\[(?:weak sign|sign|measured rate)\]/gi, "")
    .replace(/\s*\((?:F\d{1,2}(?:,\s*)?)+\)/g, "")
    .replace(/\s*\[(?:F\d{1,2}(?:,\s*)?)+\]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Numbers written in a text, normalised: "1,159" -> "1159", "58%" -> "58". Fact IDs (F3) are skipped. */
export function numbersIn(s: string): string[] {
  // A digit right after a letter or another digit is part of a fact ID or a longer number ("F10"), never its own number.
  return (s.match(/(?<![A-Za-z\d])\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, ""));
}

// IRS form names hold digits but are vocabulary, not facts. They pass when the sheet names the same form.
const FORM = /\b(?:Form\s+)?(990(?:-N|-EZ|-PF)?|1023(?:-EZ)?|8868)\b/gi;
function withoutForms(text: string, sheet: string): string {
  return text.replace(FORM, (m, f: string) => (sheet.toUpperCase().includes(f.toUpperCase()) ? " " : m));
}

// The e-Postcard carries no late fine: three missed years in a row is what costs the status.
const PENALTY = /\b(penalt\w*|fines?|late fees?|fees? for filing late)\b/i;
const DENIED = /\b(no|not|never|without|free of|isn't|aren't)\b[^.]{0,40}\b(penalt|fine|fee)/i;
const claimsFine = (t: string) => PENALTY.test(t) && !DENIED.test(t);

// Advice the site does not give. Filing the next form on time keeps the status; the older missing years do not
// have to be filed for that. And the third missed year costs tax-exempt status, which is a different thing from
// being a nonprofit. A point or summary that says otherwise falls back to code.
const OLD_YEARS = /\b(?:oldest|back[- ]years?|all (?:the |of the |its )?missing|missing returns?|(?:file|filing|submit|send)\s+(?:the\s+|both\s+|those\s+|these\s+|each\s+|every\s+|all\s+)?(?:two\s+)?(?:missing|missed|overdue|past|earlier|older|unfiled)\b|(?:file|filing|submit|send)\s+(?:both|the two|those two)\s+(?:years?|returns?|forms?|filings?|e-?postcards?)\b|catch(?:ing)? up on)/i;
// The older years named as a thing to act on, with or without a filing verb: "bring the older missing years to a
// tax adviser", "deal with the earlier missing years". Plain counts ("Two years show no filing") still pass.
const OLD_YEARS_ANY = /\b(?:older|earlier|previous|prior|past|other|remaining)\s+(?:two\s+)?(?:missing|missed|unfiled|overdue)\s+(?:years?|returns?|forms?|filings?|e-?postcards?)\b|\b(?:missing|missed|unfiled|overdue)\s+(?:years?|returns?|forms?|filings?)\b[^.]{0,60}\b(?:adviser|advisor|accountant|CPA|lawyer|attorney|preparer|resolve|sort out|deal with|take care of|fix)\b|\b(?:adviser|advisor|accountant|CPA|lawyer|attorney|preparer)\b[^.]{0,60}\b(?:missing|missed|unfiled|overdue)\s+(?:years?|returns?|forms?|filings?)\b/i;
const WRONG_STATUS = /\bnonprofit status\b/i;
/** The advice check on a point or summary. Returns the reason it fails, or null when it stands. */
// A sentence that says the older years are not needed, or can wait, is the site's own advice: "Older missing years do
// not need to be filed to keep the status", "The IRS does not require the older years first", "deal with them later",
// "keeps the status while the older missing years are sorted out". A bare "later" is not a denial: "file the older
// years too, so a later IRS file shows a clean record" still asks for them.
const DENIES_NEED = /\b(?:do(?:es)?\s+not|don't|doesn't|need\s+not|never|no)\s+(?:\w+\s+){0,2}?(?:need|needs|needed|have to|has to|required?|requires?|necessary)\b|\bnot\s+(?:required|necessary|needed)\b|\bno need\b|\bneed(?:s)?\s+not\b|\bneed no\b|\bno action\b|\bcan wait\b|\bwhile\b[^.]{0,40}\b(?:sorted out|handled|dealt with|resolved)\b|\b(?:can|could|may)\s+(?:\w+\s+){0,4}?(?:later|afterwards?|after (?:that|this|the next|filing the next))\b|\b(?:deal(?:t)? with|handled?|sort(?:ed)? out)\s+(?:\w+\s+){0,2}?(?:later|afterwards?)\b/i;
const asksForOldYears = (text: string) =>
  text.split(/(?<=[.!?;])\s+/).some((s) => (OLD_YEARS.test(s) || OLD_YEARS_ANY.test(s)) && !DENIES_NEED.test(s));
export function checkAdvice(text: string): string | null {
  if (asksForOldYears(text)) return "Asks for the older missing years, and filing the next form on time is what keeps the status";
  if (WRONG_STATUS.test(text)) return "Names nonprofit status, and the third missed year costs tax-exempt status";
  return null;
}

// A yearly form opens once its tax year has ended. The e-Postcard is due on the 15th day of the fifth month after
// the year ends, so the sheet's next due date says when that year ends. Until then, "file the 2026 form now" asks
// for something the IRS does not accept yet.
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const NOW_WORD = /\b(?:now|today|right away|immediately|at once)\b/i;
/** The timing check on a point or summary. Returns the reason it fails, or null when it stands. */
export function checkTiming(text: string, facts: Fact[], now: Date = new Date()): string | null {
  const next = facts.map((f) => f.text.match(/^Next due date, for tax year (20\d{2}): (\w+) (\d{1,2}), (20\d{2})/)).find(Boolean);
  if (!next) return null;
  const dueMonth = MONTHS.indexOf(next[2]) + 1;
  if (dueMonth < 1) return null;
  let endMonth = dueMonth - 5;
  let endYear = Number(next[4]);
  if (endMonth <= 0) {
    endMonth += 12;
    endYear -= 1;
  }
  const opens = Date.UTC(endYear, endMonth, 1);
  if (now.getTime() >= opens) return null;
  const year = next[1];
  const asksNow = text
    .split(/(?<=[.!?;])\s+/)
    .some((s) => new RegExp(`\\b${year}\\b`).test(s) && NOW_WORD.test(s) && /\bfil(?:e|es|ed|ing)\b/i.test(s));
  if (!asksNow) return null;
  const ends = new Date(Date.UTC(endYear, endMonth, 0));
  return `Asks to file the tax year ${year} form now, and that form opens once its year ends on ${MONTHS[ends.getUTCMonth()]} ${ends.getUTCDate()}, ${ends.getUTCFullYear()}`;
}

/** Code checks on one claim. Returns the reason it is crossed out, or null when it stands. */
export function checkClaim(c: { text: string; cites: string[]; side?: Side }, facts: Fact[], now: Date = new Date()): string | null {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const cites = c.cites.map((x) => x.trim().toUpperCase());
  if (cites.length === 0) return "Needs a cited record";
  if (cites.some((x) => !ID.test(x) || !byId.has(x))) return "Cites a fact that is not on the sheet";
  if (words(c.text) > 40) return "Longer than the 30-word limit";
  const cited = new Set(cites.flatMap((x) => numbersIn(byId.get(x)!.text)));
  const sheet = facts.map((f) => f.text).join(" ");
  const stray = numbersIn(withoutForms(c.text, sheet)).filter((n) => !cited.has(n));
  if (stray.length) return `Uses a number the cited record does not hold (${stray[0]})`;
  if (/990-N/.test(sheet) && !/990-EZ each year/.test(sheet) && claimsFine(c.text))
    return "The e-Postcard has no late fine; three missed years is what cancels the status";
  const advice = checkAdvice(c.text);
  if (advice) return advice;
  const timing = checkTiming(c.text, facts, now);
  if (timing) return timing;
  const signs = facts.filter((f) => f.kind === "possible-mistake").map((f) => f.id);
  if (c.side === "check_first" && signs.length && !cites.some((x) => signs.includes(x)))
    return "Argues the other side: cites no sign that the record is out of date";
  return null;
}

// A year written as a filing year ("the 2025 filing", "tax year 2025") has to be a tax year the sheet names.
const YEARS = String.raw`(20\d{2})(?:\s*(?:,|and|or|&)\s*(20\d{2}))?(?:\s*(?:,|and|or|&)\s*(20\d{2}))?`;
const THING = String.raw`(?:tax years?|filings?|forms?|returns?|e-?postcards?|ones?)`;
const YEAR_AS_FILING = new RegExp(String.raw`\b(?:tax years?\s+${YEARS}|${YEARS}\s+${THING})\b`, "gi");
// A year the text calls missing: "the 2024 and 2025 forms are missing", "missing tax years 2024 and 2025",
// "no e-Postcard for 2024 or 2025". These have to be the tax years the sheet lists as missing.
const GONE = String.raw`(?:missing|missed|overdue|unfiled|not on file|not filed|not on record)`;
const CALLED_MISSING = [
  new RegExp(String.raw`\b${YEARS}\s+${THING}\s+(?:(?:are|is|were|was|remain|remains|still|also|both)\s+){0,3}${GONE}`, "gi"),
  new RegExp(String.raw`\b${THING}\s+(?:for\s+)?(?:tax years?\s+)?${YEARS}\s+(?:(?:are|is|were|was|remain|remains|still|also|both)\s+){0,3}${GONE}`, "gi"),
  new RegExp(String.raw`\b${GONE}\s+(?:the\s+|its\s+)?(?:${THING}\s+)?(?:for\s+)?(?:tax years?\s+)?${YEARS}\b`, "gi"),
  new RegExp(String.raw`\bno\s+(?:yearly\s+)?${THING}\s+(?:on (?:file|record)\s+)?(?:for|in)\s+(?:tax years?\s+)?${YEARS}\b`, "gi"),
];

/** The same code checks a claim gets, run on the referee's summary. Returns the check it failed, or null when it stands. */
export function checkSummary(text: string, facts: Fact[], now: Date = new Date()): string | null {
  if (!text.trim()) return "The referee sent no summary";
  if (words(text) > 80) return "Longer than the 60-word limit";
  const sheet = facts.map((f) => f.text).join(" ");
  const known = new Set(numbersIn(sheet));
  const stray = numbersIn(withoutForms(text, sheet)).filter((n) => !known.has(n));
  if (stray.length) return `Uses a number the fact sheet does not hold (${stray[0]})`;
  if (/990-N/.test(sheet) && !/990-EZ each year/.test(sheet) && claimsFine(text)) return "Claims a late fine, and the e-Postcard has none";
  const advice = checkAdvice(text);
  if (advice) return advice;
  const timing = checkTiming(text, facts, now);
  if (timing) return timing;
  const years = (s: string) => new Set([...s.matchAll(/tax year (20\d{2})/gi)].map((m) => m[1]));
  const taxYears = years(sheet);
  // The latest form on record is named by the month its period ends; that is a tax year too.
  const filed = sheet.match(/period ending (\w+) (20\d{2})/);
  if (filed) taxYears.add(String(Number(filed[2]) - (filed[1] === "December" ? 0 : 1)));
  const missing = years(facts.find((f) => /^Tax years with no filing on record/.test(f.text))?.text ?? "");
  const named = (m: RegExpMatchArray) => m.slice(1).filter(Boolean);
  if (taxYears.size) {
    for (const m of text.matchAll(YEAR_AS_FILING)) {
      const bad = named(m).find((y) => !taxYears.has(y));
      if (bad) return `Names ${bad} as a filing year, and the record's tax years are ${[...taxYears].join(", ")}`;
    }
  }
  if (missing.size) {
    for (const re of CALLED_MISSING) {
      for (const m of text.matchAll(re)) {
        const bad = named(m).find((y) => !missing.has(y));
        if (bad) return `Names ${bad} as a missing year, and the record's missing tax years are ${[...missing].join(", ")}`;
      }
    }
  }
  return null;
}

/** The checks one sentence of the handover note faces: a second-opinion point's checks, then the summary's year checks. */
export function checkLine(text: string, cites: string[], facts: Fact[], now: Date = new Date()): string | null {
  return checkClaim({ text, cites }, facts, now) ?? checkSummary(text, facts, now);
}
