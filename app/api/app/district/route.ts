import { NextResponse } from "next/server";
import { districtGroups, MAX_ZIPS, notZips, parseZips } from "@/lib/district";
import { RESTING_HEADERS } from "@/lib/resting";
import { toCsv } from "@/lib/sheet";
import { observed } from "@/lib/telemetry";

// The school groups in a district's ZIP codes, as JSON for the page or as a CSV to keep.
async function handleGET(req: Request) {
  const url = new URL(req.url);
  const raw = url.searchParams.get("zips") ?? "";
  const zips = parseZips(raw);
  const skipped = notZips(raw);
  if (!zips.length) {
    const why = skipped.length ? `${skipped.slice(0, 3).join(", ")} ${skipped.length === 1 ? "is" : "are"} not a US ZIP code. ` : "";
    return NextResponse.json({ error: `${why}Add the ZIP codes your schools serve, up to ${MAX_ZIPS}, like 30030, 30033.` }, { status: 400 });
  }
  try {
    const { groups, total, perZip } = await districtGroups(zips);
    if (url.searchParams.get("format") === "csv") {
      const body = toCsv([["name", "city", "zip", "ein", "kind", "clearly_school"], ...groups.map((g) => [g.name, g.city, g.zip, g.ein, g.kind, g.sure ? "yes" : "check"])]);
      return new NextResponse(body, {
        headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="third-strike-school-groups-${zips.length}-zips.csv"`, "cache-control": "public, max-age=3600" },
      });
    }
    // ZIP codes that gave no school group at all, so the page can name them rather than pass over them. This reads the
    // count per ZIP code taken before the safety cap, so a ZIP code whose groups were cut is never called empty.
    const empty = zips.filter((z) => !perZip[z]);
    // `total` is every group in these ZIP codes. When it passes the cap, `groups` holds the first of them in ZIP code
    // order, `left_out` says how many are missing and `last_zip` is the ZIP code the list reaches.
    const truncated = total > groups.length;
    return NextResponse.json(
      { zips, skipped, empty, total, truncated, left_out: total - groups.length, ...(truncated ? { last_zip: groups.at(-1)?.zip ?? null } : {}), groups },
      { headers: { "cache-control": "public, max-age=3600" } },
    );
  } catch (e) {
    console.error("district", (e as { code?: string })?.code ?? "", (e as Error)?.message);
    return NextResponse.json({ error: "The district list is resting for a moment. Please try again." }, { status: 503, headers: RESTING_HEADERS });
  }
}

export const GET = observed("/api/app/district", handleGET);
