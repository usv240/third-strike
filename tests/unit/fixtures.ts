import type { OrgLike } from "@/lib/explain";

/** The made-up sample group, as the IRS-derived row looks on December 8, 2026. */
export const SAMPLE: OrgLike & { group_exemption: number | null } = {
  display_name: "Maple Ridge Band Boosters Inc", name: "MAPLE RIDGE BAND BOOSTERS INC", status: "two", missing: 2, rule: "A",
  latest_period: 202312, ruling_ym: 201603, next_due: "2027-05-15", file_by: "2027-05-17", cancel_on: "2027-05-15",
  extended_last_day: null, revoked_on: null, reinstated_on: null, filing_req: 2, pf_filing_req: null, as_of: "2026-12-08",
  group_exemption: null,
};
