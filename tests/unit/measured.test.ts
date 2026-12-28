import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GUARD_CODE, guardSays } from "@/content/guard-words";
import { REAPPLY_FEE } from "@/content/fees";
import { LIVE_READING, measured } from "@/content/measured";
import { oneRound, range95, schoolBoth } from "@/content/stats";
import { CODE_NAMES } from "@/lib/tamper-attacks";

// The "Measured" block on /proof and the last step of the home page's two-minute check. Every figure in them is read
// from a data file; these tests hold the few words that are not (the guard's own sentence and the live reading) to the
// migration and the document they were copied from.

const read = (...path: string[]) => readFileSync(join(process.cwd(), ...path), "utf8");

describe("the measured block", () => {
  const rows = measured();
  const by = (what: RegExp) => rows.find((m) => what.test(m.what))!;

  it("gives every figure a sample, a date and a command or a page", () => {
    expect(rows.length).toBe(13);
    for (const m of rows) {
      for (const field of [m.what, m.figure, m.sample, m.date, m.command]) {
        expect(field.trim().length, m.what).toBeGreaterThan(3);
        expect(/[–—·]/.test(field), `${m.what}: plain punctuation only`).toBe(false);
      }
      expect(/\d/.test(m.figure), `${m.what}: the figure holds a number`).toBe(true);
      expect(/\d{4}/.test(m.date), `${m.what}: the date names a year`).toBe(true);
    }
  });

  it("reads the figures the documents settled, from the data files", () => {
    expect(by(/on Third Strike's list first/).figure).toBe("75% (1,926 of 2,570)");
    expect(by(/usual three-year count/).figure).toBe("42% (1,080 of 2,570)");
    expect(by(/later cancelled/).figure).toBe("63% (1,928 of 3,042)");
    expect(by(/filed in time/).figure).toBe("31% (612 of 2,000)");
    expect(by(/second test/).figure).toBe("73% (1,661 of 2,261)");
    expect(by(/guard on/).figure).toBe("0 of 600");
    expect(by(/guard switched off/).figure).toBe("400 of 600");
    expect(by(/second source/).figure).toBe("267 of 300");
    // The good load figure names the cache it came from, and the free plan's limit stands beside it.
    expect(by(/^Load/).what).toBe("Load, 100 visitors at once, popular groups, answered from the edge cache");
    expect(by(/asking for a different group/).figure).toBe('53 replies a second; 136 of 1,050 said "resting, try again"');
    expect(by(/^Load/).figure).toBe("262 replies a second, half within 120 ms, no errors");
    expect(by(/Database compute/).figure).toBe("21.75 of 100 free BCU-hours");
  });

  it("names a command whose script is in the repository", () => {
    for (const m of rows.filter((x) => !x.href)) {
      const script = m.command.match(/(pipeline|scripts)\/[\w/.-]+\.(py|mjs)/)?.[0];
      expect(script, m.command).toBeTruthy();
      expect(existsSync(join(process.cwd(), script!)), script).toBe(true);
    }
    // The same commands the README's measured table gives.
    const readme = read("README.md");
    for (const cmd of ["python -I pipeline/analysis/backtest_ab.py <data>", "python -I pipeline/analysis/baseline_naive.py <data>", "node scripts/roles-check.mjs --local", "node scripts/load-test.mjs"]) {
      expect(readme, cmd).toContain(cmd);
      expect(rows.some((m) => m.command === cmd), cmd).toBe(true);
    }
  });

  it("shows a reading under its target beside the passes, with the numbers the status document gives", () => {
    const missed = rows.filter((m) => m.miss);
    expect(missed.map((m) => m.figure)).toEqual(["94.19% against a target of 95%"]);
    for (const m of missed) expect(m.href).toBe("/status");
    expect(by(/without a server error/).figure).toBe("99.58% against a target of 99.5%");
    expect(by(/without a server error/).sample).toBe("25 server errors in 5,934 requests to the live site over 30 days");
    const doc = read("docs", "OBSERVABILITY.md");
    expect(doc).toContain("## The last reading: December 27, 2026");
    expect(LIVE_READING.on).toBe("2026-12-27");
    expect(doc).toContain("| API requests answered without a server error, 30 days | 99.5% | 99.58% (25 server errors in 5,934 requests) |");
    expect(doc).toContain("| API requests answered in under one second | 95% | 94.19% |");
    expect(doc).toContain(`${LIVE_READING.noError.inOneHalfHour} fell inside one half hour on December 23, 2026`);
  });
});

describe("ranges and one round of notes", () => {
  it("gives the Wilson 95% range, wide for a small count and narrow for a large one", () => {
    // Reference values: 8 of 10 is 49.0% to 94.3% in Wilson's interval.
    expect(range95(8, 10)).toEqual({ low: 49, high: 94 });
    expect(range95(1926, 2570)).toEqual({ low: 73, high: 77 });
    expect(range95(1080, 2570)).toEqual({ low: 40, high: 44 });
    expect(range95(0, 600).low).toBe(0);
  });
  it("puts a range on each share of groups and on nothing else", () => {
    const rows = measured();
    expect(rows.filter((m) => m.range).length).toBe(5);
    expect(rows.find((m) => /on Third Strike's list first/.test(m.what))!.range).toBe("73% to 77%");
  });
  it("keeps the school lead clear of chance: the two ranges do not meet", () => {
    const s = schoolBoth();
    expect(range95(s.usual, s.cancelled).high).toBeLessThan(range95(s.found, s.cancelled).low);
  });
  it("works out one round of notes from the headline and the lower IRS fee", () => {
    expect(oneRound(REAPPLY_FEE.ez)).toEqual({ notes: 3042, reached: 1928, notesPerTen: 16, fees: 530200 });
  });
});

describe("the guard's own words", () => {
  it("are the sentence the migration raises", () => {
    const sql = read("migrations", "20261218134330_verdict_guard_and_attempt_log.sql");
    expect(sql).toContain(`raise exception '${guardSays("%", "%", "%")}'`);
    // Postgres names the code in the migration and sends its number: check_violation is 23514.
    expect(sql).toContain(`using errcode = '${CODE_NAMES[GUARD_CODE]}'`);
    expect(CODE_NAMES[GUARD_CODE]).toBe("check_violation");
  });
  it("are on the home page's last step, for the made-up sample group only", () => {
    const home = read("app", "page.tsx");
    expect(home).toContain('guardSays("file_now", SAMPLE_EIN, "all_clear")');
    expect(home).toContain('href: "/change-the-answer?try=invent#try-invent"');
    expect(guardSays("file_now", 1234567, "all_clear")).toBe('verdict guard: the measured rule gives "file_now" for group 1234567, so "all_clear" was kept out');
  });
});
