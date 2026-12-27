import { after, NextResponse } from "next/server";
import { z } from "zod";
import { siteOrigin, toApiOrg } from "@/lib/api";
import { nameReaderOn, rowsToRead, suggest } from "@/lib/ai/name-reader";
import { countMine, countUse } from "@/lib/debate-store";
import { matchList, nameLookups, type MatchInput, type MatchResult } from "@/lib/match";
import { RESTING_HEADERS } from "@/lib/resting";
import { visitorHash } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// The "Check a whole list" page sends its rows here in chunks of 50. Only names, cities, states and EINs arrive;
// the rest of the visitor's file stays on their device. A row with an EIN is one index lookup and is always free, so the
// presets and the district page never use the allowance; rows looked up by name are limited to 3,000 per visitor a day.
const CHUNK = 50;
const NAMES_PER_DAY = 3000;
export const maxDuration = 60;

const Body = z.object({
  items: z.array(z.object({ ein: z.string().max(20).optional(), name: z.string().max(200).optional(), city: z.string().max(80).optional(), state: z.string().regex(/^[A-Z]{2}$/).optional() })).min(1).max(CHUNK),
});

// The AI's one job here, off unless AI_NAME_READER=on: for a row the rules were not sure of, a model reads the typed
// name beside the groups the database found and names one of them, or none. Its answer is shown as a suggestion; it
// never sets the match or how sure the rules were, and a person picks. See lib/ai/name-reader.ts.
const READS_PER_VISITOR_PER_DAY = 60;
const READS_SITE_PER_DAY = 400;

async function suggestions(v: Buffer, items: MatchInput[], results: MatchResult[]): Promise<Map<number, number> | null> {
  if (!nameReaderOn()) return null;
  const none = new Map<number, number>();
  const rows = rowsToRead(items, results);
  if (!rows.length) return none;
  try {
    const use = await countUse(v, "name_reader");
    if (use.mine > READS_PER_VISITOR_PER_DAY || use.site > READS_SITE_PER_DAY) return none;
  } catch {
    return none;
  }
  const r = await suggest(rows);
  console.info("name-reader", JSON.stringify({ rows: rows.length, suggested: r.suggestions.length, ms: r.ms, model: r.usage?.model ?? null, cost_usd: r.usage?.cost_usd ?? null, error: r.error }));
  return new Map(r.suggestions.map((s) => [s.i, s.ein]));
}

async function handlePOST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Send the rows as JSON." }, { status: 400 });
  }
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: `Send 1 to ${CHUNK} rows at a time.` }, { status: 400 });
  try {
    const v = visitorHash(req);
    after(() => countMine(v, "list_chunk").catch(() => {}));
    const names = nameLookups(parsed.data.items);
    if (names > 0) {
      const mine = await countMine(v, "list_name", names);
      if (mine > NAMES_PER_DAY) {
        return NextResponse.json(
          { error: "That is today's allowance for rows looked up by name (3,000). Rows with an EIN still check, and the API on the Developers page takes bigger lists." },
          { status: 429 },
        );
      }
    }
    const site = siteOrigin(req);
    const results = await matchList(parsed.data.items);
    const read = await suggestions(v, parsed.data.items, results);
    return NextResponse.json(
      {
        results: results.map((r) => {
          const pick = read ? r.candidates.find((c) => c.ein === read.get(r.input_index)) : undefined;
          return {
            i: r.input_index,
            confidence: r.confidence,
            match: r.match ? toApiOrg(r.match, site) : null,
            candidates: r.candidates.map((c) => toApiOrg(c, site)),
            // Only with the name reader on: the EIN of the group the model named, always one of `candidates`.
            ...(read ? { suggested: pick ? toApiOrg(pick, site).ein : null } : {}),
          };
        }),
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (e) {
    console.error("match", (e as { code?: string })?.code ?? "", (e as Error)?.message);
    return NextResponse.json({ error: "Matching is resting for a moment. Please try again." }, { status: 503, headers: RESTING_HEADERS });
  }
}

export const POST = observed("/api/app/match", handlePOST);
