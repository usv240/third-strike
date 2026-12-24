import { describe, expect, it } from "vitest";
import { clearPick } from "@/lib/match-confidence";
import { shownName } from "@/lib/shown-name";
import { trailingState } from "@/lib/states";

describe("a state at the end of a search", () => {
  it("is read as the state, by name or by code", () => {
    expect(trailingState("band boosters georgia")).toEqual({ rest: "band boosters", state: "GA" });
    expect(trailingState("band boosters GA")).toEqual({ rest: "band boosters", state: "GA" });
    expect(trailingState("little league, Florida")).toEqual({ rest: "little league", state: "FL" });
    expect(trailingState("pto in michigan")).toEqual({ rest: "pto", state: "MI" });
    expect(trailingState("little league west virginia")).toEqual({ rest: "little league", state: "WV" });
    expect(trailingState("Lincoln PTA Springfield, IL")).toEqual({ rest: "Lincoln PTA Springfield", state: "IL" });
  });

  it("stays part of the name when it is the whole search, or an everyday word", () => {
    expect(trailingState("georgia")).toBeNull();
    expect(trailingState("new york")).toBeNull();
    // "ms" is a middle school, "hi" and "ok" are words; in capitals or after a comma they are states.
    expect(trailingState("redan ms")).toBeNull();
    expect(trailingState("REDAN MS")).toBeNull();
    expect(trailingState("band boosters, ms")).toEqual({ rest: "band boosters", state: "MS" });
    expect(trailingState("band boosters OK")).toEqual({ rest: "band boosters", state: "OK" });
    expect(trailingState("oak grove pta")).toBeNull();
  });

  it("lets a name typed with its state open the one group it names", () => {
    const hits = [
      { display_name: "Oak Grove PTA", city: "Decatur", state: "GA", sim: 0.7, matched: "words" },
      { display_name: "Oak Grove PTA", city: "Austin", state: "TX", sim: 0.7, matched: "words" },
    ];
    expect(clearPick("oak grove pta georgia", hits).hit?.state).toBe("GA");
  });
});

describe("the name a group is shown under", () => {
  it("leads with the parent when the chapter's own name is a single word or a place", () => {
    expect(shownName("California", "SKILLS USA INC")).toBe("Skills USA (California)");
    expect(shownName("Trailside", "ALASKA PTA")).toBe("Alaska PTA (Trailside)");
    expect(shownName("New York", "ORDER OF THE EXAMPLE")).toBe("Order of the Example (New York)");
    expect(shownName("Trailside", "ALASKA PTA TRAILSIDE")).toBe("Alaska PTA Trailside");
  });

  it("leaves a name that can be recognised as it is", () => {
    expect(shownName("Maple Ridge Band Boosters Inc", "MAPLE RIDGE BAND BOOSTERS INC")).toBe("Maple Ridge Band Boosters Inc");
    expect(shownName("Warner Robins American LL", "LITTLE LEAGUE BASEBALL INC")).toBe("Warner Robins American LL");
    expect(shownName("Lulac", "LULAC INC")).toBe("Lulac");
    expect(shownName("Kiwanis", "KIWANIS")).toBe("Kiwanis");
  });

  it("gives the same name when it runs on its own answer", () => {
    const once = shownName("California", "SKILLS USA INC");
    expect(shownName(once, "SKILLS USA INC")).toBe(once);
  });
});
