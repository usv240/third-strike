import "server-only";
import { query } from "./db";
import { PROMPT_VERSION } from "./ai/prompts";
import { recheck, type DebateResult } from "./ai/debate";

export type StoredDebate = DebateResult & { created_at: string; precomputed: boolean };

/**
 * The newest stored debate for these decision facts and this prompt version, if any. anyPrompt reaches back to an
 * earlier prompt's run, for when new runs rest. Today's code checks run again on the stored run before it is shown;
 * asStored skips that, for the tamper test, which reads the run exactly as saved.
 */
export async function getStoredDebate(ein: number, factsSha: string, opts: { anyPrompt?: boolean; asStored?: boolean } = {}): Promise<StoredDebate | null> {
  const rows = await query<{ transcript: DebateResult; verdict: DebateResult["verdict"]; created_at: string; precomputed: boolean }>(
    `select transcript, verdict, created_at::text, precomputed from public.debate
      where ein = $1 and facts_sha256 = $2 and ($3::text is null or prompt_version = $3)
      order by created_at desc limit 1`,
    [ein, factsSha, opts.anyPrompt ? null : PROMPT_VERSION],
  );
  // The verdict comes from its own column, which the database holds to the measured rule.
  if (!rows[0]) return null;
  const d: StoredDebate = { ...rows[0].transcript, verdict: rows[0].verdict, created_at: rows[0].created_at, precomputed: rows[0].precomputed };
  return opts.asStored ? d : recheck(d);
}

export async function saveDebate(ein: number, factsSha: string, d: DebateResult, precomputed = false): Promise<string> {
  const rows = await query<{ created_at: string }>(
    `insert into public.debate (ein, release_id, prompt_version, facts, transcript, referee_raw_verdict, verdict, guard_reason,
       check_first, models, cost_usd, facts_sha256, precomputed)
     values ($1, coalesce((select max(id) from public.data_release), 1), $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     on conflict (ein, facts_sha256, prompt_version) do update set
       transcript = excluded.transcript, referee_raw_verdict = excluded.referee_raw_verdict, verdict = excluded.verdict,
       guard_reason = excluded.guard_reason, check_first = excluded.check_first, models = excluded.models,
       cost_usd = excluded.cost_usd, created_at = now()
     returning created_at::text`,
    [ein, d.prompt_version, JSON.stringify(d.facts), JSON.stringify(d), d.referee.raw_verdict, d.verdict, d.guard_reason,
      d.check_first, JSON.stringify(d.models), d.cost_usd.toFixed(5), factsSha, precomputed],
  );
  await Promise.all(
    d.usage.map((u) =>
      query(
        `insert into public.ai_call (feature, model, input_tokens, output_tokens, cost_usd, latency_ms, ok) values ('debate:' || $1, $2, $3, $4, $5, $6, true)`,
        [u.role, u.model, u.input_tokens, u.output_tokens, u.cost_usd.toFixed(5), u.ms],
      ),
    ),
  );
  return rows[0]?.created_at ?? new Date().toISOString();
}

const COUNT_ONE = `insert into public.visitor_usage (visitor_hash, day, feature, count) values ($1, current_date, $2, $3::int)
     on conflict (visitor_hash, day, feature) do update set count = public.visitor_usage.count + $3::int
     returning count`;

/**
 * Counts a use for this visitor today and returns the visitor's new count, in one query. For the features with no
 * site-wide allowance (search, list rows), which have no need of the second query countUse makes.
 */
export async function countMine(visitorHash: Buffer, feature: string, by = 1): Promise<number> {
  const [m] = await query<{ count: number }>(COUNT_ONE, [visitorHash, feature, by]);
  return m?.count ?? by;
}

/** Counts one use for this visitor today and returns the new count. Also returns today's site-wide debate count. */
export async function countUse(visitorHash: Buffer, feature: string, by = 1): Promise<{ mine: number; site: number }> {
  const [m] = await query<{ count: number }>(
    `insert into public.visitor_usage (visitor_hash, day, feature, count) values ($1, current_date, $2, $3::int)
     on conflict (visitor_hash, day, feature) do update set count = public.visitor_usage.count + $3::int
     returning count`,
    [visitorHash, feature, by],
  );
  const [s] = await query<{ n: string }>(
    `select coalesce(sum(count), 0)::text as n from public.visitor_usage where day = current_date and feature = $1`,
    [feature],
  );
  return { mine: m?.count ?? 1, site: Number(s?.n ?? 0) };
}
