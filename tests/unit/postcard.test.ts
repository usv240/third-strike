import { describe, expect, it } from "vitest";
import { missedFormNow, postcardAnswers, type OrgLike } from "@/lib/explain";

const base: OrgLike & { ein: number; city: string | null; state: string | null; zip5: string | null } = {
  ein: 1234567, city: "Smyrna", state: "GA", zip5: "30080",
  display_name: "Sample Boosters", name: "SAMPLE BOOSTER CLUB INC", status: "two", missing: 2, rule: "A",
  latest_period: 202312, ruling_ym: 200001, next_due: "2027-05-15", file_by: "2027-05-17",
  cancel_on: "2027-05-15", extended_last_day: null, revoked_on: null, reinstated_on: null,
  filing_req: 2, pf_filing_req: 0, as_of: "2026-11-10",
};
const DEC = new Date("2026-12-19T15:00:00Z");
const JAN = new Date("2027-01-02T15:00:00Z");

describe("postcardAnswers", () => {
  it("fills the next tax year for two missing years, with its dates", () => {
    const a = postcardAnswers(base, JAN)!;
    expect(a.taxYear).toBe("2026");
    expect(a.begins).toBe("2026-01-01");
    expect(a.ends).toBe("2026-12-31");
    expect(a.opensLater).toBeNull();
    expect(a.rows.find((r) => r.label === "EIN")!.value).toBe("00-1234567");
    expect(a.rows.find((r) => r.label.startsWith("City"))!.value).toBe("Smyrna, GA 30080");
  });
  it("says when the form opens before its year ends", () => {
    expect(postcardAnswers(base, DEC)!.opensLater).toBe("2027-01-01");
  });
  it("uses the year of the card's date when one year is missing, so the answers and the steps agree", () => {
    const a = postcardAnswers({ ...base, status: "one", missing: 1, next_due: "2026-05-15", file_by: "2026-05-15", cancel_on: "2027-05-15" }, DEC)!;
    expect(a.taxYear).toBe("2025");
    expect(a.opensLater).toBeNull();
  });
  it("fills the missing year for a one-year group while the next form is still closed", () => {
    const o = { ...base, status: "one", missing: 1, next_due: "2027-05-15", file_by: "2027-05-17", cancel_on: "2028-05-15" };
    expect(missedFormNow(o, DEC)).toEqual({ due: "2026-05-15", taxYear: "2025" });
    const a = postcardAnswers(o, DEC)!;
    expect([a.taxYear, a.missedDue, a.opensLater]).toEqual(["2025", "2026-05-15", null]);
    // From January 1 the next form can be filed, and the answers move to it.
    expect(missedFormNow(o, JAN)).toBeNull();
    expect(postcardAnswers(o, JAN)!.taxYear).toBe("2026");
    expect(missedFormNow({ ...o, status: "two", missing: 2 }, DEC)).toBeNull();
  });
  it("fills the year whose due date passed since the IRS file date, since that form may still need filing", () => {
    const a = postcardAnswers({ ...base, status: "clear", missing: 0, next_due: "2027-12-15", file_by: "2027-12-15", cancel_on: "2028-12-15" }, new Date("2026-12-20T15:00:00Z"))!;
    expect(a.passedDue).toBe("2026-12-15");
    expect(a.taxYear).toBe("2025");
    expect(a.ends).toBe("2026-07-31");
    expect(a.opensLater).toBeNull();
  });
  it("handles a fiscal year ending in June", () => {
    const a = postcardAnswers({ ...base, status: "clear", missing: 0, next_due: "2027-11-15", cancel_on: null }, DEC)!;
    expect(a.taxYear).toBe("2026");
    expect(a.begins).toBe("2026-07-01");
    expect(a.ends).toBe("2027-06-30");
  });
  it("is left out for Form 990 filers and cancelled groups", () => {
    expect(postcardAnswers({ ...base, filing_req: 1 }, DEC)).toBeNull();
    expect(postcardAnswers({ ...base, status: "revoked" }, DEC)).toBeNull();
  });
});
