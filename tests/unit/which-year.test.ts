import { describe, expect, it } from "vitest";
import { businessDayOnOrAfter } from "@/lib/date-rule";
import { meaning, missedFormNow, passedForm, postcardAnswers, whereSentence, type OrgLike } from "@/lib/explain";
import { meaningEs, whereSentenceEs } from "@/lib/explain-es";
import { addMonthsDay, todayET } from "@/lib/format";
import { SOURCES, whereNote, whichYear, yearForm } from "@/lib/which-year";

type Org = OrgLike & { ein: number; city: string | null; state: string | null; zip5: string | null; next_due: string | null };

const base: Org = {
  ein: 1234567, city: "Smyrna", state: "GA", zip5: "30080",
  display_name: "Sample Boosters", name: "SAMPLE BOOSTER CLUB INC", status: "two", missing: 2, rule: "A",
  latest_period: 202312, ruling_ym: 200001, next_due: "2027-05-15", file_by: "2027-05-17",
  cancel_on: "2027-05-15", extended_last_day: null, revoked_on: null, reinstated_on: null,
  filing_req: 2, pf_filing_req: 0, as_of: "2026-11-10",
};
const one: Org = { ...base, status: "one", missing: 1, cancel_on: "2028-05-15" };
const DEC = new Date("2026-12-19T15:00:00Z");
const JAN = new Date("2027-01-02T15:00:00Z");
const day = (d: Date) => todayET(d);

describe("one yearly form", () => {
  it("names a calendar tax year, its dates and the day it opens", () => {
    const f = yearForm("2027-05-15", "2026-12-19", true);
    expect(f).toMatchObject({ taxYear: "2026", begins: "2026-01-01", ends: "2026-12-31", opens: "2027-01-01", lastDay: "2027-05-17", open: false, late: false, where: null });
  });

  it("names a tax year that ends in June by the year it begins", () => {
    const f = yearForm("2026-11-15", "2026-12-19", true);
    expect(f).toMatchObject({ taxYear: "2025", begins: "2025-07-01", ends: "2026-06-30", opens: "2026-07-01", lastDay: "2026-11-16", open: true, late: true, where: "irs_site", siteUntil: "2027-06-30" });
  });

  it("follows the IRS's own example: after the 2015 tax year ends, the IRS filing system takes 2015 and not 2014", () => {
    const y2014 = "2015-05-15";
    expect(yearForm(y2014, "2015-12-31", true).where).toBe("irs_site");
    expect(yearForm(y2014, "2016-01-01", true).where).toBe("provider");
    expect(yearForm(y2014, "2016-01-01", true).siteUntil).toBe("2015-12-31");
    const y2015 = yearForm("2016-05-15", "2016-01-01", true);
    expect([y2015.taxYear, y2015.where, y2015.lastDay]).toEqual(["2015", "irs_site", "2016-05-16"]);
  });

  it("says nothing about where for a form that is not an e-Postcard", () => {
    const f = yearForm("2026-05-15", "2026-12-19", false);
    expect([f.where, f.siteUntil]).toEqual([null, null]);
  });
});

