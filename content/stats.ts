// Figures shown on the site. Each comment names the script in pipeline/analysis/ that computes it
// (pipeline/analysis/README.md lists the input files). Each is copied here by hand from the script output.

export const STATS = {
  // IRS revocation list, all states, by revocation date. 2024 is the latest year with 12+ months of postings.
  lastCompleteYear: 2024,
  revokedLastCompleteYear: 63790,
  revokedByYear: [
    { year: 2021, n: 48390 },
    { year: 2022, n: 55469 },
    { year: 2023, n: 61865 },
    { year: 2024, n: 63790 },
    { year: 2025, n: 56127, partial: true },
  ],
  // neverfiled.py: Georgia must-file groups cancelled within a year of each snapshot with no yearly form on record.
  neverFiled: [
    { snapshot: "November 2024", n: 2307, never: 1143 },
    { snapshot: "November 2025", n: 2071, never: 1159 },
  ],
  // backtest_ab.py, Georgia, rules A and B together (prints every field here).
  backtest: [
    { snapshot: "November 2024", window: "to November 15, 2025", revoked: 2570, caught: 1926, flaggedA: 2000, revokedA: 1152, onDateA: 1146, filedA: 612, flaggedB: 1042, revokedB: 776, onDateB: 775 },
    { snapshot: "November 2025", window: "to October 15, 2026", revoked: 2261, caught: 1661, flaggedA: 1628, revokedA: 897, onDateA: 896, filedA: 486, flaggedB: 980, revokedB: 765, onDateB: 765 },
  ],
  // baseline_naive.py: the same replay with simpler rules. "Usual rule": a group is cancelled three years after the end of
  // the last tax year it filed for; never-filed groups are not flagged. gapDays is the median days from the rule's day to
  // the real cancellation (positive: the rule's day comes first).
  baselines: [
    { snapshot: "November 2024", revoked: 2570, site: { caught: 1926, exact: 1919, of: 1926 }, ruleA: { caught: 1150 }, usual: { caught: 1080, exact: 0, gapDays: 135 } },
    { snapshot: "November 2025", revoked: 2261, site: { caught: 1661, exact: 1660, of: 1661 }, ruleA: { caught: 897 }, usual: { caught: 841, exact: 0, gapDays: 135 } },
  ],
  // crosscheck_propublica.py: 300 Form 990 and 990-EZ filers drawn from the live database by a fixed seed (100 with two
  // years missing, 100 with one, 100 on track), checked against ProPublica's Nonprofit Explorer on December 22, 2026.
  crosscheck: {
    n: 300, checked: "December 22, 2026", ours: "December 8, 2026", theirs: "November 19, 2026",
    bmf: { agree: 267, oursNewer: 33, theirsNewer: 0 },
    returns: { agree: 155, olderThere: 113, none: 31, newerThere: 1 },
    two: { n: 100, bmfAgree: 96, returnsAgree: 72, olderThere: 8, none: 19, newerThere: 1 },
  },
  // backtest.py "missed breakdown", after rules A and B: why the rest of the cancelled groups were not flagged.
  misses: [
    { snapshot: "November 2024", missed: 644, notInFile: 265, newGroupsUnflagged: 369, other: 10 },
    { snapshot: "November 2025", missed: 599, notInFile: 191, newGroupsUnflagged: 396, other: 12 },
  ],
  // pilot pre-registration, release pilot-cohort-2026-12-13.
  pilot: {
    release: "https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13",
    wayback: "https://web.archive.org/web/20261213221139/https://github.com/usv240/third-strike/releases/tag/pilot-cohort-2026-12-13",
    sealed: "December 13, 2026",
    hash: "fbfd6d22f1bb0108fad48b1ec0eb8e3325a649cef74e9257a24c9af89a39ec89",
    jan: { n: 20, reached: 11 }, feb: { n: 27, reached: 16 }, dec: 22, newGroups: { n: 63, reached: 23 },
    ePostcardN: 34, baseline: { filed: 7, n: 49 }, signal: 9, newBaseline: { filed: 35, n: 81 },
  },
  // twoMissing: every loaded group with two years missing, counted by pipeline/build_seed.py and
  // pipeline/build_national.py from the IRS files of December 8 and the e-Postcard list of December 24, 2026 (2,958 in Georgia and 64,079 elsewhere). The home
  // page reads the live count and falls back to this one.
  national: { twoMissing: 67037 },
  // What is loaded, read from the production database on December 27, 2026 (IRS files of December 8, e-Postcard list of December 24). Pages read the
  // live counts and fall back to these. rowsAgree counts the made-up sample group too: every stored row whose years
  // missing and dates equal what the SQL copy of the rule gives (public.org_date_fault).
  loaded: { groups: 290921, states: 59, elsewhere: 227606, cancelled: 158380, rowsAgree: 290922, agreedOn: "2026-12-27" },
  // reach_title1.py: parent groups matched to a school by name. The measure is a stand-in: whether the school serves
  // free meals to every student under the Community Eligibility Provision (NCES has no Title I field).
  schools: { ptaShare: 50.6, ptaAll: 32.9 },
  // backtest_school.py: the same two tests, for Georgia school parent groups and booster clubs alone. "usual" is the
  // three-year count of baseline_naive.py.
  schoolBacktest: [
    { file: "November 2024", cancelled: 83, found: 54, usual: 37, listed: 148, listedCancelled: 54, filedBefore: 123, filedInTime: 67 },
    { file: "November 2025", cancelled: 45, found: 38, usual: 21, listed: 79, listedCancelled: 38, filedBefore: 58, filedInTime: 20 },
  ],
  // scripts/school-count.mjs, Georgia (IRS file of December 8, 2026, e-Postcard list of December 24, counted again on December 27; approval
  // months before 1990 were read and cancelled groups got their own table). `unclear` is the groups whose card reads "Check the IRS record". School parent groups and booster
  // clubs by name (PTA, PTO, PTSA, Parent Teacher, Booster), against every Georgia group that must file.
  // Filled in by hand as each batch goes out: { notes, sheets, on: "YYYY-MM-DD" }. Null until the first batch.
  pilotSent: null as null | { notes: number; sheets: number; on: string },
  // One person who used the site and agreed to be quoted, filled in by hand: who they are in a few words, their own
  // sentence, and the day they said it. Null until there is one; /proof shows nothing in its place.
  firstPerson: null as null | { who: string; said: string; on: string },
  schoolGroups: {
    asOf: "2026-12-08",
    school: { mustFile: 2193, one: 438, two: 115, cancelled: 26, unclear: 29, behind: 608 },
    all: { mustFile: 51744, one: 8510, two: 2958, cancelled: 206, unclear: 589, behind: 12263 },
    // public.cancelled_group, Georgia, same name test: cancelled in the last three years and gone from the master
    // file; `open` is those still inside the 15 months for the simpler backdating request on `countedOn`.
    gone: { school: 203, open: 83, countedOn: "2026-12-27" },
  },
  // reach_income.py, Census ACS 2019-2023 median household income by ZIP.
  income: { lowestFifthShare: 21.9 },
};

