// Plain-words copy written by code from the IRS fields. Neutral to positive by design.
import { holidayName } from "./date-rule";
import { addMonthsDay, longDate, parseDay } from "./format";
import { ruleFromRecord } from "./tamper-attacks";

export type OrgLike = {
  display_name: string; name: string; status: string; missing: number; rule: "A" | "B" | null;
  latest_period: number | null; ruling_ym: number | null; next_due: string | null; file_by: string | null;
  cancel_on: string | null; extended_last_day: string | null; revoked_on: string | null; reinstated_on: string | null;
  filing_req: number | null; pf_filing_req: number | null; as_of: string;
};

export type CardCopy = {
  paper: "s-good" | "s-one" | "s-two" | "s-cancelled" | "s-none";
  statusLine: string;
  dateLabel: string | null;
  date: string | null;
  stamp: { text: string; kind: "stamp" | "filed" } | null;
  /** With the "Check, then file" stamp: the one check, in code-written words. */
  check: string | null;
  note: string | null;
};

/** The one check that comes before filing, written by code. The second opinion uses the same words. */
export const CHECK_STEP = {
  recent: "Ask the treasurer whether the yearly form went in after the IRS file date, and look the group up on the IRS Tax Exempt Organization Search, then file.",
  long: "Look up the group's latest Form 990 or 990-EZ on the IRS Tax Exempt Organization Search, and ask the treasurer whether Form 8868 was filed for more time, then file.",
  any: "Look up the group's latest filing on the IRS Tax Exempt Organization Search, then file.",
} as const;

/** The check-first step for a group the measured rule sends to "check first", or null when the rule says file now. */
export function checkFirstStep(o: { filing_req: number | null; status: string }): string | null {
  if (ruleFromRecord(o) !== "check_first") return null;
  if (o.status === "two_recent") return CHECK_STEP.recent;
  return o.filing_req === 1 ? CHECK_STEP.long : CHECK_STEP.any;
}

const monthYear = (y: number, m: number) =>
  new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", year: "numeric" });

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

export function formName(o: Pick<OrgLike, "filing_req" | "pf_filing_req">): string {
  if (o.pf_filing_req === 1) return "Form 990-PF";
  if (o.filing_req === 2) return "the e-Postcard (Form 990-N)";
  if (o.filing_req === 1) return "Form 990 or 990-EZ";
  return "the yearly form";
}

export function cardCopy(o: OrgLike): CardCopy {
  const ext = o.extended_last_day ? `If the group filed Form 8868 for more time, its last day is ${longDate(o.extended_last_day)}.` : null;
  switch (o.status) {
    case "two":
    case "two_recent":
      return {
        paper: "s-two", statusLine: "2 years missing", dateLabel: "File by", date: o.file_by,
        // The stamp follows the measured rule, the same answer the second opinion and the database carry.
        stamp: { text: ruleFromRecord(o) === "check_first" ? "Check, then file" : "File now", kind: "stamp" },
        check: checkFirstStep(o),
        note: o.status === "two_recent" ? "A filing may be on its way: a due date passed after the IRS file date." : ext,
      };
    case "one":
      return { paper: "s-one", statusLine: "1 year missing", dateLabel: "File by", date: o.file_by, stamp: null, check: null, note: null };
    case "three_pending":
      return {
        paper: "s-cancelled", statusLine: `Three years missing as of ${longDate(o.cancel_on)}. The IRS posts the change a few months later.`,
        dateLabel: null, date: null, stamp: { text: "Last day passed", kind: "stamp" }, check: null,
        note: o.extended_last_day ? `Last day may have passed. If the group filed Form 8868 in time, it has until ${longDate(o.extended_last_day)}.` : "A recent filing shows in the next monthly update. The steps to apply again are below.",
      };
    case "revoked":
    case "revoked_window":
      return {
        paper: "s-cancelled", statusLine: `Status cancelled on ${longDate(o.revoked_on)}. Apply again: steps below.`,
        dateLabel: o.status === "revoked_window" ? "Ask for backdating by" : null,
        date: o.status === "revoked_window" && o.revoked_on ? addMonthsDay(o.revoked_on, 15) : null,
        stamp: { text: "Cancelled", kind: "stamp" }, check: null,
        note: o.status === "revoked_window" ? "You are inside the 15-month window to ask for backdating, so the status can count from the original date." : null,
      };
    case "not_required":
      return { paper: "s-none", statusLine: "This kind of group is exempt from the yearly form.", dateLabel: null, date: null, stamp: null, check: null, note: null };
    default: {
      const y = o.latest_period ? taxYear(Math.floor(o.latest_period / 100), o.latest_period % 100).year : null;
      return {
        paper: "s-good",
        statusLine: o.status === "new" ? "All good. A newer group." : y ? `All good. Filed for ${y}.` : "All good.",
        dateLabel: o.status === "new" ? "First form due" : "Next form due", date: o.file_by,
        stamp: o.status === "new" ? null : { text: "Filed", kind: "filed" }, check: null,
        note: o.status === "new" && o.file_by ? `This is a newer group. Its first form is due ${longDate(o.file_by)}.` : o.status === "reinstated" ? "Status restored, and yearly forms are on track." : null,
      };
    }
  }
}