describe("which year a group files today", () => {
  it("two years missing, before the next form opens: the next form, and the latest missing year is still on the IRS site", () => {
    const w = whichYear(base, day(DEC))!;
    expect(w.why).toBe("next");
    expect(w.form).toMatchObject({ taxYear: "2026", open: false, opens: "2027-01-01", lastDay: "2027-05-17", where: null });
    expect(w.earlier.map((f) => [f.taxYear, f.where, f.late])).toEqual([["2025", "irs_site", true], ["2024", "provider", true]]);
    expect(whereNote(base, day(DEC))).toEqual({ kind: "late_on_site", next: "2026", year: "2025" });
  });

  it("two years missing, once the next form opens: the IRS site takes only that year", () => {
    const w = whichYear(base, day(JAN))!;
    expect(w.form).toMatchObject({ taxYear: "2026", open: true, where: "irs_site", late: false });
    expect(w.earlier.map((f) => f.where)).toEqual(["provider", "provider"]);
    expect(whereNote(base, day(JAN))).toEqual({ kind: "latest_only", year: "2026", missing: null });
  });

  it("one year missing, before the next form opens: the missing year, on the IRS site until its turn ends", () => {
    const w = whichYear(one, day(DEC))!;
    expect(w.why).toBe("missing_year");
    expect(w.form).toMatchObject({ taxYear: "2025", due: "2026-05-15", late: true, where: "irs_site", siteUntil: "2026-12-31" });
    expect(w.earlier).toEqual([]);
    expect(whereNote(one, day(DEC))).toEqual({ kind: "site_until", year: "2025", until: "2026-12-31" });
  });

  it("one year missing, once the next form opens: the next form, and the missing year goes through a provider", () => {
    const w = whichYear(one, day(JAN))!;
    expect([w.why, w.form.taxYear, w.form.where]).toEqual(["next", "2026", "irs_site"]);
    expect(w.earlier.map((f) => [f.taxYear, f.where])).toEqual([["2025", "provider"]]);
    expect(whereNote(one, day(JAN))).toEqual({ kind: "latest_only", year: "2026", missing: "2025" });
  });

  it("a due date that went by after the IRS file date: that form, since the file cannot show it yet", () => {
    const o: Org = { ...base, status: "clear", missing: 0, next_due: "2027-12-15", file_by: "2027-12-15", cancel_on: "2028-12-15" };
    const w = whichYear(o, "2026-12-20")!;
    expect([w.why, w.form.due, w.form.taxYear, w.form.where]).toEqual(["passed_since_file", "2026-12-15", "2025", "irs_site"]);
    expect(whereNote(o, "2026-12-20")).toEqual({ kind: "site_until", year: "2025", until: "2027-07-31" });
    // A year on, the IRS site has moved to the next tax year.
    expect(whereNote(o, "2027-08-01")).toEqual({ kind: "provider", year: "2025" });
  });

  it("a third due date that went by after the IRS file date: the question is whether it went in, so no place is named", () => {
    const o: Org = { ...base, status: "two_recent", file_by: null, next_due: "2027-05-15" };
    const w = whichYear(o, "2027-06-01")!;
    expect([w.why, w.form.taxYear, w.form.late]).toEqual(["third_passed", "2026", true]);
    expect(whereNote(o, "2027-06-01")).toBeNull();
  });

  it("names no form for a cancelled group, a record to check or a group that files nothing", () => {
    for (const status of ["revoked", "revoked_window", "unclear", "three_pending", "not_required"]) {
      expect(whichYear({ ...base, status }, day(DEC))).toBeNull();
    }
    expect(whichYear({ ...base, cancel_on: null }, day(DEC))).toBeNull();
  });

  it("adds nothing for a group on track, or for a Form 990 filer", () => {
    expect(whereNote({ ...base, status: "clear", missing: 0 }, day(DEC))).toBeNull();
    expect(whereNote({ ...base, status: "clear", missing: 0 }, day(JAN))).toBeNull();
    expect(whereNote({ ...base, filing_req: 1 }, day(DEC))).toBeNull();
    expect(whereNote({ ...one, filing_req: 1 }, day(DEC))).toBeNull();
  });
});

