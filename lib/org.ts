import "server-only";
import { unstable_cache } from "next/cache";
import { isTimeout, query, queryWith } from "./db";
import { CLOSE_FIRST, CLOSE_THEN, noApostrophe, normName, wordQuery } from "./match-confidence";
import { withShownName } from "./shown-name";
import { trailingState } from "./states";
import { asOfToday } from "./today";

export type VisibleStatus = "All good" | "1 year missing" | "2 years missing" | "Last day passed" | "Check the IRS record" | "Cancelled" | "No yearly form needed";

export type Org = {
  ein: number;
  name: string;
  sort_name: string | null;
  display_name: string;
  city: string | null;
  state: string | null;
  zip5: string | null;
  group_exemption: number | null;
  ntee: string | null;
  ruling_ym: number | null;
  filing_req: number | null;
  pf_filing_req: number | null;
  acct_pd: number | null;
  latest_period: number | null;
  rule: "A" | "B" | "R" | null;
  missing: number;
  status: string;
  next_due: string | null;
  file_by: string | null;
  cancel_on: string | null;
  extended_last_day: string | null;
  revoked_on: string | null;
  reinstated_on: string | null;
  as_of: string;
  /** The posting date of the e-Postcard list loaded beside the master file, which can be newer than as_of. */
  epostcard_date?: string | null;
  /** The day the IRS posted the latest cancellation on its list, when the group has one. */
  posted_on?: string | null;
  /** Only on a group the IRS has cancelled that has left the master file: the last day to ask for backdating inside
   * 15 months, and how many times the group is on the IRS list of cancelled groups. */
  window_end?: string | null;
  times_cancelled?: number | null;
  /** The paragraph of section 501(c) the IRS lists the group under: 3 for a charity, 4, 7, 19 and so on. */
  subsection?: number | null;
};

export const VISIBLE: Record<string, VisibleStatus> = {
  not_required: "No yearly form needed",
  new: "All good",
  clear: "All good",
  reinstated: "All good",
  one: "1 year missing",
  two: "2 years missing",
  two_recent: "2 years missing",
  three_pending: "Last day passed",
  unclear: "Check the IRS record",
  revoked: "Cancelled",
  revoked_window: "Cancelled",
};

export function statusClass(status: string): string {
  const v = VISIBLE[status];
  if (v === "1 year missing") return "s-one";
  if (v === "2 years missing") return "s-two";
  if (v === "Cancelled" || v === "Last day passed") return "s-cancelled";
  if (v === "No yearly form needed" || v === "Check the IRS record") return "s-none";
  return "s-good";
}

/**
 * Every group with a page, as one relation: the rows of the IRS master file (public.org), and the groups the IRS has
 * cancelled that have left that file (public.cancelled_group, from the IRS list of cancelled groups). Both arms carry
 * the same columns, so one query finds a group wherever it is held. A cancelled group reads "revoked_window" while a
 * request for backdating is still inside 15 months (Eastern time), and "revoked" after that day.
 * "fold" is the name in lower case with accents removed, stored on the row, so a close-spelling search reads it.
 */
export const GROUPS = `(
  select g.ein, g.name, g.sort_name, g.display_name, g.city, g.state::text as state, g.zip5::text as zip5, g.group_exemption, g.ntee,
         g.ruling_ym, g.filing_req, g.pf_filing_req, g.acct_pd, g.latest_period, g.rule::text as rule, g.missing, g.status, g.next_due,
         g.file_by, g.cancel_on, g.extended_last_day, g.revoked_on, g.reinstated_on, g.release_id, g.search, g.fold,
         case when g.revoked_on is null then null::date
              else (select v.posted_on from public.revocation v where v.ein = g.ein and v.revoked_on = g.revoked_on) end as posted_on,
         null::date as window_end, null::smallint as times_cancelled, g.subsection
    from public.org g
  union all
  select c.ein, c.name, null::text, c.display_name, c.city, c.state::text, c.zip5::text, null::int, null::text,
         null::int, null::smallint, null::smallint, null::smallint, null::int, null::text, 3::smallint,
         case when c.window_end >= (now() at time zone 'America/New_York')::date then 'revoked_window' else 'revoked' end,
         null::date, null::date, null::date, null::date, c.revoked_on, null::date, c.release_id, c.search, c.fold,
         c.posted_on, c.window_end, c.times_cancelled, c.subsection
    from public.cancelled_group c
)`;

