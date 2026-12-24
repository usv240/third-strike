// What Third Strike has cost to run, for a stated date range. Bedrock figures are summed from the
// tokens the app logs per call (public.ai_call on production and preview, read December 23, 2026) and from the
// five 200-group test runs in docs/debate-eval.md.
export const COST = {
  from: "2026-12-13",
  to: "2026-12-23",
  amplify_usd: 0,
  bedrock_tests_usd: 1.62,
  bedrock_live_usd: 0.05,
  bedrock_live_calls: 120,
  github_actions_usd: 0,
  /** The card-signing key, $1.00 a month from December 22: two of December's 31 days fall in this range. */
  kms_usd: 0.06,
} as const;

/** AWS KMS: one asymmetric signing key, per month. */
export const KMS_MONTH_USD = 1;

/** One second opinion, in words: the debate-v6 test averaged $0.0012 a run, and live runs log about $0.001. */
export const PER_RUN = "about $0.001, a tenth of a cent";
