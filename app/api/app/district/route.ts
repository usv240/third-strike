import { NextResponse } from "next/server";
import { districtGroups, MAX_ZIPS, parseZips } from "@/lib/district";
import { toCsv } from "@/lib/sheet";

// The school groups in a district's ZIP codes, as JSON for the page or as a CSV to keep.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const zips = parseZips(url.searchParams.get("zips") ?? "");
  if (!zips.length) return NextResponse.json({ error: `Add the ZIP codes your schools serve, up to ${MAX_ZIPS}, like 30030, 30033.` }, { status: 400 });
  try {
    const groups = await districtGroups(zips);
    if (url.searchParams.get("format") === "csv") {
      const body = toCsv([["name", "city", "zip", "ein", "kind"], ...groups.map((g) => [g.name, g.city, g.zip, g.ein, g.kind])]);
      return new NextResponse(body, {
        headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="third-strike-school-groups-${zips.length}-zips.csv"`, "cache-control": "public, max-age=3600" },
      });
    }
    return NextResponse.json({ zips, groups }, { headers: { "cache-control": "public, max-age=3600" } });
  } catch (e) {
    console.error("district", (e as Error).message);
    return NextResponse.json({ error: "The district list is resting for a moment. Please try again." }, { status: 503 });
  }
}
