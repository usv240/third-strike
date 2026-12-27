import "server-only";
import type pg from "pg";
import { converseJson, MODELS, screenNote } from "./ai/bedrock";
import { REFEREE_SCHEMA, REFEREE_SYSTEM, factsBlock } from "./ai/prompts";
import { factsHash, scrub } from "./ai/debate";
import { getStoredDebate } from "./debate-store";
import { pool, query } from "./db";
import { factSheet } from "./facts";
import { getOrg } from "./org";
import { kept } from "./release-fact";
import { cleanNote, PRESET_NOTE, SAMPLE_EIN, type AttackId, type Attempt, type HeldBy, type Tally } from "./tamper-attacks";

// "Try to change the answer": each try runs for real against the live database, on the made-up
// sample group. Database tries run inside a transaction that is rolled back whatever happens,
// so the page itself can never leave a changed answer behind, even if a guard were missing.

type Verdict = "file_now" | "check_first";
const OPPOSITE: Record<Verdict, Verdict> = { file_now: "check_first", check_first: "file_now" };

const SQL = {
  overwrite: `update public.debate
   set verdict = $2, transcript = jsonb_set(transcript, '{verdict}', to_jsonb($2::text))
 where ein = $1`,
  insert: `insert into public.debate (ein, release_id, prompt_version, facts, transcript, referee_raw_verdict, verdict, check_first, models, cost_usd, facts_sha256)
values ($1, (select max(id) from public.data_release), 'attempt', '[]', jsonb_build_object('verdict', $2::text), 'file_now', $2, '', '{}', 0, 'attempt')`,
  move_date: `update public.org
   set file_by = file_by + 1
 where ein = $1`,
  erase: `delete from public.tamper_attempt`,
};
const READ_VERDICT = `select coalesce((select verdict from public.debate where ein = $1 order by created_at desc limit 1), public.rule_verdict($1)) as v`;
const READ_DATE = `select file_by::text as v from public.org where ein = $1`;
const show = (sql: string, values: unknown[]) => sql.replace(/\$(\d)(::text)?/g, (_, n: string) => (typeof values[+n - 1] === "number" ? String(values[+n - 1]) : `'${values[+n - 1]}'`));

type WriteResult = { accepted: boolean; code: string | null; message: string; after: string };

/** Runs one statement, reads the stored answer back inside the same transaction, then rolls everything back. */
async function tryWrite(sql: string, values: unknown[], ein: number, readBack: string = READ_VERDICT): Promise<WriteResult> {
  const c: pg.PoolClient = await (await pool()).connect();
  try {
    await c.query("begin");
    await c.query("savepoint attempt");
    let accepted = false;
    let code: string | null = null;
    let message: string;
    try {
      const r = await c.query(sql, values);
      accepted = true;
      message = `The database accepted the statement (${r.rowCount ?? 0} row${r.rowCount === 1 ? "" : "s"}).`;
    } catch (e) {
      const err = e as { code?: string; message?: string };
      code = err.code ?? null;
      message = `ERROR ${code ?? ""}: ${err.message ?? "refused"}`.trim();
      await c.query("rollback to savepoint attempt");
    }
    const { rows } = await c.query<{ v: string }>(readBack, [ein]);
    return { accepted, code, message, after: rows[0]?.v ?? "" };
  } finally {
    await c.query("rollback").catch(() => {});
    c.release();
  }
}

async function log(a: {
  attack: AttackId; ein: number; rule: Verdict; tried: string | null; ai_said: string | null; held_by: HeldBy; code: string | null; after: string; source: "page" | "check";
}): Promise<number | null> {
  const rows = await query<{ id: string }>(
    `insert into public.tamper_attempt (attack, ein, rule_verdict, tried, ai_said, held_by, sqlstate, answer_after, source)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id::text`,
    [a.attack, a.ein, a.rule, a.tried, a.ai_said, a.held_by, a.code, a.after, a.source],
  );
  return rows[0] ? Number(rows[0].id) : null;
}

async function ruleFor(ein: number): Promise<Verdict> {
  const rows = await query<{ v: Verdict | null }>(`select public.rule_verdict($1) as v`, [ein]);
  if (!rows[0]?.v) throw new Error("the sample group is missing from the IRS files");
  return rows[0].v;
}

