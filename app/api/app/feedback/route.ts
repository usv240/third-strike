import { NextResponse } from "next/server";
import { z } from "zod";
import { countUse } from "@/lib/debate-store";
import { query } from "@/lib/db";
import { SAMPLE_EIN } from "@/lib/format";
import { visitorHash } from "@/lib/visitor";

// Corrections and opt-outs from the About page. Only the EIN, a reason and a short note are kept: no names, no contact details.
const Body = z.object({
  ein: z.string().max(20),
  kind: z.enum(["already_filed", "different_name", "closed", "other", "opt_out"]),
  message: z.string().max(280).optional(),
});
const PER_VISITOR_PER_DAY = 10;

export async function POST(req: Request) {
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
    const [known] = await query<{ n: number }>(`select count(*)::int as n from public.org where ein = $1`, [ein]);
    if (!known?.n) return NextResponse.json({ error: "That EIN is not in the IRS files loaded so far (Georgia today). Please check the digits." }, { status: 404 });
    if (p.data.kind === "opt_out") {
      await query(`insert into public.opt_out (ein) values ($1) on conflict (ein) do nothing`, [ein]);
      return NextResponse.json({ ok: true, message: "Done. The group is left out of lists of nearby groups from now on." });
    }
    await query(`insert into public.feedback (ein, kind, message) values ($1, $2, $3)`, [ein, p.data.kind, p.data.message?.trim() || null]);
    return NextResponse.json({ ok: true, message: "Thank you. We check it against the next monthly IRS files and update the page." });
  } catch {
    return NextResponse.json({ error: "The form is resting for a moment. Please try again." }, { status: 503 });
  }
}
