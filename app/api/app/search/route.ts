import { after, NextResponse } from "next/server";
import { countMine } from "@/lib/debate-store";
import { isTimeout } from "@/lib/db";
import { searchOrgs } from "@/lib/org";
import { RESTING_HEADERS } from "@/lib/resting";
import { visitorHash } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// Used by the search box on the site. The public API with keys lives under /api/v1.
async function handleGET(req: Request) {
  const q = new URL(req.url).searchParams.get("q") ?? "";
  if (q.trim().length < 2) return NextResponse.json({ results: [] });
  const t0 = performance.now();
  try {
    const results = await searchOrgs(q, 10);
    // An anonymous count for the Status page, written after the answer is sent (answers served by the edge are not counted).
    after(() => countMine(visitorHash(req), "search").catch(() => {}));
    return NextResponse.json(
      { results, ms: Math.round(performance.now() - t0) },
      // The same words give every visitor the same answer, and the IRS data changes monthly, so the Amplify edge keeps
      // each answer for 10 minutes: a popular search during a deadline week reaches Postgres once, not once per visitor.
      { headers: { "cache-control": "public, max-age=60, s-maxage=600, stale-while-revalidate=3600" } },
    );
  } catch (e) {
    // A search so broad that Postgres stopped it at the time limit is the visitor's cue to add a word, not a fault of the site.
    if (isTimeout(e)) {
      return NextResponse.json({ results: [], error: "That search covers too many groups. Add a word, such as the school or the city." });
    }
    // The cause goes to the log. Six searches were answered this way on December 23, 2026 and nothing said why.
    console.error("search", (e as { code?: string })?.code ?? "", (e as Error)?.message);
    return NextResponse.json({ results: [], error: "Search is resting for a moment. Please try again." }, { status: 503, headers: RESTING_HEADERS });
  }
}

export const GET = observed("/api/app/search", handleGET);
