import { NextResponse } from "next/server";
import { getPreset } from "@/lib/presets";
import { observed } from "@/lib/telemetry";

async function handleGET(req: Request, ctx: RouteContext<"/api/app/presets/[id]">) {
  const id = (await ctx.params).id.replace(/\.csv$/, "");
  const asCsv = (await ctx.params).id.endsWith(".csv");
  try {
    const p = await getPreset(id);
    if (!p) return NextResponse.json({ error: "No preset by that name." }, { status: 404 });
    if (asCsv) {
      const q = (s: string) => (/[",\n]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
      const body = ["name,city,state,ein", ...p.rows.map((r) => [r.name, r.city, r.state, r.ein].map(q).join(","))].join("\n") + "\n";
      return new NextResponse(body, {
        headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="third-strike-${id}.csv"`, "cache-control": "public, max-age=3600" },
      });
    }
    return NextResponse.json(p, { headers: { "cache-control": "public, max-age=3600" } });
  } catch {
    return NextResponse.json({ error: "Presets are resting for a moment. Please try again." }, { status: 503 });
  }
}

export const GET = observed("/api/app/presets/[id]", handleGET);
