// The federal date rule, for any US group, with no IRS record needed: only what a treasurer knows.
// This is the same rule as pipeline/rules.py (Python) and migrations/20261218203237_date_guard_on_org.sql (SQL).
// tests/unit/date-rule.test.ts holds this copy to 180 days worked out by the Python pipeline.

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, day: number) => new Date(Date.UTC(y, m - 1, day));
const dow = (d: Date) => d.getUTCDay(); // Sunday is 0

/** A Saturday holiday is observed on Friday, a Sunday holiday on Monday. */
function observed(d: Date): string {
  const shift = dow(d) === 6 ? -1 : dow(d) === 0 ? 1 : 0;
  return iso(new Date(d.getTime() + shift * 86400000));
}

/** The n-th given weekday of a month (Monday is 1, Thursday is 4). */
function nth(y: number, m: number, weekday: number, n: number): string {
  const first = utc(y, m, 1);
  return iso(utc(y, m, 1 + ((weekday - dow(first) + 7) % 7) + 7 * (n - 1)));
}

function lastMonday(y: number, m: number): string {
  const end = utc(y, m + 1, 0);
  return iso(new Date(end.getTime() - ((dow(end) + 6) % 7) * 86400000));
}

function holidays(y: number): Set<string> {
  return new Set([
    observed(utc(y, 1, 1)), observed(utc(y + 1, 1, 1)),
    nth(y, 1, 1, 3), nth(y, 2, 1, 3), lastMonday(y, 5),
    observed(utc(y, 6, 19)), observed(utc(y, 7, 4)),
    nth(y, 9, 1, 1), nth(y, 10, 1, 2),
    observed(utc(y, 11, 11)), nth(y, 11, 4, 4), observed(utc(y, 12, 25)),
  ]);
}

/** The federal holiday that falls on a weekday date, by its common name, or null. */
export function holidayName(day: string): string | null {
  const y = Number(day.slice(0, 4));
  const named: [string, string][] = [
    [observed(utc(y, 1, 1)), "New Year's Day"], [observed(utc(y + 1, 1, 1)), "New Year's Day"],
    [nth(y, 1, 1, 3), "Martin Luther King Jr. Day"], [nth(y, 2, 1, 3), "Presidents' Day"], [lastMonday(y, 5), "Memorial Day"],
    [observed(utc(y, 6, 19)), "Juneteenth"], [observed(utc(y, 7, 4)), "Independence Day"],
    [nth(y, 9, 1, 1), "Labor Day"], [nth(y, 10, 1, 2), "Columbus Day"],
    [observed(utc(y, 11, 11)), "Veterans Day"], [nth(y, 11, 4, 4), "Thanksgiving Day"], [observed(utc(y, 12, 25)), "Christmas Day"],
  ];
  return named.find(([d]) => d === day)?.[1] ?? null;
}

/** A deadline on a Saturday, Sunday or federal holiday moves to the next business day (IRC 7503). */
export function businessDayOnOrAfter(day: string): string {
  let d = new Date(`${day}T00:00:00Z`);
  while (dow(d) === 0 || dow(d) === 6 || holidays(d.getUTCFullYear()).has(iso(d))) d = new Date(d.getTime() + 86400000);
  return iso(d);
}

/** The 15th day of the 5th month after a tax year that ends in the given month of the given year. */
export function dueDate(year: number, periodEndMonth: number): string {
  return periodEndMonth + 5 > 12 ? iso(utc(year + 1, periodEndMonth - 7, 15)) : iso(utc(year, periodEndMonth + 5, 15));
}

export type Standing = {
  /** The three due dates that decide the group's standing. */
  dues: string[];
  missing: number;
  nextDue: string | null;
  fileBy: string | null;
  /** The day a third missed year in a row cancels the exemption. */
  cancelOn: string;
};

/**
 * Where a group stands, from what a treasurer knows. Give the month the tax year ends and either the
 * year the last filed tax year ended, or, for a group that has never filed, the month the IRS approved it.
 */
export function standing(
  input: { periodEndMonth: number } & ({ lastFiledYearEnd: number } | { approved: { year: number; month: number } }),
  today: string,
): Standing {
  const m = input.periodEndMonth;
  let dues: string[];
  if ("lastFiledYearEnd" in input) {
    dues = [1, 2, 3].map((k) => dueDate(input.lastFiledYearEnd + k, m));
  } else {
    const first = m >= input.approved.month ? input.approved.year : input.approved.year + 1;
    dues = [0, 1, 2].map((k) => dueDate(first + k, m));
  }
  // A form is late only after its last day, which a weekend or holiday moves. Until that day ends it can still go in.
  const missing = dues.filter((d) => businessDayOnOrAfter(d) < today).length;
  const nextDue = dues.find((d) => businessDayOnOrAfter(d) >= today) ?? null;
  return { dues, missing, nextDue, fileBy: nextDue ? businessDayOnOrAfter(nextDue) : null, cancelOn: dues[2] };
}
