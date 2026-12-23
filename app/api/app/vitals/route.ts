import { after, NextResponse } from "next/server";
import { z } from "zod";
import { query } from "@/lib/db";
import { observed } from "@/lib/telemetry";

// One Core Web Vital from a visitor's browser. CLS arrives multiplied by 1,000 so every value is a whole number.
const Body = z.object({
  name: z.enum(["TTFB", "FCP", "LCP", "CLS", "INP"]),
  value: z.number().int().min(0).max(600_000),
  rating: z.enum(["good", "needs-improvement", "poor"]),
  page: z.string().regex(/^[a-z0-9-]{1,40}$/),
  device: z.enum(["phone", "desktop"]),
});

async function handlePOST(req: Request) {
  const raw = await req.json().catch(() => null);
  const v = Body.safeParse(raw);
  if (!v.success) return new NextResponse(null, { status: 204 });
  const { name, value, rating, page, device } = v.data;
  const real = name === "CLS" ? value / 1000 : value;
  after(async () => {
    console.log(JSON.stringify({ metric: "web_vital", name, value: real, rating, page, device }));
    try {
      await query(`insert into public.web_vital (name, value, rating, page, device) values ($1, $2, $3, $4, $5)`, [name, real, rating, page, device]);
      if (Math.random() < 0.005) await query(`delete from public.web_vital where created_at < now() - interval '30 days'`);
    } catch {
      // A metric is never worth an error.
    }
  });
  return new NextResponse(null, { status: 204 });
}

export const POST = observed("/api/app/vitals", handlePOST);
