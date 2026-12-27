import "server-only";
import { query, queryWith } from "./db";
import { SAMPLE_EIN, looksLikeEin } from "./format";
import { asShown, GROUPS, ORG_COLS, type Org } from "./org";
import { CLOSE_FIRST, CLOSE_THEN, confidenceFor, noApostrophe, normName, wordQuery, type Confidence } from "./match-confidence";

// Matches a list of groups, given by EIN or by name (with an optional city), to the IRS files.
// Used by POST /api/v1/batch and by the "Check a whole list" page.

export type MatchInput = { ein?: string | number | null; name?: string | null; city?: string | null; state?: string | null };
export type { Confidence };
export type MatchResult = { input_index: number; match: Org | null; confidence: Confidence; candidates: Org[] };

export const MAX_BATCH = 500;

const norm = normName;

function einOf(v: MatchInput["ein"]): number | null {
  if (v === null || v === undefined || v === "") return null;
  if (String(v).trim().toLowerCase() === "sample") return SAMPLE_EIN;
  const d = String(v).replace(/[^0-9]/g, "");
  if (d.length < 7 || d.length > 9) return null;
  const n = Number(d);
  return n > 0 ? n : null;
}

/** How many rows need the slower search by name: a row with an EIN is a single index lookup and costs nothing. */
export function nameLookups(items: MatchInput[]): number {
  return items.filter((it) => einOf(it.ein) === null && !looksLikeEin(it.name) && (it.name ?? "").trim().length >= 2).length;
}

type Scored = Org & { score: number; cityBonus: number };

async function byName(name: string, city: string | null, state: string | null, tries = 2): Promise<Scored[]> {
  const n = norm(name);
  if (n.length < 2) return [];
  try {
    return await byNameOnce(n, noApostrophe(name).trim().toLowerCase(), city, state);
  } catch (e) {
    if (tries <= 1) throw e;
    return byName(name, city, state, tries - 1);
  }
}

// With every state loaded, a name with common words is checked against many more groups, and on the free plan's single
// compute unit a list can queue behind another. Each name search gets its own limit of 8 seconds and one retry.
// $1 is the folded name ("decatur hs ptsa"), $5 the name as typed: the IRS writes some groups one way and some the
// other, so the closeness score takes the better of the two. $4 is the word query with every spelling (wordQuery).
const nameSql = (where: string) =>
  `with q as (select public.ts_unaccent(lower($1)) as t,
                     public.ts_unaccent(lower($5)) as typed,
                     case when $4::text is null then plainto_tsquery('simple', public.ts_unaccent($1)) else to_tsquery('simple', $4) end as ts)
   select ${ORG_COLS},
          s.sim + s.bonus as score, s.bonus as "cityBonus", s.sim as "nameSim"
   from ${GROUPS} o join public.data_release r on r.id = o.release_id, q,
   lateral (select greatest(extensions.similarity(o.fold, q.t),
                            extensions.similarity(o.fold, q.typed)) as sim,
                   case when $2::text is not null and lower(o.city) = lower($2) then 0.25 else 0 end as bonus) s
   where (${where})
     and ($3::text is null or o.state = upper($3))
   order by score desc, o.missing desc
   limit 4`;
/** Every typed word in any of its IRS spellings (wordQuery), through the word index: under a millisecond. */
const BY_WORDS = nameSql(`o.search @@ q.ts`);
/** Every word, or a close spelling through the trigram index. A name of common words ("high school softball booster")
 *  is close to about 20,000 groups across the country at the Postgres default closeness of 0.3, and each of them is
 *  read to score it. So the search runs at CLOSE_FIRST, and again at CLOSE_THEN only when that found nothing. */
const SPELLING = `o.fold operator(extensions.%)`;
const BY_WORDS_OR_SPELLING = nameSql(`o.search @@ q.ts or ${SPELLING} q.t`);
/** The same, for a name with a school level spelled out: close to the folded form or to the form as typed. */
const BY_WORDS_OR_EITHER_SPELLING = nameSql(`o.search @@ q.ts or ${SPELLING} q.t or ${SPELLING} q.typed`);
/** A group that carries every typed word and reads almost the same is the answer the slower search would find too. */
export const NEAR_EXACT = 0.8;
/** Each name search's own time limit: a list can queue behind another on the free plan's single compute unit. */
const NAME_MS = 8000;

async function byNameOnce(n: string, typed: string, city: string | null, state: string | null): Promise<Scored[]> {
  const strip = (rows: (Scored & { nameSim: number })[]): Scored[] => rows.map(({ nameSim: _n, ...r }) => r);
  const args = [n, city?.trim() || null, state?.trim() || null, wordQuery(n), typed];
  const fast = args[3] ? await queryWith<Scored & { nameSim: number }>(BY_WORDS, args, { ms: NAME_MS }) : [];
  // A spelling the word index cannot see could still hide the right group behind a namesake elsewhere, so when a city
  // was typed the fast answer stands only if it is in that city.
  const inCity = !args[1] || (fast[0]?.cityBonus ?? 0) > 0;
  if (fast.length && fast[0].nameSim >= NEAR_EXACT && inCity) return strip(fast);
  const spelledOut = /\b(high|middle|elementary|elem)\b/.test(typed);
  const sql = spelledOut ? BY_WORDS_OR_EITHER_SPELLING : BY_WORDS_OR_SPELLING;
  const close = await queryWith<Scored & { nameSim: number }>(sql, args, { ms: NAME_MS, similarity: CLOSE_FIRST });
  if (close.length) return strip(close);
  return strip(await queryWith<Scored & { nameSim: number }>(sql, args, { ms: NAME_MS, similarity: CLOSE_THEN }));
}

/** Matches every item. EINs are looked up together; names run a few at a time against the trigram index. */
export async function matchList(items: MatchInput[]): Promise<MatchResult[]> {
  const out: MatchResult[] = items.map((_, i) => ({ input_index: i, match: null, confidence: "none", candidates: [] }));
  // An EIN typed where a name goes (a pasted list with one group per line) is read as the EIN it is.
  const eins = items.map((it) => einOf(it.ein) ?? (looksLikeEin(it.name) ? einOf(it.name) : null));
  const wanted = [...new Set(eins.filter((e): e is number => e !== null))];
  if (wanted.length) {
    const rows = await query<Org>(
      `select ${ORG_COLS} from ${GROUPS} o join public.data_release r on r.id = o.release_id where o.ein = any($1::int[])`,
      [wanted],
    );
    const found = new Map(rows.map((r) => [r.ein, r]));
    eins.forEach((e, i) => {
      if (e !== null && found.has(e)) out[i] = { input_index: i, match: asShown(found.get(e)!), confidence: "exact", candidates: [] };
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
        const strip = ({ score: _s, cityBonus: _b, ...o }: Scored): Org => asShown(o);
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
