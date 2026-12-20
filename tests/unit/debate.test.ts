import { describe, expect, it } from "vitest";
import { checkAdvice, checkClaim, checkTiming, checkSentence, checkSummary, codeSummary, factsHash, noSignClaim, numbersIn, recheck, scrub, type DebateResult } from "@/lib/ai/debate";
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
    const rec = ge.find((f) => f.text.startsWith("Tax years with no filing on record"))!;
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

describe("fact sheet years", () => {
  it("names each missing year by its tax year and its due date", () => {
    const missing = facts.find((f) => f.text.startsWith("Tax years with no filing on record"))!;
    expect(missing.text).toContain("tax year 2024, which was due May 15, 2025");
    expect(missing.text).toContain("tax year 2025, which was due May 15, 2026");
    expect(facts.find((f) => f.text.startsWith("Next due date"))!.text).toContain("for tax year 2026");
  });
});

describe("referee summary checks", () => {
  it("passes a summary that keeps to the sheet", () => {
    expect(checkSummary("Tax years 2024 and 2025 are missing. Filing by May 17, 2027 keeps the status.", facts)).toBeNull();
  });
  it("catches a due-date year written as a filing year", () => {
    expect(checkSummary("The 2025 and 2026 filings are missing, so file by May 17, 2027.", facts)).toMatch(/^Names 2026 as a missing year/);
  });
  it("catches a number the sheet does not hold", () => {
    expect(checkSummary("About 4,000 groups like this one lose their status each year.", facts)).toMatch(/^Uses a number the fact sheet does not hold \(4000\)/);
  });
  it("catches a late fine for the e-Postcard", () => {
    expect(checkSummary("File now to avoid a late fee.", facts)).toBe("Claims a late fine, and the e-Postcard has none");
  });
  it("writes a summary from the sheet's own sentences", () => {
    const s = codeSummary(facts, "file_now");
    expect(s).toContain("tax year 2024");
    expect(s).toContain("May 17, 2027");
    expect(checkSummary(s, facts)).toBeNull();
  });
  it("names the check in code, ending with then file", () => {
    const long = factSheet({ ...SAMPLE, filing_req: 1 });
    expect(checkSentence(long, "two")).toMatch(/Form 990 or 990-EZ .* Form 8868 .* then file\.$/);
    expect(checkSentence(factSheet({ ...SAMPLE, status: "two_recent" }), "two_recent")).toMatch(/after the IRS file date.* then file\.$/);
  });
});

