// The date rule in this build, run again over the November 16, 2025 test sample: 200 Georgia groups that the rule
// said had two years missing that day, each with what the IRS files showed afterwards. No database and no model:
// the groups ride with the code (lib/backtest-set.json, written by scripts/backtest-set.mjs), so the answer depends
// only on the rule this build carries. The promotion gate asks a new build for this before it serves visitors.
import { standing, type Standing } from "@/lib/date-rule";
import set from "@/lib/backtest-set.json";

export type BacktestGroup = { p: number | null; r: number | null; m: number; c: string; o: string };
export type BacktestSet = { as_of: string; window_end: string; source: string; groups: BacktestGroup[] };

export type Backtest = {
  as_of: string;
  window_end: string;
  /** Groups in the sample. */
  sample: number;
  /** Groups this build says had two years missing on the test day, with a third due date inside the window. */
  flagged: number;
  /** Flagged groups the IRS cancelled inside the window. */
  cancelled: number;
  /** Flagged groups that filed in time, and flagged groups that did neither. */
  filed: number;
  other: number;
  /** Groups the IRS cancelled that this build did not flag. */
  missed: number;
  /** Groups whose cancel date in this build equals the date the pipeline stored on the test day. */
  same_date: number;
};

type Rule = typeof standing;

/** What one group's record says to the rule: the last tax year on file, or the month of approval for a group that never filed. */
function standingOf(g: BacktestGroup, today: string, rule: Rule): Standing | null {
  if (g.p) return rule({ periodEndMonth: g.m, lastFiledYearEnd: Math.floor(g.p / 100) }, today);
  if (g.r) return rule({ periodEndMonth: g.m, approved: { year: Math.floor(g.r / 100), month: g.r % 100 } }, today);
  return null;
}

/** Runs a date rule over a test set. The rule and the set are arguments so a test can change either. */
export function runBacktest(s: BacktestSet = set as BacktestSet, rule: Rule = standing): Backtest {
  const out: Backtest = { as_of: s.as_of, window_end: s.window_end, sample: s.groups.length, flagged: 0, cancelled: 0, filed: 0, other: 0, missed: 0, same_date: 0 };
  for (const g of s.groups) {
    const st = standingOf(g, s.as_of, rule);
    if (st?.cancelOn === g.c) out.same_date++;
    const flagged = !!st && st.missing === 2 && st.cancelOn <= s.window_end;
    if (!flagged) {
      if (g.o === "revoked") out.missed++;
      continue;
    }
    out.flagged++;
    if (g.o === "revoked") out.cancelled++;
    else if (g.o === "filed") out.filed++;
    else out.other++;
  }
  return out;
}

/** Cancelled groups as a share of flagged ones, as a whole percent, or null when nothing was flagged. */
export function agreement(b: Pick<Backtest, "flagged" | "cancelled">): number | null {
  return b.flagged ? Math.round((100 * b.cancelled) / b.flagged) : null;
}
