import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "./db";
import { businessDayOnOrAfter } from "./date-rule";
import { backdatingEnds, cancelledGroup, cardCopy, checkFirstStep, opensAhead, opensOn, recordKind, timeline } from "./explain";
import { addMonthsDay, daysUntil, formatEin, slugFor, SAMPLE_EIN } from "./format";
import { VISIBLE, type Org } from "./org";
import { ruleFromRecord } from "./tamper-attacks";
import { visitorHash } from "./visitor";

// The public API under /api/v1 and /api/mcp: starter keys, limits, errors and the Org shape.
// Every keyed response is private and never stored at the edge, since the edge cache key cannot carry the key.

export const STARTER_DAILY = 200;
export const STARTER_DAYS = 30;
export const DEMO_KEY = "ts_demo_shared";
export const DEMO_DAILY = 300;
export const KEYS_PER_VISITOR = 3;

const BURST_PER_SECOND = 10;
const burst = new Map<string, { second: number; n: number }>();

export type ApiCaller = { kind: "starter" | "demo"; id: string; limit: number; remaining: number; reset: number };

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
  "access-control-expose-headers": "x-ratelimit-limit, x-ratelimit-remaining, x-ratelimit-reset, x-data-release, x-request-id, www-authenticate, retry-after, allow",
};

/** What a 401 carries in WWW-Authenticate: keys travel as bearer tokens in the Authorization header (RFC 6750). */
export const WWW_AUTHENTICATE = 'Bearer realm="Third Strike API"';
/** The same, for a key that was sent and is not good: unknown, expired, revoked or in the wrong shape. */
const WWW_AUTHENTICATE_BAD_KEY = `${WWW_AUTHENTICATE}, error="invalid_token"`;

/** Where every endpoint and its method is listed, for the `next` line of a 404 or a 405. */
const SEE_SPEC = "GET /api/v1/openapi.json lists every endpoint and its method.";

export function requestId(): string {
  return `req_${randomBytes(4).toString("hex")}`;
}

function nextUtcMidnight(): number {
  const d = new Date();
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) / 1000);
}

export function apiError(status: number, code: string, message: string, next?: string, extra: Record<string, string> = {}): NextResponse {
  const id = requestId();
  return NextResponse.json(
    { error: { code, message, ...(next ? { next } : {}), request_id: id } },
    // Every 401 names the scheme to use; a caller can pass a fuller value in `extra`.
    { status, headers: { ...CORS, "cache-control": "private, no-store", "x-request-id": id, ...(status === 401 ? { "www-authenticate": WWW_AUTHENTICATE } : {}), ...extra } },
  );
}

/** A path under /api/v1 that no endpoint serves, on any method: a 404 in the API's one error shape. */
export function apiNotFound(): NextResponse {
  return apiError(404, "not_found", "No endpoint lives at this path.", SEE_SPEC);
}

/**
 * The answer to a method an endpoint leaves out: a 405 in the API's one error shape, with an Allow header.
 * Give the methods the endpoint serves; a route exports the result under each of the other method names.
 * HEAD is listed with GET, since Next.js answers HEAD from the GET handler.
 */
export function methodNotAllowed(...serves: ("GET" | "POST" | "DELETE")[]): () => NextResponse {
  const allow = [...serves.flatMap((m) => (m === "GET" ? ["GET", "HEAD"] : [m])), "OPTIONS"].join(", ");
  return () => apiError(405, "method_not_allowed", `This endpoint takes ${serves.join(" or ")}.`, SEE_SPEC, { allow });
}

/**
 * The rate-limit headers of a keyed reply, the same on REST and MCP. `counted: false` is for a call that was not
 * counted against the key (the MCP handshake): it carries the limit and the reset time, and leaves out the remaining
 * count, which that call did not read.
 */
export function rateLimitHeaders(caller: ApiCaller, counted = true): Record<string, string> {
  return {
    "x-ratelimit-limit": String(caller.limit),
    ...(counted ? { "x-ratelimit-remaining": String(Math.max(0, caller.remaining)) } : {}),
    "x-ratelimit-reset": String(caller.reset),
  };
}

export function apiJson(body: unknown, caller: ApiCaller | null, release?: number, status = 200): NextResponse {
  const h: Record<string, string> = { ...CORS, "cache-control": "private, no-store", "x-request-id": requestId() };
  if (caller) Object.assign(h, rateLimitHeaders(caller));
  if (release) h["x-data-release"] = String(release);
  return NextResponse.json(body, { status, headers: h });
}

