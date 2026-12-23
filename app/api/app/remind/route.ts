import { NextResponse } from "next/server";
import { z } from "zod";
import { countUse } from "@/lib/debate-store";
import { longDate, SAMPLE_EIN, slugFor } from "@/lib/format";
import { getOrg } from "@/lib/org";
import { remindable, reminderPlan } from "@/lib/remind-plan";
import { remindersReady, subscribe } from "@/lib/remind";
import { visitorHash } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// "Email me before the date". The address goes to Amazon SNS as a subscription and is never written to the
// database; only a daily count per visitor is kept, the same salted hash every other limit uses.
const Body = z.object({ ein: z.union([z.string().max(20), z.number()]), email: z.string().trim().max(254).email() });
const PER_VISITOR_PER_DAY = 5;
const SITE_PER_DAY = 300;

async function handlePOST(req: Request) {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: "Please add an email address." }, { status: 400 });
  }
  const p = Body.safeParse(raw);
  if (!p.success) return NextResponse.json({ error: "That email address does not look complete. Please check it." }, { status: 400 });
  const digits = p.data.ein === "sample" ? String(SAMPLE_EIN) : String(p.data.ein).replace(/[^0-9]/g, "");
  const ein = Number(digits);
  if (!ein) return NextResponse.json({ error: "An EIN has 9 digits, like 12-3456789." }, { status: 400 });
  if (!remindersReady()) return NextResponse.json({ error: "Email reminders are resting on this copy of the site. The calendar file has the same reminders." }, { status: 503 });
  const org = await getOrg(ein).catch(() => null);
  if (!org) return NextResponse.json({ error: "That EIN is not in the IRS files loaded so far." }, { status: 404 });
  const site = (process.env.SITE_URL ?? new URL(req.url).origin).replace(/\/$/, "");
  const plan = reminderPlan(org, `${site}/org/${slugFor(org.ein)}`);
  if (!plan.length) {
    return NextResponse.json({ error: remindable(org) && org.file_by ? `The last day, ${longDate(org.file_by)}, is too close for an email. Filing today is the safe step.` : "This group has no date to remind about. The steps on this page say what comes next." }, { status: 409 });
  }
  try {
    const use = await countUse(visitorHash(req), "remind");
    if (use.mine > PER_VISITOR_PER_DAY) return NextResponse.json({ error: "That is all the reminders for today from here. Please try again tomorrow." }, { status: 429 });
    if (use.site > SITE_PER_DAY) return NextResponse.json({ error: "The site has sent all its reminder sign-ups for today. The calendar file has the same reminders." }, { status: 429 });
    const done = await subscribe(org.ein, p.data.email, plan);
    console.log(JSON.stringify({ ev: "remind_signup", ein: org.ein, scheduled: done.scheduled, existing: done.existing, missed: done.missed }));
    return NextResponse.json(
      {
        ok: true,
        dates: plan.map((r) => ({ kind: r.kind, day: r.day })),
        ...(done.missed ? { note: `The confirmation email is on its way. ${done.missed} of ${plan.length} dates did not save just now; signing up again in a minute adds them, and the calendar file has every date.` } : {}),
      },
      { headers: { "cache-control": "private, no-store" } },
    );
  } catch (e) {
    console.error("remind", (e as Error).name, (e as Error).message);
    return NextResponse.json({ error: "The reminder service did not answer. Please try again in a minute." }, { status: 503 });
  }
}

export const POST = observed("/api/app/remind", handlePOST);
