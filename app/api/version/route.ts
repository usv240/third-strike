import { NextResponse } from "next/server";
import { observed } from "@/lib/telemetry";

// Which source this deployment was built from: a hash of app, lib, components and content, stamped at build time.
// CI compares it with its own checkout and waits for a match before it tests the live site.
export const dynamic = "force-static";

function handleGET() {
  return NextResponse.json({ source: process.env.SOURCE_HASH ?? null });
}

export const GET = observed("/api/version", handleGET);
