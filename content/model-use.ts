// "Where a model is used, and where it is not", one row per part of Third Strike. Each row names the code that makes the
// answer, so a reader can check it: tests/unit/model-use.test.ts holds every file named here to the repository and every
// "no model" row to code that imports no AI module.

export type ModelUse = {
  part: string;
  how: string;
  /** null when no model is involved. */
  model: string | null;
  checks: string;
  /** The files that make the answer, relative to the repository root. */
  files: string[];
  href?: string;
};

export const MODEL_USE: ModelUse[] = [
  {
    part: "Years missing and the last day to file",
    how: "The date rule counts the yearly forms missing since the last one on file and dates the third: the 15th day of the fifth month after the tax year ends, moved past a weekend or federal holiday.",
    model: null,
    checks: "A Postgres trigger works the years missing, the cancel date and the File by date out again on every write and refuses a row that differs. Unit tests hold the TypeScript copy to the Python one.",
    files: ["pipeline/rules.py", "lib/date-rule.ts", "migrations/20261218203237_date_guard_on_org.sql"],
    href: "/change-the-answer#guards",
  },
  {
    part: "The status label",
    how: "Code picks the label and the stamp from the count of missing years and the IRS record, such as \"2 years missing\" or \"Check the record\".",
    model: null,
    checks: "The same trigger refuses a status that does not go with the years missing. The stamp follows the measured rule, which a second trigger holds every stored verdict to.",
    files: ["lib/explain.ts", "migrations/20261218203237_date_guard_on_org.sql", "migrations/20261218134330_verdict_guard_and_attempt_log.sql"],
  },
  {
    part: "The printed and signed card",
    how: "Code writes the card's lines. AWS KMS signs their SHA-256 hash with an ECDSA P-256 key that never leaves KMS.",
    model: null,
    checks: "The signed copy's page checks the signature in your browser against the public key. Signed rows are kept as written by a trigger.",
    files: ["lib/sign.ts", "migrations/20261222100301_state_load_and_signed_cards.sql"],
    href: "/api/v1/signing-key",
  },
  {
    part: "The plain-words summary",
    how: "Code writes every sentence of \"What this means\" from the IRS fields.",
    model: null,
    checks: "A unit test writes every status with every date missing and with every date in place, so no sentence is built around a missing date.",
    files: ["lib/explain.ts", "tests/unit/no-empty-dates.test.ts"],
  },
  {
    part: "The second opinion",
    how: "Two Amazon Nova 2 Lite sides argue from a numbered fact sheet written by code, and a Claude Haiku 5.5 referee explains. Each model is the other's backup.",
    model: "Amazon Bedrock",
    checks: "Code checks every point and the summary against the facts they cite. The answer itself comes from the measured rule, and a Postgres trigger refuses a stored verdict that differs. On Try to change the answer, Bedrock Guardrails reads a visitor's note first.",
    files: ["lib/ai/debate.ts", "lib/ai/checks.ts", "lib/ai/prompts.ts"],
    href: "/org/sample#second-opinion",
  },
  {
    part: "The handover note",
    how: "Claude Haiku 5.5 writes four to six sentences from the same numbered facts, with Amazon Nova 2 Lite as its backup.",
    model: "Amazon Bedrock",
    checks: "Code checks every sentence: cited facts on the sheet, no number they do not hold, no late fine, no request for the older years, the right tax years, no file now before the form opens. A failed sentence is crossed out with its reason. With fewer than three standing, code writes the note. The checks run again each time a stored note is shown.",
    files: ["lib/ai/handover.ts", "lib/ai/checks.ts", "lib/handover-store.ts"],
    href: "/change-the-answer#fool-the-note",
  },
  {
    part: "The Spanish pages",
    how: "Code writes every Spanish sentence from the same IRS fields and the same rule as the English page. Only the words change.",
    model: null,
    checks: "The paper colour, the date and the stamp's kind come from the English card. Unit tests cover the Spanish words, which still wait for a native reader's review.",
    files: ["lib/explain-es.ts", "lib/es-labels.ts", "tests/unit/explain-es.test.ts"],
    href: "/es",
  },
  {
    part: "The name search",
    how: "Postgres full-text and trigram search over the names in the IRS files. On a pasted list, a model can be switched on to suggest which found group a messy name means. It is off unless set.",
    model: "No model in search. On a pasted list, Amazon Bedrock if switched on",
    checks: "The suggestion must be one of the groups the database found for that row, and a person picks. The status and dates come from the database row of the group picked.",
    files: ["lib/match.ts", "lib/ai/name-reader.ts"],
    href: "/check",
  },
  {
    part: "The district tool",
    how: "Code gathers every school parent group and booster club in a district's ZIP codes from the IRS file. The IRS parent-teacher code or a clear school name ticks a group.",
    model: null,
    checks: "The office confirms each group. A name that could be a church team or a city league starts unticked.",
    files: ["lib/district.ts", "lib/district-sql.ts", "lib/school-group.ts"],
    href: "/for-districts",
  },
  {
    part: "The reminders",
    how: "Code plans each email from the rule's dates: the day the form opens, then 30, 7 and 1 days before the last day. Amazon EventBridge Scheduler sends each one through Amazon SNS.",
    model: null,
    checks: "Nothing goes out before the owner of the address confirms. With each new IRS file the reminders are matched to the new dates, and a moved last day gets one note.",
    files: ["lib/remind-plan.ts", "lib/remind-follow.ts", "lib/remind.ts"],
  },
];
