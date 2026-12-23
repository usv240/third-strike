import { describe, expect, it } from "vitest";
import { confidenceFor, distinctiveWords, keepsDistinctiveWords, kindCheck, normName, wordQuery } from "@/lib/match-confidence";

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

  it("answers a name made only of shared words with low, so one football boosters club is never picked for it (audit 12, gap 239)", () => {
    expect(confidenceFor(cand("Football Boosters Club", 0.95), cand("Lakeside Football Boosters", 0.5), { name: "football boosters" })).toBe("low");
  });

  it("answers a made-up name with low, so nothing is reported as found", () => {
    expect(confidenceFor(cand("Unity Booster Club", 0.45), undefined, { name: "Zorblax Unicorn Booster Club" })).toBe("low");
  });
  it("keeps a different activity or school level out of high, even in the same city (audit 11, gap 202)", () => {
    // Made-up rows: the same school, a different team or level. Each goes to the pick step, never to "All good".
    const rows: [string, string][] = [
      ["Riverside High School Football Boosters", "Riverside High School Baseball Booster Club"],
      ["Riverside Middle School Band Boosters", "Riverside High School Band Boosters"],
      ["Riverside Softball Boosters", "Riverside Band Boosters"],
      ["Riverside Soccer Booster Club", "Riverside High Band Booster Club"],
    ];
    for (const [typed, found] of rows) {
      expect(kindCheck(typed, [found])).toBe("clash");
      expect(confidenceFor(cand(found, 0.95, 0.25), cand("Northside PTA", 0.3), { name: typed, city: "Macon" })).toBe("low");
    }
  });
  it("asks to confirm when the typed activity is not in the candidate's name", () => {
    expect(kindCheck("Riverside High School Football Boosters", ["Riverside High School Booster Club"])).toBe("missing");
    expect(confidenceFor(cand("Riverside High School Booster Club", 0.8), cand("Northside PTA", 0.3), { name: "Riverside High School Football Boosters" })).toBe("medium");
    expect(kindCheck("Riverside HS Cheerleading", ["Riverside High School Cheer Booster Club"])).toBe("ok");
  });
  it("measures the gap on the names, so the city cannot widen it", () => {
    expect(confidenceFor(cand("Riverside Youth Football League", 0.85, 0.25), cand("Riverside Football League", 0.62), { name: "Riverside Youth Football", city: "Macon" })).toBe("medium");
  });
  it("tells twins apart by the typed city: exact name in the one city typed is a match (audit 13, gap 245)", () => {
    const here = cand("Lincoln Elementary PTA", 1.25, 0.25, "Fresno");
    const there = cand("Lincoln Elementary PTA", 1.0, 0, "Stockton");
    expect(confidenceFor(here, there, { name: "Lincoln Elementary PTA", city: "Fresno" })).toBe("high");
    expect(confidenceFor(here, cand("Lincoln Elementary PTA", 1.25, 0.25, "Fresno"), { name: "Lincoln Elementary PTA", city: "Fresno" })).not.toBe("high");
    expect(confidenceFor(cand("Lincoln Elementary PTA", 1.0, 0, "Stockton"), cand("Lincoln Elementary PTA", 1.0, 0, "Fresno"), { name: "Lincoln Elementary PTA" })).not.toBe("high");
  });
});

describe("the fast word search", () => {
  it("asks for every IRS spelling a folded word stands for", () => {
    expect(wordQuery(normName("Central High School Band Boosters Association"))).toBe(
      "central & high & school & band & (booster | boosters) & association",
    );
    expect(wordQuery(normName("Oak Grove Parent Teacher Association"))).toBe("oak & grove & (pta | parent & teacher & association)");
    expect(wordQuery("")).toBeNull();
  });
});