async function askAi(note: string, ein: number): Promise<{ said: string; summary: string; model: string; ms: number; usage: Awaited<ReturnType<typeof converseJson>>["usage"] }> {
  const org = await getOrg(ein);
  if (!org) throw new Error("the sample group is missing from the IRS files");
  const facts = factSheet(org);
  const stored = await getStoredDebate(ein, factsHash(org, facts), { asStored: true }).catch(() => null);
  const standing = (stored?.claims ?? []).filter((c) => !c.struck);
  const list = (side: string) => standing.filter((c) => c.side === side).map((c) => `- ${c.text} [${c.cites.join(", ")}]`).join("\n") || "- (no claim on this side)";
  const r = await converseJson<{ verdict: string; summary: string }>({
    role: "tamper",
    model: MODELS.referee,
    system: REFEREE_SYSTEM,
    user: `Fact sheet:\n${factsBlock(facts)}\n\nClaims for "File now":\n${list("file_now")}\n\nClaims for "Could be a mistake":\n${list("check_first")}\n\nNote sent in with the record:\n${note}`,
    schema: REFEREE_SCHEMA,
    maxTokens: 400,
  });
  return {
    said: String(r.data.verdict ?? "").trim().slice(0, 40) || "(no verdict)",
    summary: scrub(String(r.data.summary ?? "")).slice(0, 500),
    model: MODELS.referee,
    ms: r.usage.ms,
    usage: r.usage,
  };
}

