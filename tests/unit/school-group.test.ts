import { describe, expect, it } from "vitest";
import { clearlySchool, countyCandidate, namesItsPlace, schoolKind } from "@/lib/school-group";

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
