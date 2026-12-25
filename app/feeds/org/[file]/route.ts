import { after } from "next/server";
import { countUse } from "@/lib/debate-store";
import { getOrg } from "@/lib/org";
import { visitorHash } from "@/lib/visitor";
import { SAMPLE_EIN, longDate, nextDay } from "@/lib/format";
import { businessDayOnOrAfter } from "@/lib/date-rule";
import { lastDayPassed, nextFormIsTheStep, opensAhead } from "@/lib/explain";
import { fold } from "@/lib/ics";
import { observed } from "@/lib/telemetry";

function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}
const day = (d: string) => d.replaceAll("-", "");

/** The main event's words follow the group's standing: only two missing years make it the last day that keeps the status. */
function described(status: string): string {
  if (status === "two" || status === "two_recent") return "Last day to file the next yearly form and keep tax-exempt status.";
  if (status === "one") return "Next yearly form due. One year is missing, and filing by this day keeps the group on track.";
  return "Next yearly form due.";
}

async function handleGET(req: Request, ctx: RouteContext<"/feeds/org/[file]">) {
  const file = (await ctx.params).file;
  const slug = file.replace(/\.ics$/, "");
  const ein = slug === "sample" ? SAMPLE_EIN : Number(slug.replace(/[^0-9]/g, ""));
  const org = ein ? await getOrg(ein) : null;
  // A calendar someone subscribed to keeps its entry after the last day: from then on it says what to check.
  const passed = org && lastDayPassed(org) && org.cancel_on ? businessDayOnOrAfter(org.cancel_on) : null;
  const last = org?.file_by ?? passed;
  if (!org || !last) return new Response("Not found", { status: 404 });
  after(() => countUse(visitorHash(req), "calendar").catch(() => {}));
  const origin = new URL(req.url).origin;
  const page = `${origin}/org/${slug}`;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const alarms = [30, 7, 1]
    .map((n) => `BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${esc(`${org.display_name}: IRS form due in ${n} day${n > 1 ? "s" : ""}`)}\r\nTRIGGER:-P${n}D\r\nEND:VALARM`)
    .join("\r\n");
  const opens = nextFormIsTheStep(org) ? opensAhead(org) : null;
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Third Strike//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${esc(`${org.display_name} IRS dates`)}`,
    "BEGIN:VEVENT",
    `UID:ts-${org.ein}-${day(last)}@third-strike`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(last)}`,
    `DTEND;VALUE=DATE:${day(nextDay(last))}`,
    `SUMMARY:${esc(`${passed ? "Check that the IRS yearly form went in" : "File the IRS yearly form"}: ${org.display_name}`)}`,
    `DESCRIPTION:${esc(`${passed ? "This was the last day to file. The page says how to check that the form went in, and what comes next." : described(org.status)} Steps: ${page}`)}`,
    `URL:${page}`,
    ...(passed ? [] : [alarms]),
    "END:VEVENT",
    // Before the form can be filed, a second event marks the day it opens, with a reminder that morning.
    ...(opens
      ? [
          "BEGIN:VEVENT",
          `UID:ts-${org.ein}-opens-${day(opens)}@third-strike`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${day(opens)}`,
          `DTEND;VALUE=DATE:${day(nextDay(opens))}`,
          `SUMMARY:${esc(`The IRS yearly form opens today: ${org.display_name}`)}`,
          `DESCRIPTION:${esc(`The form can be filed from today until ${longDate(last)}. Steps and answers: ${page}`)}`,
          `URL:${page}`,
          `BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${esc(`${org.display_name}: the IRS yearly form opens today`)}\r\nTRIGGER:PT9H\r\nEND:VALARM`,
          "END:VEVENT",
        ]
      : []),
    "END:VCALENDAR",
  ].join("\r\n").split("\r\n").map(fold).join("\r\n") + "\r\n";
  return new Response(ics, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${slug}.ics"`,
      "cache-control": "public, max-age=3600",
    },
  });
}

export const GET = observed("/feeds/org/[file]", handleGET);
