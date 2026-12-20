import { describe, expect, it } from "vitest";
import { checkLine, codeHandover, handoverFacts } from "@/lib/ai/handover";
import { factSheet } from "@/lib/facts";
import { SAMPLE } from "./fixtures";

const facts = handoverFacts(factSheet(SAMPLE), { ...SAMPLE, ein: 1234567 });
const id = (re: RegExp) => facts.find((f) => re.test(f.text))!.id;
const JAN = new Date("2027-01-05T15:00:00Z");

describe("handover note", () => {
  it("adds the EIN, how to file, the calendar feed and the IRS address to the second opinion's facts", () => {
    expect(facts.find((f) => /^The group's EIN is 00-1234567/.test(f.text))).toBeTruthy();
    expect(facts.some((f) => /Login\.gov or ID\.me/.test(f.text))).toBe(true);
    expect(facts.some((f) => /calendar feed/.test(f.text))).toBe(true);
    expect(facts.some((f) => /address on file/.test(f.text))).toBe(true);
    expect(facts.map((f) => f.id)).toEqual(facts.map((_, i) => `F${i + 1}`));
  });

  it("lets a sentence stand when its numbers are in the facts it cites", () => {
    expect(checkLine("Our EIN is 00-1234567, and the IRS file lists us as Maple Ridge Band Boosters Inc.", [id(/^The group's EIN/)], facts, JAN)).toBeNull();
    expect(checkLine("The next e-Postcard is due by May 17, 2027.", [id(/^Next due date/)], facts, JAN)).toBeNull();
  });

  it("crosses out a made-up number, an uncited sentence, a late fine and a request for the older years", () => {
    expect(checkLine("The form is due by June 3, 2027.", [id(/^Next due date/)], facts, JAN)).toMatch(/number/);
    expect(checkLine("Please file it soon.", [], facts, JAN)).toBe("Needs a cited record");
    expect(checkLine("File by May 17, 2027 to avoid a late fee.", [id(/^Next due date/)], facts, JAN)).toMatch(/fine/);
    expect(checkLine("Then file the older missing years with an accountant.", [id(/^Tax years with no filing/)], facts, JAN)).toMatch(/older missing years/);
  });

  it("drops fact IDs the model writes into a sentence, and never reads F10 as the number 0", async () => {
    const { scrub, numbersIn } = await import("@/lib/ai/debate");
    expect(scrub("Pass on the calendar feed. [F8, F10]")).toBe("Pass on the calendar feed.");
    expect(numbersIn("See F10 and F11.")).toEqual([]);
  });

  it("crosses out file now before the form opens", () => {
    const dec = new Date("2026-12-20T15:00:00Z");
    expect(checkLine("File the tax year 2026 e-Postcard now, by May 17, 2027.", [id(/^Next due date/)], facts, dec)).toMatch(/opens/);
  });

  it("writes a note from the sheet's own sentences when the AI's do not stand", () => {
    const lines = codeHandover(facts);
    expect(lines.length).toBeGreaterThanOrEqual(4);
    for (const l of lines) expect(checkLine(l.text, l.cites, facts, JAN)).toBeNull();
  });
});
