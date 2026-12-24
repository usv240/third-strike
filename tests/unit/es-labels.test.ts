import { describe, expect, it } from "vitest";
import { cardCopy, timeline, type OrgLike } from "@/lib/explain";
import { longDateEs } from "@/lib/explain-es";
import { CELL_LABEL_ES, PRINT_ES, SEND_ES, SOURCES_ES, TIMELINE_ES, onEnglishPageEs, shareMessageEs, timelineEs } from "@/lib/es-labels";
import { shareMessage } from "@/lib/share";
import { SAMPLE } from "./fixtures";

const BEFORE = new Date("2026-12-19T17:00:00Z");
const DEC20 = new Date("2026-12-20T17:00:00Z");
const URL = "https://third-strike.amplify.app/es/org/461234567";
const ORG = { ...SAMPLE, ein: 461234567, city: "Aberdeen", state: "SD" };

// A tax year ending September 2025 is due February 15, 2027, which is Presidents' Day.
const HOLIDAY = { ...SAMPLE, latest_period: 202309, cancel_on: "2027-02-15", next_due: "2027-02-15", file_by: "2027-02-16" };
// A tax year that ends in June, with a last day that is a business day.
const FISCAL = { ...SAMPLE, latest_period: 202406, cancel_on: "2027-11-15", next_due: "2027-11-15", file_by: "2027-11-15" };
// A form that was due a week after the IRS file date.
const PASSED: OrgLike = {
  display_name: "Sample Booster Club", name: "SAMPLE BOOSTER CLUB", status: "clear", missing: 0, rule: "A",
  latest_period: 202507, ruling_ym: 201001, next_due: "2027-12-15", file_by: "2027-12-15",
  cancel_on: "2028-12-15", extended_last_day: null, revoked_on: null, reinstated_on: null,
  filing_req: 2, pf_filing_req: null, as_of: "2026-12-08",
};
// Reinstated in September 2026: the row of years starts at the new count, with no filed year before it.
const RESTORED: OrgLike = {
  ...SAMPLE, status: "reinstated", rule: "R", missing: 0, latest_period: 201806, ruling_ym: 202609, reinstated_on: "2026-09-15",
  next_due: "2027-11-15", file_by: "2027-11-15", cancel_on: "2029-11-15", as_of: "2026-12-08",
};
const ONE: OrgLike = { ...SAMPLE, status: "one", missing: 1 };
// A group the IRS has cancelled: no date to file by, and most record fields empty.
const CANCELLED = {
  ...SAMPLE, status: "revoked", missing: 3, revoked_on: "2024-05-15", file_by: null, next_due: null, filing_req: null,
  latest_period: null, cancel_on: null, ruling_ym: null, ein: 461234567, city: null, state: null,
};

const ROWS: [string, OrgLike, Date][] = [
  ["two years missing", SAMPLE, BEFORE], ["a federal holiday", HOLIDAY, BEFORE], ["a fiscal year", FISCAL, BEFORE],
  ["a date passed since the file", PASSED, DEC20], ["reinstated", RESTORED, BEFORE], ["one year missing", ONE, BEFORE],
];

const COPY_RULES = /[\u2012-\u2015\u00b7\u2022]|\p{Extended_Pictographic}/u;
// English words that would show a sentence was left untranslated. Form names, EIN, IRS and e-Postcard are the same in both.
const ENGLISH = /\b(the|and|filed?|missing|years?|due|group|status|check|now|last day|upcoming|passed)\b/i;

/** The English dates in a sentence, each written the Spanish way. */
function spanishDatesOf(english: string): string[] {
  return (english.match(/[A-Z][a-z]+ \d{1,2}, \d{4}/g) ?? []).map((d) => longDateEs(new Date(`${d} UTC`).toISOString().slice(0, 10)));
}

describe("the Spanish year strip", () => {
  it("keeps the years, the order and the kinds of the English strip", () => {
    for (const [label, o, now] of ROWS) {
      const en = timeline(o, now);
      const es = timelineEs(en, o);
      expect(es.map((c) => `${c.year}:${c.kind}`), label).toEqual(en.map((c) => `${c.year}:${c.kind}`));
      expect(es.every((c) => c.label === CELL_LABEL_ES[c.kind]), label).toBe(true);
    }
    expect(timelineEs(timeline(SAMPLE, BEFORE), SAMPLE).map((c) => `${c.year}:${c.label}`)).toEqual(["2023:Presentado", "2024:Falta", "2025:Falta", "2026:Último día"]);
  });
  it("writes the same dates as the English sentence for each year", () => {
    let checked = 0;
    for (const [label, o, now] of ROWS) {
      const en = timeline(o, now);
      const es = timelineEs(en, o);
      en.forEach((c, i) => {
        if (c.kind === "filed") return;
        const dates = spanishDatesOf(c.detail);
        expect(dates.length, `${label}: ${c.detail}`).toBeGreaterThan(0);
        for (const d of dates) expect(es[i].detail, `${label}: ${c.detail}`).toContain(d);
        expect(es[i].detail.match(/\d{1,2} de [a-z]+ de \d{4}/g), `${label}: ${es[i].detail}`).toHaveLength(dates.length);
        checked += dates.length;
      });
    }
    expect(checked).toBeGreaterThan(20);
  });
  it("explains a last day that moves off a weekend", () => {
    expect(timelineEs(timeline(SAMPLE, BEFORE), SAMPLE).at(-1)!.detail).toBe(
      "Vence el 15 de mayo de 2027, que cae en sábado, así que el último día para presentar es el lunes 17 de mayo de 2027.",
    );
  });
  it("says so when a last day moves off a federal holiday", () => {
    expect(timelineEs(timeline(HOLIDAY, BEFORE), HOLIDAY).at(-1)!.detail).toBe(
      "Vence el 15 de febrero de 2027, que es día feriado federal, así que el último día para presentar es el martes 16 de febrero de 2027. De octubre de 2025 a septiembre de 2026.",
    );
  });
  it("names a date that passed after the IRS file date", () => {
    const passed = timelineEs(timeline(PASSED, DEC20), PASSED).find((c) => c.kind === "passed");
    expect(passed?.detail).toBe("Vencía el 15 de diciembre de 2026, después del archivo del IRS del 8 de diciembre de 2026. Si se presentó, un archivo posterior del IRS lo mostrará. De agosto de 2025 a julio de 2026.");
  });
  it("starts a reinstated group's row at the new count", () => {
    expect(timelineEs(timeline(RESTORED, BEFORE), RESTORED).map((c) => c.label)).toEqual(["Vence", "Próximo", "Próximo"]);
  });
  it("is empty for a cancelled group and for a record with no third date", () => {
    expect(timelineEs(timeline(CANCELLED, BEFORE), CANCELLED)).toEqual([]);
    expect(timelineEs(timeline({ ...SAMPLE, cancel_on: null }, BEFORE), { ...SAMPLE, cancel_on: null })).toEqual([]);
    expect(timelineEs(timeline({ ...SAMPLE, status: "not_required" }, BEFORE), SAMPLE)).toEqual([]);
  });
  it("is written in Spanish, within the copy rules", () => {
    for (const [label, o, now] of ROWS) {
      for (const c of timelineEs(timeline(o, now), o)) {
        const line = `${TIMELINE_ES.year(c.year)} ${c.label}. ${c.detail}`;
        expect(line, label).not.toMatch(ENGLISH);
        expect(line, label).not.toMatch(COPY_RULES);
      }
    }
    expect(TIMELINE_ES.year("2026")).toBe("Año fiscal 2026");
  });
});

