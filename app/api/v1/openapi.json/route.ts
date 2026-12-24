import { NextResponse } from "next/server";
import { methodNotAllowed, siteOrigin } from "@/lib/api";
import { openapi } from "@/lib/openapi";
import { observed } from "@/lib/telemetry";

function handleGET(req: Request) {
  return NextResponse.json(openapi(siteOrigin(req)), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
  });
}

export const GET = observed("/api/v1/openapi.json", handleGET);

// Every other method: a JSON 405 with an Allow header.
const otherMethod = methodNotAllowed("GET");
export { otherMethod as POST, otherMethod as PUT, otherMethod as PATCH, otherMethod as DELETE };
