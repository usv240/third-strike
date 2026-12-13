import { NextResponse } from "next/server";
import { siteOrigin } from "@/lib/api";
import { openapi } from "@/lib/openapi";

export function GET(req: Request) {
  return NextResponse.json(openapi(siteOrigin(req)), {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" },
  });
}
