// "Could this be wrong?": two AI sides argue from the numbered fact sheet, code checks every
// claim and the referee's summary, and the measured rule has the last word. The status itself always comes
// from the rule engine; this only helps a volunteer decide what to do first.
import { createHash } from "node:crypto";
import { CHECK_STEP } from "../explain";
import { ruleVerdict, type Fact } from "../facts";
import { converseJson, MODELS, type CallUsage } from "./bedrock";
import { checkClaim, checkSummary, scrub, type Side } from "./checks";
import {
  CHECK_FIRST_SYSTEM, CLAIMS_SCHEMA, FILE_NOW_SYSTEM, PROMPT_VERSION, REFEREE_SCHEMA, REFEREE_SYSTEM, factsBlock,
} from "./prompts";

// The code checks live in ./checks, with no AWS client, so the browser can run them too. Re-exported here unchanged.
export type { Side };
export { checkAdvice, checkClaim, checkSummary, checkTiming, numbersIn, scrub } from "./checks";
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
