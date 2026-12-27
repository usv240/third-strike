import { describe, expect, it } from "vitest";
import { MADE_UP, SAMPLE_CANCELLED, SAMPLE_GOOD, SAMPLE_ORG, madeUp, madeUpSlug } from "@/content/sample";
import { standing } from "@/lib/date-rule";
import { backdatingEnds, cardCopy, meaning } from "@/lib/explain";

const NOW = new Date("2026-12-25T17:00:00Z");

describe("the made-up sample groups", () => {
  it("gives the on-track group the dates the rule gives", () => {
    const s = standing({ periodEndMonth: 12, lastFiledYearEnd: 2025 }, SAMPLE_GOOD.as_of);
    expect(s.missing).toBe(0);
    expect(SAMPLE_GOOD.missing).toBe(s.missing);
    expect(SAMPLE_GOOD.next_due).toBe(s.nextDue);
    expect(SAMPLE_GOOD.file_by).toBe(s.fileBy);
    expect(SAMPLE_GOOD.cancel_on).toBe(s.cancelOn);
    expect(s.dues).toEqual(["2027-05-15", "2028-05-15", "2029-05-15"]);
  });

  it("gives the two-years-behind group the dates the rule gives", () => {
    const s = standing({ periodEndMonth: 12, lastFiledYearEnd: 2023 }, SAMPLE_ORG.as_of);
    expect(s.missing).toBe(2);
    expect(SAMPLE_ORG.next_due).toBe(s.nextDue);
    expect(SAMPLE_ORG.file_by).toBe(s.fileBy);
    expect(SAMPLE_ORG.cancel_on).toBe(s.cancelOn);
  });

  it("ends the cancelled group's 15 months on the day the rule gives", () => {
    expect(SAMPLE_CANCELLED.window_end).toBe(backdatingEnds({ revoked_on: SAMPLE_CANCELLED.revoked_on, posted_on: SAMPLE_CANCELLED.posted_on, window_end: null }));
    expect(SAMPLE_CANCELLED.window_end).toBe("2027-11-10");
  });

  it("opens each one by its slug or its EIN, and nothing else", () => {
    expect(madeUp("sample-good", "2026-12-25")?.ein).toBe(SAMPLE_GOOD.ein);
    expect(madeUp("sample-cancelled", "2026-12-25")?.ein).toBe(SAMPLE_CANCELLED.ein);
    expect(madeUp("001234568", "2026-12-25")?.ein).toBe(SAMPLE_GOOD.ein);
    expect(madeUp("00-1234569", "2026-12-25")?.ein).toBe(SAMPLE_CANCELLED.ein);
    // The seeded sample is read from the database, and an inherited property name is not a group.
    expect(madeUp("sample", "2026-12-25")).toBeNull();
    expect(madeUp("constructor", "2026-12-25")).toBeNull();
    expect(madeUp("toString", "2026-12-25")).toBeNull();
    expect(madeUp("581234568", "2026-12-25")).toBeNull();
  });

  it("names the slug of each, and null for a real EIN", () => {
    expect(madeUpSlug(SAMPLE_GOOD.ein)).toBe("sample-good");
    expect(madeUpSlug(SAMPLE_CANCELLED.ein)).toBe("sample-cancelled");
    expect(madeUpSlug(SAMPLE_ORG.ein)).toBeNull();
    expect(madeUpSlug(581234568)).toBeNull();
  });

  it("moves the cancelled group out of its 15 months the day after they end", () => {
    expect(madeUp("sample-cancelled", "2027-11-10")?.status).toBe("revoked_window");
    expect(madeUp("sample-cancelled", "2027-11-11")?.status).toBe("revoked");
  });

  it("uses EINs the IRS does not issue: each starts 00", () => {
    for (const o of [SAMPLE_ORG, ...Object.values(MADE_UP)]) expect(String(o.ein).padStart(9, "0").slice(0, 2)).toBe("00");
  });

  it("reads as the three answers the home page promises", () => {
    expect(cardCopy(SAMPLE_GOOD, NOW).paper).toBe("s-good");
    expect(cardCopy(SAMPLE_ORG, NOW).paper).toBe("s-two");
    expect(cardCopy(madeUp("sample-cancelled", "2026-12-25")!, NOW).paper).toBe("s-cancelled");
    for (const o of [SAMPLE_GOOD, SAMPLE_ORG, SAMPLE_CANCELLED]) expect(meaning(o, NOW).length).toBeGreaterThan(0);
  });
});
