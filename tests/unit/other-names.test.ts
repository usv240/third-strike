import { describe, expect, it } from "vitest";
import { everyKth, otherNamePairs, scoreRun, share, withTypo, type Ranked } from "@/lib/other-names";

// The name matching test set: an e-Postcard line carries a group's EIN and up to three other names it goes by, so
// "type the other name, expect this EIN" needs nobody to label it. Every line here is made up.
function line(ein: string, year: string, legal: string, others: string[], mail = { city: "Decatur", state: "GA" }, street = { city: "Atlanta", state: "GA" }) {
  const p = Array.from({ length: 26 }, () => "");
  p[0] = ein;
  p[1] = year;
  p[2] = legal;
  p[11] = street.city;
  p[13] = street.state;
  p[18] = mail.city;
  p[20] = mail.state;
  others.forEach((o, i) => { p[23 + i] = o; });
  return p.join("|");
}

describe("pairs from the e-Postcard file", () => {
  it("keeps a school group's other name with its EIN, city and state", () => {
    const pairs = otherNamePairs([line("001234567", "2025", "OAK GROVE PARENT TEACHER ASSOCIATION", ["Oak Grove Eagles Fund"])]);
    expect(pairs).toEqual([{ ein: 1234567, legal: "OAK GROVE PARENT TEACHER ASSOCIATION", other: "Oak Grove Eagles Fund", city: "Decatur", state: "GA" }]);
  });

  it("reads the latest tax year only", () => {
    const pairs = otherNamePairs([
      line("001234567", "2023", "OAK GROVE PTA", ["Old Name Boosters"]),
      line("001234567", "2025", "OAK GROVE PTA", ["New Name Boosters"]),
      line("001234567", "2024", "OAK GROVE PTA", ["Middle Name Boosters"]),
    ]);
    expect(pairs.map((p) => p.other)).toEqual(["New Name Boosters"]);
  });

  it("drops an other name that is the legal name again, a repeat, and one too short to search", () => {
    const pairs = otherNamePairs([line("001234567", "2025", "OAK GROVE PTA", ["Oak Grove Pta", "Eagles Booster Club", "EAGLES BOOSTER CLUB"]), line("001234568", "2025", "MAPLE RIDGE PTO", ["MR"])]);
    expect(pairs.map((p) => p.other)).toEqual(["Eagles Booster Club"]);
  });

  it("keeps a group that is school-like by either name, and no other", () => {
    const pairs = otherNamePairs([
      line("001234567", "2025", "FRIENDS OF OAK GROVE INC", ["Oak Grove Band Boosters"]),
      line("001234568", "2025", "RIVER CITY GARDEN CLUB", ["River City Gardeners"]),
    ]);
    expect(pairs.map((p) => p.ein)).toEqual([1234567]);
  });

  it("falls back to the street address when the mailing address is empty", () => {
    const pairs = otherNamePairs([line("001234567", "2025", "OAK GROVE PTA", ["Eagles Booster Club"], { city: "", state: "" }, { city: "Macon", state: "ga" })]);
    expect(pairs[0]).toMatchObject({ city: "Macon", state: "GA" });
  });

  it("skips a header, a short line and a line with a Windows line end left on", () => {
    const good = `${line("001234567", "2025", "OAK GROVE PTA", ["Eagles Booster Club"])}\r`;
    expect(otherNamePairs(["EIN|TAX YEAR|NAME", "001234567|2025|OAK GROVE PTA", good])).toHaveLength(1);
  });
});

describe("a repeatable sample", () => {
  it("takes every k-th row, the same rows each time", () => {
    const rows = Array.from({ length: 10 }, (_, i) => i);
    expect(everyKth(rows, 5)).toEqual([0, 2, 4, 6, 8]);
    expect(everyKth(rows, 3)).toEqual([0, 3, 6]);
    expect(everyKth(rows, 3)).toEqual(everyKth(rows, 3));
  });

  it("returns everything when asked for all of it or more", () => {
    const rows = [1, 2, 3];
    expect(everyKth(rows, 0)).toBe(rows);
    expect(everyKth(rows, 3)).toBe(rows);
    expect(everyKth(rows, 9)).toBe(rows);
  });
});

describe("one slip of the fingers", () => {
  it("swaps the two middle letters of the longest word", () => {
    expect(withTypo("Lincoln PTA")).toBe("Licnoln PTA");
    expect(withTypo("Oak Grove Elementary PTO")).toBe("Oak Grove Elemnetary PTO");
  });

  it("is empty when no word can carry a slip, or the swap would change nothing", () => {
    expect(withTypo("Oak PTA")).toBe("");
    expect(withTypo("P.T.A. 4 Kids")).toBe("");
    // "Kennedy": the two middle letters are both n.
    expect(withTypo("Kennedy")).toBe("");
  });
});

describe("scoring a run", () => {
  const hit = (ein: number, display_name: string, score: number, cityBonus = 0): Ranked => ({ ein, display_name, name: display_name.toUpperCase(), sort_name: null, city: "Decatur", score, cityBonus });

  it("counts the right group first, the right group shown, and what the rules called a match", () => {
    const s = scoreRun([
      // The same name once folded, with a clear gap: "high", and right.
      { truth: 1, typed: "Riverside High School Band Boosters Inc", hits: [hit(1, "Riverside High School Band Boosters", 1.0), hit(2, "Riverside Middle School PTA", 0.5)] },
      // The right group is second: shown, and not first.
      { truth: 4, typed: "Lakeview Elementary PTA", hits: [hit(3, "Lakeview Elementary PTO", 0.5), hit(4, "Lakeview Elementary PTA Inc", 0.48)] },
      // Nothing came back.
      { truth: 5, typed: "Zorblax Unicorn Booster Club", hits: [] },
    ]);
    expect(s.pairs).toBe(3);
    expect(s.firstRight).toBe(1);
    expect(s.shownRight).toBe(2);
    expect(s.high).toBe(1);
    expect(s.highWrong).toBe(0);
    expect(s.byConfidence.none).toBe(1);
    expect(s.byConfidence.high + s.byConfidence.medium + s.byConfidence.low + s.byConfidence.none + s.byConfidence.exact).toBe(3);
    expect(s.answered).toBe(s.byConfidence.high + s.byConfidence.medium);
  });

  it("counts a wrong group the rules called a match", () => {
    const s = scoreRun([{ truth: 9, typed: "Riverside High School Band Boosters Inc", hits: [hit(1, "Riverside High School Band Boosters", 1.0), hit(2, "Riverside Middle School PTA", 0.5)] }]);
    expect(s.answered).toBe(1);
    expect(s.answeredWrong).toBe(1);
    expect(s.highWrong).toBe(1);
    expect(s.shownRight).toBe(0);
  });

  it("looks no further than the four candidates the page shows", () => {
    const hits = [1, 2, 3, 4, 5].map((n) => hit(n, `Maple Ridge Booster Club ${n}`, 0.5 - n / 100));
    expect(scoreRun([{ truth: 5, typed: "Maple Ridge Booster Club", hits }]).shownRight).toBe(0);
    expect(scoreRun([{ truth: 4, typed: "Maple Ridge Booster Club", hits }]).shownRight).toBe(1);
  });

  it("writes a share to one decimal place, and 0 when there is nothing to divide by", () => {
    expect(share(1, 3)).toBe(33.3);
    expect(share(14, 14)).toBe(100);
    expect(share(0, 0)).toBe(0);
  });
});
