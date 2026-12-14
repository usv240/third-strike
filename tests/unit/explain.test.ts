import { describe, expect, it } from "vitest";
import { cardCopy, meaning, timeline } from "@/lib/explain";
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
  it("is empty for a cancelled group", () => {
    expect(timeline({ ...SAMPLE, status: "revoked" })).toEqual([]);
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
