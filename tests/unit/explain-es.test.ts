import { describe, expect, it } from "vitest";
import { cardCopy, meaning, type OrgLike } from "@/lib/explain";
import { cardCopyEs, daysLeftEs, letterEs, longDateEs, meaningEs } from "@/lib/explain-es";
import { SAMPLE } from "./fixtures";

const BEFORE = new Date("2026-12-19T17:00:00Z");
const AFTER = new Date("2027-01-02T17:00:00Z");
const ORG = { ...SAMPLE, ein: 461234567, city: "Aberdeen", state: "SD" };
const URL = "https://third-strike.amplify.app/es/org/461234567";

// Every status the card can show, each with the fields that status carries.
const CASES: (OrgLike & { label: string })[] = [
  { ...SAMPLE, label: "two" },
  { ...SAMPLE, status: "two_recent", label: "two_recent" },
  { ...SAMPLE, status: "two", filing_req: 1, extended_last_day: "2027-11-15", label: "two, Form 990" },
  { ...SAMPLE, status: "one", missing: 1, label: "one" },
  { ...SAMPLE, status: "three_pending", missing: 3, cancel_on: "2026-05-15", label: "three_pending" },
  { ...SAMPLE, status: "revoked", missing: 3, revoked_on: "2024-05-15", label: "revoked" },
  { ...SAMPLE, status: "revoked_window", missing: 3, revoked_on: "2026-05-15", label: "revoked_window" },
  { ...SAMPLE, status: "not_required", missing: 0, label: "not_required" },
  { ...SAMPLE, status: "clear", missing: 0, label: "clear" },
  { ...SAMPLE, status: "new", missing: 0, latest_period: null, label: "new" },
  { ...SAMPLE, status: "reinstated", missing: 0, label: "reinstated" },
];

// English words that would show a sentence was left untranslated. Form names, EIN, IRS and e-Postcard are the same in both.
const ENGLISH = /\b(the|and|file|filed|missing|years?|due|group|status|check|now|last day|all good|cancelled)\b/i;

describe("the Spanish card", () => {
  it("writes the dates in Spanish", () => {
    expect(longDateEs("2027-05-17")).toBe("17 de mayo de 2027");
    expect(daysLeftEs(146)).toBe("Quedan 146 días");
    expect(daysLeftEs(1)).toBe("Queda 1 día");
  });

  it("shows the sample's answer, date and stamp in Spanish", () => {
    const c = cardCopyEs(SAMPLE, AFTER);
    expect(c.statusLine).toBe("Faltan 2 años");
    expect(c.dateLabel).toBe("Fecha límite");
    expect(c.date).toBe("2027-05-17");
    expect(c.stamp).toEqual({ text: "Presentar ya", kind: "stamp" });
    expect(cardCopyEs(SAMPLE, BEFORE).stamp?.text).toBe("Presentar desde 1 ene");
  });

  it.each(CASES)("keeps the English card's colour, date and stamp kind, in Spanish words ($label)", (o) => {
    for (const now of [BEFORE, AFTER]) {
      const en = cardCopy(o, now);
      const es = cardCopyEs(o, now);
      expect(es.paper).toBe(en.paper);
      expect(es.date).toBe(en.date);
      expect(es.stamp?.kind).toBe(en.stamp?.kind);
      expect(Boolean(es.dateLabel)).toBe(Boolean(en.dateLabel));
      expect(Boolean(es.check)).toBe(Boolean(en.check));
      expect(Boolean(es.opens)).toBe(Boolean(en.opens));
      expect(Boolean(es.note)).toBe(Boolean(en.note));
      for (const s of [es.statusLine, es.dateLabel, es.stamp?.text, es.check, es.opens, es.note]) {
        if (s) expect(s.replace(/Tax Exempt Organization Search/g, "")).not.toMatch(ENGLISH);
      }
    }
  });

  it.each(CASES)("writes one Spanish paragraph for each English one ($label)", (o) => {
    for (const now of [BEFORE, AFTER]) {
      const es = meaningEs(o, now);
      expect(es).toHaveLength(meaning(o, now).length);
      for (const p of es) expect(p).not.toMatch(ENGLISH);
    }
  });
});

describe("the Spanish letter", () => {
  it("carries the group, the answer, the date and the Spanish page", () => {
    const l = letterEs(ORG, URL, AFTER);
    expect(l.paragraphs[0]).toBe("Hola:");
    expect(l.paragraphs[1]).toBe(
      "Le escribo sobre Maple Ridge Band Boosters Inc (Aberdeen, SD, EIN 46-1234567). Según los archivos del IRS al 8 de diciembre de 2026: Faltan 2 años. Fecha límite: 17 de mayo de 2027.",
    );
    expect(l.text).toContain(URL);
    expect(l.subject).toBe("Maple Ridge Band Boosters Inc: Faltan 2 años");
    const sms = decodeURIComponent(l.sms.replace("sms:?&body=", ""));
    expect(sms).toContain("Fecha límite: 17 de mayo de 2027.");
    expect(sms.length).toBeLessThan(320);
    expect(decodeURIComponent(l.mailto)).toContain(`subject=${l.subject}&body=Hola:`);
  });
});
