import { describe, expect, it } from "vitest";
import { cardCopy, meaning, timeline } from "@/lib/explain";
import { cardCopyEs, letterEs, meaningEs } from "@/lib/explain-es";
import { shareMessage } from "@/lib/share";
import { SAMPLE } from "./fixtures";

// Judge audit 16 found sentences written around a date the record did not hold ("Filing the next one by  resets the
// count"). Every status is rendered here with every date the record can lack set to null, in English and Spanish, and
// each line is read for the marks an empty date leaves behind.

const STATUSES = ["not_required", "new", "clear", "reinstated", "one", "two", "two_recent", "three_pending", "unclear", "revoked", "revoked_window"];
const NOW = new Date("2026-12-24T15:00:00Z");

const BARE = {
  ...SAMPLE, rule: null, latest_period: null, ruling_ym: null, next_due: null, file_by: null, cancel_on: null, extended_last_day: null,
  revoked_on: null, reinstated_on: null, filing_req: null, pf_filing_req: null, posted_on: null, window_end: null, times_cancelled: null,
  ein: 987654321, city: null, state: null,
};

// What each record can still hold: the same statuses with their dates in place, so both ends are read.
const FULL = {
  ...SAMPLE, ein: 987654321, city: "Decatur", state: "GA", extended_last_day: "2027-11-15", revoked_on: "2025-05-15", posted_on: "2025-08-12",
  window_end: "2026-11-12", times_cancelled: 2, reinstated_on: "2026-03-15", group_exemption: 1234,
};

/** A preposition or article left hanging before punctuation, a doubled space, or a value that never became words. */
const HOLE = /\b(by|on|until|since|due|el|al|del|desde|hasta|fue)\s*[.,;:)]| {2,}|\(\s*\)|undefined|null|NaN|Invalid Date/;

function lines(o: typeof BARE): string[] {
  const en = cardCopy(o, NOW);
  const es = cardCopyEs(o, NOW);
  const url = "https://example.org/org/987654321";
  return [
    en.statusLine, en.note, en.check, en.opens, en.dateLabel, es.statusLine, es.note, es.check, es.opens, es.dateLabel,
    ...meaning(o, NOW), ...meaningEs(o, NOW),
    ...timeline(o, NOW).map((c) => c.detail),
    shareMessage(o, url, NOW).text, ...letterEs(o, url, NOW).paragraphs,
  ].filter((x): x is string => typeof x === "string");
}

describe("no sentence is written around a missing date", () => {
  for (const status of STATUSES) {
    it(`${status}: reads whole with every date missing`, () => {
      for (const missing of [0, 1, 2, 3]) {
        for (const line of lines({ ...BARE, status, missing })) expect(line, line).not.toMatch(HOLE);
      }
    });
    it(`${status}: reads whole with every date in place`, () => {
      for (const filing_req of [1, 2, 3]) {
        for (const line of lines({ ...FULL, status, filing_req } as unknown as typeof BARE)) expect(line, line).not.toMatch(HOLE);
      }
    });
  }
  it("shows a date on the card only with its label, and a label only with its date", () => {
    for (const status of STATUSES) {
      for (const o of [{ ...BARE, status }, { ...FULL, status } as unknown as typeof BARE]) {
        for (const c of [cardCopy(o, NOW), cardCopyEs(o, NOW)]) expect(Boolean(c.dateLabel), `${status} ${c.statusLine}`).toBe(Boolean(c.date));
      }
    }
  });
});
