import { describe, expect, it } from "vitest";
import { REPLAY } from "@/content/replay";
import { standing } from "@/lib/date-rule";
import { daysBetween, replayStops } from "@/lib/replay-stops";

describe("the home page slider over the replayed booster club", () => {
  const s = standing({ periodEndMonth: REPLAY.periodEndMonth, lastFiledYearEnd: REPLAY.lastFiledYearEnd }, REPLAY.file.asOf);
  const r = replayStops();

  it("has three stops on the IRS file, the predicted day and the posting day, in that order", () => {
    expect(r.stops.map((x) => x.id)).toEqual(["file", "day", "posted"]);
    expect(r.stops.map((x) => x.day)).toEqual([REPLAY.file.asOf, REPLAY.outcome.revokedOn, REPLAY.outcome.postedOn]);
    expect(r.stops.map((x) => x.tab)).toEqual(["Nov 16, 2025", "Dec 15, 2025", "Dec 8, 2026"]);
  });

  it("gives the first card from the date rule: 2 years missing, file by December 15, 2025, File now", () => {
    const c = r.stops[0].card;
    expect(s.missing).toBe(2);
    expect(c.statusLine).toBe("2 years missing");
    expect(c.dateLabel).toBe("File by");
    expect(c.date).toBe("December 15, 2025");
    expect(c.stamp).toBe("File now");
    expect(r.ahead).toBe(daysBetween(REPLAY.file.asOf, s.fileBy!));
    expect(r.ahead).toBe(29);
    expect(r.stops[0].caption).toContain("29 days away");
  });

  it("dates the cancellation to the day the rule gave, and the posting 358 days later", () => {
    expect(REPLAY.outcome.revokedOn).toBe(s.fileBy);
    expect(r.stops[1].card.statusLine).toBe("Status cancelled on December 15, 2025.");
    expect(r.stops[1].caption).toContain("the day Third Strike gave");
    expect(r.late).toBe(358);
    expect(r.stops[2].card.statusLine).toBe("Posted 358 days after it took effect.");
    expect(r.stops[2].card.date).toBe("March 8, 2028");
  });

  it("says plainly when the live record dates the cancellation to another day", () => {
    const other = replayStops({ revokedOn: "2025-12-16", postedOn: "2026-12-08", until: "2028-03-08" });
    expect(other.stops[1].caption).not.toContain("the day Third Strike gave");
    expect(other.stops[1].caption).toContain("Third Strike gave December 15, 2025");
    expect(other.late).toBe(357);
  });

  it("writes the same three stops in Spanish, with the same dates", () => {
    const es = replayStops(undefined, "es");
    expect(es.stops.map((x) => x.day)).toEqual(r.stops.map((x) => x.day));
    expect(es.stops[0].card.statusLine).toBe("Faltan 2 años");
    expect(es.stops[0].card.stamp).toBe("Presentar ya");
    expect(es.stops[0].card.date).toContain("2025");
    expect(es.stops[2].card.statusLine).toContain("358");
    expect(es.ahead).toBe(29);
  });

  it("keeps to the copy rules: no em dash, no en dash, no middle dot", () => {
    const COPY = new RegExp(["2013", "2014", "00b7"].map((c) => String.fromCharCode(parseInt(c, 16))).join("|"));
    for (const lang of ["en", "es"] as const) {
      expect(JSON.stringify(replayStops(undefined, lang))).not.toMatch(COPY);
    }
  });
});
