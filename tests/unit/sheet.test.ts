import { describe, expect, it } from "vitest";
import { looksLikeEin } from "@/lib/format";
import { guessMapping, parseDelimited, parsePasted, sendNarrowing, toCsv, type Sent } from "@/lib/sheet";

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
  it("treats plain lines as one group each, with an EIN in its own column", () => {
    const s = parsePasted("Oak PTA\n\n00-1234567");
    expect(s.headers).toEqual(["Group", "EIN"]);
    expect(s.rows).toEqual([["Oak PTA", ""], ["", "00-1234567"]]);
  });
  it("keeps a mixed pasted list one group per line, EINs included", () => {
    const s = parsePasted("Lakeside High Band Boosters\nOak Grove Elementary PTA\n00-1234567");
    expect(s.headers).toEqual(["Group", "EIN"]);
    expect(s.rows.map((r) => r[0])).toEqual(["Lakeside High Band Boosters", "Oak Grove Elementary PTA", ""]);
    expect(s.rows.map((r) => looksLikeEin(r[1]))).toEqual([false, false, true]);
    expect(guessMapping(s)).toEqual({ name: 0, city: null, state: null, ein: 1 });
  });
  it("reads a list of names only as one column", () => {
    const s = parsePasted("Oak PTA\nPine PTO");
    expect(s.headers).toEqual(["Group"]);
    expect(s.rows).toEqual([["Oak PTA"], ["Pine PTO"]]);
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

// ---- AI judge review, December 24: the first pasted row, the box's own example, and a row the firewall sets aside.

const AUDIT_PASTE = "Lassiter High School Band Boosters, Marietta\nOak Grove PTA, Atlanta\nDecatur Hs PTSA, Decatur";
const PLACEHOLDER = "Lakeside High Band Boosters, Lakeside\nOak Grove Elementary PTA\n00-1234567";

describe("a pasted list with no heading row (audit)", () => {
  it("keeps the first line as a group and reads the city after the comma", () => {
    const s = parsePasted(AUDIT_PASTE);
    expect(s.headerRow).toBe(false);
    expect(s.headers).toEqual(["Group", "City"]);
    expect(s.rows).toEqual([
      ["Lassiter High School Band Boosters", "Marietta"],
      ["Oak Grove PTA", "Atlanta"],
      ["Decatur Hs PTSA", "Decatur"],
    ]);
    expect(guessMapping(s)).toEqual({ name: 0, city: 1, state: null, ein: null });
  });

  it("reads the box's own example the way it looks: a name and city, a name, an EIN", () => {
    const s = parsePasted(PLACEHOLDER);
    expect(s.headers).toEqual(["Group", "City", "EIN"]);
    expect(s.rows).toEqual([
      ["Lakeside High Band Boosters", "Lakeside", ""],
      ["Oak Grove Elementary PTA", "", ""],
      ["", "", "00-1234567"],
    ]);
    expect(guessMapping(s)).toEqual({ name: 0, city: 1, state: null, ein: 2 });
  });

  it("keeps a row of markup as a row of its own, beside the good rows", () => {
    const s = parsePasted("Lassiter Band Boosters, Marietta\n<script>alert(1)</script>\nMaple Ridge Band Boosters");
    expect(s.headers).toEqual(["Group", "City"]);
    expect(s.rows).toEqual([["Lassiter Band Boosters", "Marietta"], ["<script>alert(1)</script>", ""], ["Maple Ridge Band Boosters", ""]]);
  });

  it("reads each line by its own shape: EIN first or last, with or without a dash, a state after the city", () => {
    const s = parsePasted("58-1234567, Oak PTA, Athens, GA\nPine PTO, Macon, ga, 581234568\nElm Boosters\n581234569");
    expect(s.headers).toEqual(["Group", "City", "State", "EIN"]);
    expect(s.rows).toEqual([
      ["Oak PTA", "Athens", "GA", "58-1234567"],
      ["Pine PTO", "Macon", "ga", "581234568"],
      ["Elm Boosters", "", "", ""],
      ["", "", "", "581234569"],
    ]);
    expect(guessMapping(s)).toEqual({ name: 0, city: 1, state: 2, ein: 3 });
  });

  it("takes a state code straight after the name as the state, and Inc as part of the name", () => {
    const s = parsePasted("Oak Hill PTA, TX\nLakeside Band Boosters, Inc., Lakeside");
    expect(s.headers).toEqual(["Group", "City", "State"]);
    expect(s.rows).toEqual([["Oak Hill PTA", "", "TX"], ["Lakeside Band Boosters Inc.", "Lakeside", ""]]);
  });

  it("keeps anything further in its own column, so nothing typed is dropped", () => {
    const s = parsePasted("Oak PTA, Athens, GA, 30601, Jane\nPine PTO, Macon");
    expect(s.headers).toEqual(["Group", "City", "State", "Other"]);
    expect(s.rows[0]).toEqual(["Oak PTA", "Athens", "GA", "30601, Jane"]);
    expect(s.rows[1]).toEqual(["Pine PTO", "Macon", "", ""]);
  });

  it("reads tab-separated lines with no heading row the same way, commas inside a name left alone", () => {
    const s = parsePasted("Friends of Oak Grove, Marietta Chapter\tMarietta\nPine PTO\tMacon");
    expect(s.rows).toEqual([["Friends of Oak Grove, Marietta Chapter", "Marietta"], ["Pine PTO", "Macon"]]);
  });

  it("reads a line with a quote mark that never closes as it stands", () => {
    expect(parsePasted('"Oak PTA, Athens\nPine PTO, Macon').rows).toEqual([["Oak PTA", "Athens"], ["Pine PTO", "Macon"]]);
  });
});

describe("which first rows are headings (audit)", () => {
  it("uses a first row as headings only when every filled cell is a column word", () => {
    for (const head of ["Name,City", "Group name, City, State, ZIP, EIN", "ORGANIZATION,TOWN,TAX ID", "Organisation;City", "name\tcity\tein", "Group Name:, Tax ID #, E-mail"]) {
      const s = parsePasted(`${head}\n${head.includes("\t") ? "Oak PTA\tAthens" : head.includes(";") ? "Oak PTA;Athens" : "Oak PTA, Athens"}`);
      expect(s.headerRow, head).toBe(true);
      expect(s.rows, head).toHaveLength(1);
    }
  });

  it("keeps a group's name as a group even when it holds a column word", () => {
    for (const first of ["Lassiter High School Band Boosters, Marietta", "Oak Grove Garden Club, Atlanta", "Name of the Lord Church, City of Refuge", "School, Marietta", "Tax Group, Organization City"]) {
      const s = parsePasted(`${first}\nOak PTA, Athens`);
      expect(s.headerRow, first).toBe(false);
      expect(s.rows, first).toHaveLength(2);
    }
  });

  it("reads a lone line as a group, since a heading row with nothing under it is not a list", () => {
    expect(parsePasted("School").rows).toEqual([["School"]]);
  });

  it("applies the same rule to a file, and numbers the columns when the first row is a group", () => {
    const withHead = parseDelimited("Group,City\nLassiter High School Band Boosters,Marietta\n");
    expect(withHead.headerRow).toBe(true);
    expect(withHead.rows).toHaveLength(1);
    const noHead = parseDelimited("Lassiter High School Band Boosters,Marietta\nOak Grove PTA,Atlanta\n");
    expect(noHead.headerRow).toBe(false);
    expect(noHead.headers).toEqual(["Column 1", "Column 2"]);
    expect(noHead.rows).toHaveLength(2);
  });

  it("lets the visitor read the first row the other way, in one step", () => {
    const paste = "Name, City\nOak PTA, Athens";
    expect(parsePasted(paste).headerRow).toBe(true);
    const asGroup = parsePasted(paste, "group");
    expect(asGroup.headerRow).toBe(false);
    expect(asGroup.rows).toEqual([["Name", "City"], ["Oak PTA", "Athens"]]);
    const asHeadings = parsePasted("Roster, Home\nOak PTA, Athens", "headings");
    expect(asHeadings.headers).toEqual(["Roster", "Home"]);
    expect(asHeadings.rows).toEqual([["Oak PTA", "Athens"]]);
    expect(parseDelimited("Group,City\nOak PTA,Athens\n", "group").rows).toHaveLength(2);
    expect(parseDelimited("Roster,Home\nOak PTA,Athens\n", "headings").headers).toEqual(["Roster", "Home"]);
  });
});

describe("a batch the firewall refuses is narrowed to the rows it turned away (audit)", () => {
  // A stand-in for the firewall: any request holding a row from `bad` is refused whole.
  function run(count: number, bad: number[], opts: { hold?: boolean; stopAt?: number } = {}) {
    const results = new Map<number, string>();
    const refused: number[] = [];
    const sends: number[][] = [];
    let probes = 0;
    const stop = sendNarrowing<{ i: number; v: string }>(Array.from({ length: count }, (_, i) => i), {
      send: async (at): Promise<Sent<{ i: number; v: string }>> => {
        sends.push(at);
        if (opts.stopAt !== undefined && sends.length === opts.stopAt) return { kind: "stop", message: "Matching is resting for a moment. Please try again." };
        if (opts.hold || at.some((r) => bad.includes(r))) return { kind: "refused" };
        return { kind: "ok", results: at.map((r, i) => ({ i, v: `row ${r}` })) };
      },
      plainGetsThrough: async () => {
        probes++;
        return !opts.hold;
      },
      onResults: (at, rs) => {
        for (const x of rs) results.set(at[x.i], x.v);
      },
      onRefused: (r) => {
        refused.push(r);
      },
    });
    return stop.then((s) => ({ stop: s, results, refused, sends, probes }));
  }

  it("sends a clean batch once", async () => {
    const r = await run(50, []);
    expect(r.stop).toBeNull();
    expect(r.sends).toHaveLength(1);
    expect(r.probes).toBe(0);
    expect(r.results.size).toBe(50);
  });

  it("marks the one row turned away and checks the other two (the audit's paste)", async () => {
    const r = await run(3, [1]);
    expect(r.stop).toBeNull();
    expect(r.refused).toEqual([1]);
    expect([...r.results.keys()].sort()).toEqual([0, 2]);
    expect(r.results.get(2)).toBe("row 2");
  });

  it("finds every row turned away in a full batch, and each good row is accepted exactly once", async () => {
    const bad = [0, 17, 18, 49];
    const r = await run(50, bad);
    expect(r.stop).toBeNull();
    expect(r.refused.sort((a, b) => a - b)).toEqual(bad);
    expect(r.results.size).toBe(46);
    const accepted = r.sends.filter((at) => !at.some((x) => bad.includes(x))).flat();
    expect(accepted).toHaveLength(46);
    expect(new Set(accepted).size).toBe(46);
    // One row turned away in fifty takes about a dozen requests, not fifty.
    expect((await run(50, [23])).sends.length).toBeLessThanOrEqual(13);
  });

  it("marks nothing when the firewall is refusing every request from the connection", async () => {
    const r = await run(50, [], { hold: true });
    expect(r.stop).toEqual({ firewall: true });
    expect(r.refused).toEqual([]);
    expect(r.sends).toHaveLength(1);
    expect(r.probes).toBe(1);
  });

  it("passes on the site's own reason to stop, and keeps what was checked before it", async () => {
    const r = await run(4, [3], { stopAt: 3 });
    expect(r.stop).toEqual({ firewall: false, message: "Matching is resting for a moment. Please try again." });
    expect([...r.results.keys()]).toEqual([0, 1]);
    expect(r.refused).toEqual([]);
  });
});

describe("the heading row of an uploaded file", () => {
  it("is found when the office added a column of its own", () => {
    const s = parseDelimited("Name,City,Dues paid 2026\nOak Grove PTA,Atlanta,yes\nDecatur Hs PTSA,Decatur,no");
    expect(s.headerRow).toBe(true);
    expect(s.headers).toEqual(["Name", "City", "Dues paid 2026"]);
    expect(s.rows).toHaveLength(2);
  });
  it("leaves a group whose name is a column word as a group", () => {
    const s = parseDelimited("Booster Club,Marietta\nOak Grove PTA,Atlanta");
    expect(s.headerRow).toBe(false);
    expect(s.rows).toHaveLength(2);
  });
  it("never reads a row with an EIN as headings", () => {
    const s = parseDelimited("School,District,58-2522941\nOak Grove PTA,Atlanta,58-1234567");
    expect(s.headerRow).toBe(false);
    expect(s.rows).toHaveLength(2);
  });
});
