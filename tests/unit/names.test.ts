import { describe, expect, it } from "vitest";
import { noApostrophe, normName } from "@/lib/match-confidence";
import { tidyName } from "@/lib/shown-name";

// The IRS files write every name in capitals, and the pipeline title-cases them. These are real shapes from the files.
describe("short forms in a group's name", () => {
  it.each([
    ["S a M E Guam Post", "S A M E Guam Post"],
    ["Mlk Community Center", "MLK Community Center"],
    ["Pta-Ga Congress", "PTA-GA Congress"],
    ["199-Ga", "199-GA"],
    ["Lassiter Hs Ptso", "Lassiter HS PTSO"],
    ["Chs Band Boosters", "CHS Band Boosters"],
    ["Nj Soccer League", "NJ Soccer League"],
    ["Mcdonough Youth Baseball", "McDonough Youth Baseball"],
    ["Dekalb County Ptas", "DeKalb County PTAs"],
    ["Troop XIV", "Troop XIV"],
  ])("%s reads %s", (stored, shown) => expect(tidyName(stored)).toBe(shown));

  it.each([
    "Maple Ridge Band Boosters Inc", "4th Street Garden Club", "St Marys Academy", "Dios Es Amor", "Mt Zion Elementary",
    "Vitamin a Day", "Al Noor Society", "Friends of the Park",
  ])("%s is left as it is", (name) => expect(tidyName(name)).toBe(name));

  it("gives the same name when it runs on its own answer", () => {
    for (const n of ["S a M E Guam Post", "Lassiter Hs Ptso", "Pta-Ga Congress", "Mcdonough Youth Baseball"]) expect(tidyName(tidyName(n))).toBe(tidyName(n));
  });
});

// No name in the IRS files carries an apostrophe, so a typed one is dropped and the word stays whole.
describe("a typed apostrophe", () => {
  it("is dropped in every form a keyboard gives it", () => {
    for (const mark of ["'", "\u2019", "\u2018", "`", "\u00b4", "\u02bc"]) expect(noApostrophe(`St. Mary${mark}s`)).toBe("St. Marys");
  });
  it("leaves the name equal to the IRS spelling", () => {
    expect(normName("St. Mary\u2019s PTO")).toBe(normName("ST MARYS PTO"));
    expect(normName("O'Brien Elementary PTA")).toBe(normName("OBRIEN ELEMENTARY PTA"));
  });
});