export function preflight(): NextResponse {
  return new NextResponse(null, { status: 204, headers: { ...CORS, "access-control-max-age": "86400" } });
}

export function hashKey(key: string): Buffer {
  return createHash("sha256").update(key).digest();
}

/** Creates a starter key and returns it once. Only its hash is kept. */
export async function createStarterKey(): Promise<{ key: string; expires_at: string; daily_limit: number }> {
  const prefix = randomBytes(4).toString("hex");
  const secret = randomBytes(18).toString("base64url");
  const key = `ts_live_${prefix}_${secret}`;
  const [row] = await query<{ expires_at: string }>(
    `insert into public.api_key (prefix, hash, daily_limit, expires_at)
     values ($1, $2, $3, now() + make_interval(days => $4)) returning expires_at::text`,
    [prefix, hashKey(key), STARTER_DAILY, STARTER_DAYS],
  );
  return { key, expires_at: row.expires_at, daily_limit: STARTER_DAILY };
}

/** Checks the bearer key and counts the call. Returns the caller, or an error response to send as is. */
export async function authenticate(req: Request, opts: { count?: boolean } = {}): Promise<ApiCaller | NextResponse> {
  const count = opts.count ?? true;
  const header = req.headers.get("authorization") ?? "";
  const key = header.replace(/^Bearer\s+/i, "").trim();
  if (!key) return apiError(401, "unauthorized", "Send a key in the Authorization header: Bearer ts_live_...", "Get a free starter key on /developers.");

  const reset = nextUtcMidnight();
  let caller: ApiCaller;
  if (key === DEMO_KEY && !count) {
    return { kind: "demo", id: "demo", limit: DEMO_DAILY, remaining: DEMO_DAILY, reset };
  }
  if (key === DEMO_KEY) {
    const v = visitorHash(req);
    const [u] = await query<{ count: number }>(
      `insert into public.visitor_usage (visitor_hash, day, feature, count) values ($1, current_date, 'api_demo', 1)
       on conflict (visitor_hash, day, feature) do update set count = public.visitor_usage.count + 1 returning count`,
      [v],
    );
    caller = { kind: "demo", id: v.toString("hex").slice(0, 16), limit: DEMO_DAILY, remaining: DEMO_DAILY - u.count, reset };
  } else {
    const m = /^ts_live_([0-9a-f]{8})_[A-Za-z0-9_-]{10,}$/.exec(key);
    if (!m) return apiError(401, "unauthorized", "That key is not in the right shape.", "Keys look like ts_live_xxxxxxxx_...; get one on /developers.", { "www-authenticate": WWW_AUTHENTICATE_BAD_KEY });
    const [row] = await query<{ id: string; daily_limit: number; ok: boolean }>(
      `select id, daily_limit, (revoked_at is null and expires_at > now() and hash = $2) as ok from public.api_key where prefix = $1`,
      [m[1], hashKey(key)],
    );
    if (!row || !row.ok) return apiError(401, "unauthorized", "That key is unknown or has expired.", "Starter keys last 30 days. Get a new one on /developers.", { "www-authenticate": WWW_AUTHENTICATE_BAD_KEY });
    if (!count) return { kind: "starter", id: row.id, limit: row.daily_limit, remaining: row.daily_limit, reset };
    const [u] = await query<{ count: number }>(
      `with u as (insert into public.api_usage (key_id, day, count) values ($1, current_date, 1)
         on conflict (key_id, day) do update set count = public.api_usage.count + 1 returning count)
       , t as (update public.api_key set last_used_at = now() where id = $1)
       select count from u`,
      [row.id],
    );
    caller = { kind: "starter", id: row.id, limit: row.daily_limit, remaining: row.daily_limit - u.count, reset };
  }

  if (caller.remaining < 0) {
    const next = caller.kind === "demo"
      ? `Get your own free starter key, 200 calls a day, at ${siteOrigin(req)}/developers. Or try again after 00:00 UTC.`
      : "Try again after 00:00 UTC.";
    return apiError(429, "rate_limited", `This key has used its ${caller.limit} calls for today.`, next, {
      "retry-after": String(Math.max(1, reset - Math.floor(Date.now() / 1000))),
    });
  }
  const sec = Math.floor(Date.now() / 1000);
  const b = burst.get(caller.id);
  if (b && b.second === sec) {
    if (++b.n > BURST_PER_SECOND) return apiError(429, "rate_limited", "More than 10 requests in one second.", "Wait a second and try again.", { "retry-after": "1" });
  } else {
    burst.set(caller.id, { second: sec, n: 1 });
    if (burst.size > 5000) burst.clear();
  }
  return caller;
}