export const pct = (a: number, b: number) => Math.round((100 * a) / b);

/**
 * The 95% range around a share (the Wilson score interval), in whole percent. Every Georgia group was counted, so this
 * is not a sampling error: it says how far a share of this many groups could move by chance from one year to the next.
 */
export function range95(n: number, of: number): { low: number; high: number } {
  const z = 1.96, p = n / of, d = 1 + (z * z) / of;
  const mid = (p + (z * z) / (2 * of)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / of + (z * z) / (4 * of * of))) / d;
  return { low: Math.round(100 * (mid - half)), high: Math.round(100 * (mid + half)) };
}

/** Both school tests together. */
export function schoolBoth() {
  const sum = (k: "cancelled" | "found" | "usual" | "listed" | "listedCancelled" | "filedBefore" | "filedInTime") => STATS.schoolBacktest.reduce((n, t) => n + t[k], 0);
  return { cancelled: sum("cancelled"), found: sum("found"), usual: sum("usual"), listed: sum("listed"), listedCancelled: sum("listedCancelled"), filedBefore: sum("filedBefore"), filedInTime: sum("filedInTime") };
}

/**
 * Where the lead over the usual count comes from, for the November 2024 test. The usual count starts from the last form
 * filed, so it has nothing to say about a group that never filed. `neverFiled` is the groups only Third Strike can list;
 * `filedBefore` is the like-for-like comparison.
 */
export function lead() {
  const [b] = STATS.baselines;
  return { filedBefore: b.ruleA.caught, usual: b.usual.caught, neverFiled: b.site.caught - b.ruleA.caught, all: b.site.caught };
}

/**
 * The headline figures, each with its own count, so every page gives the same number with the same scope.
 * `found` counts Georgia cancellation records in the year after the November 2024 file whose group was flagged first.
 * `right` counts flagged groups that were later cancelled, whatever state the cancellation record lists, so its top
 * number (1,928) differs from `found` (1,926) by two groups. `rightBoth` is the same count over both tests.
 */
export function headline() {
  const [a, b] = STATS.backtest;
  const usual = STATS.baselines[0].usual.caught;
  const later = a.revokedA + a.revokedB;
  const listed = a.flaggedA + a.flaggedB;
  const laterBoth = later + b.revokedA + b.revokedB;
  const listedBoth = listed + b.flaggedA + b.flaggedB;
  return {
    found: { n: a.caught, of: a.revoked, pct: pct(a.caught, a.revoked) },
    usual: { n: usual, of: a.revoked, pct: pct(usual, a.revoked) },
    right: { n: later, of: listed, pct: pct(later, listed) },
    rightBoth: { n: laterBoth, of: listedBoth, pct: pct(laterBoth, listedBoth) },
  };
}
/**
 * One round of notes on the November 2024 list, in plain arithmetic: how many notes for every ten groups that went on
 * to lose their status, and the lowest IRS fee for all of those groups to apply again (content/fees.ts).
 */
export function oneRound(fee: number) {
  const { right } = headline();
  return { notes: right.of, reached: right.n, notesPerTen: Math.round((10 * right.of) / right.n), fees: right.n * fee };
}
export const fmt = (n: number) => n.toLocaleString("en-US");
