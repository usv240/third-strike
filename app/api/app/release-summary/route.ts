import { NextResponse } from "next/server";
import { ownSummary } from "@/lib/release-summary";
import { RESTING_HEADERS } from "@/lib/resting";
import { observed } from "@/lib/telemetry";

// What this environment has loaded: the IRS file date, the counts and one checksum over every row. The live site reads
// the preview site's copy of this to show a build that is waiting for review (/status, "Next release").
async function handleGET() {
  try {
    const s = await ownSummary();
    if (!s) return NextResponse.json({ error: "The data is loading. Try again in a minute." }, { status: 503, headers: RESTING_HEADERS });
    return NextResponse.json(s, { headers: { "cache-control": "public, max-age=60, s-maxage=300" } });
  } catch (e) {
    console.error("release-summary", (e as { code?: string })?.code ?? "", (e as Error)?.message);
    return NextResponse.json({ error: "The data is loading. Try again in a minute." }, { status: 503, headers: RESTING_HEADERS });
  }
}

export const GET = observed("/api/app/release-summary", handleGET);
