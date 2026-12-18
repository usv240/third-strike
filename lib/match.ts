import "server-only";
import { query } from "./db";
import { SAMPLE_EIN, looksLikeEin } from "./format";
import { ORG_COLS, type Org } from "./org";

// Matches a list of groups, given by EIN or by name (with an optional city), to the IRS files.
// Used by POST /api/v1/batch and by the "Check a whole list" page.

export type MatchInput = { ein?: string | number | null; name?: string | null; city?: string | null; state?: string | null };
export type Confidence = "exact" | "high" | "medium" | "low" | "none";
export type MatchResult = { input_index: number; match: Org | null; confidence: Confidence; candidates: Org[] };

export const MAX_BATCH = 500;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/parent teacher association/g, "pta")
    .replace(/parent teacher organi[sz]ation/g, "pto")
    .replace(/\bboosters\b/g, "booster")
    .replace(/\b(inc|incorporated|corp|co|the)\b\.?/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function einOf(v: MatchInput["ein"]): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (String(v).trim().toLowerCase() === "sample") return SAMPLE_EIN;
  const d = String(v).replace(/[^0-9]/g, "");
  if (d.length < 7 || d.length > 9) return null;
  const n = Number(d);
  return n > 0 ? n : null;
}

type Scored = Org & { score: number };

async function byName(name: string, city: string | null, state: string | null): Promise<Scored[]> {
  const n = norm(name);
  if (n.length < 2) return [];
  return query<Scored>(
    `with q as (select public.ts_unaccent(lower($1)) as t, plainto_tsquery('simple', public.ts_unaccent($1)) as ts)
     select ${ORG_COLS},
            extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.t)
              + case when $2::text is not null and lower(o.city) = lower($2) then 0.25 else 0 end as score
     from public.org o join public.data_release r on r.id = o.release_id, q
     where (o.search @@ q.ts or public.ts_unaccent(lower(o.display_name)) operator(extensions.%) q.t)
       and ($3::text is null or o.state = upper($3))
     order by score desc, o.missing desc
     limit 4`,
    [n, city?.trim() || null, state?.trim() || null],
  );
}

function confidenceFor(best: Scored, second: Scored | undefined, input: MatchInput): Confidence {
  const sameName = norm(best.display_name) === norm(input.name ?? "") || norm(best.name) === norm(input.name ?? "");
  const cityOk = !input.city || (best.city ?? "").toLowerCase() === input.city.trim().toLowerCase();
  const gap = second ? best.score - second.score : 1;
  if (sameName && cityOk && gap > 0.05) return "high";
  if (best.score >= 0.55 && gap >= 0.15) return "high";
  if (best.score >= 0.4) return "medium";
  return "low";
}

/** Matches every item. EINs are looked up together; names run a few at a time against the trigram index. */
export async function matchList(items: MatchInput[]): Promise<MatchResult[]> {
  const out: MatchResult[] = items.map((_, i) => ({ input_index: i, match: null, confidence: "none", candidates: [] }));
  // An EIN typed where a name goes (a pasted list with one group per line) is read as the EIN it is.
  const eins = items.map((it) => einOf(it.ein) ?? (looksLikeEin(it.name) ? einOf(it.name) : null));
  const wanted = [...new Set(eins.filter((e): e is number => e !== null))];
  if (wanted.length) {
    const rows = await query<Org>(
      `select ${ORG_COLS} from public.org o join public.data_release r on r.id = o.release_id where o.ein = any($1::int[])`,
      [wanted],
    );
    const found = new Map(rows.map((r) => [r.ein, r]));
    eins.forEach((e, i) => {
      if (e !== null && found.has(e)) out[i] = { input_index: i, match: found.get(e)!, confidence: "exact", candidates: [] };
    });
  }

  const todo = items.map((it, i) => ({ it, i })).filter(({ i, it }) => out[i].confidence === "none" && (it.name ?? "").trim().length >= 2 && !looksLikeEin(it.name));
  const WORKERS = 4;
  let next = 0;
  await Promise.all(
    Array.from({ length: WORKERS }, async () => {
      while (next < todo.length) {
        const { it, i } = todo[next++];
        const hits = await byName(it.name!.slice(0, 120), it.city ?? null, it.state ?? null);
        if (!hits.length) continue;
        const conf = confidenceFor(hits[0], hits[1], it);
        const strip = ({ score: _s, ...o }: Scored): Org => o;
        out[i] = {
          input_index: i,
          match: conf === "high" || conf === "medium" ? strip(hits[0]) : null,
          confidence: conf,
          candidates: conf === "high" ? [] : hits.slice(0, 3).map(strip),
        };
      }
    }),
  );
  return out;
}
