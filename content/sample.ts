import type { Org } from "@/lib/org";

// The made-up sample group, used if the database is out of reach at build time. Mirrors the seeded row.
export const SAMPLE_ORG: Org = {
  ein: 1234567, name: "MAPLE RIDGE BAND BOOSTERS INC", sort_name: null, display_name: "Maple Ridge Band Boosters Inc",
  city: "Maple Ridge", state: "GA", zip5: "30000", group_exemption: null, ntee: null, ruling_ym: 201608,
  filing_req: 2, pf_filing_req: 0, acct_pd: 12, latest_period: 202312, rule: "A", missing: 2, status: "two",
  next_due: "2027-05-15", file_by: "2027-05-17", cancel_on: "2027-05-15", extended_last_day: null,
  revoked_on: null, reinstated_on: null, as_of: "2026-12-08",
};

// Two more made-up groups in the same made-up town, so the home page can show the other two answers without naming a
// real group. They live here and nowhere else: no database row, no search hit. An EIN that starts 00 is one the IRS
// does not issue, so neither can be mistaken for a real record. tests/unit/sample.test.ts holds their dates to the rule.

/** On track: the tax year 2025 form is on record, so nothing is missing and the next form is due in May 2027. */
export const SAMPLE_GOOD: Org = {
  ein: 1234568, name: "MAPLE RIDGE ELEMENTARY PTA INC", sort_name: null, display_name: "Maple Ridge Elementary PTA Inc",
  city: "Maple Ridge", state: "GA", zip5: "30000", group_exemption: null, ntee: null, ruling_ym: 201409,
  filing_req: 2, pf_filing_req: 0, acct_pd: 12, latest_period: 202512, rule: "A", missing: 0, status: "clear",
  next_due: "2027-05-15", file_by: "2027-05-17", cancel_on: "2029-05-15", extended_last_day: null,
  revoked_on: null, reinstated_on: null, as_of: "2026-12-08",
};

/** Cancelled: three years missing, so the group has left the IRS master file and is on the IRS list of cancelled groups. */
export const SAMPLE_CANCELLED: Org = {
  ein: 1234569, name: "MAPLE RIDGE YOUTH SOCCER LEAGUE INC", sort_name: null, display_name: "Maple Ridge Youth Soccer League Inc",
  city: "Maple Ridge", state: "GA", zip5: "30000", group_exemption: null, ntee: null, ruling_ym: null,
  filing_req: null, pf_filing_req: null, acct_pd: null, latest_period: null, rule: null, missing: 3, status: "revoked_window",
  next_due: null, file_by: null, cancel_on: null, extended_last_day: null,
  revoked_on: "2026-05-15", reinstated_on: null, as_of: "2026-12-08",
  posted_on: "2026-08-10", window_end: "2027-11-10", times_cancelled: 1, subsection: 3,
};

/** The made-up groups by the slug their page uses. "sample" is the seeded one; the other two are read from this file. */
export const MADE_UP: Record<string, Org> = { "sample-good": SAMPLE_GOOD, "sample-cancelled": SAMPLE_CANCELLED };

/** The slug of a made-up group that lives only in this file, or null for any other EIN. */
export function madeUpSlug(ein: number): string | null {
  return Object.keys(MADE_UP).find((k) => MADE_UP[k].ein === ein) ?? null;
}

/** True for all three made-up groups, so a page can say so and leave out links to an IRS record that does not exist. */
export const isMadeUp = (ein: number) => ein === SAMPLE_ORG.ein || madeUpSlug(ein) !== null;

/**
 * A made-up group from its slug or its EIN, as it stands on the given day: a cancelled group reads "revoked_window"
 * while its 15 months are still open and "revoked" after, the same test the database query makes for real groups.
 */
export function madeUp(raw: string, today: string): Org | null {
  const digits = raw.replace(/[^0-9]/g, "");
  const o = (Object.hasOwn(MADE_UP, raw) ? MADE_UP[raw] : null) ?? Object.values(MADE_UP).find((m) => digits.length >= 7 && digits.length <= 9 && Number(digits) === m.ein);
  if (!o) return null;
  if (!o.window_end) return o;
  return { ...o, status: o.window_end >= today ? "revoked_window" : "revoked" };
}
