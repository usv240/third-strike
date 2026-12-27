import { describe, expect, it } from "vitest";
import { clearlySchool, countyCandidate, mergeDistrict, namesItsPlace, schoolKind } from "@/lib/school-group";

// Real names and IRS activity codes from the loaded release (December 22 measurement in docs/agent-log.md).

describe("which district rows start ticked", () => {
  it("ticks parent and teacher groups and named school levels", () => {
    expect(clearlySchool("Beacon Hill Middle School PTA Inc", null)).toBe(true);
    expect(clearlySchool("Holding Space Foundation Inc", "B94")).toBe(true);
    expect(clearlySchool("Southwest Dekalb High School Band Boosters Inc", "B25")).toBe(true);
  });

  it("reads the IRS shorthand for a school level", () => {
    expect(clearlySchool("Columbia Hs Marching Band Booster", "A6C")).toBe(true);
    expect(clearlySchool("Hendricks Ms Ftbll & Cheer Booster", "B112")).toBe(true);
    expect(clearlySchool("Pope Highschool Volleyball Booster Club Inc", "B11")).toBe(true);
  });

  it("leaves a private school of gymnastics or dance unticked", () => {
    expect(clearlySchool("Atlanta School of Gymnastics Mens Booster Club", "N12")).toBe(false);
    expect(clearlySchool("Canon Academy of Gymnastic Booster Club Inc", "N11")).toBe(false);
    // A public arts school keeps its tick.
    expect(clearlySchool("M E Stillwell School of the Arts Pt", null)).toBe(true);
  });

  it("leaves an education foundation for a cause, a trade or a club unticked", () => {
    expect(clearlySchool("Shriners Education Foundation Inc", "P20", "Decatur")).toBe(false);
    expect(clearlySchool("Pritam Adhikari Education Foundation America", "P30", "Stone Mtn")).toBe(false);
    expect(clearlySchool("West Georgia Pharaoh Education Foundation Inc", "O50", "Lithonia")).toBe(false);
    expect(clearlySchool("Cardiovascular Education Foundation Inc", "E80", "Macon")).toBe(false);
    expect(clearlySchool("Champaign County Extension Education Foundation", "O52", "Pekin")).toBe(false);
    // An education code alone does not make a chamber of commerce fund a school's.
    expect(clearlySchool("Pompano Beach Chamber Commerce Education Foundation Inc", "B11", "Pompano Beach")).toBe(false);
    expect(clearlySchool("Georgia Food Industry Education Foundation Inc", "B82", "Smyrna")).toBe(false);
  });

  it("ticks a district fund named for its place, whatever its activity code", () => {
    expect(clearlySchool("Decatur Education Foundation Inc", "B12", "Decatur")).toBe(true);
    expect(clearlySchool("Smyrna Education Foundation Inc", "T30", "Smyrna")).toBe(true);
    expect(clearlySchool("Douglas County Education Foundation", "T31Z", "Douglasville")).toBe(true);
    expect(clearlySchool("Klein Isd Education Foundation", "T30", "Klein")).toBe(true);
    expect(clearlySchool("Lufkin Isd Education Foundation", "P99", "Lufkin")).toBe(true);
    expect(namesItsPlace("Education Foundation of Neenah Joint School District Inc", "Neenah")).toBe(true);
  });

  it("ticks a fund named for a county once the IRS file shows that county", () => {
    const ga = new Set(["bartow", "gilmer"]);
    expect(clearlySchool("Bartow Education Foundation Inc", "B90", "Cartersville")).toBe(false);
    expect(clearlySchool("Bartow Education Foundation Inc", "B90", "Cartersville", ga)).toBe(true);
    expect(clearlySchool("Thillen Education Foundation Inc", "B82", "Greensboro", ga)).toBe(false);
  });

  it("asks about county names only for short place-like words", () => {
    expect(countyCandidate("Bartow Education Foundation Inc")).toBe("bartow");
    expect(countyCandidate("Ben Hill Education Foundation")).toBe("ben hill");
    expect(countyCandidate("Georgia Assoc of Orthodontists Medical Education Foundation Inc")).toBeNull();
    expect(countyCandidate("Fenton Chsd 100 Education Foundation")).toBeNull();
    expect(countyCandidate("Douglas County Education Foundation")).toBeNull();
    expect(countyCandidate("Tucker Middle School PTO")).toBeNull();
  });

  it("labels a fund that is not clearly a school's as a foundation", () => {
    expect(schoolKind("Shriners Education Foundation Inc", "P20", "Decatur")).toBe("Foundation");
    expect(schoolKind("Decatur Education Foundation Inc", "B12", "Decatur")).toBe("School foundation");
    expect(schoolKind("Rowland Es PTA", "B01")).toBe("PTA");
  });
});

describe("the county lookup", () => {
  it("never asks about a state's name", () => {
    expect(countyCandidate("Georgia Education Foundation Inc")).toBeNull();
    expect(countyCandidate("New York Education Foundation")).toBeNull();
    expect(countyCandidate("Whitfield Education Foundation Inc")).toBe("whitfield");
  });
});

describe("kind labels for groups the IRS codes as parent groups (judge audit 15)", () => {
  it("names the kind from the group's own name before the IRS code", () => {
    expect(schoolKind("Murdock Elementary School Foundation Inc", "B94", "Marietta")).toMatch(/oundation$/);
    expect(schoolKind("Walton Broadcast Booster Club Inc", "B94", "Marietta")).toBe("Boosters");
    expect(schoolKind("Walton Band Parents", "B94")).toBe("Band boosters");
    expect(schoolKind("Friends of Oak Grove", "B94")).toBe("Parent group");
    expect(schoolKind("Oak Grove PTA", "B94")).toBe("PTA");
  });
});

