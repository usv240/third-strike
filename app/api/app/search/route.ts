import { NextResponse } from "next/server";
import { searchOrgs } from "@/lib/org";

// Used by the search box on the site. The public API with keys lives under /api/v1.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  if (q.trim().length < 2) return NextResponse.json({ results: [] });
  const t0 = performance.now();
  try {
    const results = await searchOrgs(q, 10);
    return NextResponse.json(
      { results, ms: Math.round(performance.now() - t0) },
      { headers: { "cache-control": "private, max-age=60" } },
    );
  } catch {
    return NextResponse.json({ results: [], error: "Search is resting for a moment. Please try again." }, { status: 503 });
  }
}
