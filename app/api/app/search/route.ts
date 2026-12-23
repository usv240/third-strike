import { after, NextResponse } from "next/server";
import { countUse } from "@/lib/debate-store";
import { searchOrgs } from "@/lib/org";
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
    after(() => countUse(visitorHash(req), "search").catch(() => {}));
    return NextResponse.json(
      { results, ms: Math.round(performance.now() - t0) },
      // The same words give every visitor the same answer, and the IRS data changes monthly, so the Amplify edge keeps
      // each answer for 10 minutes: a popular search during a deadline week reaches Postgres once, not once per visitor.
      { headers: { "cache-control": "public, max-age=60, s-maxage=600, stale-while-revalidate=3600" } },
    );
  } catch (e) {
    // A search so broad that Postgres stopped it at the time limit is the visitor's cue to add a word, not a fault of the site.
    if ((e as { code?: string })?.code === "57014") {
      return NextResponse.json({ results: [], error: "That search covers too many groups. Add a word, such as the school or the city." });
    }
    return NextResponse.json({ results: [], error: "Search is resting for a moment. Please try again." }, { status: 503 });
  }
}

export const GET = observed("/api/app/search", handleGET);
