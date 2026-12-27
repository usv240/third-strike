import { describe, expect, it } from "vitest";
import { REAPPLY_FEE } from "@/content/fees";
import { reapply } from "@/lib/explain";
import { findPath, recordFacts, route, SOURCES, TIMING, type Answers, type Facts, type Finder } from "@/lib/reinstatement";

const TODAY = "2026-12-25";
const record = { status: "revoked_window", revoked_on: "2026-05-15", posted_on: "2026-08-11", window_end: "2027-11-11", times_cancelled: 1, subsection: 3 };
const factsOf = (o: typeof record, today = TODAY) => recordFacts(o, reapply(o), today)!;
const inside: Facts = factsOf(record);
const again: Facts = factsOf({ ...record, times_cancelled: 2 });
const outside: Facts = factsOf({ ...record, status: "revoked", revoked_on: "2023-05-15", posted_on: "2023-08-14", window_end: "2024-11-14" });
const none: Answers = { small: null, reason: null };
const everySentence = (f: Finder) => [
  ...f.why,
  ...f.questions.flatMap((q) => [q.text, q.help]),
  ...[f.route, f.other].flatMap((r) => (r ? [r.name, ...r.sendWith, ...r.forms.flatMap((x) => [x.box, x.who ?? ""])] : [])),
];

describe("the facts from the IRS record", () => {
  it("are only for a group the IRS has cancelled", () => {
    for (const status of ["clear", "one", "two", "three_pending", "unclear", "not_required"]) {
      const o = { ...record, status };
      expect(recordFacts(o, reapply(o), TODAY)).toBeNull();
    }
  });

  it("carry the 15 months, the count on the IRS list and the forms for a charity", () => {
    expect(inside).toEqual({ revokedOn: "2026-05-15", ends: "2027-11-11", inside: true, again: false, times: 1, short: "Form 1023-EZ", full: "Form 1023" });
    expect(again.again).toBe(true);
    expect(outside.inside).toBe(false);
  });

  it("count the 15 months to the day: inside on the last day, outside the day after", () => {
    expect(factsOf(record, "2027-11-11").inside).toBe(true);
    expect(factsOf(record, "2027-11-12").inside).toBe(false);
  });

  it("name Form 1024-A for a 501(c)(4) group and Form 1024 for the other kinds, with no short form", () => {
    expect([factsOf({ ...record, subsection: 4 }).short, factsOf({ ...record, subsection: 4 }).full]).toEqual([null, "Form 1024-A"]);
    expect(factsOf({ ...record, subsection: 7 }).full).toBe("Form 1024");
  });

  it("say so when the IRS files give no count of earlier cancellations", () => {
    const o = { ...record, times_cancelled: null as number | null };
    expect(recordFacts(o, reapply(o), TODAY)!.times).toBeNull();
  });
});

describe("inside the 15 months, first cancellation", () => {
  it("asks about size first, and names no path until it is answered", () => {
    const f = findPath(inside, none);
    expect(f.questions.map((q) => q.id)).toEqual(["small"]);
    expect([f.route, f.other]).toEqual([null, null]);
  });

  it("small in each year: the streamlined request, section 4, on either form, by the last day", () => {
    const f = findPath(inside, { small: true, reason: null });
    expect(f.questions.map((q) => q.id)).toEqual(["small"]);
    expect(f.route).toMatchObject({ id: "streamlined", section: 4, backdated: true, sendBy: "2027-11-11", reasonYears: 0 });
    expect(f.route!.forms.map((x) => [x.form, x.fee, x.box])).toEqual([["Form 1023-EZ", 275, "Part V"], ["Form 1023", 600, "Schedule E, Section 4"]]);
    expect(f.route!.sendWith[0]).toBe("No written reason is asked for.");
    expect(f.other).toMatchObject({ id: "postmark", section: 7 });
  });

  it("larger in a missed year: asks for a reason for at least one year", () => {
    const f = findPath(inside, { small: false, reason: null });
    expect(f.questions.map((q) => q.id)).toEqual(["small", "reason"]);
    expect(f.questions[1].text).toContain("at least one of the three years");
    expect(f.route).toBeNull();
  });

  it("larger, with a reason: section 5, on the full form only", () => {
    const f = findPath(inside, { small: false, reason: true });
    expect(f.route).toMatchObject({ id: "within", section: 5, backdated: true, sendBy: "2027-11-11", reasonYears: 1 });
    expect(f.route!.forms.map((x) => [x.form, x.fee, x.box])).toEqual([["Form 1023", 600, "Schedule E, Section 5"]]);
    expect(f.route!.sendWith.join(" ")).toContain(`"Retroactive Reinstatement"`);
    expect(f.other!.id).toBe("postmark");
  });

  it("larger, with no reason: a fresh start from the post-mark day, section 7", () => {
    const f = findPath(inside, { small: false, reason: false });
    expect(f.route).toMatchObject({ id: "postmark", section: 7, backdated: false, sendBy: null, reasonYears: 0 });
    expect(f.route!.forms.map((x) => [x.form, x.box])).toEqual([["Form 1023-EZ", "Part V"], ["Form 1023", "Schedule E, Section 7"]]);
    expect(f.other).toBeNull();
  });

  it("an answer about a reason is not used while the size answer says small", () => {
    expect(findPath(inside, { small: true, reason: false }).route!.id).toBe("streamlined");
  });
});

