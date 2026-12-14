import { describe, expect, it } from "vitest";
import { addMonthsDay, daysUntil, formatEin, longDate, nextDay, slugFor } from "@/lib/format";

describe("dates", () => {
  it("adds months and keeps the day, clamping to the month's end", () => {
    expect(addMonthsDay("2027-05-15", -24)).toBe("2025-05-15");
    expect(addMonthsDay("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonthsDay("2025-01-31", 1)).toBe("2025-02-28");
  });
  it("writes long dates without a time-zone shift", () => {
    expect(longDate("2027-05-17")).toBe("May 17, 2027");
    expect(longDate(null)).toBe("");
  });
  it("counts calendar days", () => {
    expect(daysUntil("2026-12-14", new Date(2026, 11, 13, 23, 30))).toBe(1);
  });
  it("finds the next day across a year end", () => {
    expect(nextDay("2026-12-31")).toBe("2027-01-01");
  });
});

describe("EINs", () => {
  it("formats with the dash and pads", () => {
    expect(formatEin(581971535)).toBe("58-1971535");
    expect(formatEin(1234567)).toBe("00-1234567");
  });
  it("gives the sample group its own slug", () => {
    expect(slugFor(1234567)).toBe("sample");
    expect(slugFor(51234567)).toBe("051234567");
  });
});
