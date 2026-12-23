import { NextResponse } from "next/server";
import { handoverFacts, writeHandover } from "@/lib/ai/handover";
import { countUse } from "@/lib/debate-store";
import { factSheet } from "@/lib/facts";
import { getHandover, handoverHash, saveHandover } from "@/lib/handover-store";
import { getOrg } from "@/lib/org";
import { remindable } from "@/lib/remind-plan";
import { visitorHash } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// "A note for the next treasurer". A stored note for the same fact sheet comes back at no cost; a new one is one
// Amazon Bedrock call, about a tenth of a cent, limited per visitor and per day.
const PER_VISITOR_PER_DAY = 10;
const SITE_PER_DAY = 400;

export const maxDuration = 30;

async function handlePOST(req: Request) {
  let body: { ein?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a group's EIN." }, { status: 400 });
  }
  const ein = Number(body.ein);
  if (!Number.isInteger(ein) || ein < 1 || ein > 999_999_999) return NextResponse.json({ error: "Send a group's EIN." }, { status: 400 });
  try {
    const org = await getOrg(ein);
    if (!org) return NextResponse.json({ error: "That EIN is not in the IRS files loaded so far." }, { status: 404 });
    if (!remindable(org)) return NextResponse.json({ error: "The handover note is for groups with a form to file by a date. The steps on this page say what comes next." }, { status: 422 });
    const facts = handoverFacts(factSheet(org), org);
    const sha = handoverHash(facts);
    const stored = await getHandover(ein, sha);
    if (stored) return NextResponse.json({ note: stored, stored: true }, { headers: { "cache-control": "no-store" } });
    const use = await countUse(visitorHash(req), "handover");
    if (use.mine > PER_VISITOR_PER_DAY || use.site > SITE_PER_DAY) {
      return NextResponse.json({ error: "New notes are resting for today. The steps and the e-Postcard answers on this page hold the same facts." }, { status: 429 });
    }
    const note = await writeHandover(facts);
    await saveHandover(ein, sha, note);
    console.log(JSON.stringify({ ev: "handover", ein, by: note.by, struck: note.lines.filter((l) => l.struck).length, cost_usd: note.cost_usd, ms: note.ms }));
    return NextResponse.json({ note, stored: false }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("handover", (e as Error).name, (e as Error).message);
    return NextResponse.json({ error: "The note writer is resting for a moment. Please try again in a minute." }, { status: 503 });
  }
}

export const POST = observed("/api/app/handover", handlePOST);