/** The columns of one group, read from GROUPS as "o" joined to public.data_release as "r". */
export const ORG_COLS = `o.ein, o.name, o.sort_name, o.display_name, o.city, o.state, o.zip5, o.group_exemption, o.ntee, o.ruling_ym,
  o.filing_req, o.pf_filing_req, o.acct_pd, o.latest_period, o.rule, o.missing, o.status, o.next_due::text, o.file_by::text,
  o.cancel_on::text, o.extended_last_day::text, o.revoked_on::text, o.reinstated_on::text, r.as_of::text, r.epostcard_date::text,
  o.posted_on::text, o.window_end::text, o.times_cancelled, o.subsection`;

/** True for a group read from the IRS list of cancelled groups: it has left the master file. */
export const isCancelled = (o: { status: string }) => o.status === "revoked" || o.status === "revoked_window";

/** A row as visitors read it: moved on to today's date, under the name the site shows. Every group query ends here. */
export const asShown = <T extends Parameters<typeof asOfToday>[0] & { display_name: string; name: string }>(o: T): T => withShownName(asOfToday(o));

/** One group, cached for up to an hour, so a new data load shows on every card within the hour. */
export async function getOrg(ein: number): Promise<Org | null> {
  const org = await unstable_cache(
    async () => {
      const rows = await query<Org>(
        `select ${ORG_COLS} from ${GROUPS} o join public.data_release r on r.id = o.release_id where o.ein = $1`,
        [ein],
      );
      return rows[0] ?? null;
    },
    ["org", String(ein)],
    { tags: ["release", `org:${ein}`], revalidate: 3600 },
  )();
  return org && asShown(org);
}

export type SearchHit = Pick<Org, "ein" | "display_name" | "name" | "city" | "state" | "status" | "missing" | "next_due" | "file_by" | "cancel_on" | "ruling_ym"> & {
  /** How the hit matched: the EIN, every word typed, or a close spelling only. */
  matched?: "ein" | "words" | "close";
  /** Trigram similarity of the display name to what was typed, 0 to 1. */
  sim?: number;
};

/** Forgiving search: full text first, then trigram similarity on the display name. */
/** Finds groups by name or EIN. A state, when given, narrows inside the query, so a common name in one state is not
 * crowded out of the first page by the same words elsewhere. A state typed at the end of the search ("band boosters
 * georgia") puts that state's groups first; groups with the state in their own name follow. */
export async function searchOrgs(raw: string, limit = 12, state: string | null = null): Promise<SearchHit[]> {
  const typed = state ? null : trailingState(raw.slice(0, 120));
  if (!typed) return (await findOrgs(raw, limit, state)).map(asShown);
  const inState = await findOrgs(typed.rest, limit, typed.state);
  const byWord = inState.filter((h) => h.matched !== "close");
  // A page already full of that state's groups needs no second search.
  const rest = byWord.length >= limit ? [] : await orKeep([], findOrgs(raw, limit, null), inState.length > 0);
  const seen = new Set<number>();
  return [...byWord, ...rest.filter((h) => h.matched !== "close"), ...inState, ...rest]
    .filter((h) => !seen.has(h.ein) && Boolean(seen.add(h.ein)))
    .slice(0, limit)
    .map(asShown);
}

/**
 * The slower search adds to hits already in hand, so when Postgres stops it at the time limit (57014) those hits are the
 * answer. With nothing in hand the error goes on, and the visitor is asked to add a word.
 */
async function orKeep(have: SearchHit[], more: Promise<SearchHit[]>, enough = have.length > 0): Promise<SearchHit[]> {
  try {
    return await more;
  } catch (e) {
    if (enough && isTimeout(e)) return have;
    throw e;
  }
}

/** A word hit this close to what was typed needs no close spellings under it. */
export const CLEAR_WORD_HIT = 0.6;
// The two close-spelling passes' own time limits. Together with the word search they stay inside what a visitor waits.
const CLOSE_FIRST_MS = 1500;
const CLOSE_THEN_MS = 2500;

const HIT = `o.ein, o.display_name, o.name, o.city, o.state, o.status, o.missing, o.next_due::text, o.file_by::text, o.cancel_on::text, o.ruling_ym`;

