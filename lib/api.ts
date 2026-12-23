import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { query } from "./db";
import { businessDayOnOrAfter } from "./date-rule";
import { cardCopy, checkFirstStep, opensAhead, opensOn, timeline } from "./explain";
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
  "access-control-expose-headers": "x-ratelimit-limit, x-ratelimit-remaining, x-ratelimit-reset, x-data-release, x-request-id",
};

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
    { status, headers: { ...CORS, "cache-control": "private, no-store", "x-request-id": id, ...extra } },
  );
}

export function apiJson(body: unknown, caller: ApiCaller | null, release?: number, status = 200): NextResponse {
  const h: Record<string, string> = { ...CORS, "cache-control": "private, no-store", "x-request-id": requestId() };
  if (caller) {
    h["x-ratelimit-limit"] = String(caller.limit);
    h["x-ratelimit-remaining"] = String(Math.max(0, caller.remaining));
    h["x-ratelimit-reset"] = String(caller.reset);
  }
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
    if (!m) return apiError(401, "unauthorized", "That key is not in the right shape.", "Keys look like ts_live_xxxxxxxx_...; get one on /developers.");
    const [row] = await query<{ id: string; daily_limit: number; ok: boolean }>(
      `select id, daily_limit, (revoked_at is null and expires_at > now() and hash = $2) as ok from public.api_key where prefix = $1`,
      [m[1], hashKey(key)],
    );
    if (!row || !row.ok) return apiError(401, "unauthorized", "That key is unknown or has expired.", "Starter keys last 30 days. Get a new one on /developers.");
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
    revocation: { revoked_on: o.revoked_on, reinstated_on: o.reinstated_on },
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
];
