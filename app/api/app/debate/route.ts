import { NextResponse } from "next/server";
import { factsHash, runDebate } from "@/lib/ai/debate";
import { countUse, getStoredDebate, saveDebate } from "@/lib/debate-store";
import { factSheet } from "@/lib/facts";
import { getOrg } from "@/lib/org";
import { visitorHash as visitor } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// "Could this be wrong?" for one group. A stored run for the same decision facts is returned
// at no cost; a new run costs about a tenth of a cent and is limited per visitor and per day.
// A group past its last day gets the check-then-reapply steps, not a filing verdict, so it has no second opinion.
const DEBATABLE = new Set(["one", "two", "two_recent"]);
const PER_VISITOR_PER_DAY = 8;
const SITE_PER_DAY = 400;

export const maxDuration = 60;

async function handlePOST(req: Request) {
  let body: { ein?: unknown; again?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a group's EIN." }, { status: 400 });
  }
  const ein = Number(body.ein);
  if (!Number.isInteger(ein) || ein < 1 || ein > 999_999_999) return NextResponse.json({ error: "Send a group's EIN." }, { status: 400 });

  try {
    const org = await getOrg(ein);
    if (!org) return NextResponse.json({ error: "We could not find that group in the IRS files." }, { status: 404 });
    if (!DEBATABLE.has(org.status)) {
      return NextResponse.json({ error: "The second opinion is for groups with missing years. This group's record needs no second look." }, { status: 422 });
    }
    const facts = factSheet(org);
    const sha = factsHash(org, facts);
    const stored = await getStoredDebate(ein, sha);
    if (stored && body.again !== true) return NextResponse.json({ debate: stored, stored: true });

    const use = await countUse(visitor(req), "debate");
    if (use.mine > PER_VISITOR_PER_DAY || use.site > SITE_PER_DAY) {
      if (stored) return NextResponse.json({ debate: stored, stored: true, note: "New runs are resting for today, so here is the last one." });
      const earlier = await getStoredDebate(ein, sha, { anyPrompt: true }).catch(() => null);
      if (earlier) return NextResponse.json({ debate: earlier, stored: true, note: "New runs are resting for today, so here is the most recent stored one." });
      return NextResponse.json({ error: "New second opinions are resting for today. Please come back tomorrow." }, { status: 429 });
    }
    const d = await runDebate(facts, org.status);
    const created_at = await saveDebate(ein, sha, d);
    return NextResponse.json({ debate: { ...d, created_at, precomputed: false }, stored: false });
  } catch (e) {
    console.error("debate failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "The second opinion is resting for a moment. The rule check above still stands." }, { status: 503 });
  }
}

export const POST = observed("/api/app/debate", handlePOST);
