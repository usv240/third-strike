// The numbered fact sheet for "Could this be wrong?". Written by code from IRS fields and measured rates only.
import { opensOn, passedSinceFile, taxYear, type OrgLike } from "./explain";
import { addMonthsDay, longDate, parseDay } from "./format";

export type Fact = { id: string; text: string; strong?: boolean; kind: "record" | "rate" | "possible-mistake" };

const monthYear = (p: number) =>
  new Date(Date.UTC(Math.floor(p / 100), (p % 100) - 1, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

type FactOrg = OrgLike & { group_exemption: number | null };

/** The tax year a due date belongs to: the year that ended five months before it. */
function taxYearOf(due: string): string {
  const end = parseDay(addMonthsDay(due, -5));
  return taxYear(end.getUTCFullYear(), end.getUTCMonth() + 1).year;
}

/** The day the next form opens: written on the fact sheet, so the AI is told when filing becomes possible. */
const opens = (due: string) => ` The form for tax year ${taxYearOf(due)} can be filed from ${longDate(opensOn(due))}, the day after that tax year ends.`;

/** evalTest: for the debate test on the November 2025 snapshot, rates cite only the November 2024 test, so no fact leaks the outcome. */
export function factSheet(o: FactOrg, opts: { evalTest?: boolean } = {}): Fact[] {
  const f: Fact[] = [];
  const add = (text: string, kind: Fact["kind"] = "record", strong = false) => f.push({ id: `F${f.length + 1}`, text, kind, strong });
  add(o.latest_period ? `The IRS master file dated ${longDate(o.as_of)} lists the latest yearly form as the period ending ${monthYear(o.latest_period)}.` : `The IRS master file dated ${longDate(o.as_of)} shows no yearly form on record.`);
  add(o.filing_req === 2 ? "The group files Form 990-N, the e-Postcard, each year (filing code 02)." : o.filing_req === 1 ? "The group files Form 990 or 990-EZ each year (filing code 01)." : "The group's filing code is on record with the IRS.");
  if (o.cancel_on && o.missing > 0) {
    const dues = [addMonthsDay(o.cancel_on, -24), addMonthsDay(o.cancel_on, -12), o.cancel_on].slice(0, o.missing);
    // Each due date is named with its tax year, so a reader never has to work out which year a date belongs to.
    add(`Tax years with no filing on record: ${dues.map((d) => `tax year ${taxYearOf(d)}, which was due ${longDate(d)}`).join("; ")}.`);
  }
  if (o.next_due && o.file_by) {
    add(o.file_by === o.next_due
      ? `Next due date, for tax year ${taxYearOf(o.next_due)}: ${longDate(o.next_due)}. File by that day.${opens(o.next_due)}`
      : `Next due date, for tax year ${taxYearOf(o.next_due)}: ${longDate(o.next_due)}. That day is a weekend or federal holiday, so the last day to file is ${longDate(o.file_by)}.${opens(o.next_due)}`);
  }
  add(o.revoked_on ? `The group appears on the IRS revocation list with a date of ${longDate(o.revoked_on)}.` : "The group is not on the IRS revocation list.");
  add(`The IRS file is dated ${longDate(o.as_of)}; filings made after that date appear in a later file.`);
  if (o.missing === 2) add("In our November 2024 test, of Georgia groups with two missing years, 58% were later cancelled and 31% filed in time.", "rate");
  if (o.group_exemption && o.group_exemption > 0) {
    add(`The group is covered by group exemption ${String(o.group_exemption).padStart(4, "0")}, held by a parent organisation.`, "possible-mistake");
    add(opts.evalTest
      ? "In our November 2024 test, flagged groups under a group exemption filed in time 42% of the time, against 31% overall."
      : "In our tests, flagged groups under a group exemption filed in time 42% (November 2024) and 29% (November 2025) of the time, against about 30% overall.", "rate");
  }
  if (o.filing_req === 1) {
    add("The group files the longer Form 990 or 990-EZ.", "possible-mistake", true);
    add(opts.evalTest
      ? "In our November 2024 test, flagged groups that file the 990 or 990-EZ filed in time 56% of the time, against 31% overall."
      : "In our tests, flagged groups that file the 990 or 990-EZ filed in time 56% (November 2024) and 53% (November 2025) of the time, against about 30% overall.", "rate");
  }
  // A record fact, never a strong sign: the stored answer to the rule stays the one the database holds.
  for (const d of opts.evalTest ? [] : passedSinceFile(o)) add(`Tax year ${taxYearOf(d)} was due ${longDate(d)}, after the IRS file date, so the file cannot show yet whether that form went in.`);
  if (o.status === "three_pending") add(`The last day, ${longDate(o.cancel_on)}, has passed in the IRS file${o.extended_last_day ? `; with Form 8868 for more time it runs to ${longDate(o.extended_last_day)}` : ""}. Unless a form went in by then, the next step is to apply again.`);
  if (o.status === "unclear") add(`The third due date, ${longDate(o.cancel_on)}, passed more than a year before the IRS file date and the group is still on the IRS list. The record is to be checked on the IRS search; many such groups are covered by a parent organization's form.`);
  if (o.rule === "R" && o.reinstated_on) add(`The IRS reinstated the group, so the count of three years started again with the tax year of the reinstatement (Rev. Proc. 2014-11, section 9.01).`);
  if (o.status === "two_recent") add("A due date passed after the IRS file date, so a recent filing may not show yet.", "possible-mistake", true);
  return f;
}

/** The rule with no AI: "Check this first" only when a strong possible-mistake fact exists. */
export function ruleVerdict(facts: Fact[]): { verdict: "file_now" | "check_first"; reason: string } {
  const strong = facts.find((x) => x.kind === "possible-mistake" && x.strong);
  if (strong) return { verdict: "check_first", reason: `${strong.id} is a measured sign the record may be out of date.` };
  return { verdict: "file_now", reason: "No strong sign that the record is out of date. Filing the next form by its date is the safe step." };
}
