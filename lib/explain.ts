// Plain-words copy written by code from the IRS fields. Neutral to positive by design.
import { businessDayOnOrAfter, holidayName } from "./date-rule";
import { addMonthsDay, longDate, parseDay, todayET } from "./format";
import { ruleFromRecord } from "./tamper-attacks";
import { REAPPLY_FEE } from "@/content/fees";

export type OrgLike = {
  display_name: string; name: string; status: string; missing: number; rule: "A" | "B" | "R" | null;
  latest_period: number | null; ruling_ym: number | null; next_due: string | null; file_by: string | null;
  cancel_on: string | null; extended_last_day: string | null; revoked_on: string | null; reinstated_on: string | null;
  filing_req: number | null; pf_filing_req: number | null; as_of: string;
  group_exemption?: number | null; acct_pd?: number | null;
};

export type CardCopy = {
  paper: "s-good" | "s-one" | "s-two" | "s-cancelled" | "s-none";
  statusLine: string;
  dateLabel: string | null;
  date: string | null;
  stamp: { text: string; kind: "stamp" | "filed" } | null;
  /** With the "Check, then file" stamp: the one check, in code-written words. */
  check: string | null;
  /** While the next form cannot be filed yet: the day it opens, in plain words. */
  opens: string | null;
  note: string | null;
};

/** The one check that comes before filing, written by code. The second opinion uses the same words. */
export const CHECK_STEP = {
  recent: "Ask the treasurer whether the yearly form went in after the IRS file date, and look the group up on the IRS Tax Exempt Organization Search, then file.",
  long: "Look up the group's latest Form 990 or 990-EZ on the IRS Tax Exempt Organization Search, and ask the treasurer whether Form 8868 was filed for more time, then file.",
  any: "Look up the group's latest filing on the IRS Tax Exempt Organization Search, then file.",
} as const;

/**
 * The first day the form for the next due date's tax year can be filed: the day after that tax year ends. The form is
 * due on the 15th day of the fifth month after the year ends, so the year ends in the month four before the due month.
 */
export function opensOn(nextDue: string): string {
  const t = parseDay(nextDue);
  return new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 4, 1)).toISOString().slice(0, 10);
}

/** The day the next form opens while that day is still ahead (Eastern time), or null once the form can be filed. */
export function opensAhead(o: { next_due: string | null }, now: Date = new Date()): string | null {
  if (!o.next_due) return null;
  const d = opensOn(o.next_due);
  return todayET(now) < d ? d : null;
}

/**
 * Due dates that passed after the IRS file date: their last day to file is before today (Eastern time), and the
 * file is too old to show whether the form went in. Only for groups the file shows on track or one year behind;
 * two_recent already covers the third date. The stored next due date is the first one still ahead on the build day.
 */
export function passedSinceFile(o: Pick<OrgLike, "status" | "cancel_on" | "as_of" | "missing">, now: Date = new Date()): string[] {
  if (!o.cancel_on || !["clear", "new", "reinstated", "one"].includes(o.status)) return [];
  const today = todayET(now);
  const dues = [addMonthsDay(o.cancel_on, -24), addMonthsDay(o.cancel_on, -12), o.cancel_on];
  return dues.slice(o.missing).filter((d) => d > o.as_of && businessDayOnOrAfter(d) < today);
}

/** One note for a due date that passed after the IRS file date, or null when none has. */
export function passedNote(o: Pick<OrgLike, "status" | "cancel_on" | "as_of" | "missing" | "filing_req" | "pf_filing_req">, now: Date = new Date()): string | null {
  const [d] = passedSinceFile(o, now);
  if (!d) return null;
  // Form 990, 990-EZ and 990-PF filers can have six more months with Form 8868; the e-Postcard has no extension.
  const more = o.filing_req === 1 || o.pf_filing_req === 1 ? ` With Form 8868 filed by then, the group has until ${longDate(businessDayOnOrAfter(addMonthsDay(d, 6)))}.` : "";
  return o.status === "one"
    ? `A second form was due ${longDate(d)}, after the IRS file date. If it went in, a later IRS file shows it and one year stays missing.${more} If not, two years are now missing, and the next form on time keeps the status.`
    : `A form was due ${longDate(d)}, after the IRS file date. If it went in, a later IRS file shows it.${more} If not, filing it now keeps the record clear.`;
}

