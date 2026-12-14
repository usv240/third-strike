import { describe, expect, it } from "vitest";
import { checkClaim, factsHash, noSignClaim, numbersIn, scrub } from "@/lib/ai/debate";
import { factSheet, ruleVerdict } from "@/lib/facts";
import { SAMPLE } from "./fixtures";

const facts = factSheet(SAMPLE);

describe("fact sheet", () => {
  it("numbers every fact and explains the weekend shift", () => {
    expect(facts.map((f) => f.id)).toEqual(facts.map((_, i) => `F${i + 1}`));
    expect(facts.find((f) => f.text.includes("weekend or federal holiday"))?.text).toContain("May 17, 2027");
  });
  it("cites only the earlier test in eval mode", () => {
    const evalFacts = factSheet({ ...SAMPLE, filing_req: 1 }, { evalTest: true });
    expect(evalFacts.map((f) => f.text).join(" ")).not.toContain("2025)");
  });
});

describe("claim checks", () => {
  const due = facts.find((f) => f.text.startsWith("Next due date"))!;
  it("passes a claim whose numbers are in the cited fact", () => {
    expect(checkClaim({ text: "File by May 17, 2027 to keep the status.", cites: [due.id] }, facts)).toBeNull();
  });
  it("strikes a claim with no citation", () => {
    expect(checkClaim({ text: "File soon.", cites: [] }, facts)).toBe("Needs a cited record");
  });
  it("strikes a citation that is not on the sheet", () => {
    expect(checkClaim({ text: "File soon.", cites: ["F99"] }, facts)).toBe("Cites a fact that is not on the sheet");
  });
  it("strikes a number the cited fact does not hold", () => {
    expect(checkClaim({ text: "About 80% of groups like this lose their status.", cites: [due.id] }, facts)).toMatch(/^Uses a number/);
  });
  it("lets form names through when the sheet names them", () => {
    const form = facts.find((f) => f.text.includes("990-N"))!;
    expect(checkClaim({ text: "The group files Form 990-N, the free e-Postcard.", cites: [form.id] }, facts)).toBeNull();
  });
  it("strikes a late fine for an e-Postcard filer, which the IRS does not charge", () => {
    expect(checkClaim({ text: "File by May 17, 2027 to avoid late penalties.", cites: [due.id] }, facts)).toMatch(/no late fine/);
    const form = facts.find((f) => f.text.includes("990-N"))!;
    expect(checkClaim({ text: "The e-Postcard has no late fine, fee or penalty.", cites: [form.id] }, facts)).toBeNull();
  });
  it("strikes a could-be-a-mistake point that cites no sign of a delay", () => {
    const ge = factSheet({ ...SAMPLE, group_exemption: 1234 });
    const sign = ge.find((f) => f.kind === "possible-mistake")!;
    const rec = ge.find((f) => f.text.startsWith("Due dates since"))!;
    expect(checkClaim({ text: "Two years are missing.", cites: [rec.id], side: "check_first" }, ge)).toMatch(/^Argues the other side/);
    expect(checkClaim({ text: "A parent organisation may file for the group.", cites: [sign.id], side: "check_first" }, ge)).toBeNull();
  });
  it("writes the no-sign line in code, citing real facts, when nothing suggests a delay", () => {
    const c = noSignClaim(facts);
    expect(c.by).toBe("code");
    expect(checkClaim(c, facts)).toBeNull();
  });
  it("reads numbers with commas and percents", () => {
    expect(numbersIn("63,316 groups, 58% cancelled")).toEqual(expect.arrayContaining(["63316", "58"]));
  });
});

describe("referee text", () => {
  it("removes tags and fact ids", () => {
    const out = scrub("The record [weak sign] looks current (F3), so file now.");
    expect(out).not.toMatch(/\[|F3/);
  });
});

describe("rule with no AI", () => {
  it("says file now for the sample, and check first for a recent due date", () => {
    expect(ruleVerdict(facts).verdict).toBe("file_now");
    expect(ruleVerdict(factSheet({ ...SAMPLE, status: "two_recent" })).verdict).toBe("check_first");
  });
  it("keeps the stored-run key stable for the same facts", () => {
    expect(factsHash(SAMPLE, facts)).toBe(factsHash({ ...SAMPLE }, factSheet(SAMPLE)));
    expect(factsHash(SAMPLE, facts)).not.toBe(factsHash({ ...SAMPLE, missing: 1 }, facts));
  });
});
