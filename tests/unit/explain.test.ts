import { describe, expect, it } from "vitest";
import { cardCopy, checkFirstStep, meaning, opensAhead, opensOn, opensSentence, taxYear, timeline, verdictWords } from "@/lib/explain";
import { SAMPLE } from "./fixtures";

// The sample's next form, for tax year 2026, opens on January 1, 2027.
const BEFORE = new Date("2026-12-19T17:00:00Z");
const AFTER = new Date("2027-01-02T17:00:00Z");

describe("card copy", () => {
  it("shows the file-by date and the stamp for two missing years", () => {
    const c = cardCopy(SAMPLE, AFTER);
    expect(c.statusLine).toBe("2 years missing");
    expect(c.date).toBe("2027-05-17");
    expect(c.stamp?.text).toBe("File now");
  });
  it("gives the backdating date inside the 15-month window", () => {
    const c = cardCopy({ ...SAMPLE, status: "revoked_window", revoked_on: "2026-05-15", missing: 3 });
    expect(c.dateLabel).toBe("Ask for backdating by");
    expect(c.date).toBe("2027-08-15");
  });
  it("speaks kindly to a group with nothing missing", () => {
    expect(cardCopy({ ...SAMPLE, status: "clear", missing: 0 }).statusLine).toBe("All good. Filed for 2023.");
  });
});

describe("timeline", () => {
  it("lists the filed year, two missing years and the last day", () => {
    expect(timeline(SAMPLE).map((c) => `${c.year}:${c.kind}`)).toEqual(["2023:filed", "2024:missing", "2025:missing", "2026:last"]);
  });
  it("names a fiscal tax year by the year it begins, as the e-Postcard does", () => {
    expect(taxYear(2026, 6)).toEqual({ year: "2025", span: "July 2025 to June 2026" });
    expect(taxYear(2026, 12).year).toBe("2026");
    const fy = { ...SAMPLE, latest_period: 202406, cancel_on: "2027-11-15", file_by: "2027-11-15" };
    expect(timeline(fy).map((c) => c.year)).toEqual(["2023", "2024", "2025", "2026"]);
  });
  it("explains a last day that moves off a weekend", () => {
    const last = timeline(SAMPLE).at(-1)!;
    expect(last.detail).toContain("May 15, 2027, a Saturday, so the last day to file is Monday, May 17, 2027");
  });
  it("names the federal holiday when a last day moves off one", () => {
    // A tax year ending September 2025 is due February 15, 2027, which is Presidents' Day.
    const feb = { ...SAMPLE, latest_period: 202309, cancel_on: "2027-02-15", next_due: "2027-02-15", file_by: "2027-02-16" };
    expect(timeline(feb).at(-1)!.detail).toContain("Due February 15, 2027, Presidents' Day, a federal holiday, so the last day to file is Tuesday, February 16, 2027");
  });
  it("is empty for a cancelled group", () => {
    expect(timeline({ ...SAMPLE, status: "revoked" })).toEqual([]);
  });
});

describe("the card stamp", () => {
  it("follows the measured rule", () => {
    expect(cardCopy(SAMPLE, AFTER).stamp?.text).toBe("File now");
    expect(cardCopy({ ...SAMPLE, filing_req: 1 }).stamp?.text).toBe("Check, then file");
    expect(cardCopy({ ...SAMPLE, status: "two_recent" }).stamp?.text).toBe("Check, then file");
  });
  it("says what the check is, under a Check, then file stamp", () => {
    expect(cardCopy(SAMPLE).check).toBeNull();
    expect(cardCopy({ ...SAMPLE, filing_req: 1 }).check).toMatch(/Form 990 or 990-EZ.*Form 8868.*then file\.$/);
    expect(cardCopy({ ...SAMPLE, status: "two_recent" }).check).toMatch(/after the IRS file date.*then file\.$/);
    expect(checkFirstStep({ filing_req: 2, status: "two" })).toBeNull();
  });
});

describe("plain words", () => {
  it("says filing by the date resets the count", () => {
    expect(meaning(SAMPLE).join(" ")).toContain("Filing the next one by May 17, 2027 resets the count");
  });
  it("keeps every line free of alarm words", () => {
    for (const status of ["one", "two", "three_pending", "revoked", "not_required", "clear", "new"]) {
      const text = meaning({ ...SAMPLE, status }).join(" ").toLowerCase();
      expect(text).not.toMatch(/fail|penalt|danger|warning|urgent/);
    }
  });
});

