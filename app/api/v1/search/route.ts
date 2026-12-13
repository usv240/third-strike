import { apiError, apiJson, authenticate, preflight, releaseId, siteOrigin, toApiOrg } from "@/lib/api";
import { getOrg, searchOrgs } from "@/lib/org";

export const OPTIONS = preflight;

export async function GET(req: Request) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  const sp = new URL(req.url).searchParams;
  const q = (sp.get("q") ?? "").trim();
  const state = (sp.get("state") ?? "").trim().toUpperCase();
  const limit = Number(sp.get("limit") ?? 10);
  if (q.length < 2 || q.length > 120) return apiError(400, "bad_request", "q must be 2 to 120 characters.");
  if (!Number.isInteger(limit) || limit < 1 || limit > 25) return apiError(400, "bad_request", "limit must be a whole number from 1 to 25.");
  if (state && !/^[A-Z]{2}$/.test(state)) return apiError(400, "bad_request", "state must be a two-letter code, such as GA.");
  try {
    const hits = (await searchOrgs(q, 25)).filter((h) => !state || h.state === state).slice(0, limit);
    const orgs = (await Promise.all(hits.map((h) => getOrg(h.ein)))).filter((o) => o !== null);
    const site = siteOrigin(req);
    return apiJson({ query: q, results: orgs.map((o) => toApiOrg(o, site)) }, caller, orgs[0] ? releaseId(orgs[0].as_of) : undefined);
  } catch {
    return apiError(503, "upstream_busy", "Search is busy for a moment.", "Try again in a few seconds.");
  }
}
