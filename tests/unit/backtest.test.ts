import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { agreement, runBacktest, type BacktestSet } from "@/lib/backtest";
import { standing } from "@/lib/date-rule";
import set from "@/lib/backtest-set.json";
import { buildSet, periodEndMonth } from "../../scripts/backtest-set.mjs";
import { FLOOR } from "../../scripts/gate-lib.mjs";

// The promotion gate holds a new build to these counts. They are what this checkout's own date rule gives over the
// 200 group sample of the November 16, 2025 test; if the rule changes them, this test says so before a build does.
describe("the back-test a build carries", () => {
  const b = runBacktest();

  it("flags every group in the sample, as the pipeline did on the test day", () => {
    expect(b.sample).toBe(200);
    expect(b.flagged).toBe(200);
    expect(b.same_date).toBe(200);
    expect(b.missed).toBe(0);
  });

  it("counts what the IRS did afterwards", () => {
    expect({ cancelled: b.cancelled, filed: b.filed, other: b.other }).toEqual({ cancelled: 126, filed: 48, other: 26 });
    expect(b.cancelled + b.filed + b.other).toBe(b.flagged);
    expect(agreement(b)).toBe(63);
  });

  it("meets the floor the gate uses, exactly", () => {
    expect(FLOOR).toEqual({ sample: b.sample, cancelled: b.cancelled, agreement_percent: agreement(b) });
  });

  it("uses the test day and window of the sample", () => {
    expect(b.as_of).toBe("2025-11-16");
    expect(b.window_end).toBe("2026-10-15");
  });
});

describe("the sample file", () => {
  it("is what scripts/backtest-set.mjs writes from the pipeline's sample", () => {
    const jsonl = readFileSync(join(process.cwd(), "pipeline", "eval", "eval-set-2025-11.jsonl"), "utf8");
    expect(buildSet(jsonl)).toEqual(set);
  });

  it("reads the month a tax year ends back from a due date", () => {
    expect(periodEndMonth("2026-05-15")).toBe(12);
    expect(periodEndMonth("2026-11-16")).toBe(6);
    expect(periodEndMonth("2026-01-15")).toBe(8);
  });
});

describe("a changed rule", () => {
  const s = set as BacktestSet;

  it("that sees one year fewer flags nothing, and every cancelled group counts as missed", () => {
    const lenient: typeof standing = (input, today) => {
      const st = standing(input, today);
      return { ...st, missing: Math.max(0, st.missing - 1) };
    };
    const b = runBacktest(s, lenient);
    expect(b.flagged).toBe(0);
    expect(b.cancelled).toBe(0);
    expect(b.missed).toBe(126);
    expect(agreement(b)).toBeNull();
  });

  it("that moves every cancel date a year later flags fewer groups", () => {
    const late: typeof standing = (input, today) => {
      const st = standing(input, today);
      return { ...st, cancelOn: `${Number(st.cancelOn.slice(0, 4)) + 1}${st.cancelOn.slice(4)}` };
    };
    const b = runBacktest(s, late);
    expect(b.same_date).toBe(0);
    expect(b.cancelled).toBeLessThan(126);
  });

  it("is counted on a smaller set too", () => {
    const b = runBacktest({ ...s, groups: s.groups.slice(0, 10) });
    expect(b.sample).toBe(10);
    expect(b.flagged).toBe(10);
  });
});
