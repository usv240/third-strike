// One real group, replayed: what the archived IRS file said, what Third Strike's rule gives from it, and what the IRS did.
// The group is one row of the November 2025 back-test sample in content/proof-samples.json (outcome "Cancelled on the
// predicted day"), and the only booster club among the eleven there. Its name is left out of the page, as
// on /proof/method; the IRS records behind the EIN are public. tests/unit/replay.test.ts holds every date here to the
// date rule and to that sample row.
export const REPLAY = {
  ein: 581671903,
  kind: "A sports booster club in Snellville, Georgia",
  file: {
    snapshot: "November 2025",
    asOf: "2025-11-16",
    source: "https://web.archive.org/web/20251116175537id_/https://www.irs.gov/pub/irs-soi/eo_ga.csv",
  },
  // The club's tax year ends in July; its last yearly form on that file was for the year ending July 2022 (TAX_PERIOD 202207).
  periodEndMonth: 7,
  lastFiledYearEnd: 2022,
  // From the IRS automatic revocation list, as loaded on December 8, 2026. The page reads the live record and falls back to these.
  outcome: { revokedOn: "2025-12-15", postedOn: "2026-12-08", backdatingUntil: "2028-03-08" },
} as const;
