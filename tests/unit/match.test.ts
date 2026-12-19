import { describe, expect, it } from "vitest";
import { confidenceFor, distinctiveWords, keepsDistinctiveWords } from "@/lib/match-confidence";

const cand = (display_name: string, score: number, cityBonus = 0, city: string | null = "Macon") => ({ display_name, name: display_name.toUpperCase(), sort_name: null, city, score, cityBonus });

describe("list matching confidence", () => {
  it("keeps only the words that name one group", () => {
    expect(distinctiveWords("Riverside High School Band Boosters, Inc.")).toEqual(["riverside"]);
    expect(distinctiveWords("Parent Teacher Association")).toEqual([]);
  });

  it("sends a different school's boosters to the pick step, even when the city matches (audit 10, gap 184)", () => {
    const best = cand("Northside High School Band Boosters", 0.92, 0.25);
    expect(keepsDistinctiveWords("Riverside High School Band Boosters", [best.display_name, best.name])).toBe(false);
    expect(confidenceFor(best, cand("Southwest High School Band Boosters", 0.6), { name: "Riverside High School Band Boosters", city: "Macon" })).toBe("low");
  });

  it("never lets the city bonus alone lift a match to high", () => {
    const best = cand("Smyrna Youth Soccer Association", 0.7, 0.25);
    expect(confidenceFor(best, cand("Smyrna Soccer Club", 0.3), { name: "Smyrna Youth Soccer Assn", city: "Macon" })).toBe("medium");
  });

  it("is high for the same name, and for a strong name match with a clear gap", () => {
    expect(confidenceFor(cand("Riverside High School Band Boosters", 1.25, 0.25), cand("Riverside Middle School PTA", 0.6), { name: "Riverside High School Band Boosters Inc", city: "Macon" })).toBe("high");
    expect(confidenceFor(cand("Riverside Elementary PTA", 0.75), cand("Riverside Middle PTA", 0.5), { name: "Riverside Elementary School PTA" })).toBe("high");
  });

  it("answers a made-up name with low, so nothing is reported as found", () => {
    expect(confidenceFor(cand("Unity Booster Club", 0.45), undefined, { name: "Zorblax Unicorn Booster Club" })).toBe("low");
  });
});
