import { z } from "zod";
import { apiError, apiJson, authenticate, methodNotAllowed, preflight, siteOrigin, toApiOrg } from "@/lib/api";
import { MAX_BATCH, matchList } from "@/lib/match";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;
export const maxDuration = 60;

const Item = z.object({
  ein: z.union([z.string().max(20), z.number().int()]).optional().nullable(),
  name: z.string().max(200).optional().nullable(),
  city: z.string().max(80).optional().nullable(),
  state: z.string().max(2).optional().nullable(),
});
const Body = z.object({ items: z.array(Item).min(1) });

async function handlePOST(req: Request) {
  const caller = await authenticate(req);
  if (caller instanceof Response) return caller;
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return apiError(400, "bad_request", "Send JSON: { items: [{ ein?, name?, city?, state? }] }.");
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return apiError(400, "bad_request", `items: ${parsed.error.issues[0]?.message ?? "check the shape"}.`);
  if (parsed.data.items.length > MAX_BATCH) return apiError(413, "too_large", `Send up to ${MAX_BATCH} items at a time.`, "Split the list into smaller requests.");
  try {
    const site = siteOrigin(req);
    const results = await matchList(parsed.data.items);
    return apiJson(
      {
        results: results.map((r) => ({
          input_index: r.input_index,
          confidence: r.confidence,
          match: r.match ? toApiOrg(r.match, site) : null,
          candidates: r.candidates.map((c) => toApiOrg(c, site)),
        })),
      },
      caller,
    );
  } catch {
    return apiError(503, "upstream_busy", "The database is busy for a moment.", "Try again in a few seconds.");
  }
}

export const POST = observed("/api/v1/batch", handlePOST);

// Every other method: a JSON 405 with an Allow header.
const otherMethod = methodNotAllowed("POST");
export { otherMethod as GET, otherMethod as PUT, otherMethod as PATCH, otherMethod as DELETE };
