import { apiError, apiJson, authenticate, preflight, releaseId } from "@/lib/api";
import { latestRelease, statusCounts } from "@/lib/release";

export const OPTIONS = preflight;

const CODE: Record<string, string> = {
  "All good": "all_good", "1 year missing": "one_year_missing", "2 years missing": "two_years_missing",
  "Last day passed": "last_day_passed", Cancelled: "cancelled", "No yearly form needed": "no_form_needed",
};

export async function GET(req: Request) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  const state = (new URL(req.url).searchParams.get("state") ?? "GA").toUpperCase();
  if (state !== "GA") return apiError(404, "not_found", "Georgia is loaded today. More states follow with the next releases.");
  try {
    const [rel, c] = await Promise.all([latestRelease(), statusCounts()]);
    const visible = Object.fromEntries(Object.entries(c.by_visible).map(([k, v]) => [CODE[k] ?? k, v]));
    return apiJson(
      { release: rel ? { id: releaseId(rel.as_of), as_of: rel.as_of } : null, state, total: c.total, counts_by_visible_status: visible, counts_by_status: c.by_status },
      caller,
      rel ? releaseId(rel.as_of) : undefined,
    );
  } catch {
    return apiError(503, "upstream_busy", "The database is busy for a moment.", "Try again in a few seconds.");
  }
}
