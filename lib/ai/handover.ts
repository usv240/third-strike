// "A note for the next treasurer". The rule gives the date; it cannot write the handover a new volunteer needs.
// The AI writes it, sentence by sentence, from the same numbered fact sheet plus a few handover facts, and every
// sentence faces the same code checks as a point in the second opinion: cited facts that exist, no number the cited
// facts do not hold, no late fine, no request for the older years, no "file now" before the form opens, and tax years
// that match the record. A sentence that fails is shown crossed out with its reason; when fewer than three stand,
// the note is written by code from the sheet's own sentences instead.
import { converseJson, MODELS, type CallUsage } from "./bedrock";
import { checkClaim, checkSummary, scrub } from "./debate";
import { factsBlock } from "./prompts";
import type { Fact } from "../facts";

export const HANDOVER_VERSION = "handover-v2";

export type HandoverLine = { text: string; cites: string[]; struck: string | null };
export type Handover = {
  version: string;
  facts: Fact[];
  lines: HandoverLine[];
  by: "ai" | "code";
  model: string | null;
  usage: CallUsage[];
  cost_usd: number;
  ms: number;
};

type HandoverOrg = { ein: number; name: string; display_name: string; filing_req: number | null; pf_filing_req: number | null };

/** The fact sheet for the note: the second opinion's facts, then the few things a new treasurer needs to start. */
export function handoverFacts(base: Fact[], o: HandoverOrg): Fact[] {
  const f = [...base];
  const add = (text: string) => f.push({ id: `F${f.length + 1}`, text, kind: "record" });
  const ein = String(o.ein).padStart(9, "0");
  add(`The group's EIN is ${ein.slice(0, 2)}-${ein.slice(2)} and its legal name in the IRS file is ${o.name}.`);
  if (o.filing_req === 2) add("The e-Postcard is filed on IRS.gov, signed in with a Login.gov or ID.me account; it is free and asks for the EIN, the tax year dates, a mailing address and a principal officer.");
  else if (o.filing_req === 1 || o.pf_filing_req === 1) add("Form 990 or 990-EZ is filed through an IRS-approved e-file provider, and Form 8868, filed by the due date, gives six more months.");
  add("Third Strike's page for the group has a calendar feed that keeps the next date, so it can be passed on with the group's records.");
  add("The IRS writes to the address on file, which may still be a past treasurer's.");
  return f;
}

const SYSTEM = `You write a short handover note from an outgoing volunteer treasurer of a small US nonprofit to the next one.
Rules you always follow:
- Use only the numbered facts. Every sentence cites the fact IDs (like F3) it rests on.
- Never invent dates, names, amounts, forms, websites or rules. Every number you write must appear in a fact you cite.
- Four to six sentences, each 30 words or fewer, warm and plain, in the order a new treasurer needs them: what the group must file and by when, how to file it, what to keep, and the IRS address.
- Say "tax-exempt status", never "nonprofit status". Never ask for the older missing years: filing the next form on time keeps the status.
- Never claim a late fine or penalty.
- A tax year's form can be filed only from the day after that year ends, as the facts state. Before that day, write "file it from [that day], by [its due date]". Never write "now", "today" or "right away" about that form.
- The tags in brackets and the fact IDs are for you. Never write them in a sentence.`;

const SCHEMA = {
  type: "object",
  properties: {
    sentences: {
      type: "array",
      maxItems: 6,
      items: {
        type: "object",
        properties: { text: { type: "string", description: "One sentence, 30 words or fewer." }, cites: { type: "array", items: { type: "string" } } },
        required: ["text", "cites"],
      },
    },
  },
  required: ["sentences"],
} as const;

/** The checks one sentence of the note faces: a second-opinion point's checks, then the summary's year checks. */
export function checkLine(text: string, cites: string[], facts: Fact[], now: Date = new Date()): string | null {
  return checkClaim({ text, cites }, facts, now) ?? checkSummary(text, facts, now);
}

/** The note written by code, from the sheet's own sentences, for when too few of the AI's sentences stand. */
export function codeHandover(facts: Fact[]): HandoverLine[] {
  const pick = (re: RegExp) => facts.find((f) => re.test(f.text));
  return [
    pick(/^Next due date/),
    pick(/^Tax years with no filing on record/),
    pick(/^The e-Postcard is filed|^Form 990 or 990-EZ is filed/),
    pick(/^The group's EIN is/),
    pick(/calendar feed/),
    pick(/address on file/),
  ]
    .filter((f): f is Fact => !!f)
    .map((f) => ({ text: f.text.split(" The form for tax year")[0], cites: [f.id], struck: null }));
}

export async function writeHandover(facts: Fact[], now: Date = new Date()): Promise<Handover> {
  const t0 = Date.now();
  const r = await converseJson<{ sentences: { text: string; cites: string[] }[] }>({
    role: "handover", model: MODELS.referee, backup: MODELS.debate, system: SYSTEM, schema: SCHEMA, maxTokens: 600,
    user: `Fact sheet:\n${factsBlock(facts)}`,
  });
  const lines: HandoverLine[] = (r.data.sentences ?? []).slice(0, 6).map((s) => {
    const text = scrub(String(s.text ?? ""));
    const cites = (s.cites ?? []).map((x) => String(x).trim().toUpperCase());
    return { text, cites, struck: checkLine(text, cites, facts, now) };
  });
  const standing = lines.filter((l) => !l.struck).length;
  const by = standing >= 3 ? "ai" : "code";
  return {
    version: HANDOVER_VERSION,
    facts,
    // A note the code wrote keeps the AI's crossed-out sentences after it, so the page can show why.
    lines: by === "ai" ? lines : [...codeHandover(facts), ...lines.filter((l) => l.struck)],
    by,
    model: r.usage.model,
    usage: [r.usage],
    cost_usd: r.usage.cost_usd,
    ms: Date.now() - t0,
  };
}
