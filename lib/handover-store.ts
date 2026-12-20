import "server-only";
import { createHash } from "node:crypto";
import { query } from "./db";
import { checkLine, HANDOVER_VERSION, type Handover } from "./ai/handover";
import type { Fact } from "./facts";

/** The whole sheet, so a new IRS file or a passed date writes a new note. */
export const handoverHash = (facts: Fact[]) => createHash("sha256").update(JSON.stringify(facts.map((f) => f.text))).digest("hex");

/** The stored note for this sheet, with today's checks run again on each sentence before it is shown. */
export async function getHandover(ein: number, sha: string): Promise<(Handover & { created_at: string }) | null> {
  const rows = await query<{ note: Handover; created_at: string }>(
    `select note, created_at::text from public.handover where ein = $1 and facts_sha256 = $2 and version = $3`,
    [ein, sha, HANDOVER_VERSION],
  );
  const r = rows[0];
  if (!r) return null;
  const lines = r.note.lines.map((l) => (l.struck ? l : { ...l, struck: checkLine(l.text, l.cites, r.note.facts) }));
  return { ...r.note, lines, created_at: r.created_at };
}

export async function saveHandover(ein: number, sha: string, h: Handover): Promise<void> {
  await query(
    `insert into public.handover (ein, facts_sha256, version, note, by, cost_usd) values ($1, $2, $3, $4, $5, $6)
     on conflict (ein, facts_sha256, version) do nothing`,
    [ein, sha, h.version, JSON.stringify(h), h.by, h.cost_usd.toFixed(5)],
  );
  await Promise.all(
    h.usage.map((u) =>
      query(`insert into public.ai_call (feature, model, input_tokens, output_tokens, cost_usd, latency_ms, ok) values ('handover', $1, $2, $3, $4, $5, true)`, [
        u.model, u.input_tokens, u.output_tokens, u.cost_usd.toFixed(5), u.ms,
      ]),
    ),
  );
}
