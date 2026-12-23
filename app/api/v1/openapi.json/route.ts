import { NextResponse } from "next/server";
import { siteOrigin } from "@/lib/api";
import { openapi } from "@/lib/openapi";
import { observed } from "@/lib/telemetry";

function handleGET(req: Request) {
  return NextResponse.json(openapi(siteOrigin(req)), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
  });
}

export const GET = observed("/api/v1/openapi.json", handleGET);
