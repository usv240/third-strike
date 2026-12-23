import { describe, expect, it } from "vitest";
import { looksLikeEin } from "@/lib/format";
import { guessMapping, parseDelimited, parsePasted, toCsv } from "@/lib/sheet";

describe("CSV", () => {
  it("reads quotes, commas inside quotes and a byte-order mark", () => {
    const s = parseDelimited('﻿Group name,City,EIN\n"Lakeside Band Boosters, Inc",Lakeside,00-7654321\r\nOak PTA,,\n');
    expect(s.headers).toEqual(["Group name", "City", "EIN"]);
    expect(s.rows[0]).toEqual(["Lakeside Band Boosters, Inc", "Lakeside", "00-7654321"]);
    expect(s.rows).toHaveLength(2);
  });
  it("reads tab-separated text pasted from a spreadsheet", () => {
    const s = parsePasted("Name\tCity\nOak PTA\tAthens\nPine PTA\tMacon");
    expect(s.rows).toEqual([["Oak PTA", "Athens"], ["Pine PTA", "Macon"]]);
  });
  it("treats plain lines as one group each", () => {
    expect(parsePasted("Oak PTA\n\n00-1234567").rows).toEqual([["Oak PTA"], ["00-1234567"]]);
  });
  it("keeps a mixed pasted list one group per line, EINs included", () => {
    const s = parsePasted("Lakeside High Band Boosters\nOak Grove Elementary PTA\n00-1234567");
    expect(s.headers).toEqual(["Group"]);
    expect(s.rows.map((r) => r[0])).toEqual(["Lakeside High Band Boosters", "Oak Grove Elementary PTA", "00-1234567"]);
    expect(s.rows.map((r) => looksLikeEin(r[0]))).toEqual([false, false, true]);
  });
  it("adds column names when the first row is data", () => {
    expect(parseDelimited("Oak PTA,Athens,007654321\n").headers).toEqual(["Column 1", "Column 2", "Column 3"]);
  });
});

describe("column guess", () => {
  it("finds the name, city and EIN columns", () => {
    const s = parseDelimited("Club,Town,Tax ID\nOak PTA,Athens,00-7654321\n");
    expect(guessMapping(s)).toEqual({ name: 0, city: 1, state: null, ein: 2 });
  });
  it("spots an EIN column by its values", () => {
    const s = parseDelimited("Group,Code\nOak PTA,007654321\nPine PTA,00-1234567\n");
    expect(guessMapping(s).ein).toBe(1);
  });
});

describe("CSV out", () => {
  it("quotes only what needs it", () => {
    expect(toCsv([["a", "b,c", 'say "hi"']])).toBe('a,"b,c","say ""hi"""\r\n');
  });
  it("writes a cell a spreadsheet would run as a formula as plain text, and leaves numbers alone", () => {
    expect(toCsv([["=1+1", "+SUM(A1)", "@x", "-cmd", "-12.5", "00-1234567"]])).toBe("'=1+1,'+SUM(A1),'@x,'-cmd,-12.5,00-1234567\r\n");
  });
  it("finds a State column, so a name matches in its own state", () => {
    const s = parseDelimited("Group,City,State,EIN\nOak Hill PTA,Austin,TX,\n");
    expect(guessMapping(s)).toEqual({ name: 0, city: 1, state: 2, ein: 3 });
  });
});

describe("a quote mark that never closes", () => {
  it("names the line instead of merging the rows", () => {
    expect(() => parseDelimited('name,city\n"Oak PTA,Athens\nPine PTO,Macon\n')).toThrow(/Line 2 .* never closes/);
  });
});
