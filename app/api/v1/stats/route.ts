import { apiError, apiJson, authenticate, methodNotAllowed, preflight, releaseId } from "@/lib/api";
import { CANCELLED_NOTE, cancelledCounts, latestRelease, statusCounts } from "@/lib/release";
import { NO_STATE, NO_STATE_LABEL, PART_RULE, stateLoad } from "@/lib/coverage";
import type { VISIBLE_STATUS_CODES } from "@/lib/openapi";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;

// Each code is one the OpenAPI document lists for visible_status.
const CODE: Record<string, (typeof VISIBLE_STATUS_CODES)[number]> = {
  "All good": "all_good", "1 year missing": "one_year_missing", "2 years missing": "two_years_missing",
  "Last day passed": "last_day_passed", "Check the IRS record": "check_irs_record", Cancelled: "cancelled", "No yearly form needed": "no_form_needed",
};

async function handleGET(req: Request) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  const state = (new URL(req.url).searchParams.get("state") ?? "GA").toUpperCase();
  if (!/^[A-Z]{2}$/.test(state)) return apiError(400, "bad_request", "state is a two-letter code, such as GA or CA.");
  try {
    const load = await stateLoad(state);
    if (!load) return apiError(404, "not_found", `No groups from ${state} are loaded.`, "GET /api/v1/coverage lists every code that is loaded.");
    const [rel, c, gone] = await Promise.all([latestRelease(), statusCounts(state), cancelledCounts(state)]);
    const visible = Object.fromEntries(Object.entries(c.by_visible).map(([k, v]) => [CODE[k] ?? k, v]));
    return apiJson(
      {
        release: rel ? { id: releaseId(rel.as_of), as_of: rel.as_of } : null, state,
        // "XX" is the code /api/v1/coverage lists for groups with no US state on file; the label says so in words.
        ...(state === NO_STATE ? { label: NO_STATE_LABEL } : {}),
        total: c.total,
        // full: every group in the state's IRS file; part: the groups the national load keeps (see `loaded`).
        scope: load.scope, in_irs_file: load.in_irs_file,
        loaded: load.scope === "full" ? "every group in the IRS file" : `the ${PART_RULE}`,
        counts_by_visible_status: visible, counts_by_status: c.by_status,
        // Groups that have left the master file: looked up by EIN or name like any other, counted here on their own.
        cancelled_recently: { ...gone, note: CANCELLED_NOTE },
      },
      caller,
      rel ? releaseId(rel.as_of) : undefined,
    );
  } catch {
    return apiError(503, "upstream_busy", "The database is busy for a moment.", "Try again in a few seconds.");
  }
}

export const GET = observed("/api/v1/stats", handleGET);

// Every other method: a JSON 405 with an Allow header.
const otherMethod = methodNotAllowed("GET");
export { otherMethod as POST, otherMethod as PUT, otherMethod as PATCH, otherMethod as DELETE };
