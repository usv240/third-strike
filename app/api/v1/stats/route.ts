import { apiError, apiJson, authenticate, preflight, releaseId } from "@/lib/api";
import { latestRelease, statusCounts } from "@/lib/release";
import { PART_RULE, stateLoad } from "@/lib/coverage";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;

const CODE: Record<string, string> = {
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
    if (!load) return apiError(404, "not_found", `No groups from ${state} are loaded.`);
    const [rel, c] = await Promise.all([latestRelease(), statusCounts(state)]);
    const visible = Object.fromEntries(Object.entries(c.by_visible).map(([k, v]) => [CODE[k] ?? k, v]));
    return apiJson(
      {
        release: rel ? { id: releaseId(rel.as_of), as_of: rel.as_of } : null, state, total: c.total,
        // full: every group in the state's IRS file; part: the groups the national load keeps (see `loaded`).
        scope: load.scope, in_irs_file: load.in_irs_file,
        loaded: load.scope === "full" ? "every group in the IRS file" : `the ${PART_RULE}`,
        counts_by_visible_status: visible, counts_by_status: c.by_status,
      },
      caller,
      rel ? releaseId(rel.as_of) : undefined,
    );
  } catch {
    return apiError(503, "upstream_busy", "The database is busy for a moment.", "Try again in a few seconds.");
  }
}

export const GET = observed("/api/v1/stats", handleGET);
