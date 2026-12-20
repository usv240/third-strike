import { describe, expect, it } from "vitest";
import type { OrgLike } from "@/lib/explain";
import { nineEastern, remindable, reminderPlan } from "@/lib/remind-plan";

const ORG: OrgLike & { ein: number } = {
  ein: 12345678, display_name: "Sample Booster Club", name: "SAMPLE BOOSTER CLUB", status: "one", missing: 1, rule: "A",
  latest_period: 202407, ruling_ym: 201001, next_due: "2027-05-17", file_by: "2027-05-17",
  cancel_on: "2028-05-15", extended_last_day: null, revoked_on: null, reinstated_on: null,
  filing_req: 1, pf_filing_req: null, as_of: "2026-12-08",
};
const PAGE = "https://example.org/org/012345678";
const DEC20 = new Date("2026-12-20T17:00:00Z");

describe("nineEastern", () => {
  it("is 14:00 UTC in winter and 13:00 UTC in summer", () => {
    expect(nineEastern("2027-01-15").toISOString()).toBe("2027-01-15T14:00:00.000Z");
    expect(nineEastern("2027-07-15").toISOString()).toBe("2027-07-15T13:00:00.000Z");
  });
});

describe("reminderPlan", () => {
  it("sends on the opening day and 30, 7 and 1 days before the last day", () => {
    const plan = reminderPlan(ORG, PAGE, DEC20);
    expect(plan.map((r) => [r.kind, r.day])).toEqual([["opens", "2027-01-01"], ["d30", "2027-04-17"], ["d7", "2027-05-10"], ["d1", "2027-05-16"]]);
  });

  it("names the group, the EIN, the tax year, the weekday and the page in every message", () => {
    for (const r of reminderPlan(ORG, PAGE, DEC20)) {
      expect(r.message).toContain("Sample Booster Club (EIN 01-2345678)");
      expect(r.message).toContain("Monday, May 17, 2027");
      expect(r.message).toContain(PAGE);
      expect(r.message).toContain("The IRS makes every decision");
      expect(r.subject.length).toBeLessThan(100);
    }
  });

  it("names the IRS file each message was written from, and says the page has the newest one", () => {
    for (const r of reminderPlan({ ...ORG, as_of: "2026-11-10" }, PAGE, DEC20)) {
      expect(r.message).toContain("the IRS file of November 10, 2026");
      expect(r.message).toContain("The page always shows the newest file");
    }
  });

  it("gives the Form 8868 date to Form 990 filers", () => {
    expect(reminderPlan(ORG, PAGE, DEC20)[1].message).toContain("Form 8868");
    expect(reminderPlan({ ...ORG, filing_req: 2 }, PAGE, DEC20)[1].message).not.toContain("Form 8868");
  });

  it("adds the day the form opens while it is ahead", () => {
    const clear = { ...ORG, status: "clear", missing: 0, latest_period: 202607, next_due: "2027-12-15", file_by: "2027-12-15" };
    const plan = reminderPlan(clear, PAGE, DEC20);
    expect(plan[0].kind).toBe("opens");
    expect(plan[0].day).toBe("2027-08-01");
  });

  it("leaves out moments that have passed or are under an hour away", () => {
    const near = new Date("2027-05-10T12:30:00Z");
    expect(reminderPlan(ORG, PAGE, near).map((r) => r.kind)).toEqual(["d1"]);
    expect(reminderPlan(ORG, PAGE, new Date("2027-05-16T13:30:00Z"))).toEqual([]);
  });

  it("is empty for groups whose step is not filing by a date", () => {
    for (const status of ["three_pending", "cancelled", "not_required"]) {
      expect(remindable({ ...ORG, status })).toBe(false);
      expect(reminderPlan({ ...ORG, status }, PAGE, DEC20)).toEqual([]);
    }
    expect(reminderPlan({ ...ORG, file_by: null }, PAGE, DEC20)).toEqual([]);
  });
});
