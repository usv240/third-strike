import { after } from "next/server";
import { countUse } from "@/lib/debate-store";
import { getOrg } from "@/lib/org";
import { visitorHash } from "@/lib/visitor";
import { SAMPLE_EIN, nextDay } from "@/lib/format";

function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}
const day = (d: string) => d.replaceAll("-", "");

export async function GET(req: Request, ctx: RouteContext<"/feeds/org/[file]">) {
  const file = (await ctx.params).file;
  const slug = file.replace(/\.ics$/, "");
  const ein = slug === "sample" ? SAMPLE_EIN : Number(slug.replace(/[^0-9]/g, ""));
  const org = ein ? await getOrg(ein) : null;
  if (!org || !org.file_by) return new Response("Not found", { status: 404 });
  after(() => countUse(visitorHash(req), "calendar").catch(() => {}));
  const origin = new URL(req.url).origin;
  const page = `${origin}/org/${slug}`;
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const alarms = [30, 7, 1]
    .map((n) => `BEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${esc(`${org.display_name}: IRS form due in ${n} day${n > 1 ? "s" : ""}`)}\r\nTRIGGER:-P${n}D\r\nEND:VALARM`)
    .join("\r\n");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Third Strike//EN",
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${esc(`${org.display_name} IRS dates`)}`,
    "BEGIN:VEVENT",
    `UID:ts-${org.ein}-${day(org.file_by)}@third-strike`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${day(org.file_by)}`,
    `DTEND;VALUE=DATE:${day(nextDay(org.file_by))}`,
    `SUMMARY:${esc(`File the IRS yearly form: ${org.display_name}`)}`,
    `DESCRIPTION:${esc(`Last day to file and keep tax-exempt status. Steps: ${page}`)}`,
    `URL:${page}`,
    alarms,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  return new Response(ics, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "content-disposition": `attachment; filename="${slug}.ics"`,
      "cache-control": "public, max-age=3600",
    },
  });
}