async function findOrgs(raw: string, limit: number, state: string | null): Promise<SearchHit[]> {
  const q = raw.trim().slice(0, 120);
  // A term with no letter or digit ("...", "%%") names no group, so it is answered here and never reaches the database.
  if (!/[\p{L}\p{N}]/u.test(q)) return [];
  const digits = q.replace(/[^0-9]/g, "");
  if (digits.length === 9 || (digits.length >= 7 && /^[\d\s-]+$/.test(q))) {
    return query<SearchHit>(
      `select ${HIT}, 'ein' as matched, 1 as sim from ${GROUPS} o where o.ein = $1`,
      [Number(digits)],
    );
  }
  // The folded form of what was typed ("decatur hs ptsa" for "Decatur High School PTSA"): the IRS writes most school
  // units that way, so a name that is exactly what the visitor means scores as the same name.
  const norm = normName(q) || q.toLowerCase();
  const st = state && /^[A-Z]{2}$/.test(state) ? state : null;
  // The word index keeps each IRS name's own spelling, so the query asks for both "booster" and "boosters", the long
  // and short forms of PTA, PTO and PTSA, and "hs" or "high", "ms" or "middle", "es" or "elementary". The typed text
  // itself is kept for the closeness score, so a group whose name is exactly what was typed sorts first.
  const words = wordQuery(norm);
  const typed = noApostrophe(q).toLowerCase();
  // Rows that hold every typed word always sort first, so when they alone fill the page the full answer is exactly
  // these rows. That word-index query takes a few milliseconds; the close-spelling search below takes about half a
  // second on common words, so it runs only when the words leave room on the page.
  const byWords = await query<SearchHit>(
    `with q as (select public.ts_unaccent(lower($1)) as t,
                       public.ts_unaccent(lower($5)) as typed,
                       case when $4::text is null then plainto_tsquery('simple', public.ts_unaccent($1)) else to_tsquery('simple', $4) end as ts)
     select ${HIT}, 'words' as matched,
            round(greatest(extensions.similarity(o.fold, q.t), extensions.similarity(o.fold, q.typed))::numeric, 2)::float8 as sim
     from ${GROUPS} o, q
     where o.search @@ q.ts and ($3::text is null or o.state = $3)
     order by greatest(extensions.similarity(o.fold, q.t), extensions.similarity(o.fold, q.typed)) desc, o.missing desc
     limit $2`,
    [norm, limit, st, words, typed],
  );
  if (byWords.length >= limit) return byWords;
  // A group that holds every word typed and reads much the same is what the visitor asked for ("oak grove es pta
  // atlanta"). Close spellings would only pad the page under it, at the cost of reading thousands of rows, so the
  // search stops here. This is the search the December 23 load test sent most, and the one that queued.
  if (byWords.length && (byWords[0].sim ?? 0) >= CLEAR_WORD_HIT) return byWords;
  const close = (similarity: number, ms: number) => queryWith<SearchHit>(
    `with q as (select public.ts_unaccent(lower($1)) as t,
                       public.ts_unaccent(lower($5)) as typed,
                       case when $4::text is null then plainto_tsquery('simple', public.ts_unaccent($1)) else to_tsquery('simple', $4) end as ts)
     select ${HIT},
            case when o.search @@ q.ts then 'words' else 'close' end as matched,
            round(greatest(extensions.similarity(o.fold, q.t), extensions.similarity(o.fold, q.typed))::numeric, 2)::float8 as sim
     from ${GROUPS} o, q
     where (o.search @@ q.ts
        or o.fold operator(extensions.%) q.t)
       and ($3::text is null or o.state = $3)
     order by (o.search @@ q.ts) desc,
              greatest(extensions.similarity(o.fold, q.t), extensions.similarity(o.fold, q.typed)) desc,
              o.missing desc
     limit $2`,
    [norm, limit, st, words, typed],
    { ms, similarity },
  );
  // First the closer spellings, which reads about a third of the rows. Only a search that found nothing at all, by
  // word or by close spelling, asks again at the wider setting: that is the misspelled name ("Linocln Elementary PTA").
  const first = await orKeep(byWords, close(CLOSE_FIRST, CLOSE_FIRST_MS));
  if (first.length) return first;
  return close(CLOSE_THEN, CLOSE_THEN_MS);
}

export async function releaseInfo(): Promise<{ as_of: string; counts: Record<string, number> } | null> {
  return unstable_cache(
    async () => {
      const rows = await query<{ as_of: string; counts: Record<string, number> }>(
        `select as_of::text, counts from public.data_release order by id desc limit 1`,
      );
      return rows[0] ?? null;
    },
    ["release-info"],
    { tags: ["release"] },
  )();
}
