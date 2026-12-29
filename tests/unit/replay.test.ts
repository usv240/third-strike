import { describe, expect, it } from "vitest";
import SAMPLES from "@/content/proof-samples.json";
import { REPLAY } from "@/content/replay";
import { standing } from "@/lib/date-rule";

describe("the replayed group on /proof/replay", () => {
  const s = standing({ periodEndMonth: REPLAY.periodEndMonth, lastFiledYearEnd: REPLAY.lastFiledYearEnd }, REPLAY.file.asOf);

  it("is a row of the back-test sample, cancelled on the predicted day", () => {
    const set = SAMPLES.find((x) => x.snapshot === REPLAY.file.snapshot)!;
    expect(set.as_of).toBe(REPLAY.file.asOf);
    const row = set.rows.find((r) => r.ein === REPLAY.ein)!;
    expect(row.latest).toBe(REPLAY.lastFiledYearEnd * 100 + REPLAY.periodEndMonth);
    expect(row.last_day).toBe(s.fileBy);
    expect(row.outcome).toBe("Cancelled on the predicted day");
  });

  it("gets two years missing and the last day from the date rule, on the file's own day", () => {
    expect(s.dues).toEqual(["2023-12-15", "2024-12-15", "2025-12-15"]);
    expect(s.missing).toBe(2);
    expect(s.fileBy).toBe("2025-12-15");
    expect(s.cancelOn).toBe(REPLAY.outcome.revokedOn);
  });
});