const monthDay = (d: string) => parseDay(d).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric" });
const monthDayShort = (d: string) => parseDay(d).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

/**
 * True when the next form is the one that matters: with two years missing, only the next form on time keeps the status.
 * With one missing year the group can file that year now, so the opening day of the next form is not the step.
 */
export function nextFormIsTheStep(o: { status?: string }): boolean {
  return o.status === undefined || o.status === "two" || o.status === "two_recent";
}

/** The rule's answer in words. "File now" once the next form can be filed; before that day, "File from January 1". */
export function verdictWords(v: "file_now" | "check_first", o: { next_due: string | null; status?: string }, now: Date = new Date()): string {
  if (v === "check_first") return "Check this first";
  if (!nextFormIsTheStep(o)) return "File now";
  const d = opensAhead(o, now);
  return d ? `File from ${monthDay(d)}` : "File now";
}

/** One sentence on when the next form opens, while it is still ahead; null once it can be filed. */
export function opensSentence(o: { next_due: string | null; status?: string }, now: Date = new Date()): string | null {
  if (!nextFormIsTheStep(o)) return null;
  const d = opensAhead(o, now);
  if (!d || !o.next_due) return null;
  const end = parseDay(addMonthsDay(o.next_due, -5));
  const ty = taxYear(end.getUTCFullYear(), end.getUTCMonth() + 1).year;
  return `The tax year ${ty} form opens on ${longDate(d)}, the day after that year ends.`;
}

/** The check-first step for a group the measured rule sends to "check first", or null when the rule says file now. */
export function checkFirstStep(o: { filing_req: number | null; status: string }): string | null {
  if (ruleFromRecord(o) !== "check_first") return null;
  if (o.status === "two_recent") return CHECK_STEP.recent;
  return o.filing_req === 1 ? CHECK_STEP.long : CHECK_STEP.any;
}

const monthYear = (y: number, m: number) =>
  new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

/** The tax year a due date belongs to: the year that ended five months before it. */
export function taxYearOfDue(due: string): string {
  const end = parseDay(addMonthsDay(due, -5));
  return taxYear(end.getUTCFullYear(), end.getUTCMonth() + 1).year;
}

/**
 * The answers the IRS e-Postcard asks for, filled in from the IRS record. The tax year is the one the card's date
 * belongs to, the year of the next due date, so the answers and the steps name the same year. The street address, the
 * principal officer and the website are not in the IRS files, so the group adds those. When a due date has passed
 * since the IRS file date, the answers are for that year instead: it is the form that may still need filing today.
 */
export type PostcardAnswers = {
  taxYear: string; begins: string; ends: string; opensLater: string | null; passedDue: string | null;
  rows: { label: string; value: string; copy: boolean }[];
};