describe("the Spanish message for whoever files", () => {
  it("carries the Spanish card's status and date, and the Spanish page", () => {
    const m = shareMessageEs(ORG, URL, BEFORE);
    expect(m.text).toBe("Maple Ridge Band Boosters Inc (Aberdeen, SD, EIN 46-1234567): Faltan 2 años. Fecha límite: 17 de mayo de 2027.");
    expect(m.url).toBe(URL);
    expect(m.subject).toBe("Maple Ridge Band Boosters Inc: Faltan 2 años");
    expect(decodeURIComponent(m.sms)).toBe(`sms:?&body=${m.text} Los pasos y las fuentes del IRS: ${URL}`);
    expect(m.mailto).toMatch(/^mailto:\?subject=Maple%20Ridge/);
    expect(decodeURIComponent(m.mailto)).toContain(`${m.text} ${SEND_ES.tail} ${URL}`);
  });
  it("has the same date as the English message", () => {
    const en = cardCopy(ORG, BEFORE);
    expect(shareMessage(ORG, URL, BEFORE).text).toContain("May 17, 2027");
    expect(shareMessageEs(ORG, URL, BEFORE).text).toContain(longDateEs(en.date));
  });
  it("reads whole for a cancelled group with an empty record", () => {
    const m = shareMessageEs(CANCELLED, URL, BEFORE);
    expect(m.text).toMatch(/^Maple Ridge Band Boosters Inc \(EIN 46-1234567\): Exención cancelada el 15 de mayo de 2024\./);
    expect(`${m.text} ${m.subject} ${decodeURIComponent(m.sms)}`).not.toMatch(/null|undefined|NaN/);
  });
  it("names the button and its menu in Spanish", () => {
    expect(SEND_ES.button).toBe("Enviar a quien presenta");
    for (const s of Object.values(SEND_ES)) {
      expect(s).not.toMatch(ENGLISH);
      expect(s).not.toMatch(COPY_RULES);
    }
  });
});

describe("the other words of the Spanish group page", () => {
  it("lists what the English page of a group has, and only that", () => {
    expect(onEnglishPageEs({ reminders: true, answers: true, secondOpinion: true })).toBe(
      "los recordatorios por correo, la copia firmada, las respuestas de la e-Postcard listas para copiar y la segunda opinión de la IA",
    );
    expect(onEnglishPageEs({ reminders: true, answers: false, secondOpinion: false })).toBe("los recordatorios por correo y la copia firmada");
    // A cancelled group: the English page has the signed copy, and no reminders or second opinion.
    expect(onEnglishPageEs({ reminders: false, answers: false, secondOpinion: false })).toBe("la copia firmada");
  });
  it("words the printed code for a group with a date and for one with none", () => {
    expect(PRINT_ES.scan(true)).toContain("añadir la fecha a su calendario");
    expect(PRINT_ES.scan(false)).toBe("Escanee para abrir esta página en español, con los pasos y las fuentes del IRS.");
    expect(PRINT_ES.file("2026-12-08")).toBe("Archivo del IRS del 8 de diciembre de 2026.");
  });
  it("writes the latest form on record, or says the file shows none yet", () => {
    expect(SOURCES_ES.latest(202312)).toBe("El formulario anual más reciente en el archivo es del período que termina en 12/2023.");
    expect(SOURCES_ES.latest(null)).toBe("El archivo aún no muestra ningún formulario anual.");
  });
  it("keeps to the copy rules", () => {
    for (const s of [PRINT_ES.scan(true), PRINT_ES.scan(false), PRINT_ES.file("2026-12-08"), SOURCES_ES.latest(202312), SOURCES_ES.latest(null), SOURCES_ES.checkHeading, SOURCES_ES.blank, TIMELINE_ES.heading]) {
      expect(s).not.toMatch(COPY_RULES);
      expect(s).not.toMatch(ENGLISH);
    }
  });
});
