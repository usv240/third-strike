import { describe, expect, it } from "vitest";
import type { OrgLike } from "@/lib/explain";
import { followPlan, heldLastDay, parseName, scheduleName, type Held } from "@/lib/remind-follow";
import { reminderPlan } from "@/lib/remind-plan";

const ORG: OrgLike & { ein: number } = {
  ein: 12345678, display_name: "Sample Booster Club", name: "SAMPLE BOOSTER CLUB", status: "one", missing: 1, rule: "A",
  latest_period: 202407, ruling_ym: 201001, next_due: "2027-05-17", file_by: "2027-05-17",
  cancel_on: "2028-05-15", extended_last_day: null, revoked_on: null, reinstated_on: null,
  filing_req: 1, pf_filing_req: null, as_of: "2026-12-08",
};
const PAGE = "https://example.org/org/012345678";
const DEC20 = new Date("2026-12-20T17:00:00Z");
const MAR10 = new Date("2027-03-10T17:00:00Z");

/** The schedules a sign-up on December 20 made, minus those that have gone out by `now`. */
const heldFrom = (o: typeof ORG, signedUp: Date, now: Date): Held[] =>
  reminderPlan(o, PAGE, signedUp)
    .map((r) => parseName(scheduleName("production", o.ein, r), "production")!)
    .filter((h) => new Date(`${h.day}T14:00:00Z`) > now);

describe("schedule names", () => {
  it("read back the EIN, day and kind, and only for this environment", () => {
    expect(parseName("ts-production-1234567-2027-04-17-d30", "production")).toEqual({ name: "ts-production-1234567-2027-04-17-d30", ein: 1234567, day: "2027-04-17", kind: "d30" });
    expect(parseName("ts-preview-1234567-2027-04-17-d30", "production")).toBeNull();
    expect(parseName("ts-production-1234567-2027-04-17-d99", "production")).toBeNull();
  });

  it("give the last day the reminders were written for", () => {
    expect(heldLastDay(heldFrom(ORG, DEC20, DEC20))).toBe("2027-05-17");
    expect(heldLastDay([{ name: "x", ein: 1, day: "2027-01-01", kind: "opens" }])).toBeNull();
  });
});

describe("followPlan", () => {
  it("leaves every reminder alone when the new IRS file says the same", () => {
    const held = heldFrom(ORG, DEC20, DEC20);
    const p = followPlan(held, { ...ORG, as_of: "2027-01-12" }, PAGE, DEC20);
    expect(p).toMatchObject({ remove: [], add: [], note: null, why: "same" });
    expect(p.keep).toHaveLength(4);
  });

  it("sets aside the old dates and sets the new ones when the form is on record, with one note", () => {
    const held = heldFrom(ORG, DEC20, MAR10);
    expect(held.map((h) => h.kind)).toEqual(["d30", "d7", "d1"]);
    const filed = { ...ORG, status: "clear", missing: 0, latest_period: 202507, next_due: "2028-05-15", file_by: "2028-05-15", cancel_on: null, as_of: "2027-03-09" };
    const p = followPlan(held, filed, PAGE, MAR10);
    expect(p.why).toBe("moved");
    expect(p.remove.map((h) => h.kind)).toEqual(["d30", "d7", "d1"]);
    expect(p.add.map((r) => [r.kind, r.day])).toEqual([["opens", "2028-01-01"], ["d30", "2028-04-15"], ["d7", "2028-05-08"], ["d1", "2028-05-14"]]);
    expect(p.note!.subject).toBe("On record: Sample Booster Club has a new last day");
    expect(p.note!.message).toContain("The IRS file of March 9, 2027 has the group's yearly form on record");
    expect(p.note!.message).toContain("May 17, 2027");
    expect(p.note!.message).toContain("May 15, 2028");
    expect(p.note!.message).toContain(PAGE);
  });

  it("sets aside every reminder when the group's next step is no longer a date, and says so once", () => {
    const held = heldFrom(ORG, DEC20, MAR10);
    const none = { ...ORG, status: "not_required", next_due: null, file_by: null, as_of: "2027-03-09" };
    const p = followPlan(held, none, PAGE, MAR10);
    expect(p).toMatchObject({ add: [], why: "next_step" });
    expect(p.remove).toHaveLength(3);
    expect(p.note!.message).toContain("changes this group's next step, so the reminders for May 17, 2027 are set aside");
    // Nothing left to set aside: no note.
    expect(followPlan([], none, PAGE, MAR10).note).toBeNull();
  });

  it("never touches a reminder that goes out within the hour", () => {
    const held = heldFrom(ORG, DEC20, MAR10);
    const almost = new Date("2027-04-17T13:30:00Z"); // 30 minutes before 9 a.m. Eastern on the d30 day
    const filed = { ...ORG, status: "clear", next_due: "2028-05-15", file_by: "2028-05-15", as_of: "2027-04-16" };
    const p = followPlan(held, filed, PAGE, almost);
    expect(p.keep.map((h) => h.kind)).toEqual(["d30"]);
    expect(p.remove.map((h) => h.kind)).toEqual(["d7", "d1"]);
  });

  it("sets next year's reminders for a group whose reminders have all gone out", () => {
    const filed = { ...ORG, status: "clear", next_due: "2028-05-15", file_by: "2028-05-15", as_of: "2027-06-01" };
    const p = followPlan([], filed, PAGE, new Date("2027-06-02T17:00:00Z"));
    expect(p.why).toBe("new_dates");
    expect(p.add).toHaveLength(4);
    expect(p.note!.subject).toBe("Next year's reminders are set: Sample Booster Club");
  });

  it("writes plain notes", () => {
    const filed = { ...ORG, status: "clear", next_due: "2028-05-15", file_by: "2028-05-15", as_of: "2027-03-09" };
    const p = followPlan(heldFrom(ORG, DEC20, MAR10), filed, PAGE, MAR10);
    expect(p.note!.message).not.toMatch(/[\u2013\u2014\u00b7]/);
    expect(p.note!.subject.length).toBeLessThan(100);
  });
});
