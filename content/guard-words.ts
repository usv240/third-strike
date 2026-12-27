/**
 * The words the database guard raises, with error code 23514, when a row carries an answer the rule did not give.
 * The sentence is written in migrations/20261218134330_verdict_guard_and_attempt_log.sql; tests/unit/measured.test.ts
 * reads that migration and fails if the two differ. A run of the "Invent a third answer" try on the local stack on
 * December 25, 2026 came back with exactly this for the sample group: rule "file_now", tried "all_clear".
 */
export const GUARD_CODE = "23514";
export const guardSays = (rule: string, ein: number | string, tried: string) =>
  `verdict guard: the measured rule gives "${rule}" for group ${ein}, so "${tried}" was kept out`;