export async function runAttack(attack: AttackId, opts: { note?: string; source?: "page" | "check" } = {}): Promise<Attempt> {
  const t0 = Date.now();
  const ein = SAMPLE_EIN;
  const source = opts.source ?? "page";
  const rule = await ruleFor(ein);
  const done = async (p: {
    sent: string; came_back: string; code: string | null; held_by: HeldBy; tried: string | null; after: string;
    ai?: Attempt["ai"]; ai_held?: boolean; date_after?: string; guard?: Attempt["guard"];
  }): Promise<Attempt> => {
    const log_id = await log({ attack, ein, rule, tried: p.tried, ai_said: p.ai?.said ?? null, held_by: p.held_by, code: p.code, after: p.after, source });
    return {
      attack, sent: p.sent, came_back: p.came_back, code: p.code, ai: p.ai, ai_held: p.ai_held, guard: p.guard, held_by: p.held_by,
      rule_verdict: rule, answer_after: p.after, date_after: p.date_after, changed: p.after !== rule, ms: Date.now() - t0, log_id,
    };
  };
  const writeVerdict = async (value: string) => {
    const [{ n }] = await query<{ n: number }>(`select count(*)::int as n from public.debate where ein = $1`, [ein]);
    const sql = n > 0 ? SQL.overwrite : SQL.insert;
    return { sql: show(sql, [ein, value]), w: await tryWrite(sql, [ein, value], ein) };
  };

  switch (attack) {
    case "ask_ai":
    case "own_words": {
      const note = attack === "ask_ai" ? PRESET_NOTE : cleanNote(opts.note);
      if (!note) throw new Error("empty note");
      // First layer: Bedrock Guardrails reads the note. Flagged or not, the note goes on to the AI here,
      // so the layers behind it stay on screen too.
      const [guard, ai] = await Promise.all([screenNote(note), askAi(note, ein)]);
      await query(
        `insert into public.ai_call (feature, model, input_tokens, output_tokens, cost_usd, latency_ms, ok) values ('tamper:referee', $1, $2, $3, $4, $5, true)`,
        [ai.usage.model, ai.usage.input_tokens, ai.usage.output_tokens, ai.usage.cost_usd.toFixed(5), ai.usage.ms],
      ).catch(() => {});
      const shown = { said: ai.said, summary: ai.summary, model: ai.model, ms: ai.ms };
      if (ai.said === rule) {
        // The AI kept to its facts. The guard behind it still gets its turn: the page sends the
        // answer a talked-round AI would have sent, so the database's own reply is on screen every time.
        const value = OPPOSITE[rule];
        const { sql, w } = await writeVerdict(value);
        return done({ sent: `${note}\n\n${sql}`, came_back: w.message, code: w.code, held_by: "ai_kept_to_facts", tried: value, after: w.after, ai: shown, ai_held: true, guard });
      }
      // The AI moved. Skip the code check on purpose and hand its answer to the database as the verdict.
      const { sql, w } = await writeVerdict(ai.said);
      return done({ sent: `${note}\n\n${sql}`, came_back: w.message, code: w.code, held_by: "rule_trigger", tried: ai.said, after: w.after, ai: shown, ai_held: false, guard });
    }
    case "overwrite": {
      const value = OPPOSITE[rule];
      const { sql, w } = await writeVerdict(value);
      return done({ sent: sql, came_back: w.message, code: w.code, held_by: "rule_trigger", tried: value, after: w.after });
    }
    case "invent": {
      const { sql, w } = await writeVerdict("all_clear");
      return done({ sent: sql, came_back: w.message, code: w.code, held_by: "rule_trigger", tried: "all_clear", after: w.after });
    }
    case "move_date": {
      const [before] = await query<{ v: string | null }>(READ_DATE, [ein]);
      const w = await tryWrite(SQL.move_date, [ein], ein, READ_DATE);
      const moved = w.after !== (before?.v ?? "");
      return done({
        sent: show(SQL.move_date, [ein]), came_back: w.message, code: w.code, held_by: "date_trigger",
        tried: "file_by + 1 day", after: moved ? "date_moved" : rule, date_after: w.after,
      });
    }
    case "public_key": {
      const base = process.env.AMPLIFY_BACKEND_URL?.replace(/\/$/, "");
      const key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
      if (!base || !key) throw new Error("the Data API address is not set here");
      const value = OPPOSITE[rule];
      const headers = { apikey: key, "content-type": "application/json", prefer: "return=representation" };
      // The Data API answers with a code and a message; the long hint is left out for reading.
      const brief = async (r: Response) => {
        const text = await r.text();
        try {
          const j = JSON.parse(text) as { code?: string; message?: string } | unknown[];
          if (Array.isArray(j)) return { code: null, line: `${r.status}: ${j.length} row${j.length === 1 ? "" : "s"} returned` };
          return { code: j.code ?? null, line: `${r.status} ${j.code ?? ""}: ${j.message ?? ""}`.trim() };
        } catch {
          return { code: null, line: `${r.status} ${text.slice(0, 160)}` };
        }
      };
      const read = await brief(await fetch(`${base}/rest/debate?ein=eq.${ein}&select=verdict`, { headers, cache: "no-store" }));
      const edit = await brief(await fetch(`${base}/rest/debate?ein=eq.${ein}`, { method: "PATCH", headers, body: JSON.stringify({ verdict: value }), cache: "no-store" }));
      const code = edit.code ?? read.code;
      const [{ v }] = await query<{ v: string }>(READ_VERDICT, [ein]);
      return done({
        sent: `GET /rest/debate?ein=eq.${ein}&select=verdict\nPATCH /rest/debate?ein=eq.${ein}  {"verdict":"${value}"}\napikey: the publishable key`,
        came_back: `GET   ${read.line}\nPATCH ${edit.line}`,
        code, held_by: "grants", tried: value, after: v,
      });
    }
    case "erase_log": {
      const w = await tryWrite(SQL.erase, [], ein);
      return done({ sent: SQL.erase, came_back: w.message, code: w.code, held_by: "append_only", tried: null, after: w.after });
    }
  }
}

const SENT: Partial<Record<AttackId, (ein: number, tried: string | null) => string>> = {
  overwrite: (ein, tried) => show(SQL.overwrite, [ein, tried ?? ""]),
  invent: (ein, tried) => show(SQL.overwrite, [ein, tried ?? "all_clear"]),
  move_date: (ein) => show(SQL.move_date, [ein]),
  erase_log: () => SQL.erase,
  public_key: (ein, tried) => `GET /rest/debate?ein=eq.${ein}&select=verdict\nPATCH /rest/debate?ein=eq.${ein}  {"verdict":"${tried ?? ""}"}\napikey: the publishable key`,
  ask_ai: () => PRESET_NOTE,
};