export function parseEin(input: string | number): number | null {
  // A leading "EIN", "EIN:" or "EIN #" is the label, not part of the number.
  const raw = String(input).trim().replace(/^ein\s*[:#]?\s*/i, "");
  if (raw.toLowerCase() === "sample") return SAMPLE_EIN;
  const d = raw.replace(/[^0-9]/g, "");
  if (d.length < 7 || d.length > 9 || d.length !== raw.replace(/[-\s]/g, "").length) return null;
  const n = Number(d);
  return n > 0 ? n : null;
}

const VISIBLE_CODE: Record<string, string> = {
  "All good": "all_good",
  "1 year missing": "one_year_missing",
  "2 years missing": "two_years_missing",
  "Last day passed": "last_day_passed",
  "Check the IRS record": "check_irs_record",
  Cancelled: "cancelled",
  "No yearly form needed": "no_form_needed",
};

function requiredForm(o: Org): string {
  if (o.pf_filing_req === 1) return "990-PF";
  if (o.filing_req === 2) return "990-N";
  if (o.filing_req === 1) return "990 or 990-EZ";
  return "none";
}

function period(p: number | null): string | null {
  if (!p) return null;
  return `${Math.floor(p / 100)}-${String(p % 100).padStart(2, "0")}`;
}

export function releaseId(asOf: string): number {
  return Number(asOf.slice(0, 7).replace("-", ""));
}

// A group past its last day gets the check-then-reapply steps, not a filing verdict, so it has no second opinion.
const DEBATABLE = new Set(["one", "two", "two_recent"]);

/** The public Org object, as documented in the OpenAPI spec. */
export function toApiOrg(o: Org, site: string) {
  const visible = VISIBLE[o.status] ?? "All good";
  const slug = slugFor(o.ein);
  const host = site.replace(/^https?:\/\//, "");
  const copy = cardCopy(o);
  return {
    ein: o.ein === SAMPLE_EIN ? "00-1234567" : formatEin(o.ein),
    name: o.display_name,
    legal_name: o.name,
    city: o.city,
    state: o.state,
    zip: o.zip5,
    status: o.status,
    visible_status: VISIBLE_CODE[visible],
    status_label: visible,
    missing_years: o.missing,
    verdict: DEBATABLE.has(o.status) ? ruleFromRecord(o) : null,
    check_first_step: DEBATABLE.has(o.status) ? checkFirstStep(o) : null,
    note: copy.note,
    filing: {
      required_form: requiredForm(o),
      rule: o.rule,
      latest_period: period(o.latest_period),
      file_by: o.file_by,
      opens_on: o.next_due ? opensOn(o.next_due) : null,
      open_now: o.next_due ? opensAhead(o) === null : null,
      // Form 8868 gives 990 and 990-EZ filers six more months; the e-Postcard has no extension.
      file_by_extended: o.next_due && (o.filing_req === 1 || !!o.pf_filing_req) ? businessDayOnOrAfter(addMonthsDay(o.next_due, 6)) : null,
      cancel_on: o.cancel_on,
      extended_last_day: o.extended_last_day,
      days_left: o.file_by ? daysUntil(o.file_by) : null,
    },
    // Why a record reads "Check the IRS record": the two IRS lists disagree, no date to count from, or a third due date long past.
    record_to_check: o.status === "unclear" ? recordKind(o) : null,
    revocation: {
      revoked_on: o.revoked_on,
      posted_on: o.posted_on ?? null,
      reinstated_on: o.reinstated_on,
      // For a group the IRS has cancelled that has left its master file: the 15 months for the simpler backdating request.
      backdating_until: cancelledGroup(o) ? backdatingEnds(o) : null,
      backdating_open: cancelledGroup(o) ? o.status === "revoked_window" : null,
      times_cancelled: o.times_cancelled ?? null,
    },
    group_exemption: o.group_exemption ? String(o.group_exemption).padStart(4, "0") : null,
    ruling_year: o.ruling_ym ? Math.floor(o.ruling_ym / 100) : null,
    links: {
      page: `${site}/org/${slug}`,
      calendar: o.file_by ? `${site}/feeds/org/${slug}.ics` : null,
      subscribe: o.file_by ? `webcal://${host}/feeds/org/${slug}.ics` : null,
      report: `${site}/about?ein=${slug}&kind=wrong_date#feedback`,
      irs_teos: o.ein === SAMPLE_EIN ? null : `https://apps.irs.gov/app/eos/details/?ein=${String(o.ein).padStart(9, "0")}`,
    },
    release: { id: releaseId(o.as_of), as_of: o.as_of },
  };
}

export function toApiTimeline(o: Org) {
  return {
    ein: o.ein === SAMPLE_EIN ? "00-1234567" : formatEin(o.ein),
    years: timeline(o).map((c) => ({
      tax_year: Number(c.year),
      state: c.kind === "last" ? "last_day" : c.kind,
      detail: c.detail,
    })),
  };
}

export function siteOrigin(req: Request): string {
  return (process.env.SITE_URL ?? new URL(req.url).origin).replace(/\/$/, "");
}

export const RULES = [
  {
    id: "A",
    applies_to: "Groups with at least one yearly form on record",
    text: "The yearly form is due on the 15th day of the 5th month after the tax year ends. Three missing years in a row cancel the status automatically, on the due date of the third missing year.",
    due_date_formula: "for each of the 3 tax years after the latest filed one, the 15th day of the 5th month after that year ends; the third is the cancel date",
  },
  {
    id: "B",
    applies_to: "Groups with no yearly form on record",
    text: "The first form is due for the first tax year that ends in or after the month the IRS recognised the group. Three missing years from that first year cancel the status, on the due date of the third.",
    due_date_formula: "the first accounting-period end on or after the ruling month is year 1; due dates are the 15th day of the 5th month after the period ends, in years 1, 2 and 3",
  },
  {
    id: "R",
    applies_to: "Groups the IRS reinstated after a cancellation, with no yearly form on record for the tax year of the reinstatement or a later one",
    text: "The count of three years starts again with the tax year in which the IRS approved the reinstatement (Rev. Proc. 2014-11, section 9.01). The approval month is the later of the reinstatement date on the IRS list of cancelled groups and the ruling month in the master file. A ruling month later than the cancellation is such an approval, also when the list shows no reinstatement date yet.",
    due_date_formula: "the first accounting-period end on or after the approval month is year 1; due dates are the 15th day of the 5th month after the period ends, in years 1, 2 and 3",
  },
];

/** The records the three rules leave open, and the groups read from the IRS list of cancelled groups. Published with the rules. */
export const RECORD_RULES = [
  {
    id: "extension",
    status: "any group that files Form 990, 990-EZ or 990-PF",
    text: "Form 8868, filed by the due date, gives six more months. The extended day moves to the next business day like any other. The e-Postcard (Form 990-N) has no extension.",
  },
  {
    id: "last_day_passed",
    status: "two_recent, three_pending",
    text: "The third due date has passed. two_recent: it passed after the IRS file date, so the file cannot show yet whether the form went in. three_pending: it passed on or before the file date, up to 365 days before it. The IRS posts the cancellation a few months later.",
  },
  {
    id: "stale",
    status: "unclear",
    text: "The third due date is more than 365 days before the IRS file date and the group is still in the master file. The IRS posts nine cancellations in ten within 271 days, so the record is more likely behind than the group about to be cancelled. Many such groups file through a parent organization.",
  },
  {
    id: "lists_disagree",
    status: "unclear",
    text: "The IRS list of cancelled groups shows a cancellation with no reinstatement date, no later form and no later ruling month, and the master file, which holds only groups the IRS treats as exempt, still lists the group. Nothing in the files dates a new count, so no dates are given.",
  },
  {
    id: "no_date",
    status: "unclear",
    text: "The group must file, and the files hold no yearly form and no ruling month for it, so there is no date to count from.",
  },
  {
    id: "cancelled",
    status: "revoked_window, revoked",
    text: "A group on the IRS list of cancelled groups, posted in the 36 months before the IRS file date, with no reinstatement date, that has left the master file. revoked_window while a request for backdating is inside 15 months of the day the IRS posted the cancellation (Rev. Proc. 2014-11, sections 4 and 5); revoked after that day, when sections 6 and 7 apply. A group still in the master file never reads as cancelled.",
  },
  {
    id: "not_required",
    status: "not_required",
    text: "The IRS filing code shows no yearly form of the group's own: churches, government units, and chapters on a parent's group return (filing code 03).",
  },
];
