import { apiError, apiJson, authenticate, methodNotAllowed, preflight, releaseId } from "@/lib/api";
import { LEDGER, latestRelease } from "@/lib/release";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;

async function handleGET(req: Request) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  try {
    const r = await latestRelease();
    if (!r) return apiError(404, "not_found", "No data release is loaded yet.");
    const id = releaseId(r.as_of);
    return apiJson(
      { id, bmf_date: r.bmf_date, epostcard_date: r.epostcard_date, revocation_date: r.revocation_date, efile_date: r.efile_date, as_of: r.as_of, built_at: r.built_at, ledger: LEDGER },
      caller,
      id,
    );
  } catch {
    return apiError(503, "upstream_busy", "The database is busy for a moment.", "Try again in a few seconds.");
  }
}

export const GET = observed("/api/v1/releases/latest", handleGET);

// Every other method: a JSON 405 with an Allow header.
const otherMethod = methodNotAllowed("GET");
export { otherMethod as POST, otherMethod as PUT, otherMethod as PATCH, otherMethod as DELETE };
