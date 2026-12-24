import { describe, expect, it } from "vitest";
import { clearPick, nameHolds, normName, wordQuery } from "@/lib/match-confidence";

// Which search hit opens on Enter. The lists below are what the search returned for names typed the way people say
// them, in the order it returned them, so each case is a search a visitor ran.

const hit = (display_name: string, city: string, state: string, sim: number, matched = "words") => ({ display_name, city, state, sim, matched });

describe("school levels are read in either spelling", () => {
  it("folds the long forms to the letters the IRS writes", () => {
    expect(normName("Redan Middle School PTSA")).toBe("redan ms ptsa");
    expect(normName("Decatur High PTSA")).toBe("decatur hs ptsa");
    expect(normName("Poole Elementary School PTA")).toBe("poole es pta");
    expect(normName("Poole Elem. PTA")).toBe("poole es pta");
    expect(normName("Decatur Hs PTSA")).toBe("decatur hs ptsa");
  });

  it("asks the word index for every spelling a folded word stands for", () => {
    expect(wordQuery(normName("Redan Middle School PTSA"))).toBe("redan & (ms | middle) & (ptsa | parent & teacher & student & association)");
    expect(wordQuery(normName("Poole Elementary PTA"))).toBe("poole & (es | elementary | elem) & (pta | parent & teacher & association)");
  });

  it("leaves a name with no level word as it was", () => {
    expect(normName("Highland Park Booster Club")).toBe("highland park booster club");
    expect(normName("Middleton Youth League")).toBe("middleton youth league");
  });
});

describe("a name accounts for what was typed", () => {
  it("holds when every typed word is in the group's name", () => {
    expect(nameHolds("Decatur High School PTSA", { display_name: "Decatur Hs PTSA" })).toBe(true);
    expect(nameHolds("Decatur High School PTSA", { display_name: "Columbia High PTSA", city: "Decatur" })).toBe(false);
  });

  it("lets a city follow the name, and keeps a city in front as part of the name", () => {
    const lincoln = { display_name: "Lincoln Es PTA", city: "Springfield", state: "IL" };
    expect(nameHolds("Lincoln Elementary PTA Springfield", lincoln)).toBe(false);
    expect(nameHolds("Lincoln Elementary PTA Springfield", lincoln, true)).toBe(true);
    expect(nameHolds("Lincoln Elementary PTA IL", lincoln, true)).toBe(true);
    // "Decatur" in front names the school, so a Columbia group in Decatur is another group.
    expect(nameHolds("Decatur High PTSA", { display_name: "Columbia High PTSA", city: "Decatur", state: "GA" }, true)).toBe(false);
  });

  it("holds nothing for an empty box", () => {
    expect(nameHolds("", { display_name: "Decatur Hs PTSA" })).toBe(false);
  });
});

describe("which hit opens on Enter", () => {
  it("opens the school typed in full, wherever the search listed it", () => {
    const hits = [hit("Columbia High PTSA", "Decatur", "GA", 0.37), hit("Decatur Hs PTSA", "Decatur", "GA", 1), hit("Towers Hs PTSA", "Decatur", "GA", 0.35)];
    expect(clearPick("Decatur High PTSA", hits)).toEqual({ hit: hits[1], why: "one" });
    expect(clearPick("Decatur High School PTSA", hits).hit).toBe(hits[1]);
  });

  it("opens Poole, and leaves Pooler in the list", () => {
    const hits = [hit("Poole Es PTA", "Dallas", "GA", 1), hit("Pooler Es PTA", "Bloomingdale", "GA", 0.79, "close")];
    expect(clearPick("Poole Elementary School PTA", hits).hit).toBe(hits[0]);
  });

  it("shows the list when the typed name is another group's: a PTA is asked for and a PTSA is on file", () => {
    const hits = [hit("Decatur Hs PTSA", "Decatur", "GA", 0.72), hit("Southwest Dekalb High PTA", "Decatur", "GA", 0.32)];
    expect(clearPick("Decatur High School PTA", hits)).toEqual({ hit: null, why: "several" });
  });

  it("shows the list when no hit carries the typed name", () => {
    // A Florida school searched where only look-alikes were found: nothing opens by itself.
    const hits = [hit("Bear Creek Ms PTSA", "Fairburn", "GA", 0.38, "close"), hit("Couch Ms PTSA", "Grayson", "GA", 0.35, "close")];
    expect(clearPick("Pompano Beach Middle School PTSA", hits)).toEqual({ hit: null, why: "several" });
  });

  it("opens the group that holds the name, ahead of a longer name listed first", () => {
    const hits = [hit("Crystal Lake Ms PTSA", "Pompano Beach", "FL", 0.5), hit("Pompano Beach Middle PTSA", "Pompano Beach", "FL", 0.9)];
    expect(clearPick("Pompano Beach Middle School PTSA", hits).hit).toBe(hits[1]);
  });

  it("asks which one when two groups share the name", () => {
    const hits = [hit("Lincoln Es PTA", "Springfield", "IL", 1), hit("Lincoln Es PTA", "Lincoln", "NE", 1)];
    expect(clearPick("Lincoln Elementary PTA", hits)).toEqual({ hit: null, why: "twins" });
    // The city after the name settles it.
    expect(clearPick("Lincoln Elementary PTA Springfield", hits).hit).toBe(hits[0]);
  });

  it("opens an EIN match at once, and nothing for an empty list", () => {
    const byEin = hit("Any Group", "Atlanta", "GA", 1, "ein");
    expect(clearPick("58-2522941", [byEin])).toEqual({ hit: byEin, why: "one" });
    expect(clearPick("anything", [])).toEqual({ hit: null, why: "none" });
  });

  it("opens a close spelling only when it stands well clear of the rest", () => {
    const clear = [hit("Maple Ridge Band Booster", "Decatur", "GA", 0.86, "close"), hit("Maple Grove Band", "Macon", "GA", 0.4, "close")];
    expect(clearPick("Mapel Ridge Band Booster", clear).hit).toBe(clear[0]);
    const crowded = [hit("Maple Ridge Band Booster", "Decatur", "GA", 0.8, "close"), hit("Maple Ridge Band Parents", "Decatur", "GA", 0.7, "close")];
    expect(clearPick("Mapel Ridge Band", crowded)).toEqual({ hit: null, why: "several" });
  });
});