// The card, the steps and the e-Postcard answers are written in lib/explain.ts. Over many records and days they
// must name the same form this file names.
describe("the same year everywhere", () => {
  const cases: { o: Org; now: Date }[] = [];
  for (const third of ["2027-05-15", "2027-11-15", "2028-01-15", "2028-12-15"]) {
    for (const [status, missing] of [["clear", 0], ["new", 0], ["reinstated", 0], ["one", 1], ["two", 2]] as const) {
      for (const as_of of ["2026-02-10", "2026-06-20", "2026-11-10"]) {
        const dues = [addMonthsDay(third, -24), addMonthsDay(third, -12), third];
        // The stored next due date is the first one still ahead on the day the file was read.
        const next_due = dues.slice(missing).find((d) => businessDayOnOrAfter(d) >= as_of) ?? third;
        const o: Org = { ...base, status, missing, cancel_on: third, next_due, file_by: businessDayOnOrAfter(next_due), as_of };
        for (const add of [3, 40, 120, 200, 330, 500]) {
          cases.push({ o, now: new Date(Date.parse(`${as_of}T15:00:00Z`) + add * 86_400_000) });
        }
      }
    }
  }

  it("agrees with the e-Postcard answers, the passed form and the missing form", () => {
    expect(cases.length).toBe(360);
    let passed = 0, missed = 0;
    for (const { o, now } of cases) {
      const w = whichYear(o, day(now));
      const label = `${o.status} third ${o.cancel_on} file ${o.as_of} on ${day(now)}`;
      expect(w, label).not.toBeNull();
      const p = passedForm(o, now), m = missedFormNow(o, now);
      expect(postcardAnswers(o, now)!.taxYear, label).toBe(w!.form.taxYear);
      expect(p?.due ?? null, label).toBe(w!.why === "passed_since_file" ? w!.form.due : null);
      expect(m?.due ?? null, label).toBe(w!.why === "missing_year" ? w!.form.due : null);
      if (p) passed++;
      if (m) missed++;
    }
    // The set reaches both special cases, so the agreement above is not empty.
    expect(passed).toBeGreaterThan(20);
    expect(missed).toBeGreaterThan(5);
  });

  it("writes one Spanish paragraph for each English one, with or without the sentence on where to file", () => {
    let withWhere = 0;
    for (const { o, now } of cases) {
      const en = whereSentence(o, now), es = whereSentenceEs(o, now);
      expect(Boolean(en)).toBe(Boolean(es));
      expect(meaningEs(o, now)).toHaveLength(meaning(o, now).length);
      if (en) {
        withWhere++;
        expect(meaning(o, now)).toContain(en);
        expect(meaningEs(o, now)).toContain(es);
      }
    }
    expect(withWhere).toBeGreaterThan(40);
  });
});

describe("the sentence on where to file", () => {
  it("two years missing in December: the late year is still taken, with the IRS's words on a late form", () => {
    expect(whereSentence(base, DEC)).toBe("Until the tax year 2026 form can be filed, the IRS filing system takes the tax year 2025 e-Postcard, which is late. The IRS asks groups to send in a late form, and it charges nothing for a late e-Postcard.");
    // The date that keeps the status is unchanged.
    expect(meaning(base, DEC).join(" ")).toContain("Filing the next one by May 17, 2027 resets the count");
  });

  it("one year missing: the day the IRS site stops taking it, then the provider", () => {
    expect(whereSentence(one, DEC)).toBe("The IRS filing system takes the tax year 2025 e-Postcard until December 31, 2026. After that day it takes only the next tax year, and an earlier year goes through an IRS-approved e-file provider.");
    expect(whereSentence(one, JAN)).toBe("The IRS filing system takes only the latest tax year that has ended, tax year 2026. The missing tax year 2025 form goes through an IRS-approved e-file provider.");
    expect(whereSentenceEs(one, JAN)).toContain("año fiscal 2026");
  });

  it("is left out for a Form 990 filer and a cancelled group", () => {
    expect(whereSentence({ ...base, filing_req: 1 }, DEC)).toBeNull();
    expect(whereSentence({ ...base, status: "revoked" }, DEC)).toBeNull();
  });

  it("never says a late form resets the count for a group two years behind", () => {
    for (const now of [DEC, JAN]) {
      const s = whereSentence(base, now)!;
      expect(s).not.toMatch(/reset|count|keeps the status/i);
    }
  });
});

describe("the sources", () => {
  it("are IRS pages, each with the words it is quoted for", () => {
    for (const s of Object.values(SOURCES)) {
      expect(s.url.startsWith("https://www.irs.gov/")).toBe(true);
      expect(s.quotes.length).toBeGreaterThan(0);
      for (const q of s.quotes) expect(q.length).toBeGreaterThan(20);
    }
    expect(SOURCES.priorYear.quotes[0]).toContain("approved e-file service providers");
  });
});
