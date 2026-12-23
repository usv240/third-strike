import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { signingReady, verifyText } from "@/lib/sign";
import { observed } from "@/lib/telemetry";

// The weekly IRS watch runs on AWS: EventBridge Scheduler starts a Lambda function every Monday, which reads the IRS
// posting dates, rebuilds every Georgia group when a file is newer, and signs its report with the site's KMS key.
// This route stores a report only when that signature checks out against the key's public half, so a report
// nobody signed never reaches /status. Each report is kept as written.

async function handlePOST(req: Request) {
  if (!signingReady()) return NextResponse.json({ error: "not_ready" }, { status: 503 });
  let body: { report?: unknown; signature?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send { report, signature }." }, { status: 400 });
  }
  if (typeof body.report !== "string" || typeof body.signature !== "string" || body.report.length > 200_000 || body.signature.length > 200) {
    return NextResponse.json({ error: "Send { report, signature }." }, { status: 400 });
  }
  let ok = false;
  try {
    ok = await verifyText(body.report, body.signature);
  } catch {
    ok = false;
  }
  if (!ok) {
    console.log(JSON.stringify({ ev: "irs_watch_refused", reason: "signature" }));
    return NextResponse.json({ error: "The signature does not match the site's key." }, { status: 401 });
  }
  let report: { checked_at?: string; files?: unknown };
  try {
    report = JSON.parse(body.report);
  } catch {
    return NextResponse.json({ error: "The report is not JSON." }, { status: 400 });
  }
  const at = Date.parse(report.checked_at ?? "");
  if (!Number.isFinite(at) || !Array.isArray(report.files)) return NextResponse.json({ error: "The report has no checked_at or files." }, { status: 400 });
  try {
    const rows = await query<{ checked_at: string }>(
      `insert into public.irs_watch_run (checked_at, report, signature) values ($1, $2, $3)
       on conflict (checked_at) do nothing returning checked_at::text`,
      [new Date(at).toISOString(), body.report, body.signature],
    );
    console.log(JSON.stringify({ ev: "irs_watch_stored", checked_at: report.checked_at, stored: rows.length === 1 }));
    return NextResponse.json({ stored: rows.length === 1 }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("irs_watch", (e as Error).name, (e as Error).message);
    return NextResponse.json({ error: "The database is busy for a moment." }, { status: 503 });
  }
}

export const POST = observed("/api/app/irs-watch", handlePOST);
