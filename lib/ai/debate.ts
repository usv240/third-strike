// "Could this be wrong?": two AI sides argue from the numbered fact sheet, code checks every
// claim, a referee decides, and a code guard has the last word. The status itself always comes
// from the rule engine; this only helps a volunteer decide what to do first.
import { createHash } from "node:crypto";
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
  referee: { raw_verdict: Verdict; cites: string[]; check_first: string; summary: string };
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
    .replace(/\s{2,}/g, " ")
    .trim();
}
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Numbers written in a text, normalised: "1,159" -> "1159", "58%" -> "58". Fact IDs (F3) are skipped. */
export function numbersIn(s: string): string[] {
  return (s.match(/(?<![A-Za-z])\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "").replace(/\.0+$/, ""));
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

/** Code checks on one claim. Returns the reason it is crossed out, or null when it stands. */
export function checkClaim(c: { text: string; cites: string[]; side?: Side }, facts: Fact[]): string | null {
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
  const signs = facts.filter((f) => f.kind === "possible-mistake").map((f) => f.id);
  if (c.side === "check_first" && signs.length && !cites.some((x) => signs.includes(x)))
    return "Argues the other side: cites no sign that the record is out of date";
  return null;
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

export async function runDebate(facts: Fact[], status: string): Promise<DebateResult> {
  const t0 = Date.now();
  const sheet = `Fact sheet:\n${factsBlock(facts)}`;
  const signIds = facts.filter((f) => f.kind === "possible-mistake").map((f) => f.id);
  const side = (role: Side, system: string) =>
    converseJson<{ claims: { text: string; cites: string[] }[] }>({
      role, model: MODELS.debate, system, schema: CLAIMS_SCHEMA,
      user: role === "check_first" ? `${sheet}\n\nSigns that the record may be out of date: ${signIds.join(", ")}. Cite at least one in every claim.` : sheet,
    });
  const hasSign = facts.some((f) => f.kind === "possible-mistake") || status === "two_recent";
  const [a, b] = await Promise.all([side("file_now", FILE_NOW_SYSTEM), hasSign ? side("check_first", CHECK_FIRST_SYSTEM) : null]);

  const claims: Claim[] = [
    ...(a.data.claims ?? []).slice(0, 3).map((c) => ({ side: "file_now" as const, text: String(c.text ?? ""), cites: (c.cites ?? []).map(String) })),
    ...(b?.data.claims ?? []).slice(0, 3).map((c) => ({ side: "check_first" as const, text: String(c.text ?? ""), cites: (c.cites ?? []).map(String) })),
  ].map((c) => {
    const cites = c.cites.map((x) => x.trim().toUpperCase());
    return { ...c, cites, struck: checkClaim({ ...c, cites }, facts) };
  });
  if (!b) claims.push(noSignClaim(facts));

  const standing = claims.filter((c) => !c.struck);
  const struckN = claims.length - standing.length;
  const list = (s: Side) =>
    standing.filter((c) => c.side === s).map((c) => `- ${c.text} [${c.cites.join(", ")}]`).join("\n") || "- (no claim passed the check)";
  const r = await converseJson<{ verdict: Verdict; cites: string[]; check_first: string; summary: string }>({
    role: "referee",
    model: MODELS.referee,
    system: REFEREE_SYSTEM,
    user: `${sheet}\n\nClaims for "File now":\n${list("file_now")}\n\nClaims for "Could be a mistake":\n${list("check_first")}\n\n${struckN} other claim(s) were crossed out by the citation check and are not shown.`,
    schema: REFEREE_SCHEMA,
    maxTokens: 500,
  });
  const raw: Verdict = r.data.verdict === "check_first" ? "check_first" : "file_now";
  const refCites = (r.data.cites ?? []).map((x) => String(x).trim().toUpperCase()).filter((x) => facts.some((f) => f.id === x));

  // The measured rule decides; the referee explains. In the debate test the rule picked "check first" better than the
  // referee did, so when they differ the page shows the referee's view and why the rule stands.
  const rule = ruleVerdict(facts);
  const verdict: Verdict = rule.verdict;
  let guard: string | null = null;
  if (raw !== verdict) {
    guard = verdict === "file_now"
      ? "The referee asked to check first, but the record shows no strong sign of a delay. In our tests the measured rule chose better than the AI, so filing now stays the safe step."
      : "The referee said to file now, but the record shows a measured sign that a filing may not show yet. In our tests the measured rule chose better than the AI, so one quick check comes first.";
  }
  const fallback = "Look up the group's latest filing on the IRS Tax Exempt Organization Search, then file.";
  const check = verdict === "check_first" ? scrub(String((raw === "check_first" && r.data.check_first) || fallback)) : "";
  const usage = [a.usage, ...(b ? [b.usage] : []), r.usage];
  return {
    prompt_version: PROMPT_VERSION,
    facts,
    claims,
    referee: { raw_verdict: raw, cites: refCites, check_first: scrub(String(r.data.check_first ?? "")), summary: scrub(String(r.data.summary ?? "")) },
    verdict,
    guard_reason: guard,
    check_first: check,
    models: { debate: MODELS.debate, referee: MODELS.referee },
    usage,
    cost_usd: usage.reduce((s, u) => s + u.cost_usd, 0),
    ms: Date.now() - t0,
  };
}
