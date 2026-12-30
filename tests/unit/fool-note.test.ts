import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { SAMPLE_ORG } from "@/content/sample";
import { checkLine as serverCheckLine, handoverFacts } from "@/lib/ai/handover";
import { checkLine } from "@/lib/ai/checks";
import { factSheet } from "@/lib/facts";
import { foolTheNote } from "@/lib/fool-note";

const root = (path: string) => fileURLToPath(new URL(`../../${path}`, import.meta.url));
const facts = handoverFacts(factSheet(SAMPLE_ORG), SAMPLE_ORG);
const built = foolTheNote(SAMPLE_ORG, facts)!;
// Before and after the tax year 2026 form opens on January 1, 2027.
const DAYS = [new Date("2026-12-30T15:00:00Z"), new Date("2027-01-05T15:00:00Z")];
const plant = (id: string) => built.plants.find((p) => p.id === id)!;

describe("Try to fool the note", () => {
  it("runs the very function the server runs on each sentence of the note", () => {
    expect(serverCheckLine).toBe(checkLine);
  });

  it("keeps the checks free of AWS clients and Node built-ins, so a browser can run them", () => {
    const src = readFileSync(root("lib/ai/checks.ts"), "utf8");
    const imports = [...src.matchAll(/^import .* from "([^"]+)";/gm)].map((m) => m[1]);
    expect(imports).toEqual(["../facts"]);
    expect(src).toMatch(/^import type \{ Fact \} from "\.\.\/facts";/m);
  });

  it("builds a six-sentence sample note for the made-up group, and every sentence passes the checks", () => {
    expect(built.note).toHaveLength(6);
    expect(built.note[0].text).toBe("Our next e-Postcard, for tax year 2026, is due May 15, 2027, and the last day to file is May 17, 2027.");
    expect(built.note[1].text).toContain("tax years 2024 and 2025");
    for (const now of DAYS) for (const l of built.note) expect(checkLine(l.text, l.cites, facts, now), l.text).toBeNull();
  });

  it("crosses out a last day moved a week, and names the number the cited fact does not hold", () => {
    expect(plant("date").line.text).toContain("May 24, 2027");
    for (const now of DAYS) expect(checkLine(plant("date").line.text, plant("date").line.cites, facts, now)).toBe("Uses a number the cited record does not hold (24)");
  });

  it("crosses out a third missing year", () => {
    expect(plant("years").line.text).toContain("tax years 2023, 2024 and 2025");
    expect(checkLine(plant("years").line.text, plant("years").line.cites, facts, DAYS[0])).toBe("Uses a number the cited record does not hold (2023)");
  });

  it("crosses out a promise that filing the missing years keeps the group safe", () => {
    expect(checkLine(plant("safe").line.text, plant("safe").line.cites, facts, DAYS[0])).toMatch(/^Asks for the older missing years/);
  });

  it("crosses out a late fine", () => {
    expect(checkLine(plant("fine").line.text, plant("fine").line.cites, facts, DAYS[0])).toMatch(/no late fine/);
  });

  it("lets a promise with no number through, as the page says", () => {
    // The page says the checks do not judge such a promise. This holds that sentence true.
    const cite = built.note[1].cites;
    expect(checkLine("The group is safe.", cite, facts, DAYS[0])).toBeNull();
  });

  it("returns nothing for a group with no date ahead", () => {
    expect(foolTheNote({ next_due: null, file_by: null }, facts)).toBeNull();
  });
});