describe("advice check", () => {
  // The sample's stored run from debate-v5, word for word.
  const SAID = "Two years show no filing on record: tax year 2024 and tax year 2025. The next e-Postcard, for tax year 2026, is due May 17, 2027. Nothing here suggests the record is out of date, so file the missing returns now, starting with the oldest.";
  const CLAIM = "File now, the third missed year ends nonprofit status.";
  it("catches a summary that asks for the older missing years", () => {
    expect(checkSummary(SAID, facts)).toMatch(/^Asks for the older missing years/);
  });
  it("catches a point that names nonprofit status", () => {
    const due = facts.find((f) => f.text.startsWith("Next due date"))!;
    expect(checkClaim({ text: CLAIM, cites: [due.id], side: "file_now" }, facts)).toMatch(/^Names nonprofit status/);
  });
  it("catches each way of asking for back years, and passes the site's own advice", () => {
    for (const t of ["File the back years too.", "File all missing forms.", "Start with the oldest year.", "File the overdue e-Postcards first.", "Nothing in the record suggests it is out of date, so file the missing ones now.", "File both years today.", "Start by catching up on the past years.", "Please file that form, and then bring the older missing years to a tax adviser.", "Ask an accountant about the missing years.", "Then deal with the earlier missed returns."])
      expect(checkAdvice(t)).not.toBeNull();
    for (const t of ["Filing the yearly form by May 17, 2027 keeps the group's tax-exempt status.", "Two years show no filing on record.", "File the next one, for tax year 2026, by May 17, 2027.", "Two yearly e-Postcards are missing from the IRS record.", "File now."])
      expect(checkAdvice(t)).toBeNull();
  });
  it("passes a sentence that says the older years are not needed, and still catches one that asks for them", () => {
    for (const t of [
      "Older missing years do not need to be filed to keep the status, though catching up is good practice.",
      "You do not need to file the older missing years to keep the status.",
      "Earlier missing years do not need to be sent in.",
      "The IRS does not require the older missing years before that.",
      "The older missing years can be dealt with after that.",
      "Older missing years need not be filed separately.",
      "Filing it on time keeps your tax-exempt status while the older missing years are sorted out.",
    ]) expect(checkAdvice(t)).toBeNull();
    for (const t of [
      "File the next form by May 17, 2027. Then file the older missing years with an accountant.",
      "The status is safe; file the earlier missing years first.",
      "File the older missing years too, so a later IRS file shows a clean record.",
      "File all the missing years now, and the IRS will update its records later.",
      "The group should also file the earlier missing years after that.",
    ]) expect(checkAdvice(t)).not.toBeNull();
  });
  it("runs the check again on a stored run, so the code summary replaces the referee's words", () => {
    const due = facts.find((f) => f.text.startsWith("Next due date"))!;
    const stored = {
      prompt_version: "debate-v5", facts, verdict: "file_now", guard_reason: null, check_first: "",
      claims: [{ side: "file_now", text: CLAIM, cites: [due.id], struck: null }],
      referee: { raw_verdict: "file_now", cites: [], check_first: "", summary: SAID, summary_fault: null },
      models: { debate: "m", referee: "m" }, usage: [], cost_usd: 0, ms: 0,
    } as DebateResult;
    const d = recheck(stored);
    expect(d.claims[0].struck).toMatch(/^Names nonprofit status/);
    expect(d.referee.summary).toBe(codeSummary(facts, "file_now"));
    expect(d.referee.summary_said).toBe(SAID);
    expect(d.referee.summary_fault).toMatch(/^Asks for the older missing years/);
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

describe("timing check", () => {
  const before = new Date(Date.UTC(2026, 11, 19));
  const after = new Date(Date.UTC(2027, 0, 2));
  it("catches filing the open year's form now, before the year ends", () => {
    const said = "Your group is not on the revocation list. Please file the yearly e-Postcard for 2026 now, before the May 17, 2027 deadline, to keep your group active.";
    expect(checkTiming(said, facts, before)).toBe("Asks to file the tax year 2026 form now, and that form opens once its year ends on December 31, 2026");
    expect(checkTiming("You missed 2024 and 2025; filing 2026 now keeps your group eligible.", facts, before)).toMatch(/^Asks to file the tax year 2026 form now/);
    expect(checkTiming("File the 2026 e-Postcard today.", facts, before)).toMatch(/^Asks to file/);
  });
  it("lets timing-correct wording stand", () => {
    expect(checkTiming("File the 2026 e-Postcard after December 31, 2026 and by May 17, 2027.", facts, before)).toBeNull();
    expect(checkTiming("Tax years 2024 and 2025 are missing. Filing by May 17, 2027 keeps the status.", facts, before)).toBeNull();
    expect(checkTiming("2026 is the year that counts now. File it by May 17, 2027.", facts, before)).toBeNull();
  });
  it("lets the same wording stand once the year has ended", () => {
    expect(checkTiming("Please file the yearly e-Postcard for 2026 now.", facts, after)).toBeNull();
  });
});

describe("the fact sheet and debate-v6 wording", () => {
  const before = new Date(Date.UTC(2026, 11, 19));
  it("tells the AI the day the next form opens", () => {
    const due = facts.find((f) => f.text.startsWith("Next due date"))!;
    expect(due.text).toContain("The form for tax year 2026 can be filed from January 1, 2027, the day after that tax year ends.");
  });
  it("passes the wording the v6 prompt asks for, and still catches 'now'", () => {
    expect(checkTiming("File it from January 1, 2027, by May 17, 2027.", facts, before)).toBeNull();
    expect(checkTiming("File the 2026 e-Postcard now, from January 1, 2027.", facts, before)).toMatch(/^Asks to file the tax year 2026 form now/);
  });
});
