import { NextResponse } from "next/server";
import { z } from "zod";
import { siteOrigin, toApiOrg } from "@/lib/api";
import { countUse } from "@/lib/debate-store";
import { matchList } from "@/lib/match";
import { visitorHash } from "@/lib/visitor";

// The "Check a whole list" page sends its rows here in chunks of 50. Only names, cities, states and EINs arrive;
// the rest of the visitor's file stays on their device. Limited to 60 chunks (3,000 rows) per visitor a day.
const CHUNK = 50;
const CHUNKS_PER_DAY = 60;
export const maxDuration = 60;

const Body = z.object({
  items: z.array(z.object({ ein: z.string().max(20).optional(), name: z.string().max(200).optional(), city: z.string().max(80).optional(), state: z.string().regex(/^[A-Z]{2}$/).optional() })).min(1).max(CHUNK),
});

export async function POST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Send the rows as JSON." }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: `Send 1 to ${CHUNK} rows at a time.` }, { status: 400 });
  try {
    const use = await countUse(visitorHash(req), "list_chunk");
    if (use.mine > CHUNKS_PER_DAY) {
      return NextResponse.json({ error: "That is today's list allowance (3,000 rows). The API on the Developers page takes bigger lists." }, { status: 429 });
    }
    const site = siteOrigin(req);
    const results = await matchList(parsed.data.items);
    return NextResponse.json(
      {
        results: results.map((r) => ({
          i: r.input_index,
          confidence: r.confidence,
          match: r.match ? toApiOrg(r.match, site) : null,
          candidates: r.candidates.map((c) => toApiOrg(c, site)),
        })),
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (e) {
    console.error("match", (e as Error).name, (e as Error).message);
    return NextResponse.json({ error: "Matching is resting for a moment. Please try again." }, { status: 503 });
  }
}
