import { describe, expect, it } from "vitest";
import { cardCopy, checkFirstStep, meaning, taxYear, timeline } from "@/lib/explain";
import { SAMPLE } from "./fixtures";

describe("card copy", () => {
  it("shows the file-by date and the stamp for two missing years", () => {
    const c = cardCopy(SAMPLE);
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
    expect(cardCopy(SAMPLE).stamp?.text).toBe("File now");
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