describe("inside the 15 months, cancelled before", () => {
  it("skips the size question: the streamlined request is closed to it", () => {
    const f = findPath(again, none);
    expect(f.questions.map((q) => q.id)).toEqual(["reason"]);
    expect(f.why.join(" ")).toContain("streamlined request is closed");
    // Whatever the size answer, section 4 is never offered.
    for (const small of [true, false, null]) {
      for (const reason of [true, false, null]) {
        const g = findPath(again, { small, reason });
        expect([g.route?.id, g.other?.id]).not.toContain("streamlined");
      }
    }
  });

  it("with a reason for one year: section 5; with none: section 7", () => {
    expect(findPath(again, { small: null, reason: true }).route!.section).toBe(5);
    expect(findPath(again, { small: null, reason: false }).route!.section).toBe(7);
  });
});

describe("after the 15 months", () => {
  it("asks for a reason for each of the three years, and never offers sections 4 or 5", () => {
    const f = findPath(outside, none);
    expect(f.questions).toHaveLength(1);
    expect(f.questions[0].text).toContain("each of the three years");
    for (const small of [true, false, null]) {
      for (const reason of [true, false, null]) {
        const g = findPath(outside, { small, reason });
        for (const r of [g.route, g.other]) if (r) expect([6, 7]).toContain(r.section);
      }
    }
  });

  it("with a reason for all three: section 6, no last day, on the full form", () => {
    const f = findPath(outside, { small: null, reason: true });
    expect(f.route).toMatchObject({ id: "after", section: 6, backdated: true, sendBy: null, reasonYears: 3 });
    expect(f.route!.forms.map((x) => [x.form, x.box])).toEqual([["Form 1023", "Schedule E, Section 6"]]);
    expect(f.other!.id).toBe("postmark");
  });

  it("with none: section 7", () => {
    expect(findPath(outside, { small: null, reason: false }).route).toMatchObject({ id: "postmark", backdated: false });
  });
});

describe("the other kinds of group", () => {
  const c4 = factsOf({ ...record, subsection: 4 });
  const c7 = factsOf({ ...record, subsection: 7 });

  it("use Form 1024-A or Form 1024, with the box in Part VI and no fee invented", () => {
    const s = findPath(c4, { small: true, reason: null }).route!;
    expect(s.forms).toEqual([{ form: "Form 1024-A", fee: null, box: "Part VI", who: null, timing: TIMING["Form 1024-A"] }]);
    const w = findPath(c7, { small: false, reason: true }).route!;
    expect(w.forms.map((x) => [x.form, x.fee, x.box])).toEqual([["Form 1024", null, "Part VI, Section 5"]]);
    expect(route("postmark", c7).forms[0].box).toBe("Part VI, Section 7");
  });
});

describe("every path, for every record and answer", () => {
  const all: Finder[] = [];
  for (const f of [inside, again, outside, factsOf({ ...record, subsection: 4 }), factsOf({ ...record, status: "revoked", window_end: "2024-01-01", subsection: 6 })]) {
    for (const small of [true, false, null]) for (const reason of [true, false, null]) all.push(findPath(f, { small, reason }));
  }

  it("names a path once the questions shown are answered, and only then", () => {
    expect(all).toHaveLength(45);
    for (const f of all) expect(f.questions.length).toBeGreaterThan(0);
    for (const facts of [inside, again, outside]) {
      for (const small of [true, false]) for (const reason of [true, false]) expect(findPath(facts, { small, reason }).route).not.toBeNull();
    }
  });

  it("offers the fresh start beside every path that backdates, and nothing beside the fresh start", () => {
    for (const f of all) {
      if (!f.route) continue;
      expect(f.other?.id ?? null).toBe(f.route.backdated ? "postmark" : null);
    }
  });

  it("keeps the short form off a request that needs a written reason", () => {
    for (const f of all) {
      if (f.route && f.route.reasonYears > 0) expect(f.route.forms.map((x) => x.form)).not.toContain("Form 1023-EZ");
    }
  });

  it("gives a last day only inside the 15 months", () => {
    for (const f of all) if (f.route?.sendBy) expect([4, 5]).toContain(f.route.section);
  });

  it("writes in plain words: no alarm words, no dashes, and no promise about the IRS's answer", () => {
    for (const f of all) {
      for (const s of everySentence(f)) {
        expect(s).not.toMatch(/fail|penalt|danger|warning|urgent/i);
        expect(s).not.toMatch(/[–—]/);
        expect(s).not.toMatch(/will be (approved|restored)|guarantee/i);
      }
    }
  });
});

describe("the figures", () => {
  it("are the IRS's own: the two fees and the four sentences on how long a form takes", () => {
    expect([REAPPLY_FEE.ez, REAPPLY_FEE.full]).toEqual([275, 600]);
    expect(SOURCES.fee.quotes).toContain(`The user fee for Form 1023-EZ is $${REAPPLY_FEE.ez}.`);
    expect(SOURCES.fee.quotes).toContain(`The user fee for Form 1023 is $${REAPPLY_FEE.full}.`);
    expect(TIMING["Form 1023-EZ"]).toBe("We issue 80% of Form 1023-EZ application determinations within 22 days.");
    expect(TIMING["Form 1023"]).toBe("We issue 80% of Form 1023 application determinations within 191 days.");
    expect(TIMING["Form 1024"]).toContain("210 days");
    expect(TIMING["Form 1024-A"]).toContain("229 days");
    expect(SOURCES.timing.reviewed).toBe("2026-12-21");
  });

  it("come from IRS pages", () => {
    for (const s of Object.values(SOURCES)) expect(s.url.startsWith("https://www.irs.gov/")).toBe(true);
  });
});
