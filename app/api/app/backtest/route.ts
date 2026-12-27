import { NextResponse } from "next/server";
import { agreement, runBacktest } from "@/lib/backtest";
import { observed } from "@/lib/telemetry";

// This build's own date rule, run over the November 16, 2025 test sample. The answer depends only on the code, so it
// is worked out once at build time. The promotion gate (scripts/promotion-gate.mjs) reads it at a new build's own
// address and promotes the build only if the count has not fallen.
export const dynamic = "force-static";

function handleGET() {
  const b = runBacktest();
  return NextResponse.json({ ...b, agreement_percent: agreement(b), source: process.env.SOURCE_HASH ?? null });
}

export const GET = observed("/api/app/backtest", handleGET);
