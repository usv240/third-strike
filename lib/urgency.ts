// The order of a district's list: what needs a call first sits at the top, and inside one status the nearest day comes first.
const URGENCY: Record<string, number> = { two_years_missing: 0, one_year_missing: 1, last_day_passed: 2, cancelled: 3, all_good: 4, no_form_needed: 5 };

export type Ranked = { visible_status: string; filing: { file_by: string | null } };

/** Rank of a row: a found group by its status, then a row looked up with no single answer, then one still to be checked. */
const rank = (o: Ranked | null, looked: boolean) => (o ? URGENCY[o.visible_status] ?? 6 : looked ? 7 : 8);

/** A group behind with no day ahead has just passed one, so it is asked about before any dated group of the same status. */
const day = (o: Ranked | null) => o?.filing.file_by ?? "";

export function byUrgency(a: { org: Ranked | null; looked: boolean }, b: { org: Ranked | null; looked: boolean }): number {
  return rank(a.org, a.looked) - rank(b.org, b.looked) || (day(a.org) < day(b.org) ? -1 : day(a.org) > day(b.org) ? 1 : 0);
}