export function postcardAnswers(
  o: OrgLike & { ein: number; city: string | null; state: string | null; zip5: string | null },
  now: Date = new Date(),
): PostcardAnswers | null {
  if (o.filing_req !== 2 || !o.next_due) return null;
  if (["revoked", "revoked_window", "not_required"].includes(o.status)) return null;
  const passedDue = passedSinceFile(o, now)[0] ?? null;
  const due = passedDue ?? o.next_due;
  const endMonth = parseDay(addMonthsDay(due, -5));
  const endY = endMonth.getUTCFullYear(), endM = endMonth.getUTCMonth() + 1;
  const ends = new Date(Date.UTC(endY, endM, 0)).toISOString().slice(0, 10);
  const begins = new Date(Date.UTC(endY - 1, endM, 1)).toISOString().slice(0, 10);
  const ty = taxYear(endY, endM).year;
  const opensLater = passedDue ? null : opensAhead(o, now);
  const place = [o.city, [o.state, o.zip5].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const ein = String(o.ein).padStart(9, "0");
  return {
    taxYear: ty, begins, ends, opensLater, passedDue,
    rows: [
      { label: "EIN", value: `${ein.slice(0, 2)}-${ein.slice(2)}`, copy: true },
      { label: "Tax year", value: ty, copy: false },
      { label: "Tax year begins", value: longDate(begins), copy: false },
      { label: "Tax year ends", value: longDate(ends), copy: false },
      { label: "Legal name", value: o.name, copy: true },
      ...(place ? [{ label: "City, state and ZIP on the IRS file", value: place, copy: true }] : []),
      { label: "Gross receipts normally $50,000 or less", value: "Yes, for a group this size", copy: false },
      { label: "Has the group ended or stopped operating?", value: "No, while it is still running", copy: false },
    ],
  };
}

/** The IRS names a tax year by the year it begins: a year ending June 2026 is tax year 2025. */
export function taxYear(endY: number, endM: number): { year: string; span: string } {
  if (endM === 12) return { year: String(endY), span: `January to December ${endY}` };
  return { year: String(endY - 1), span: `${monthYear(endY - 1, endM + 1)} to ${monthYear(endY, endM)}` };
}

function periodLabel(p: number | null): string {
  if (!p) return "";
  const y = Math.floor(p / 100), m = p % 100;
  const t = taxYear(y, m);
  return m === 12 ? `tax year ${y}` : `tax year ${t.year} (${t.span})`;
}

/**
 * Rule R: the month the IRS approved a reinstatement (the later of the day it took effect and the new ruling
 * letter), and the tax year the new count of three starts with. Null for a group on Rule A or B.
 */
export function restart(o: Pick<OrgLike, "rule" | "reinstated_on" | "ruling_ym" | "cancel_on">): { month: string; year: string } | null {
  if (o.rule !== "R" || !o.reinstated_on || !o.cancel_on) return null;
  const r = parseDay(o.reinstated_on);
  const ym = Math.max(r.getUTCFullYear() * 100 + r.getUTCMonth() + 1, o.ruling_ym ?? 0);
  // The first due date of the count is two years before the third; its tax year ended five months earlier.
  const end = parseDay(addMonthsDay(addMonthsDay(o.cancel_on, -24), -5));
  return { month: monthYear(Math.floor(ym / 100), ym % 100), year: taxYear(end.getUTCFullYear(), end.getUTCMonth() + 1).year };
}

/** What the IRS file last shows for a group whose record is to be checked. */
function lastOnRecord(o: Pick<OrgLike, "latest_period">): string {
  return o.latest_period ? `The IRS file shows no yearly form since ${periodLabel(o.latest_period)}` : "The IRS file shows no yearly form on record";
}

export function formName(o: Pick<OrgLike, "filing_req" | "pf_filing_req">): string {
  if (o.pf_filing_req === 1) return "Form 990-PF";
  if (o.filing_req === 2) return "the e-Postcard (Form 990-N)";
  if (o.filing_req === 1) return "Form 990 or 990-EZ";
  return "the yearly form";
}

export function cardCopy(o: OrgLike & { next_due: string | null }, now: Date = new Date()): CardCopy {
  const ahead = opensAhead(o, now);
  const passed = passedNote(o, now);
  const ext = o.extended_last_day ? `If the group filed Form 8868 for more time, its last day is ${longDate(o.extended_last_day)}.` : null;
  switch (o.status) {
    case "two":
    case "two_recent":
      return {
        paper: "s-two", statusLine: "2 years missing", dateLabel: "File by", date: o.file_by,
        // The stamp follows the measured rule, the same answer the second opinion and the database carry.
        // Before the next form opens, the stamp names the day it opens instead of saying "now".
        stamp: { text: ruleFromRecord(o) === "check_first" ? "Check, then file" : ahead ? `File from ${monthDayShort(ahead)}` : "File now", kind: "stamp" },
        check: checkFirstStep(o),
        opens: opensSentence(o, now),
        note: o.status === "two_recent" ? "A filing may be on its way: a due date passed after the IRS file date." : ext,
      };
    case "one":
      return { paper: "s-one", statusLine: "1 year missing", dateLabel: "File by", date: o.file_by, stamp: null, check: null, opens: null, note: passed };
    case "three_pending":
      return {
        paper: "s-cancelled", statusLine: `Three years missing as of ${longDate(o.cancel_on)}. The IRS posts the change a few months later.`,
        dateLabel: null, date: null, stamp: { text: "Last day passed", kind: "stamp" }, check: null, opens: null,
        note: o.extended_last_day ? `Last day may have passed. If the group filed Form 8868 in time, it has until ${longDate(o.extended_last_day)}.` : "A recent filing shows in the next monthly update. The steps to apply again are below.",
      };
    case "unclear":
      return {
        paper: "s-none", statusLine: o.latest_period ? `No form on file since ${periodLabel(o.latest_period).replace(/ \(.*$/, "")}.` : "No yearly form on file.",
        dateLabel: null, date: null, stamp: { text: "Check the record", kind: "stamp" }, check: null, opens: null,
        note: o.group_exemption
          ? "The group is still on the IRS list. A parent organization's yearly form can cover its chapters, and a covered chapter files nothing of its own."
          : "The group is still on the IRS list, so the record is more likely behind than the group about to be cancelled. The steps show how to check.",
      };
    case "revoked":
    case "revoked_window":
      return {
        paper: "s-cancelled", statusLine: `Status cancelled on ${longDate(o.revoked_on)}. Apply again: steps below.`,
        dateLabel: o.status === "revoked_window" ? "Ask for backdating by" : null,
        date: o.status === "revoked_window" && o.revoked_on ? addMonthsDay(o.revoked_on, 15) : null,
        stamp: { text: "Cancelled", kind: "stamp" }, check: null, opens: null,
        note: o.status === "revoked_window" ? "You are inside the 15-month window to ask for backdating, so the status can count from the original date." : null,
      };
    case "not_required":
      return { paper: "s-none", statusLine: "This kind of group is exempt from the yearly form.", dateLabel: null, date: null, stamp: null, check: null, opens: null, note: null };
    default: {
      const y = o.latest_period ? taxYear(Math.floor(o.latest_period / 100), o.latest_period % 100).year : null;
      const again = restart(o);
      // A reinstated group with no form on record since: the count of three started again, so the card says when.
      if (again) {
        return {
          paper: "s-good", statusLine: `All good. Status restored in ${again.month}.`,
          dateLabel: "First form due", date: o.file_by, stamp: { text: "Restored", kind: "filed" }, check: null, opens: null,
          note: passed ?? `The count of three years started again with tax year ${again.year}.`,
        };
      }
      return {
        paper: "s-good",
        statusLine: o.status === "new" ? "All good. A newer group." : y ? `All good. Filed for ${y}.` : "All good.",
        dateLabel: o.status === "new" ? "First form due" : "Next form due", date: o.file_by,
        stamp: o.status === "new" ? null : { text: "Filed", kind: "filed" }, check: null, opens: null,
        note: passed ?? (o.status === "new" && o.file_by ? `This is a newer group. Its first form is due ${longDate(o.file_by)}.` : o.status === "reinstated" ? "Status restored, and yearly forms are on track." : null),
      };
    }
  }
}

export type Cell = { label: string; kind: "filed" | "missing" | "passed" | "due" | "last" | "upcoming"; year: string; detail: string };

/** One cell per tax year: the latest filed year, then the three due dates the rule counts. */
export function timeline(o: OrgLike, now: Date = new Date()): Cell[] {
  if (!o.cancel_on || o.status === "not_required" || o.status === "revoked" || o.status === "revoked_window") return [];
  const dues = [addMonthsDay(o.cancel_on, -24), addMonthsDay(o.cancel_on, -12), o.cancel_on];
  const yearOf = (due: string) => {
    const end = parseDay(addMonthsDay(due, -5));
    return taxYear(end.getUTCFullYear(), end.getUTCMonth() + 1);
  };
  const weekday = (d: string) => parseDay(d).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });
  const cells: Cell[] = [];
  const passed = passedSinceFile(o, now);
  // The first date still ahead: after the missing years and any date that passed since the IRS file.
  const ahead = o.missing + passed.length;
  // On Rule R the last form on record is from before the cancellation, so the row starts at the new count.
  if (o.latest_period && o.rule !== "R") {
    const t = taxYear(Math.floor(o.latest_period / 100), o.latest_period % 100);
    cells.push({ label: "Filed", kind: "filed", year: t.year, detail: `Filed for ${periodLabel(o.latest_period)}.` });
  }
  dues.forEach((d, i) => {
    let kind: Cell["kind"] = "upcoming";
    let label = "Upcoming";
    if (i < o.missing) { kind = "missing"; label = "Missing"; }
    else if (passed.includes(d)) { kind = "passed"; label = "Passed since the IRS file"; }
    else if (i === ahead) { kind = i === 2 ? "last" : "due"; label = i === 2 ? "Last day" : "Due"; }
    else if (i === 2) { kind = "upcoming"; label = "Upcoming"; }
    const t = yearOf(d);
    const span = t.span.startsWith("January") ? "" : ` For ${t.span}.`;
    // A due date on a weekend or federal holiday moves to the next business day, which is the date the card shows.
    const rolled = (kind === "due" || kind === "last") && o.file_by && o.file_by > d && parseDay(o.file_by).getTime() - parseDay(d).getTime() <= 4 * 86400000;
    const detail = rolled
      ? `Due ${longDate(d)}, ${holidayName(d) ? `${holidayName(d)}, a federal holiday` : `a ${weekday(d)}`}, so the last day to file is ${weekday(o.file_by!)}, ${longDate(o.file_by)}.${span}`
      : kind === "passed" ? `Was due ${longDate(d)}, after the IRS file of ${longDate(o.as_of)}. A form sent by then shows in a later file.${span}`
      : `${label === "Missing" ? "Was due" : "Due"} ${longDate(d)}.${span}`;
    cells.push({ label, kind, year: t.year, detail });
  });
  return cells;
}

