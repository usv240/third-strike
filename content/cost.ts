// What Third Strike has cost to run, for a stated date range. Bedrock figures are summed from the
// tokens the app logs per call (public.ai_call) and from the three 200-group test runs in docs/debate-eval.md.
export const COST = {
  from: "2026-12-13",
  to: "2026-12-18",
  amplify_usd: 0,
  bedrock_tests_usd: 1.06,
  bedrock_live_usd: 0.02,
  bedrock_live_calls: 32,
  github_actions_usd: 0,
} as const;
