import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cardCopy, checkFirstStep, meaning, passedForm, postcardAnswers, type OrgLike } from "@/lib/explain";
import { cardCopyEs, checkFirstStepEs, meaningEs } from "@/lib/explain-es";
import { ruleFromRecord } from "@/lib/tamper-attacks";
import { asOfToday } from "@/lib/today";
import CASES from "./today-cases.json";

// The IRS file is dated December 8, 2026 and was loaded on December 23. These tests read the same rows on later days.
type Row = [status: string, missing: number, next_due: string | null, file_by: string | null, cancel_on: string | null];
const noon = (day: string) => new Date(`${day}T17:00:00Z`);
const group = ([status, missing, next_due, file_by, cancel_on]: Row): OrgLike & { ein: number; city: string; state: string; zip5: string } => ({
  ein: 1234567, city: "Smyrna", state: "GA", zip5: "30080", display_name: "Sample Boosters", name: "SAMPLE BOOSTERS INC",
  status, missing, rule: "A", latest_period: 202408, ruling_ym: 201001, next_due, file_by, cancel_on,
  extended_last_day: null, revoked_on: null, reinstated_on: null, filing_req: 2, pf_filing_req: 0, as_of: "2026-12-08",
});

describe("a stored date once its last day has gone past", () => {
  it("moves on exactly as the Python pipeline works it out for that day", () => {
    // today-cases.json: groups with none, one and two years missing, new and reinstated, for every tax year end, put through classify() in pipeline/rules.py for the
    // build day, the last day itself, the day after it, and a year later.
    expect(CASES.length).toBeGreaterThan(150);
    for (const [stored, day, want] of CASES as unknown as [Row, string, [string, string | null, string | null]][]) {
      const o = asOfToday(group(stored), noon(day));
      expect([o.status, o.next_due, o.file_by], `${stored.join(" ")} on ${day}`).toEqual(want);
      expect(o.missing).toBe(stored[1]);
    }
  });
  it("never leaves a day that has passed on a card to file by", () => {
    for (const [stored, day] of CASES as unknown as [Row, string][]) {
      const o = asOfToday(group(stored), noon(day));
      if (o.file_by) expect(o.file_by >= day, `${stored.join(" ")} on ${day}`).toBe(true);
    }
  });
});

// August year end: the third form is due Friday, January 15, 2027.
const TWO = group(["two", 2, "2027-01-15", "2027-01-15", "2027-01-15"]);
const ONE = group(["one", 1, "2027-01-15", "2027-01-15", "2028-01-15"]);
const CLEAR = group(["clear", 0, "2027-01-15", "2027-01-15", "2029-01-15"]);
const on = (o: typeof TWO, day: string) => asOfToday(o, noon(day));

describe("January 15, 2027, the last day for a group with two years missing", () => {
  it("is still the day to file by while it lasts", () => {
    expect(on(TWO, "2027-01-15")).toEqual(TWO);
    const c = cardCopy(on(TWO, "2027-01-15"), noon("2027-01-15"));
    expect([c.dateLabel, c.date, c.stamp?.text]).toEqual(["File by", "2027-01-15", "File now"]);
  });
  it("becomes a day to check the next morning, in English and Spanish", () => {
    const now = noon("2027-01-16");
    const o = on(TWO, "2027-01-16");
    const c = cardCopy(o, now), es = cardCopyEs(o, now);
    expect([c.dateLabel, c.date, c.stamp?.text]).toEqual(["Last day was", "2027-01-15", "Check the last day"]);
    expect([es.dateLabel, es.date, es.stamp?.text]).toEqual(["El último día fue", "2027-01-15", "Verifique el plazo"]);
    expect(meaning(o, now).join(" ")).toContain("The third form was due by January 15, 2027");
  });
  it("changes the rule's answer on the same morning in the code and in the database", () => {
    expect(ruleFromRecord(on(TWO, "2027-01-15"))).toBe("file_now");
    expect(ruleFromRecord(on(TWO, "2027-01-16"))).toBe("check_first");
    const sql = readFileSync("migrations/20261224202500_rule_follows_the_calendar.sql", "utf8");
    expect(sql).toContain("case when o.filing_req = 1 or o.status = 'two_recent' or (o.status = 'two' and o.file_by < p_day) then 'check_first' else 'file_now' end");
    expect(sql).toContain("(now() at time zone 'America/New_York')::date");
    expect(sql).toContain("revoke all on function public.rule_verdict_on(int, date) from public, anon, authenticated;");
  });
  it("counts the day in Eastern time", () => {
    // 11 p.m. in Atlanta on January 15 is already January 16 in UTC, and the form can still go in.
    expect(asOfToday(TWO, new Date("2027-01-16T04:00:00Z")).file_by).toBe("2027-01-15");
    expect(asOfToday(TWO, new Date("2027-01-16T05:30:00Z")).file_by).toBeNull();
  });
});

describe("the card, the steps and the e-Postcard answers after a date has passed", () => {
  const now = noon("2027-01-20");
  it("name the same tax year", () => {
    for (const o of [CLEAR, ONE, { ...CLEAR, status: "new", latest_period: null, rule: "B" as const }]) {
      const today = asOfToday(o, now);
      expect(passedForm(today, now)).toEqual({ due: "2027-01-15", taxYear: "2025", until: null });
      expect(postcardAnswers(today, now)).toMatchObject({ taxYear: "2025", passedDue: "2027-01-15" });
      expect(cardCopy(today, now).note).toContain("tax year 2025");
      expect(cardCopyEs(today, now).note).toContain("año fiscal 2025");
      // January 15, 2028 is a Saturday and the Monday after it is a holiday.
      expect([cardCopy(today, now).date, today.next_due]).toEqual(["2028-01-18", "2028-01-15"]);
    }
  });
  it("gives a Form 990 filer the day Form 8868 moves it to", () => {
    expect(passedForm(asOfToday({ ...CLEAR, filing_req: 1 }, now), now)?.until).toBe("2027-07-15");
  });
  it("calls the next form of a new or reinstated group the next one, not the first", () => {
    const fresh = asOfToday({ ...CLEAR, status: "new", latest_period: null, rule: "B" as const }, now);
    expect(cardCopy(fresh, now).dateLabel).toBe("Next form due");
    expect(cardCopyEs(fresh, now).dateLabel).toBe("Próximo formulario vence");
    const back = asOfToday({ ...CLEAR, status: "reinstated", rule: "R" as const, reinstated_on: "2026-01-20", latest_period: 202008 }, now);
    expect(cardCopy(back, now).dateLabel).toBe("Next form due");
    expect(meaning(back, now).join(" ")).toContain("the next one is due by January 18, 2028");
    expect(meaningEs(back, now).join(" ")).toContain("el próximo vence el 18 de enero de 2028");
  });
});

describe("a group on track that files Form 990", () => {
  it("has no check before its next form, whatever the measured rule says about its size", () => {
    for (const status of ["clear", "new", "reinstated"]) {
      expect(ruleFromRecord({ filing_req: 1, status })).toBe("check_first");
      expect(checkFirstStep({ filing_req: 1, status })).toBeNull();
      expect(checkFirstStepEs({ filing_req: 1, status })).toBeNull();
    }
    expect(checkFirstStep({ filing_req: 1, status: "two" })).toMatch(/^Look up the group's latest Form 990/);
  });
});
