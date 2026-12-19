// IRS user fees to apply for tax-exempt status again, from Appendix A of Revenue Procedure 2026-5 (IRB 2026-01).
// The yearly e-Postcard itself is free to file.
export const REAPPLY_FEE = {
  ez: 275,
  full: 600,
  source: "https://www.irs.gov/charities-non-profits/form-1023-and-1023-ez-amount-of-user-fee",
  rp: "Revenue Procedure 2026-5",
} as const;