export type Cell = { label: string; kind: "filed" | "missing" | "due" | "last" | "upcoming"; year: string; detail: string };

/** One cell per tax year: the latest filed year, then the three due dates the rule counts. */
export function timeline(o: OrgLike): Cell[] {
  if (!o.cancel_on || o.status === "not_required" || o.status === "revoked" || o.status === "revoked_window") return [];
  const dues = [addMonthsDay(o.cancel_on, -24), addMonthsDay(o.cancel_on, -12), o.cancel_on];
  const yearOf = (due: string) => {
    const end = parseDay(addMonthsDay(due, -5));
    return taxYear(end.getUTCFullYear(), end.getUTCMonth() + 1);
  };
  const weekday = (d: string) => parseDay(d).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long" });
  const cells: Cell[] = [];
  if (o.latest_period) {
    const t = taxYear(Math.floor(o.latest_period / 100), o.latest_period % 100);
    cells.push({ label: "Filed", kind: "filed", year: t.year, detail: `Filed for ${periodLabel(o.latest_period)}.` });
  }
  dues.forEach((d, i) => {
    let kind: Cell["kind"] = "upcoming";
    let label = "Upcoming";
    if (i < o.missing) { kind = "missing"; label = "Missing"; }
    else if (i === o.missing) { kind = i === 2 ? "last" : "due"; label = i === 2 ? "Last day" : "Due"; }
    else if (i === 2) { kind = "upcoming"; label = "Upcoming"; }
    const t = yearOf(d);
    const span = t.span.startsWith("January") ? "" : ` For ${t.span}.`;
    // A due date on a weekend or federal holiday moves to the next business day, which is the date the card shows.
    const rolled = (kind === "due" || kind === "last") && o.file_by && o.file_by > d && parseDay(o.file_by).getTime() - parseDay(d).getTime() <= 4 * 86400000;
    const detail = rolled
      ? `Due ${longDate(d)}, ${holidayName(d) ? `${holidayName(d)}, a federal holiday` : `a ${weekday(d)}`}, so the last day to file is ${weekday(o.file_by!)}, ${longDate(o.file_by)}.${span}`
      : `${label === "Missing" ? "Was due" : "Due"} ${longDate(d)}.${span}`;
    cells.push({ label, kind, year: t.year, detail });
  });
  return cells;
}

/** A plain-words summary, written by code, never by the AI. */
export function meaning(o: OrgLike): string[] {
  const out: string[] = [];
  const form = formName(o);
  if (o.status === "two" || o.status === "two_recent") {
    out.push(`The IRS files show no yearly form for the last two years. The group files ${form}.`);
    out.push(`Filing the next one by ${longDate(o.file_by)} resets the count to zero and keeps the group's tax-exempt status.`);
    out.push("Older missing years do not need to be filed to keep the status, though catching up is good practice.");
  } else if (o.status === "one") {
    out.push(`One yearly form is missing. The group files ${form}.`);
    out.push(`Filing it now, or the next one by ${longDate(o.file_by)}, keeps everything on track.`);
  } else if (o.status === "three_pending") {
    out.push("The third due date has passed in the IRS file. The IRS usually posts the cancellation a few months later.");
    out.push("If the group filed recently, the next monthly update will show it. Otherwise the reinstatement steps apply.");
  } else if (o.status === "revoked" || o.status === "revoked_window") {
    out.push(`The IRS cancelled this group's status on ${longDate(o.revoked_on)} after three missing years.`);
    out.push("Groups can apply to restore it, and many small groups qualify for the shorter Form 1023-EZ.");
  } else if (o.status === "not_required") {
    out.push("Churches, government units and some other groups do not file a yearly form, so the three-year rule does not apply.");
  } else {
    out.push(`All good. The group files ${form}, and the next one is due by ${longDate(o.file_by)}.`);
  }
  return out;
}
