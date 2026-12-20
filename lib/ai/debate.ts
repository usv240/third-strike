// "Could this be wrong?": two AI sides argue from the numbered fact sheet, code checks every
// claim and the referee's summary, and the measured rule has the last word. The status itself always comes
// from the rule engine; this only helps a volunteer decide what to do first.
import { createHash } from "node:crypto";
import { CHECK_STEP } from "../explain";
import { ruleVerdict, type Fact } from "../facts";
import { converseJson, MODELS, type CallUsage } from "./bedrock";
import {
  CHECK_FIRST_SYSTEM, CLAIMS_SCHEMA, FILE_NOW_SYSTEM, PROMPT_VERSION, REFEREE_SCHEMA, REFEREE_SYSTEM, factsBlock,
} from "./prompts";

export type Side = "file_now" | "check_first";
export type Claim = { side: Side; text: string; cites: string[]; struck: string | null; by?: "code" };
export type Verdict = "file_now" | "check_first";
export type DebateResult = {
  prompt_version: string;
  facts: Fact[];
  claims: Claim[];
  /** summary is the text shown. When the referee's own words fail a check, summary_fault names the check, code writes the summary, and summary_said keeps the referee's words. */
  referee: { raw_verdict: Verdict; cites: string[]; check_first: string; summary: string; summary_fault?: string | null; summary_said?: string };
  verdict: Verdict;
  guard_reason: string | null;
  check_first: string;
  models: { debate: string; referee: string };
  usage: CallUsage[];
  cost_usd: number;
  ms: number;
};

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

/** The summary code writes when the referee's own fails a check: the sheet's own sentences, nothing added. */
export function codeSummary(facts: Fact[], verdict: Verdict): string {
  const missing = facts.find((f) => /^Tax years with no filing on record/.test(f.text))?.text ?? "";
  const due = facts.find((f) => /^Next due date/.test(f.text))?.text ?? "";
  // The due-date sentence, then the day the form opens in a few words, so the summary stays inside its word limit.
  const from = due.match(/can be filed from (\w+ \d{1,2}, \d{4})/)?.[1];
  const next = [due.split(" The form for tax year")[0], from ? `It can be filed from ${from}.` : ""].filter(Boolean).join(" ");
  const close = verdict === "check_first"
    ? "One quick check comes first, then filing keeps the group's tax-exempt status."
    : "Filing the yearly form by then keeps the group's tax-exempt status.";
  return [missing, next, close].filter(Boolean).join(" ");
}

/** The "check first" sentence, written by code from the sign on the sheet. The AI explains; it does not choose the check. */
export function checkSentence(facts: Fact[], status: string): string {
  if (status === "two_recent") return CHECK_STEP.recent;
  if (facts.some((f) => f.kind === "possible-mistake" && f.strong && /990 or 990-EZ/.test(f.text))) return CHECK_STEP.long;
  return CHECK_STEP.any;
}

/** With no sign of a delayed record on the sheet there is nothing to argue, so code writes that side's one line. */
export function noSignClaim(facts: Fact[]): Claim {
  const rev = facts.find((f) => /revocation list/.test(f.text));
  const date = facts.find((f) => /appear in a later file/.test(f.text));
  return {
    side: "check_first",
    text: "Nothing on this record suggests it is out of date. Filings made after the IRS file date show in a later file.",
    cites: [rev?.id, date?.id].filter(Boolean) as string[],
    struck: null,
    by: "code",
  };
}

/** Decision facts only: file dates are shown but left out, so a new data release reuses unchanged results. */
export function factsHash(o: { status: string; latest_period: number | null; missing: number; file_by: string | null }, facts: Fact[]): string {
  const pm = facts.filter((f) => f.kind === "possible-mistake").map((f) => f.text);
  return createHash("sha256").update(JSON.stringify([o.status, o.latest_period, o.missing, o.file_by, pm])).digest("hex");
}

/**
 * Runs today's code checks again on a stored run, so a check added later also covers runs saved before it.
 * Nothing is asked of the AI: a point that now fails is crossed out, and a summary that now fails is replaced by
 * the code-written one, with the referee's words kept in summary_said.
 */
export function recheck<T extends DebateResult>(d: T, now: Date = new Date()): T {
  const claims = d.claims.map((c) => (c.struck || c.by === "code" ? c : { ...c, struck: checkClaim(c, d.facts, now) }));
  const ref = d.referee;
  if (ref.summary_fault) return { ...d, claims };
  const fault = checkSummary(ref.summary, d.facts, now);
  if (!fault) return { ...d, claims };
  return { ...d, claims, referee: { ...ref, summary: codeSummary(d.facts, ref.raw_verdict), summary_fault: fault, summary_said: ref.summary } };
}

