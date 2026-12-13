import type { Org } from "@/lib/org";

// The made-up sample group, used if the database is out of reach at build time. Mirrors the seeded row.
export const SAMPLE_ORG: Org = {
  ein: 1234567, name: "MAPLE RIDGE BAND BOOSTERS INC", sort_name: null, display_name: "Maple Ridge Band Boosters Inc",
  city: "Maple Ridge", state: "GA", zip5: "30000", group_exemption: null, ntee: null, ruling_ym: 201608,
  filing_req: 2, pf_filing_req: 0, acct_pd: 12, latest_period: 202312, rule: "A", missing: 2, status: "two",
  next_due: "2027-05-15", file_by: "2027-05-17", cancel_on: "2027-05-15", extended_last_day: null,
  revoked_on: null, reinstated_on: null, as_of: "2026-12-08",
};
