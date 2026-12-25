import { describe, expect, it } from "vitest";
import { businessDayOnOrAfter, dueDate, standing } from "@/lib/date-rule";
import DAYS from "./business-days.json";

// business-days.json: the 15th of every month from 2019 to 2033, put through business_day_on_or_after
// in pipeline/rules.py. The SQL copy of the rule was compared with the same Python function on all 5,479 days.
describe("the date rule in the browser", () => {
  it("moves a due date off weekends and federal holidays exactly as the Python pipeline does", () => {
    expect(DAYS).toHaveLength(180);
    for (const [day, want] of DAYS as [string, string][]) expect(businessDayOnOrAfter(day), day).toBe(want);
  });
  it("puts the due date on the 15th day of the 5th month after the tax year ends", () => {
    expect(dueDate(2026, 12)).toBe("2027-05-15");
    expect(dueDate(2026, 6)).toBe("2026-11-15");
    expect(dueDate(2026, 8)).toBe("2027-01-15");
  });
  it("gives the sample group's answer from what a treasurer knows", () => {
    const s = standing({ periodEndMonth: 12, lastFiledYearEnd: 2023 }, "2026-12-18");
    expect(s.missing).toBe(2);
    expect(s.nextDue).toBe("2027-05-15");
    expect(s.fileBy).toBe("2027-05-17");
    expect(s.cancelOn).toBe("2027-05-15");
  });
  it("counts a group that has never filed from the month the IRS approved it", () => {
    const s = standing({ periodEndMonth: 12, approved: { year: 2024, month: 3 } }, "2026-12-18");
    expect(s.dues).toEqual(["2025-05-15", "2026-05-15", "2027-05-15"]);
    expect(s.missing).toBe(2);
    const later = standing({ periodEndMonth: 6, approved: { year: 2024, month: 9 } }, "2026-12-18");
    expect(later.dues[0]).toBe("2025-11-15");
  });
  it("has no file-by date once the third due date has passed", () => {
    const s = standing({ periodEndMonth: 12, lastFiledYearEnd: 2021 }, "2026-12-18");
    expect(s.missing).toBe(3);
    expect(s.fileBy).toBeNull();
  });
  it("keeps the last day as the answer until it ends, also when a weekend moves it", () => {
    for (const day of ["2027-05-15", "2027-05-16", "2027-05-17"]) {
      const s = standing({ periodEndMonth: 12, lastFiledYearEnd: 2023 }, day);
      expect([s.missing, s.fileBy], day).toEqual([2, "2027-05-17"]);
    }
    expect(standing({ periodEndMonth: 12, lastFiledYearEnd: 2023 }, "2027-05-18").missing).toBe(3);
  });
  it("skips a Monday holiday after a weekend", () => {
    // January 15, 2028 is a Saturday and the Monday after it is the Martin Luther King Jr. holiday.
    expect(businessDayOnOrAfter("2028-01-15")).toBe("2028-01-18");
  });
});
