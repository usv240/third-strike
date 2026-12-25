// The stored dates are worked out on the day an IRS file is loaded. Once a group's day to file by has gone past, this
// moves the group on to its next date, the same way pipeline/rules.py does when it builds a file, so a card is right on
// any day between two IRS files. The IRS file date and the count of missing years stay as loaded: only a newer IRS file
// can say whether a form went in. Pure, so any day can be tested. public.rule_verdict in the database follows the same
// calendar, so the answer and the guard that holds it change on the same morning.
import { businessDayOnOrAfter } from "./date-rule";
import { addMonthsDay, todayET } from "./format";

export type Dated = { status: string; missing: number; next_due: string | null; file_by: string | null; cancel_on: string | null };

/** The group as it stands today (Eastern time). The day to file by is today's answer until that day ends. */
export function asOfToday<T extends Dated>(o: T, now: Date = new Date()): T {
  const today = todayET(now);
  if (!o.next_due || !o.file_by || !o.cancel_on || o.file_by >= today) return o;
  const cancelOn = o.cancel_on;
  const ahead = [-24, -12, 0].map((m) => addMonthsDay(cancelOn, m)).slice(o.missing).find((d) => businessDayOnOrAfter(d) >= today) ?? null;
  return {
    ...o,
    // With two years missing, the third due date was the last one: the next step is to check whether that form went in.
    status: o.status === "two" ? "two_recent" : o.status,
    next_due: ahead,
    file_by: ahead && businessDayOnOrAfter(ahead),
  };
}
