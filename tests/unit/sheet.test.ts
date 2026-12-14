import { describe, expect, it } from "vitest";
import { guessMapping, parseDelimited, parsePasted, toCsv } from "@/lib/sheet";

describe("CSV", () => {
  it("reads quotes, commas inside quotes and a byte-order mark", () => {
    const s = parseDelimited('﻿Group name,City,EIN\n"Lakeside Band Boosters, Inc",Lakeside,58-1971535\r\nOak PTA,,\n');
    expect(s.headers).toEqual(["Group name", "City", "EIN"]);
    expect(s.rows[0]).toEqual(["Lakeside Band Boosters, Inc", "Lakeside", "58-1971535"]);
    expect(s.rows).toHaveLength(2);
  });
  it("reads tab-separated text pasted from a spreadsheet", () => {
    const s = parsePasted("Name\tCity\nOak PTA\tAthens\nPine PTA\tMacon");
    expect(s.rows).toEqual([["Oak PTA", "Athens"], ["Pine PTA", "Macon"]]);
  });
  it("treats plain lines as one group each", () => {
    expect(parsePasted("Oak PTA\n\n58-1500919").rows).toEqual([["Oak PTA"], ["58-1500919"]]);
  });
  it("adds column names when the first row is data", () => {
    expect(parseDelimited("Oak PTA,Athens,581971535\n").headers).toEqual(["Column 1", "Column 2", "Column 3"]);
  });
});

describe("column guess", () => {
  it("finds the name, city and EIN columns", () => {
    const s = parseDelimited("Club,Town,Tax ID\nOak PTA,Athens,58-1971535\n");
    expect(guessMapping(s)).toEqual({ name: 0, city: 1, ein: 2 });
  });
  it("spots an EIN column by its values", () => {
    const s = parseDelimited("Group,Code\nOak PTA,581971535\nPine PTA,58-1500919\n");
    expect(guessMapping(s).ein).toBe(1);
  });
});

describe("CSV out", () => {
  it("quotes only what needs it", () => {
    expect(toCsv([["a", "b,c", 'say "hi"']])).toBe('a,"b,c","say ""hi"""\r\n');
  });
});
