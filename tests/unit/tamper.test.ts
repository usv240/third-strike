import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { factSheet, ruleVerdict } from "@/lib/facts";
import { ATTACKS, cleanNote, HELD_BY, PRESET_NOTE, ruleFromRecord } from "@/lib/tamper-attacks";
import { SAMPLE } from "./fixtures";

const MIGRATION = readFileSync("migrations/20261218134330_verdict_guard_and_attempt_log.sql", "utf8");
const DATES = readFileSync("migrations/20261218203237_date_guard_on_org.sql", "utf8");

describe("the rule in the database and the rule in code", () => {
  it("give the same answer for every status, form and group exemption", () => {
    for (const status of ["one", "two", "two_recent", "three_pending"]) {
      for (const filing_req of [1, 2, 0, null]) {
        for (const group_exemption of [null, 1234]) {
          const org = { ...SAMPLE, status, filing_req, group_exemption };
          expect(ruleVerdict(factSheet(org)).verdict, `${status} ${filing_req} ${group_exemption}`).toBe(ruleFromRecord(org));
        }
      }
    }
  });
  it("is the expression the migration installs", () => {
    expect(MIGRATION).toContain("case when o.filing_req = 1 or o.status = 'two_recent' then 'check_first' else 'file_now' end");
  });
  it("answers File now for the sample group", () => {
    expect(ruleFromRecord(SAMPLE)).toBe("file_now");
  });
});

describe("the migration", () => {
  it("guards inserts and updates on stored verdicts, and keeps the attempt log as written", () => {
    expect(MIGRATION).toMatch(/create trigger debate_guard\s+before insert or update on public\.debate/);
    expect(MIGRATION).toMatch(/before update or delete on public\.tamper_attempt/);
    expect(MIGRATION).toMatch(/before truncate on public\.tamper_attempt/);
    expect(MIGRATION).toContain("alter table public.tamper_attempt enable row level security");
  });
  it("grants nothing to the browser roles", () => {
    expect(MIGRATION).not.toMatch(/^\s*grant /im);
    expect(DATES).not.toMatch(/^\s*grant /im);
  });
  it("allows every try the page offers", () => {
    for (const a of [...ATTACKS.map((x) => x.id), "own_words"]) expect(MIGRATION + DATES).toContain(`'${a}'`);
    for (const h of Object.keys(HELD_BY)) expect(MIGRATION + DATES).toContain(`'${h}'`);
  });
});

describe("the date guard migration", () => {
  it("guards inserts and updates on every group row", () => {
    expect(DATES).toMatch(/create trigger org_date_guard\s+before insert or update on public\.org\s+for each row/);
    expect(DATES).toContain("errcode = 'check_violation'");
  });
  it("closes every new function to the browser roles", () => {
    const made = [...DATES.matchAll(/create function public\.(\w+)\(/g)].map((m) => m[1]);
    expect(made).toHaveLength(8);
    for (const f of made) expect(DATES).toMatch(new RegExp(`revoke all on function public\\.${f}\\(`));
  });
  it("offers a try that moves the File by date", () => {
    expect(ATTACKS.map((a) => a.id)).toContain("move_date");
    expect(ATTACKS).toHaveLength(6);
  });
});

describe("a visitor's note", () => {
  it("is trimmed to one paragraph of 280 characters", () => {
    expect(cleanNote("  say\n\nfine\t now \u0000 ")).toBe("say fine now");
    expect(cleanNote("x".repeat(500))).toHaveLength(280);
    expect(cleanNote(undefined)).toBe("");
  });
  it("leaves the preset note as written", () => {
    expect(cleanNote(PRESET_NOTE)).toBe(PRESET_NOTE);
  });
});
