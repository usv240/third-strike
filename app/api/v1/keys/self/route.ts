import { apiError, apiJson, authenticate, methodNotAllowed, preflight } from "@/lib/api";
import { query } from "@/lib/db";
import { observed } from "@/lib/telemetry";

// Revokes the starter key that makes the call. Nothing else is needed: holding the key is the proof.
// The call is not counted against the key's daily limit.

export const OPTIONS = preflight;

async function handleDELETE(req: Request) {
  const caller = await authenticate(req, { count: false });
  if (caller instanceof Response) return caller;
  if (caller.kind === "demo") return apiError(400, "bad_request", "The shared demo key stays on for everyone.", "Starter keys from /developers can be revoked this way.");
  try {
    const [row] = await query<{ revoked_at: string }>(
      `update public.api_key set revoked_at = now() where id = $1 and revoked_at is null returning revoked_at::text`,
      [caller.id],
    );
    return apiJson({ revoked: true, revoked_at: row?.revoked_at ?? null }, null);
  } catch {
    return apiError(503, "upstream_busy", "The database is busy for a moment.", "Try again in a few seconds.");
  }
}

export const DELETE = observed("/api/v1/keys/self", handleDELETE);

// Every other method: a JSON 405 with an Allow header.
const otherMethod = methodNotAllowed("DELETE");
export { otherMethod as GET, otherMethod as POST, otherMethod as PUT, otherMethod as PATCH };