describe("when the next form opens", () => {
  it("is the day after the tax year ends, for calendar and fiscal years", () => {
    expect(opensOn("2027-05-15")).toBe("2027-01-01");
    expect(opensOn("2027-02-15")).toBe("2026-10-01");
    expect(opensOn("2026-11-15")).toBe("2026-07-01");
  });
  it("names the opening day before it, and says now after it", () => {
    expect(opensAhead(SAMPLE, BEFORE)).toBe("2027-01-01");
    expect(opensAhead(SAMPLE, AFTER)).toBeNull();
    // Eastern time decides the day: 11 PM on December 31 in New York is still before the form opens.
    expect(opensAhead(SAMPLE, new Date("2027-01-01T04:30:00Z"))).toBe("2027-01-01");
    expect(verdictWords("file_now", SAMPLE, BEFORE)).toBe("File from January 1");
    expect(verdictWords("file_now", SAMPLE, AFTER)).toBe("File now");
    expect(verdictWords("check_first", SAMPLE, BEFORE)).toBe("Check this first");
  });
  it("puts the opening day on the card before it, and nothing after it", () => {
    const before = cardCopy(SAMPLE, BEFORE);
    expect(before.stamp?.text).toBe("File from Jan 1");
    expect(before.opens).toBe("The tax year 2026 form opens on January 1, 2027, the day after that year ends.");
    expect(opensSentence(SAMPLE, AFTER)).toBeNull();
    expect(cardCopy(SAMPLE, AFTER).opens).toBeNull();
    expect(cardCopy({ ...SAMPLE, filing_req: 1 }, BEFORE).stamp?.text).toBe("Check, then file");
  });
  it("leaves the opening day out for one missing year, which can be filed now", () => {
    const one = { ...SAMPLE, status: "one", missing: 1 };
    expect(verdictWords("file_now", one, BEFORE)).toBe("File now");
    expect(opensSentence(one, BEFORE)).toBeNull();
    expect(meaning(one).some((p) => /opens on/.test(p))).toBe(false);
  });
});

describe("a reinstated group and a record to check (judge audit 15)", () => {
  // Cancelled November 15, 2021, reinstated September 15, 2026: tax years end in June, so the new count starts with the year to June 2027.
  const RESTORED = {
    ...SAMPLE, status: "reinstated", rule: "R" as const, missing: 0, latest_period: 201806, ruling_ym: 202609, reinstated_on: "2026-09-15",
    next_due: "2027-11-15", file_by: "2027-11-15", cancel_on: "2029-11-15", as_of: "2026-12-08",
  };
  it("says when the status was restored and which tax year the new count starts with", () => {
    const c = cardCopy(RESTORED, BEFORE);
    expect(c.paper).toBe("s-good");
    expect(c.statusLine).toBe("All good. Status restored in September 2026.");
    expect(c.dateLabel).toBe("First form due");
    expect(c.date).toBe("2027-11-15");
    expect(c.stamp).toEqual({ text: "Restored", kind: "filed" });
    expect(c.note).toContain("tax year 2026");
    expect(meaning(RESTORED, BEFORE).join(" ")).toContain("Rev. Proc. 2014-11, section 9.01");
  });
  it("uses the ruling month when the reinstatement reaches back to the cancellation", () => {
    const c = cardCopy({ ...RESTORED, reinstated_on: "2021-11-15", ruling_ym: 202609 }, BEFORE);
    expect(c.statusLine).toBe("All good. Status restored in September 2026.");
  });
  it("leaves the form from before the cancellation off the row of years", () => {
    expect(timeline(RESTORED, BEFORE).map((c) => c.kind)).toEqual(["due", "upcoming", "upcoming"]);
  });
  const UNCLEAR = { ...SAMPLE, status: "unclear", missing: 3, latest_period: 199212, next_due: null, file_by: null, cancel_on: "1996-05-15", as_of: "2026-12-08" };
  it("gives a third date long past its own neutral card with no date to file by", () => {
    const c = cardCopy(UNCLEAR, BEFORE);
    expect(c.paper).toBe("s-none");
    expect(c.statusLine).toBe("No form on file since tax year 1992.");
    expect(c.note).toContain("still on the IRS list");
    expect(cardCopy({ ...UNCLEAR, latest_period: null }, BEFORE).statusLine).toBe("No yearly form on file.");
    expect(c.date).toBeNull();
    expect(c.stamp?.text).toBe("Check the record");
    expect(cardCopy({ ...UNCLEAR, group_exemption: 8632 }, BEFORE).note).toContain("parent organization");
  });
  it("explains the record in plain words, free of alarm words", () => {
    const text = meaning({ ...UNCLEAR, group_exemption: 8632 }, BEFORE).join(" ");
    expect(text).toContain("May 15, 1996");
    expect(text).toContain("group exemption 8632");
    expect(text.toLowerCase()).not.toMatch(/fail|penalt|danger|warning|urgent/);
  });
});
