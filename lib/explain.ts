// Plain-words copy written by code from the IRS fields. Neutral to positive by design.
import { businessDayOnOrAfter, holidayName } from "./date-rule";
import { addMonthsDay, longDate, parseDay, todayET } from "./format";
import { ruleFromRecord } from "./tamper-attacks";
import { REAPPLY_FEE } from "@/content/fees";
import { whereNote } from "./which-year";

export type OrgLike = {
  display_name: string; name: string; status: string; missing: number; rule: "A" | "B" | "R" | null;
  latest_period: number | null; ruling_ym: number | null; next_due: string | null; file_by: string | null;
  cancel_on: string | null; extended_last_day: string | null; revoked_on: string | null; reinstated_on: string | null;
  filing_req: number | null; pf_filing_req: number | null; as_of: string; epostcard_date?: string | null;
  group_exemption?: number | null; acct_pd?: number | null;
  /** A group the IRS has cancelled: the day the IRS posted it, the end of the 15 months, and how often it is on the list. */
  posted_on?: string | null; window_end?: string | null; times_cancelled?: number | null;
  /** The paragraph of section 501(c): 3 for a charity. */
  subsection?: number | null;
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

export type PassedForm = { due: string; taxYear: string; until: string | null };

/**
 * The form whose due date passed after the IRS file date. The file cannot show it yet, so it is the one to ask about
 * first, and the one to file today if it has not gone in. `until` is the day Form 8868 moves it to, for the groups
 * that can use it. The card, the steps and the e-Postcard answers all name this form, so they name the same tax year.
 */
export function passedForm(o: Pick<OrgLike, "status" | "cancel_on" | "as_of" | "missing" | "filing_req" | "pf_filing_req">, now: Date = new Date()): PassedForm | null {
  const [due] = passedSinceFile(o, now);
  if (!due) return null;
  const more = o.filing_req === 1 || o.pf_filing_req === 1;
  return { due, taxYear: taxYearOfDue(due), until: more ? businessDayOnOrAfter(addMonthsDay(due, 6)) : null };
}

/** The e-Postcard list's own date, when it is newer than the master file: that list was read for this group too. */
export const listIsNewer = (o: { as_of: string; epostcard_date?: string | null }): o is { as_of: string; epostcard_date: string } => !!o.epostcard_date && o.epostcard_date > o.as_of;

/** One note for a due date that passed after the IRS file date, or null when none has. */
export function passedNote(o: Pick<OrgLike, "status" | "cancel_on" | "as_of" | "missing" | "filing_req" | "pf_filing_req" | "epostcard_date">, now: Date = new Date()): string | null {
  const f = passedForm(o, now);
  if (!f) return null;
  // Form 990, 990-EZ and 990-PF filers can have six more months with Form 8868; the e-Postcard has no extension.
  const more = f.until ? ` With Form 8868, the request for more time, filed by then, the group has until ${longDate(f.until)}.` : "";
  const read = listIsNewer(o) ? ` The newest e-Postcard list read here is dated ${longDate(o.epostcard_date)}.` : "";
  return o.status === "one"
    ? `A second form, for tax year ${f.taxYear}, was due ${longDate(f.due)}, after the IRS file date.${read} If it went in, a later IRS file shows it and one year stays missing.${more} If not, filing it now brings the count back to zero.`
    : `The tax year ${f.taxYear} form was due ${longDate(f.due)}, after the IRS file date.${read} If it went in, a later IRS file shows it.${more} If not, filing it now keeps the record clear.`;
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

/** Groups the IRS file shows with every yearly form in: there is no missing year to look into before the next form. */
export const onTrack = (o: { status: string }) => o.status === "clear" || o.status === "new" || o.status === "reinstated";

/**
 * The check-first step for a group with a missing year that the measured rule sends to "check first", or null when the
 * rule says file now, and null for a group on track.
 */
export function checkFirstStep(o: { filing_req: number | null; status: string; cancel_on?: string | null }): string | null {
  if (ruleFromRecord(o) !== "check_first" || onTrack(o)) return null;
  // The third due date passed after the IRS file date, so the check is whether the form went in by that day.
  if (o.status === "two_recent" && o.cancel_on) {
    return `Ask the treasurer whether the yearly form went in by ${longDate(businessDayOnOrAfter(o.cancel_on))}, and look the group up on the IRS Tax Exempt Organization Search.`;
  }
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
 * With one year missing and the next form not open yet, the form to file today is the missing one: the most recent tax
 * year that has ended. Null once the next form opens, or when a later due date has passed since the IRS file.
 */
export function missedFormNow(o: Pick<OrgLike, "status" | "cancel_on" | "as_of" | "missing" | "next_due">, now: Date = new Date()): { due: string; taxYear: string } | null {
  if (o.status !== "one" || !o.next_due || !opensAhead(o, now) || passedSinceFile(o, now).length) return null;
  const due = addMonthsDay(o.next_due, -12);
  return { due, taxYear: taxYearOfDue(due) };
}

/**
 * The answers the IRS e-Postcard asks for, filled in from the IRS record. The tax year is the one the card's date
 * belongs to, the year of the next due date, so the answers and the steps name the same year. The street address, the
 * principal officer and the website are not in the IRS files, so the group adds those. When a due date has passed
 * since the IRS file date, the answers are for that year instead: it is the form that may still need filing today.
 */
export type PostcardAnswers = {
  taxYear: string; begins: string; ends: string; opensLater: string | null; passedDue: string | null;
  /** The due date of the one missing form, when that is the form to file today. */
  missedDue: string | null;
  rows: { label: string; value: string; copy: boolean }[];
};

export function postcardAnswers(
  o: OrgLike & { ein: number; city: string | null; state: string | null; zip5: string | null },
  now: Date = new Date(),
): PostcardAnswers | null {
  if (o.filing_req !== 2 || !o.next_due) return null;
  if (["revoked", "revoked_window", "not_required"].includes(o.status)) return null;
  const passedDue = passedSinceFile(o, now)[0] ?? null;
  const missedDue = missedFormNow(o, now)?.due ?? null;
  const due = passedDue ?? missedDue ?? o.next_due;
  const endMonth = parseDay(addMonthsDay(due, -5));
  const endY = endMonth.getUTCFullYear(), endM = endMonth.getUTCMonth() + 1;
  const ends = new Date(Date.UTC(endY, endM, 0)).toISOString().slice(0, 10);
  const begins = new Date(Date.UTC(endY - 1, endM, 1)).toISOString().slice(0, 10);
  const ty = taxYear(endY, endM).year;
  const opensLater = passedDue || missedDue ? null : opensAhead(o, now);
  const place = [o.city, [o.state, o.zip5].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const ein = String(o.ein).padStart(9, "0");
  return {
    taxYear: ty, begins, ends, opensLater, passedDue, missedDue,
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

/** Why the rule reports a record "to check": the two IRS lists disagree, no date to count from, or a third due date long past. */
/**
 * The three-year count began with tax years starting in 2007 (Pension Protection Act of 2006), so the first third
 * due date under it was May 15, 2010. A record that counts to an earlier day is told in years, never by that day.
 */
export const FIRST_THIRD_DUE = "2010-05-15";
export const beforeTheRule = (o: Pick<OrgLike, "cancel_on">): boolean => Boolean(o.cancel_on && o.cancel_on < FIRST_THIRD_DUE);

export type RecordKind = "lists_disagree" | "no_date" | "stale";
export function recordKind(o: Pick<OrgLike, "revoked_on" | "cancel_on">): RecordKind {
  if (o.revoked_on) return "lists_disagree";
  return o.cancel_on ? "stale" : "no_date";
}

/** True for a group the IRS has cancelled that has left its master file. */
export const cancelledGroup = (o: { status: string }) => o.status === "revoked" || o.status === "revoked_window";

/**
 * The last day to ask for backdating inside 15 months (Rev. Proc. 2014-11, sections 4.01 and 5.01). The count runs from
 * the later of the IRS letter and the day the IRS posted the cancellation; the posting day is the one in the IRS files.
 */
export function backdatingEnds(o: Pick<OrgLike, "revoked_on" | "posted_on" | "window_end">): string | null {
  if (o.window_end) return o.window_end;
  if (!o.revoked_on) return null;
  return addMonthsDay(o.posted_on && o.posted_on > o.revoked_on ? o.posted_on : o.revoked_on, 15);
}

export type Reapply = {
  /** Inside the 15 months, so backdating can be asked for the simpler way. */
  inside: boolean;
  ends: string | null;
  /** On the IRS list of cancelled groups more than once, so the streamlined request is closed to it. */
  again: boolean;
  /** The short application, for a charity small enough to use it; null for other kinds of group. */
  short: string | null;
  full: string;
};

/** How a cancelled group applies again: the 15 months, and the form for its paragraph of section 501(c). */
export function reapply(o: Pick<OrgLike, "status" | "revoked_on" | "posted_on" | "window_end" | "times_cancelled" | "subsection">): Reapply {
  const ends = backdatingEnds(o);
  const sub = o.subsection ?? 3;
  return {
    inside: o.status === "revoked_window" && Boolean(ends),
    ends,
    again: (o.times_cancelled ?? 1) > 1,
    short: sub === 3 ? "Form 1023-EZ" : null,
    full: sub === 3 ? "Form 1023" : sub === 4 ? "Form 1024-A" : "Form 1024",
  };
}

/** With two years missing: true when the third due date has passed since the IRS file, so no date to file by is left. */
export function lastDayPassed(o: Pick<OrgLike, "status" | "file_by" | "cancel_on">): boolean {
  return (o.status === "two_recent" || (o.status === "two" && !o.file_by)) && Boolean(o.cancel_on);
}

/** True while the day Form 8868 moves the last day to is still ahead (Eastern time). */
export function extensionAhead(o: Pick<OrgLike, "extended_last_day">, now: Date = new Date()): boolean {
  return Boolean(o.extended_last_day && o.extended_last_day >= todayET(now));
}

/** The month the IRS approved the group, in words, or null when the file has none. */
export function approvalMonth(o: Pick<OrgLike, "ruling_ym">): string | null {
  return o.ruling_ym ? monthYear(Math.floor(o.ruling_ym / 100), o.ruling_ym % 100) : null;
}

export function cardCopy(o: OrgLike & { next_due: string | null }, now: Date = new Date()): CardCopy {
  const ahead = opensAhead(o, now);
  const passed = passedNote(o, now);
  const ext = o.extended_last_day ? `If the group filed Form 8868 for more time, its last day is ${longDate(o.extended_last_day)}.` : null;
  const none = { dateLabel: null, date: null, check: null, opens: null };
  switch (o.status) {
    case "two":
    case "two_recent": {
      // Once the third due date has passed since the IRS file, the card names that day; before it, the day to file by.
      const gone = lastDayPassed(o);
      return {
        paper: "s-two", statusLine: "2 years missing",
        dateLabel: gone ? "Last day was" : o.file_by ? "File by" : null,
        date: gone && o.cancel_on ? businessDayOnOrAfter(o.cancel_on) : o.file_by,
        // The stamp follows the measured rule, the same answer the second opinion and the database carry.
        // Before the next form opens, the stamp names the day it opens instead of saying "now".
        stamp: { text: gone ? "Check the last day" : ruleFromRecord(o) === "check_first" ? "Check, then file" : ahead ? `File from ${monthDayShort(ahead)}` : "File now", kind: "stamp" },
        check: checkFirstStep(o),
        opens: opensSentence(o, now),
        note: gone
          ? `A filing may be on its way: this day passed after the IRS file date.${o.extended_last_day ? ` With Form 8868, the request for more time, filed by then, the last day is ${longDate(o.extended_last_day)}.` : ""}`
          : ext,
      };
    }
    case "one":
      return { paper: "s-one", statusLine: "1 year missing", dateLabel: o.file_by ? "File by" : null, date: o.file_by, stamp: null, check: null, opens: null, note: passed };
    case "three_pending": {
      // With Form 8868 the last day is six months later; while that day is ahead the stamp says to check, not that it passed.
      const more = extensionAhead(o, now);
      return {
        ...none, paper: "s-cancelled",
        statusLine: o.cancel_on ? `Three years missing as of ${longDate(o.cancel_on)}. The IRS posts the change a few months later.` : "Three years missing. The IRS posts the change a few months later.",
        stamp: { text: more ? "Check the last day" : "Last day passed", kind: "stamp" },
        note: more
          ? `The last day may have passed. If the group filed Form 8868 in time, it has until ${longDate(o.extended_last_day)}.`
          : o.extended_last_day
            ? `The last day has passed, and so has ${longDate(o.extended_last_day)}, the day Form 8868 would have moved it to. A recent filing shows in the next monthly update. The steps to apply again are below.`
            : "A recent filing shows in the next monthly update. The steps to apply again are below.",
      };
    }
    case "unclear": {
      const stamp = { text: "Check the record", kind: "stamp" } as const;
      const parent = "A parent organization's yearly form can cover its chapters, and a covered chapter files nothing of its own.";
      const kind = recordKind(o);
      if (kind === "lists_disagree") {
        return {
          ...none, paper: "s-none", statusLine: "Two IRS lists disagree about this group.", stamp,
          note: `The IRS list of cancelled groups shows a cancellation on ${longDate(o.revoked_on)} with no reinstatement, and the IRS master file of exempt groups still lists the group. The steps show how to settle it.`,
        };
      }
      if (kind === "no_date") {
        return {
          ...none, paper: "s-none", statusLine: "No yearly form and no approval month on file.", stamp,
          note: o.group_exemption ? `The group is on the IRS list under a parent organization. ${parent}` : "The IRS file gives no date to count the three years from. The steps show where to find one.",
        };
      }
      const since = approvalMonth(o);
      return {
        ...none, paper: "s-none", stamp,
        statusLine: o.latest_period ? `No form on file since ${periodLabel(o.latest_period).replace(/ \(.*$/, "")}.`
          : since ? `No yearly form on file since the IRS approval in ${since}.` : "No yearly form on file.",
        note: o.group_exemption
          ? `The group is still on the IRS list. ${parent}`
          : "The group is still on the IRS list, so the record is more likely behind than the group about to be cancelled. The steps show how to check.",
      };
    }
    case "revoked":
    case "revoked_window": {
      const r = reapply(o);
      return {
        paper: "s-cancelled", check: null, opens: null,
        statusLine: o.revoked_on ? `Status cancelled on ${longDate(o.revoked_on)}. The steps to restore it are below.` : "Status cancelled. The steps to restore it are below.",
        dateLabel: r.inside ? "Ask for backdating by" : null,
        date: r.inside ? r.ends : null,
        stamp: { text: "Cancelled", kind: "stamp" },
        note: r.inside
          ? `${o.posted_on ? `The IRS posted the cancellation on ${longDate(o.posted_on)}. ` : ""}An application sent by this day can restore the status back to the cancellation date.`
          : r.ends
            ? `The 15 months for the simpler backdating request ended on ${longDate(r.ends)}. The group can apply at any time, and the steps show both ways.`
            : "The group can apply at any time, and the steps show how.",
      };
    }
    case "not_required":
      return {
        ...none, paper: "s-none", stamp: null, note: null,
        // Filing code 03: the group is on a parent's group return, which is a yearly form filed for it.
        statusLine: o.filing_req === 3 ? "A parent organization's group return covers this group." : "This kind of group is exempt from the yearly form.",
      };
    default: {
      const y = o.latest_period ? taxYear(Math.floor(o.latest_period / 100), o.latest_period % 100).year : null;
      const again = restart(o);
      // A reinstated group with no form on record since: the count of three started again, so the card says when.
      if (again) {
        return {
          paper: "s-good", statusLine: `All good. Status restored in ${again.month}.`,
          dateLabel: !o.file_by ? null : passed ? "Next form due" : "First form due", date: o.file_by, stamp: { text: "Restored", kind: "filed" }, check: null, opens: null,
          note: passed ?? `The count of three years started again with tax year ${again.year}.`,
        };
      }
      return {
        paper: "s-good",
        statusLine: o.status === "new" ? "All good. A newer group." : y ? `All good. Filed for ${y}.` : "All good.",
        dateLabel: !o.file_by ? null : o.status === "new" && !passed ? "First form due" : "Next form due", date: o.file_by,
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
  // A record to check that counts to a day before the rule began has no year strip: those due dates never counted.
  if (o.status === "unclear" && beforeTheRule(o)) return [];
  const dues = [addMonthsDay(o.cancel_on, -24), addMonthsDay(o.cancel_on, -12), o.cancel_on];
  const yearOf = (due: string) => {
    const end = parseDay(addMonthsDay(due, -5));
    return taxYear(end.getUTCFullYear(), end.getUTCMonth() + 1);
  };
  const weekday = (d: string) => parseDay(d).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });
  const cells: Cell[] = [];
  const passed = lastDayPassed(o) && o.cancel_on ? [o.cancel_on] : passedSinceFile(o, now);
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

/**
 * For an e-Postcard filer with a year to catch up on: where each form goes. The IRS filing system takes only the latest
 * tax year that has ended, and an earlier year goes through an approved e-file provider (lib/which-year.ts, SOURCES).
 */
export function whereSentence(o: OrgLike, now: Date = new Date()): string | null {
  const n = whereNote(o, todayET(now));
  if (!n) return null;
  const provider = "through an IRS-approved e-file provider";
  if (n.kind === "late_on_site") {
    return `Until the tax year ${n.next} form can be filed, the IRS filing system takes the tax year ${n.year} e-Postcard, which is late. The IRS asks groups to send in a late form, and it charges nothing for a late e-Postcard.`;
  }
  if (n.kind === "provider") {
    return `The IRS filing system takes only the latest tax year that has ended, so the tax year ${n.year} e-Postcard goes ${provider}.`;
  }
  if (n.kind === "latest_only") {
    return `The IRS filing system takes only the latest tax year that has ended, tax year ${n.year}. ${n.missing ? `The missing tax year ${n.missing} form goes` : "A form for an earlier year goes"} ${provider}.`;
  }
  return `The IRS filing system takes the tax year ${n.year} e-Postcard until ${longDate(n.until)}. After that day it takes only the next tax year, and an earlier year goes ${provider}.`;
}

/** A plain-words summary, written by code, never by the AI. No sentence is written around a date the record lacks. */
export function meaning(o: OrgLike, now: Date = new Date()): string[] {
  const out: string[] = [];
  const passed = passedNote(o, now);
  const where = whereSentence(o, now);
  const form = formName(o);
  const parent = o.group_exemption
    ? `The group belongs to group exemption ${o.group_exemption}. A parent organization's yearly form can cover its chapters, and a covered chapter files nothing of its own.`
    : null;
  if (o.status === "two" || o.status === "two_recent") {
    out.push(`The IRS files show no yearly form for the last two years. The group files ${form}.`);
    if (lastDayPassed(o) && o.cancel_on) {
      out.push(`The third form was due by ${longDate(businessDayOnOrAfter(o.cancel_on))}, after the IRS file date of ${longDate(o.as_of)}, so the file cannot show yet whether it went in. If it did, the group keeps its status and a later IRS file shows it.`);
      if (o.extended_last_day) out.push(`With Form 8868, the request for more time, filed by that day, the group has until ${longDate(o.extended_last_day)}.`);
      out.push(`If it did not go in, the IRS treats the status as ended on ${longDate(o.cancel_on)} and posts the change a few months later. The steps below cover both cases.`);
    } else {
      out.push(o.file_by
        ? `Filing the next one by ${longDate(o.file_by)} resets the count to zero and keeps the group's tax-exempt status.`
        : "Filing the next one on time resets the count to zero and keeps the group's tax-exempt status.");
      const opens = opensSentence(o, now);
      if (opens) out.push(opens);
      out.push("Older missing years do not need to be filed to keep the status, though catching up is good practice.");
      if (where) out.push(where);
      if (o.filing_req === 2) out.push(`The e-Postcard is free. Filing it in time saves the $${REAPPLY_FEE.ez} or more the IRS charges to apply again.`);
    }
  } else if (o.status === "one") {
    out.push(`One yearly form is missing. The group files ${form}.`);
    const late = missedFormNow(o, now);
    out.push(
      late && o.file_by ? `Filing the missing tax year ${late.taxYear} form now brings the count back to zero. The next form can be filed from ${longDate(opensAhead(o, now))} to ${longDate(o.file_by)}.`
        : o.file_by ? `Filing it now, or the next one by ${longDate(o.file_by)}, keeps everything on track.`
          : "Filing it now keeps everything on track.",
    );
    if (passed) out.push(passed);
    if (where) out.push(where);
  } else if (o.status === "three_pending") {
    out.push("The third due date has passed in the IRS file. The IRS usually posts the cancellation a few months later.");
    out.push("If the group filed recently, the next monthly update will show it. Otherwise the reinstatement steps apply.");
  } else if (o.status === "unclear") {
    const kind = recordKind(o);
    if (kind === "lists_disagree") {
      out.push(`The IRS list of cancelled groups shows this group's status cancelled on ${longDate(o.revoked_on)}${o.posted_on ? `, posted on ${longDate(o.posted_on)}` : ""}, with no reinstatement date.`);
      out.push(`The IRS master file dated ${longDate(o.as_of)} still lists the group, and that file holds only groups the IRS treats as exempt. The two records disagree, and neither gives a date to count the three years from.`);
      out.push("The IRS Tax Exempt Organization Search settles it. A determination letter dated after the cancellation, or a listing under Pub. 78 Data, shows the status was restored. A listing under Auto-Revocation List alone means the cancellation stands.");
    } else if (kind === "no_date") {
      out.push(`The IRS master file dated ${longDate(o.as_of)} shows no yearly form for this group and no approval month, so there is no date to count the three years from.`);
      if (parent) out.push(parent);
      out.push("The group's IRS determination letter gives the approval month, and the IRS Tax Exempt Organization Search lists any form on record.");
    } else {
      const since = approvalMonth(o);
      const first = o.latest_period || !since ? lastOnRecord(o) : `The IRS file shows no yearly form of this group's own on record since the IRS approved it in ${since}`;
      if (beforeTheRule(o)) {
        out.push(`${first}. The three-year count began with tax years starting in 2007, so a third due date passed more than ten years ago.`);
        out.push("The IRS posts nine cancellations in ten within nine months of the third due date, and this group is still on its list of exempt groups. The record is more likely behind than the group about to be cancelled.");
      } else {
        out.push(o.latest_period || !since
          ? `${first}, so a third due date passed on ${longDate(o.cancel_on)}.`
          : `${first}. Counted from that month, a third due date passed on ${longDate(o.cancel_on)}.`);
        out.push("The IRS posts nine cancellations in ten within nine months of that date, and this group is still on its list of exempt groups. The record is more likely behind than the group about to be cancelled.");
      }
      if (parent) out.push(parent);
    }
    out.push("The steps below show how to confirm where the group stands.");
  } else if (cancelledGroup(o)) {
    const r = reapply(o);
    out.push(`The IRS cancelled this group's tax-exempt status${o.revoked_on ? ` on ${longDate(o.revoked_on)}` : ""}, after its yearly form was missing three years in a row${o.posted_on ? `, and posted the change on ${longDate(o.posted_on)}` : ""}.`);
    out.push(`The group is on the IRS list of cancelled groups and is absent from the IRS master file of exempt groups dated ${longDate(o.as_of)}, so the cancellation stands in both records.`);
    if (r.inside && r.ends) {
      out.push(`Until ${longDate(r.ends)}, 15 months after the posting, the group can ask for its status back to the cancellation date. ${r.again
        ? `The IRS list shows ${o.times_cancelled} cancellations for this group, so its request gives a reason for at least one missed year (Rev. Proc. 2014-11, section 5).`
        : "A group small enough for Form 990-EZ or the e-Postcard in each missed year, on its first cancellation, needs no written reason (Rev. Proc. 2014-11, section 4). A larger group gives a reason for at least one missed year (section 5)."}`);
    } else {
      out.push(`The 15 months for the simpler backdating request ended${r.ends ? ` on ${longDate(r.ends)}` : ""}. The group can apply at any time. With a reason for each of the three missed years, its status can still reach back to the cancellation date (Rev. Proc. 2014-11, section 6). With no reason given, it starts on the day the application is sent (section 7).`);
    }
    out.push(r.short
      ? `The IRS fee is $${REAPPLY_FEE.ez} with ${r.short}, which many small groups qualify for, and $${REAPPLY_FEE.full} with ${r.full}.`
      : `A group of this kind applies on ${r.full}, and the IRS user fee page lists the fee.`);
  } else if (o.status === "not_required") {
    if (o.filing_req === 3) {
      out.push("The IRS file lists this group under filing code 03: it is on the group return its parent organization files each year, so it files no yearly form of its own.");
      out.push(`${o.group_exemption ? `The group belongs to group exemption ${o.group_exemption}. ` : ""}Asking the parent organization each year confirms the group is still on that return.`);
    } else {
      out.push("Churches, government units and some other groups do not file a yearly form, so the three-year rule does not apply.");
    }
  } else {
    const again = restart(o);
    if (again) {
      out.push(`The IRS restored this group's status in ${again.month}. The count of three missed years started again with tax year ${again.year} (Rev. Proc. 2014-11, section 9.01).`);
      out.push(!o.file_by ? `The group files ${form}.` : passed ? `The group files ${form}, and the next one is due by ${longDate(o.file_by)}.` : `The group files ${form}, and the first form of the new count is due by ${longDate(o.file_by)}.`);
    } else {
      out.push(o.file_by ? `All good. The group files ${form}, and the next one is due by ${longDate(o.file_by)}.` : `All good. The group files ${form}.`);
    }
    if (passed) out.push(passed);
    if (where) out.push(where);
  }
  return out;
}