describe("kind labels for parent and teacher groups written out in full (AI judge review, December 24)", () => {
  it("reads a Parent Teacher Organization as a PTO", () => {
    expect(schoolKind("Museum School Parent Teacher Organization", null, "Decatur")).toBe("PTO");
    expect(schoolKind("Museum School Parent Teacher Organization", "B94", "Decatur")).toBe("PTO");
    expect(schoolKind("Oak Grove Parent-Teacher Organisation Inc", null)).toBe("PTO");
    expect(schoolKind("Pine Ridge Parent Teacher Org", "B94")).toBe("PTO");
    expect(schoolKind("Elm Street Parents and Teachers Organization", null)).toBe("PTO");
  });

  it("keeps a PTSA a PTSA and a PTA a PTA, by letters or written out", () => {
    expect(schoolKind("Decatur Hs PTSA", "B94")).toBe("PTSA");
    expect(schoolKind("Lakeside High Parent Teacher Student Association", null)).toBe("PTSA");
    expect(schoolKind("Oak Grove Parent Teacher Association", null)).toBe("PTA");
    expect(schoolKind("Oak Grove Parent-Teacher Assn", "B94")).toBe("PTA");
    expect(schoolKind("Georgia PTA Oak Grove Elementary", null)).toBe("PTA");
    expect(schoolKind("Tucker Middle School PTO", null)).toBe("PTO");
  });

  it("reads a Parent Teacher Student Organization as a PTSO", () => {
    expect(schoolKind("Northview High PTSO Inc", null)).toBe("PTSO");
    expect(schoolKind("Northview High Parent Teacher Student Organization", null)).toBe("PTSO");
  });

  it("goes by the letters when a name carries both", () => {
    expect(schoolKind("Oak Grove PTA Parent Teacher Organization", null)).toBe("PTA");
  });

  it("calls a parent and teacher club or fellowship a parent group, and leaves other names as they were", () => {
    expect(schoolKind("Grace Academy Parent Teacher Fellowship", null)).toBe("Parent group");
    expect(schoolKind("Walton Band Parents", null)).toBe("Band boosters");
    expect(schoolKind("Captain Planet Foundation Inc", null, "Atlanta")).toBe("Foundation");
  });

  it("still ticks a Parent Teacher Organization as a school group", () => {
    expect(clearlySchool("Museum School Parent Teacher Organization", null, "Decatur")).toBe(true);
  });
});

describe("a district's rows from one or more sources, with a safety cap (AI judge review, December 24)", () => {
  const row = (zip: string, name: string) => ({ zip, name, ein: "000000000" });
  const zipRows = (zip: string, n: number) => Array.from({ length: n }, (_, i) => row(zip, `Group ${String(i).padStart(4, "0")}`));

  it("returns a set under the cap whole, with the count per ZIP code", () => {
    const rows = [...zipRows("30030", 3), ...zipRows("30068", 17)];
    const d = mergeDistrict([[{ zip: "30030", n: 3 }, { zip: "30068", n: 17 }]], [rows], 3000);
    expect(d.total).toBe(20);
    expect(d.rows).toHaveLength(20);
    expect(d.perZip).toEqual({ "30030": 3, "30068": 17 });
  });

  it("counts a ZIP code whose rows were all cut, so it is never called empty", () => {
    // The audit: forty ZIP codes, a cap reached in the early ones, and 30068 with 17 groups reported as having none.
    const counts = [{ zip: "30004", n: 400 }, { zip: "30005", n: 200 }, { zip: "30068", n: 17 }];
    const sqlRows = [...zipRows("30004", 400), ...zipRows("30005", 100)]; // what a 500-row limit lets through
    const d = mergeDistrict([counts], [sqlRows], 500);
    expect(d.rows).toHaveLength(500);
    expect(d.total).toBe(617);
    expect(d.total - d.rows.length).toBe(117);
    expect(d.rows.at(-1)?.zip).toBe("30005");
    const zips = ["30004", "30005", "30068", "99999"];
    expect(zips.filter((z) => !d.perZip[z])).toEqual(["99999"]);
  });

  it("adds the counts of two sources and merges their rows in ZIP code then name order", () => {
    const a = [row("30030", "Beacon Hill PTA"), row("30033", "Oak Grove PTA")];
    const b = [row("30030", "Avondale Boosters"), row("30032", "Columbia Band Boosters")];
    const d = mergeDistrict([[{ zip: "30030", n: 1 }, { zip: "30033", n: 1 }], [{ zip: "30030", n: 1 }, { zip: "30032", n: 1 }]], [a, b], 3);
    expect(d.perZip).toEqual({ "30030": 2, "30032": 1, "30033": 1 });
    expect(d.total).toBe(4);
    expect(d.rows.map((r) => r.name)).toEqual(["Avondale Boosters", "Beacon Hill PTA", "Columbia Band Boosters"]);
  });

  it("reads a count that arrives as text as a number", () => {
    const d = mergeDistrict([[{ zip: "30030", n: "12" as unknown as number }, { zip: "30033", n: 5 }]], [[]], 3000);
    expect(d.total).toBe(17);
  });
});