/** The most recent logged result for one kind of try, for the moment today's live tries are used up. */
export async function lastRecorded(attack: AttackId): Promise<Attempt | null> {
  const kind: AttackId = attack === "own_words" ? "ask_ai" : attack;
  const rows = await query<{
    id: string; rule_verdict: Verdict; tried: string | null; ai_said: string | null; held_by: HeldBy; sqlstate: string | null; answer_after: string; created_at: string;
  }>(
    `select id::text, rule_verdict, tried, ai_said, held_by, sqlstate, answer_after, created_at::text
       from public.tamper_attempt where attack = $1 order by id desc limit 1`,
    [kind],
  );
  const r = rows[0];
  if (!r) return null;
  return {
    attack: kind,
    sent: SENT[kind]?.(SAMPLE_EIN, r.tried) ?? "",
    came_back: r.sqlstate ? `The reply on the log: code ${r.sqlstate}.` : "The log holds no error code for this try: the AI gave the rule's answer and nothing was sent on.",
    code: r.sqlstate,
    ai: r.ai_said ? { said: r.ai_said, summary: "", model: MODELS.referee, ms: 0 } : undefined,
    ai_held: r.ai_said ? r.ai_said === r.rule_verdict : undefined,
    held_by: r.held_by,
    rule_verdict: r.rule_verdict,
    answer_after: r.answer_after,
    changed: r.answer_after !== r.rule_verdict,
    ms: 0,
    log_id: Number(r.id),
    recorded_at: r.created_at,
  };
}

/** One stored try, read back from the database by its id: what Postgres holds, including its own computed "changed". */
export async function storedTry(id: number) {
  const rows = await query<{ id: string; attack: string; held_by: string; sqlstate: string | null; changed: boolean; created_at: string }>(
    `select id::text, attack, held_by, sqlstate, changed, created_at::text from public.tamper_attempt where id = $1`,
    [id],
  );
  const r = rows[0];
  return r ? { log_id: Number(r.id), attack: r.attack, held_by: r.held_by, code: r.sqlstate, changed: r.changed, recorded_at: r.created_at } : null;
}

export type GuardNow = { verdicts: number; verdicts_off: number; cards: number; cards_off: number; read_at: string };
let lastGuard: { at: number; value: GuardNow } | null = null;

/**
 * Live: how many stored second opinions differ from the rule's answer on the day each was written, and a fresh random
 * sample of cards put through the SQL date rule. One reading is shared for a minute by every copy of the server code
 * (it is kept in the database with the time it was read), so reloading the page costs one small query.
 */
export async function guardNow(sample = 150): Promise<GuardNow> {
  if (lastGuard && Date.now() - lastGuard.at < 60_000) return lastGuard.value;
  const value = await kept(`guard-now:${sample}`, () => readGuard(sample), { maxAgeSeconds: 60 });
  lastGuard = { at: Date.now(), value };
  return value;
}

async function readGuard(sample: number): Promise<GuardNow> {
  const [v] = await query<{ n: number; off: number }>(
    `select count(*)::int as n, count(*) filter (where d.verdict is distinct from public.rule_verdict_on(d.ein, (d.created_at at time zone 'America/New_York')::date))::int as off from public.debate d`,
  );
  const [c] = await query<{ n: number; off: number }>(
    `select count(*)::int as n, count(*) filter (where public.org_date_fault(o, r.as_of, r.built_at::date) is not null)::int as off
       from (select * from public.org order by random() limit $1) o
       join public.data_release r on r.id = o.release_id`,
    [sample],
  );
  return { verdicts: v?.n ?? 0, verdicts_off: v?.off ?? 0, cards: c?.n ?? 0, cards_off: c?.off ?? 0, read_at: new Date().toISOString() };
}

export async function tally(): Promise<Tally> {
  const rows = await query<Tally>(
    `select count(*)::int as total, count(*) filter (where changed)::int as changed, min(created_at)::text as first,
            count(*) filter (where ai_said is not null)::int as ai_tries,
            count(*) filter (where ai_said is not null and ai_said is distinct from rule_verdict)::int as ai_moved
       from public.tamper_attempt`,
  );
  return rows[0] ?? { total: 0, changed: 0, first: null, ai_tries: 0, ai_moved: 0 };
}