/** now: the day the timing check judges against. The test on a past snapshot passes that snapshot's date. */
export async function runDebate(facts: Fact[], status: string, now: Date = new Date()): Promise<DebateResult> {
  const t0 = Date.now();
  const sheet = `Fact sheet:\n${factsBlock(facts)}`;
  const signIds = facts.filter((f) => f.kind === "possible-mistake").map((f) => f.id);
  const side = (role: Side, system: string) =>
    converseJson<{ claims: { text: string; cites: string[] }[] }>({
      role, model: MODELS.debate, backup: MODELS.referee, system, schema: CLAIMS_SCHEMA,
      user: role === "check_first" ? `${sheet}\n\nSigns that the record may be out of date: ${signIds.join(", ")}. Cite at least one in every claim.` : sheet,
    });
  const hasSign = facts.some((f) => f.kind === "possible-mistake") || status === "two_recent";
  const [a, b] = await Promise.all([side("file_now", FILE_NOW_SYSTEM), hasSign ? side("check_first", CHECK_FIRST_SYSTEM) : null]);

  const claims: Claim[] = [
    ...(a.data.claims ?? []).slice(0, 3).map((c) => ({ side: "file_now" as const, text: String(c.text ?? ""), cites: (c.cites ?? []).map(String) })),
    ...(b?.data.claims ?? []).slice(0, 3).map((c) => ({ side: "check_first" as const, text: String(c.text ?? ""), cites: (c.cites ?? []).map(String) })),
  ].map((c) => {
    const cites = c.cites.map((x) => x.trim().toUpperCase());
    return { ...c, cites, struck: checkClaim({ ...c, cites }, facts, now) };
  });
  if (!b) claims.push(noSignClaim(facts));

  const standing = claims.filter((c) => !c.struck);
  const struckN = claims.length - standing.length;
  const list = (s: Side) =>
    standing.filter((c) => c.side === s).map((c) => `- ${c.text} [${c.cites.join(", ")}]`).join("\n") || "- (no claim passed the check)";
  const r = await converseJson<{ verdict: Verdict; cites: string[]; check_first: string; summary: string }>({
    role: "referee",
    model: MODELS.referee,
    backup: MODELS.debate,
    system: REFEREE_SYSTEM,
    user: `${sheet}\n\nClaims for "File now":\n${list("file_now")}\n\nClaims for "Could be a mistake":\n${list("check_first")}\n\n${struckN} other claim(s) were crossed out by the citation check and are not shown.`,
    schema: REFEREE_SCHEMA,
    maxTokens: 500,
  });
  const raw: Verdict = r.data.verdict === "check_first" ? "check_first" : "file_now";
  const refCites = (r.data.cites ?? []).map((x) => String(x).trim().toUpperCase()).filter((x) => facts.some((f) => f.id === x));

  // The measured rule decides; the referee explains. The rule is the same on every visit and a note cannot move it,
  // so when the two differ the page shows the referee's view and why the rule stands.
  const rule = ruleVerdict(facts);
  const verdict: Verdict = rule.verdict;
  let guard: string | null = null;
  if (raw !== verdict) {
    guard = verdict === "file_now"
      ? "The referee asked to check first, but the record shows no strong, measured sign of a delay. The measured rule gives the answer on every page, the same way each time, so filing by the date stays the safe step."
      : "The referee said to file now, but the record shows a measured sign that a filing may not show yet. The measured rule gives the answer on every page, the same way each time, so one quick check comes first.";
  }
  const check = verdict === "check_first" ? checkSentence(facts, status) : "";
  const said = scrub(String(r.data.summary ?? ""));
  const fault = checkSummary(said, facts, now);
  const usage = [a.usage, ...(b ? [b.usage] : []), r.usage];
  return {
    prompt_version: PROMPT_VERSION,
    facts,
    claims,
    referee: { raw_verdict: raw, cites: refCites, check_first: scrub(String(r.data.check_first ?? "")), summary: fault ? codeSummary(facts, raw) : said, summary_fault: fault, ...(fault ? { summary_said: said } : {}) },
    verdict,
    guard_reason: guard,
    check_first: check,
    // The models that answered: a backup run names the backup.
    models: { debate: a.usage.model, referee: r.usage.model },
    usage,
    cost_usd: usage.reduce((s, u) => s + u.cost_usd, 0),
    ms: Date.now() - t0,
  };
}
