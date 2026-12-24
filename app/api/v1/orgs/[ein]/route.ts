import { apiError, apiJson, authenticate, methodNotAllowed, parseEin, preflight, releaseId, siteOrigin, toApiOrg } from "@/lib/api";
import { getOrg } from "@/lib/org";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;

async function handleGET(req: Request, ctx: RouteContext<"/api/v1/orgs/[ein]">) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  const ein = parseEin((await ctx.params).ein);
  if (!ein) return apiError(400, "bad_request", "ein must be an EIN of 9 digits, with or without the dash (leading zeros may be left off, so 7 or 8 digits also work), or the word sample.");
  try {
    const o = await getOrg(ein);
    if (!o) return apiError(404, "not_found", "No group with that EIN is in the IRS files for the states loaded so far.", "Try GET /api/v1/search?q=<name>.");
    return apiJson(toApiOrg(o, siteOrigin(req)), caller, releaseId(o.as_of));
  } catch {
    return apiError(503, "upstream_busy", "The database is busy for a moment.", "Try again in a few seconds.");
  }
}

export const GET = observed("/api/v1/orgs/[ein]", handleGET);

// Every other method: a JSON 405 with an Allow header.
const otherMethod = methodNotAllowed("GET");
export { otherMethod as POST, otherMethod as PUT, otherMethod as PATCH, otherMethod as DELETE };
