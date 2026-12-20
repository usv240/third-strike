import { NextResponse } from "next/server";

// Which source this deployment was built from: a hash of app, lib, components and content, stamped at build time.
// CI compares it with its own checkout and waits for a match before it tests the live site.
export const dynamic = "force-static";

export function GET() {
  return NextResponse.json({ source: process.env.SOURCE_HASH ?? null });
}
