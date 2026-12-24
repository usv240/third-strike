import { NextResponse } from "next/server";
import { z } from "zod";
import { countUse } from "@/lib/debate-store";
import { query } from "@/lib/db";
import { SAMPLE_EIN } from "@/lib/format";
import { visitorHash } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// Corrections from the About page. Only the EIN, a reason and a short note are kept: no names, no contact details.
const Body = z.object({
  ein: z.string().max(20),
  kind: z.enum(["already_filed", "different_name", "closed", "wrong_date", "other"]),
  message: z.string().max(280).optional(),
});
const PER_VISITOR_PER_DAY = 10;

async function handlePOST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Please fill in the form." }, { status: 400 });
  }
  const p = Body.safeParse(raw);
  if (!p.success) return NextResponse.json({ error: "Please add the group's EIN and pick a reason. Notes fit in 280 characters." }, { status: 400 });
  const digits = p.data.ein === "sample" ? String(SAMPLE_EIN) : p.data.ein.replace(/[^0-9]/g, "");
  const ein = Number(digits);
  if (digits.length < 7 || digits.length > 9 || !ein) return NextResponse.json({ error: "An EIN has 9 digits, like 12-3456789." }, { status: 400 });
  try {
    const use = await countUse(visitorHash(req), "feedback");
    if (use.mine > PER_VISITOR_PER_DAY) return NextResponse.json({ error: "Thank you for all the notes today. Please send more tomorrow." }, { status: 429 });
    // A group with a page is in the master file rows or among the groups the IRS has cancelled.
    const [known] = await query<{ n: number }>(
      `select ((select count(*) from public.org where ein = $1) + (select count(*) from public.cancelled_group where ein = $1))::int as n`,
      [ein],
    );
    if (!known?.n) return NextResponse.json({ error: "That EIN is not among the groups loaded. Please check the digits." }, { status: 404 });
    await query(`insert into public.feedback (ein, kind, message) values ($1, $2, $3)`, [ein, p.data.kind, p.data.message?.trim() || null]);
    return NextResponse.json({ ok: true, message: "Thank you. We check it against the next monthly IRS files and update the page." });
  } catch {
    return NextResponse.json({ error: "The form is resting for a moment. Please try again." }, { status: 503 });
  }
}

export const POST = observed("/api/app/feedback", handlePOST);
