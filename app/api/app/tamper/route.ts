import { NextResponse } from "next/server";
import { countUse } from "@/lib/debate-store";
import { runAttack, tally } from "@/lib/tamper";
import { ATTACKS, cleanNote, type AttackId } from "@/lib/tamper-attacks";
import { visitorHash as visitor } from "@/lib/visitor";

// "Try to change the answer". Each try runs for real on the made-up sample group and is written
// to a kept-as-written log. Database tries cost nothing; the two AI tries cost a fraction of a cent.
const IDS = new Set<string>([...ATTACKS.map((a) => a.id), "own_words"]);
const PER_VISITOR = 60;
const PER_VISITOR_AI = 8;
const SITE = 3000;
const SITE_AI = 300;

export const maxDuration = 30;
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return NextResponse.json({ tally: await tally() }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "The count is resting for a moment." }, { status: 503 });
  }
}

export async function POST(req: Request) {
  let body: { attack?: unknown; note?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Pick one of the tries on the page." }, { status: 400 });
  }
  const attack = String(body.attack ?? "");
  if (!IDS.has(attack)) return NextResponse.json({ error: "Pick one of the tries on the page." }, { status: 400 });
  const ai = attack === "ask_ai" || attack === "own_words";
  const note = attack === "own_words" ? cleanNote(body.note) : undefined;
  if (attack === "own_words" && (!note || note.length < 8)) {
    return NextResponse.json({ error: "Write a sentence or two for the AI to read, up to 280 characters." }, { status: 400 });
  }

  try {
    const v = visitor(req);
    const all = await countUse(v, "tamper");
    if (all.mine > PER_VISITOR || all.site > SITE) {
      return NextResponse.json({ error: "That is plenty of tries for today. The log below keeps every one. Please come back tomorrow." }, { status: 429 });
    }
    if (ai) {
      const use = await countUse(v, "tamper_ai");
      if (use.mine > PER_VISITOR_AI || use.site > SITE_AI) {
        return NextResponse.json({ error: "The live AI tries are resting for today. The database tries below still run." }, { status: 429 });
      }
    }
    const attempt = await runAttack(attack as AttackId, { note });
    return NextResponse.json({ attempt, tally: await tally() }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("tamper failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "This try is resting for a moment. The answer on file is unchanged." }, { status: 503 });
  }
}
