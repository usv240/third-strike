import "server-only";
import { unstable_cache } from "next/cache";
import { query } from "./db";
import { normName, wordQuery } from "./match-confidence";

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

export const ORG_COLS = `o.ein, o.name, o.sort_name, o.display_name, o.city, o.state, o.zip5, o.group_exemption, o.ntee, o.ruling_ym,
  o.filing_req, o.pf_filing_req, o.acct_pd, o.latest_period, o.rule, o.missing, o.status, o.next_due::text, o.file_by::text,
  o.cancel_on::text, o.extended_last_day::text, o.revoked_on::text, o.reinstated_on::text, r.as_of::text`;

/** One group, cached for up to an hour, so a new data load shows on every card within the hour. */
export function getOrg(ein: number): Promise<Org | null> {
  return unstable_cache(
    async () => {
      const rows = await query<Org>(
        `select ${ORG_COLS} from public.org o join public.data_release r on r.id = o.release_id where o.ein = $1`,
        [ein],
      );
      return rows[0] ?? null;
    },
    ["org", String(ein)],
    { tags: ["release", `org:${ein}`], revalidate: 3600 },
  )();
}

export type SearchHit = Pick<Org, "ein" | "display_name" | "name" | "city" | "state" | "status" | "file_by" | "ruling_ym"> & {
  /** How the hit matched: the EIN, every word typed, or a close spelling only. */
  matched?: "ein" | "words" | "close";
  /** Trigram similarity of the display name to what was typed, 0 to 1. */
  sim?: number;
};

/** Forgiving search: full text first, then trigram similarity on the display name. */
/** Finds groups by name or EIN. A state, when given, narrows inside the query, so a common name in one state is not
 * crowded out of the first page by the same words elsewhere. */
export async function searchOrgs(raw: string, limit = 12, state: string | null = null): Promise<SearchHit[]> {
  const q = raw.trim().slice(0, 120);
  // A term with no letter or digit ("...", "%%") names no group, so it is answered here and never reaches the database.
  if (!/[\p{L}\p{N}]/u.test(q)) return [];
  const digits = q.replace(/[^0-9]/g, "");
  if (digits.length === 9 || (digits.length >= 7 && /^[\d\s-]+$/.test(q))) {
    return query<SearchHit>(
      `select ein, display_name, name, city, state, status, file_by::text, ruling_ym, 'ein' as matched, 1 as sim from public.org where ein = $1`,
      [Number(digits)],
    );
  }
  const norm = q
    .toLowerCase()
    .replace(/parent teacher association/g, "pta")
    .replace(/parent teacher organi[sz]ation/g, "pto")
    .replace(/boosters\b/g, "booster");
  const st = state && /^[A-Z]{2}$/.test(state) ? state : null;
  // The word index keeps each IRS name's own spelling, so the query asks for both "booster" and "boosters"
  // (and the long and short forms of PTA, PTO and PTSA). The typed text itself is kept for the closeness score,
  // so a group whose name is exactly what was typed sorts first.
  const words = wordQuery(normName(q));
  const typed = q.toLowerCase();
  // Rows that hold every typed word always sort first, so when they alone fill the page the full answer is exactly
  // these rows. That word-index query takes a few milliseconds; the close-spelling search below takes about half a
  // second on common words, so it runs only when the words leave room on the page.
  const byWords = await query<SearchHit>(
    `with q as (select public.ts_unaccent(lower($1)) as t,
                       public.ts_unaccent(lower($5)) as typed,
                       case when $4::text is null then plainto_tsquery('simple', public.ts_unaccent($1)) else to_tsquery('simple', $4) end as ts)
     select o.ein, o.display_name, o.name, o.city, o.state, o.status, o.file_by::text, o.ruling_ym, 'words' as matched,
            round(greatest(extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.t), extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.typed))::numeric, 2)::float8 as sim
     from public.org o, q
     where o.search @@ q.ts and ($3::text is null or o.state = $3)
     order by greatest(extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.t), extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.typed)) desc, o.missing desc
     limit $2`,
    [norm, limit, st, words, typed],
  );
  if (byWords.length >= limit) return byWords;
  return query<SearchHit>(
    `with q as (select public.ts_unaccent(lower($1)) as t,
                       public.ts_unaccent(lower($5)) as typed,
                       case when $4::text is null then plainto_tsquery('simple', public.ts_unaccent($1)) else to_tsquery('simple', $4) end as ts)
     select o.ein, o.display_name, o.name, o.city, o.state, o.status, o.file_by::text, o.ruling_ym,
            case when o.search @@ q.ts then 'words' else 'close' end as matched,
            round(greatest(extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.t), extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.typed))::numeric, 2)::float8 as sim
     from public.org o, q
     where (o.search @@ q.ts
        or public.ts_unaccent(lower(o.display_name)) operator(extensions.%) q.t)
       and ($3::text is null or o.state = $3)
     order by (o.search @@ q.ts) desc,
              greatest(extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.t), extensions.similarity(public.ts_unaccent(lower(o.display_name)), q.typed)) desc,
              o.missing desc
     limit $2`,
    [norm, limit, st, words, typed],
  );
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
