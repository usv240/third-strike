import { NextResponse } from "next/server";
import { requestId } from "@/lib/api";
import { countUse } from "@/lib/debate-store";
import { guardNow, lastRecorded, runAttack, storedTry, tally } from "@/lib/tamper";
import { ATTACKS, cleanNote, type AttackId } from "@/lib/tamper-attacks";
import { visitorHash as visitor } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// "Try to change the answer". Each try runs for real on the made-up sample group and is written
// to a kept-as-written log. Database tries cost nothing; the two AI tries cost a fraction of a cent.
const IDS = new Set<string>([...ATTACKS.map((a) => a.id), "own_words"]);
const PER_VISITOR = 60;
const PER_VISITOR_AI = 8;
const SITE = 3000;
const SITE_AI = 300;

export const maxDuration = 30;
export const dynamic = "force-dynamic";

async function handleGET(req: Request) {
  // ?log=<id> reads one stored try back from the database, so a reply can be checked against what Postgres kept.
  const log = new URL(req.url).searchParams.get("log");
  if (log !== null) {
    const id = Number(log);
    if (!Number.isSafeInteger(id) || id < 1) return NextResponse.json({ error: "Pass a log number, for example ?log=12." }, { status: 400 });
    try {
      const row = await storedTry(id);
      return row
        ? NextResponse.json({ stored: row }, { headers: { "cache-control": "no-store" } })
        : NextResponse.json({ error: `The log has no try number ${id} yet.` }, { status: 404 });
    } catch {
      return NextResponse.json({ error: "The log is resting for a moment." }, { status: 503 });
    }
  }
  try {
    const [t, guard] = await Promise.all([tally(), guardNow().catch(() => null)]);
    return NextResponse.json({ tally: t, guard }, { headers: { "cache-control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "The count is resting for a moment." }, { status: 503 });
  }
}

async function handlePOST(req: Request) {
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
    // When today's allowance is used up, the most recent logged result is shown in place of a refusal.
    const recorded = async (note: string) => {
      const last = await lastRecorded(attack as AttackId).catch(() => null);
      return last
        ? NextResponse.json({ attempt: last, tally: await tally(), note }, { headers: { "cache-control": "no-store" } })
        : NextResponse.json({ error: note }, { status: 429 });
    };
    if (all.mine > PER_VISITOR || all.site > SITE) {
      return recorded("Today's live tries are used up, so this is the most recent result from the log. Live tries return tomorrow.");
    }
    if (ai) {
      const use = await countUse(v, "tamper_ai");
      if (use.mine > PER_VISITOR_AI || use.site > SITE_AI) {
        return recorded("Today's live AI tries are used up, so this is the most recent AI try from the log. The database tries still run live.");
      }
    }
    const request_id = requestId();
    const attempt = { ...(await runAttack(attack as AttackId, { note })), request_id };
    // One line per live try in the runtime log, so the request id on the page finds this outcome in CloudWatch.
    console.log(JSON.stringify({ ev: "tamper_try", request_id, attack, held_by: attempt.held_by, code: attempt.code, changed: attempt.changed, log_id: attempt.log_id, guard_flagged: attempt.guard?.flagged ?? null, ms: attempt.ms }));
    return NextResponse.json({ attempt, tally: await tally() }, { headers: { "cache-control": "no-store", "x-request-id": request_id } });
  } catch (e) {
    console.error("tamper failed", e instanceof Error ? e.message : e);
    return NextResponse.json({ error: "This try is resting for a moment. The answer on file is unchanged." }, { status: 503 });
  }
}

export const GET = observed("/api/app/tamper", handleGET);
export const POST = observed("/api/app/tamper", handlePOST);