/** A plain-words summary, written by code, never by the AI. */
export function meaning(o: OrgLike, now: Date = new Date()): string[] {
  const out: string[] = [];
  const passed = passedNote(o, now);
  const form = formName(o);
  if (o.status === "two" || o.status === "two_recent") {
    out.push(`The IRS files show no yearly form for the last two years. The group files ${form}.`);
    out.push(`Filing the next one by ${longDate(o.file_by)} resets the count to zero and keeps the group's tax-exempt status.`);
    const opens = opensSentence(o, now);
    if (opens) out.push(opens);
    out.push("Older missing years do not need to be filed to keep the status, though catching up is good practice.");
    if (o.filing_req === 2) out.push(`The e-Postcard is free. Filing it in time saves the $${REAPPLY_FEE.ez} or more the IRS charges to apply again.`);
  } else if (o.status === "one") {
    out.push(`One yearly form is missing. The group files ${form}.`);
    out.push(`Filing it now, or the next one by ${longDate(o.file_by)}, keeps everything on track.`);
    if (passed) out.push(passed);
  } else if (o.status === "three_pending") {
    out.push("The third due date has passed in the IRS file. The IRS usually posts the cancellation a few months later.");
    out.push("If the group filed recently, the next monthly update will show it. Otherwise the reinstatement steps apply.");
  } else if (o.status === "unclear") {
    out.push(`${lastOnRecord(o)}, so a third due date passed on ${longDate(o.cancel_on)}.`);
    out.push("The IRS posts nine cancellations in ten within nine months of that date, and this group is still on its list of exempt groups. The record is more likely behind than the group about to be cancelled.");
    if (o.group_exemption) out.push(`The group belongs to group exemption ${o.group_exemption}. A parent organization's yearly form can cover its chapters, and a covered chapter files nothing of its own.`);
    out.push("The steps below show how to confirm where the group stands.");
  } else if (o.status === "revoked" || o.status === "revoked_window") {
    out.push(`The IRS cancelled this group's status on ${longDate(o.revoked_on)} after three missing years.`);
    out.push(`Groups can apply to restore it, and many small groups qualify for the shorter Form 1023-EZ, with a $${REAPPLY_FEE.ez} IRS fee ($${REAPPLY_FEE.full} for Form 1023).`);
  } else if (o.status === "not_required") {
    out.push("Churches, government units and some other groups do not file a yearly form, so the three-year rule does not apply.");
  } else {
    const again = restart(o);
    if (again) {
      out.push(`The IRS restored this group's status in ${again.month}. The count of three missed years started again with tax year ${again.year} (Rev. Proc. 2014-11, section 9.01).`);
      out.push(`The group files ${form}, and the first form of the new count is due by ${longDate(o.file_by)}.`);
    } else {
      out.push(`All good. The group files ${form}, and the next one is due by ${longDate(o.file_by)}.`);
    }
    if (passed) out.push(passed);
  }
  return out;
}
