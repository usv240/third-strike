import { apiError, apiJson, authenticate, preflight, releaseId } from "@/lib/api";
import { PART_RULE, coverage } from "@/lib/coverage";
import { latestRelease } from "@/lib/release";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;

// Which states are loaded and how much of each. Georgia holds every group in its IRS file; every other state holds the
// groups pipeline/build_national.py keeps. The IRS watch compares its national rebuild with this, state by state.
async function handleGET(req: Request) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  try {
    const [c, rel] = await Promise.all([coverage(), latestRelease()]);
    // "XX" holds the few groups the IRS file gives no state: listed so the counts add up, not counted as a state.
    const states = [...c.full, ...c.part, ...c.loose].map((r) => ({ ...r, as_of: c.asOf[r.state] ?? null }));
    return apiJson(
      { total: c.total, part_groups: c.partGroups, part_as_of: c.partAsOf, loaded_in_part: `the ${PART_RULE}`, states: states.sort((a, b) => a.state.localeCompare(b.state)) },
      caller,
      rel ? releaseId(rel.as_of) : undefined,
    );
  } catch {
    return apiError(503, "upstream_busy", "The database is busy for a moment.", "Try again in a few seconds.");
  }
}

export const GET = observed("/api/v1/coverage", handleGET);
