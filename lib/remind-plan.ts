// Which email reminders a group gets, and what each one says. Pure, so it is tested without AWS.
// The reminders go out at 9 a.m. Eastern: on the day the next form opens (while that day is ahead), and 30, 7
// and 1 days before the last day to file. A reminder whose moment has passed, or is under an hour away, is left out.
import { businessDayOnOrAfter } from "./date-rule";
import { formName, opensOn, taxYearOfDue, type OrgLike } from "./explain";
import { addMonthsDay, longDate, parseDay } from "./format";

export type Reminder = { kind: "opens" | "d30" | "d7" | "d1"; day: string; subject: string; message: string };

const addDays = (day: string, n: number) => new Date(parseDay(day).getTime() + n * 86400000).toISOString().slice(0, 10);
const weekday = (d: string) => parseDay(d).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });

/** 9 a.m. in New York on the given day, as an instant. Daylight saving time runs from March to early November. */
export function nineEastern(day: string): Date {
  const probe = new Date(`${day}T14:00:00Z`);
  const ny = Number(probe.toLocaleString("en-US", { timeZone: "America/New_York", hour: "numeric", hour12: false }));
  return new Date(probe.getTime() - (ny - 9) * 3600000);
}

/** Statuses whose next step is filing a form by a date, so a reminder helps. */
export const REMINDABLE = ["clear", "new", "reinstated", "one", "two", "two_recent"];
export const remindable = (o: { status: string; file_by?: string | null; next_due?: string | null }) =>
  Boolean(o.file_by && o.next_due && REMINDABLE.includes(o.status));

export function reminderPlan(
  o: OrgLike & { ein: number; as_of?: string | null },
  page: string,
  now: Date = new Date(),
): Reminder[] {
  if (!remindable(o) || !o.file_by || !o.next_due) return [];
  const two = o.status === "two" || o.status === "two_recent";
  const form = formName(o);
  const ty = taxYearOfDue(o.next_due);
  const last = `${weekday(o.file_by)}, ${longDate(o.file_by)}`;
  // Each message is written at sign-up, so it names the IRS file it was read from.
  const file = o.as_of ? `the IRS file of ${longDate(o.as_of)}` : "the IRS file";
  const why = two
    ? `In ${file}, two yearly forms are missing, so filing this one by then is what keeps the group's tax-exempt status.`
    : o.status === "one"
      ? `In ${file}, one yearly form is missing. Filing by then keeps the group on track.`
      : `In ${file}, the group is on track, and filing by then keeps it that way.`;
  const foot = [
    `Steps, and the form's answers filled in from the IRS record: ${page}`,
    `This note was written from ${file}. The page always shows the newest file, so open it before you file. If the group has filed since, the page shows that once the IRS posts it, and this note can be set aside.`,
    `From public IRS data, via Third Strike. The IRS makes every decision.`,
    `You get this because someone asked for reminders for this group on Third Strike and confirmed by email. The link below stops them.`,
  ].join("\n\n");
  const head = `${o.display_name} (EIN ${String(o.ein).padStart(9, "0").replace(/^(\d{2})/, "$1-")})`;

  const out: Reminder[] = [];
  const opens = opensOn(o.next_due);
  if (opens > now.toISOString().slice(0, 10)) {
    out.push({
      kind: "opens", day: opens,
      subject: `The tax year ${ty} form opens today: ${o.display_name}`.slice(0, 99),
      message: `${head}\n\nThe tax year ${ty} yearly form (${form}) can be filed from today. The last day is ${last}.\n\n${why}\n\n${foot}`,
    });
  }
  for (const [kind, days] of [["d30", 30], ["d7", 7], ["d1", 1]] as const) {
    const day = addDays(o.file_by, -days);
    out.push({
      kind, day,
      subject: `${days === 1 ? "Tomorrow" : `${days} days`}: the yearly IRS form for ${o.display_name}`.slice(0, 99),
      message: `${head}\n\nThe tax year ${ty} yearly form (${form}) is due by ${last}, ${days === 1 ? "tomorrow" : `${days} days from today`}.\n\n${why}${o.filing_req === 1 || o.pf_filing_req === 1 ? `\n\nForm 8868, filed by that day, gives six more months: to ${longDate(businessDayOnOrAfter(addMonthsDay(o.next_due, 6)))}.` : ""}\n\n${foot}`,
    });
  }
  const soon = now.getTime() + 3600000;
  return out.filter((r) => nineEastern(r.day).getTime() > soon);
}
