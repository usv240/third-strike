// The three stops of the replayed booster club for the home page slider: the IRS file, the predicted day, and the day
// the IRS posted the cancellation. Every date comes from the date rule run on content/replay.ts, or from the group's live
// record when the database answers, the same way /proof/replay reads them. Pure, so tests/unit/replay-stops.test.ts
// holds each stop to the rule and to the page.
import { REPLAY } from "@/content/replay";
import { standing } from "./date-rule";
import { longDateEs } from "./explain-es";
import { longDate } from "./format";

export type ReplayStop = {
  id: "file" | "day" | "posted";
  day: string;
  /** The short date on the tab, written on the server so the client never formats a date. */
  tab: string;
  title: string;
  card: { paper: "s-two" | "s-cancelled"; statusLine: string; dateLabel: string | null; date: string | null; stamp: string };
  caption: string;
};

export type ReplayOutcome = { revokedOn: string; postedOn: string; until: string };

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

const short = (d: string, lang: "en" | "es") =>
  new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === "es" ? "es-US" : "en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).replace(".", "");

/** The three stops, in English or Spanish. `outcome` is the live record's dates, or the stored copy's when the database is out of reach. */
export function replayStops(outcome: ReplayOutcome = { ...REPLAY.outcome, until: REPLAY.outcome.backdatingUntil }, lang: "en" | "es" = "en"): {
  kind: string; ahead: number; late: number; stops: ReplayStop[];
} {
  const s = standing({ periodEndMonth: REPLAY.periodEndMonth, lastFiledYearEnd: REPLAY.lastFiledYearEnd }, REPLAY.file.asOf);
  const fileBy = s.fileBy!;
  const ahead = daysBetween(REPLAY.file.asOf, fileBy);
  const late = daysBetween(outcome.revokedOn, outcome.postedOn);
  const onTheDay = outcome.revokedOn === fileBy;
  const d = lang === "es" ? longDateEs : longDate;
  const tab = (x: string) => short(x, lang);
  if (lang === "es") {
    return {
      kind: "Club de apoyo de Snellville", ahead, late,
      stops: [
        {
          id: "file", day: REPLAY.file.asOf, tab: tab(REPLAY.file.asOf), title: "El archivo del IRS",
          card: { paper: "s-two", statusLine: `Faltan ${s.missing} años`, dateLabel: "Fecha límite", date: d(fileBy), stamp: "Presentar ya" },
          caption: `Último formulario en el archivo: el año que terminó en julio de ${REPLAY.lastFiledYearEnd}. Faltan ${ahead} días para el último día.`,
        },
        {
          id: "day", day: outcome.revokedOn, tab: tab(outcome.revokedOn), title: "El día previsto",
          card: { paper: "s-cancelled", statusLine: `Exención cancelada el ${d(outcome.revokedOn)}.`, dateLabel: null, date: null, stamp: "Cancelada" },
          caption: onTheDay
            ? "No se presentó ningún formulario. La lista del IRS fecha la cancelación en el día que dio Third Strike."
            : `No se presentó ningún formulario. La lista del IRS fecha la cancelación en este día; Third Strike dio el ${d(fileBy)}.`,
        },
        {
          id: "posted", day: outcome.postedOn, tab: tab(outcome.postedOn), title: "El IRS lo publica",
          card: { paper: "s-cancelled", statusLine: `Publicada ${late} días después.`, dateLabel: "Plazo para pedir la fecha original", date: d(outcome.until), stamp: "Cancelada" },
          caption: `Quien espera la lista del IRS se entera ${late} días tarde. Pedir la fecha original aún puede restablecer la exención.`,
        },
      ],
    };
  }
  return {
    kind: "Snellville booster club", ahead, late,
    stops: [
      {
        id: "file", day: REPLAY.file.asOf, tab: tab(REPLAY.file.asOf), title: "The IRS file",
        card: { paper: "s-two", statusLine: `${s.missing} years missing`, dateLabel: "File by", date: d(fileBy), stamp: "File now" },
        caption: `Last form on file: the year ending July ${REPLAY.lastFiledYearEnd}. The last day is ${ahead} days away.`,
      },
      {
        id: "day", day: outcome.revokedOn, tab: tab(outcome.revokedOn), title: "The predicted day",
        card: { paper: "s-cancelled", statusLine: `Status cancelled on ${d(outcome.revokedOn)}.`, dateLabel: null, date: null, stamp: "Cancelled" },
        caption: onTheDay
          ? "No form went in. The IRS list dates the cancellation to the day Third Strike gave."
          : `No form went in. The IRS list dates the cancellation to this day; Third Strike gave ${d(fileBy)}.`,
      },
      {
        id: "posted", day: outcome.postedOn, tab: tab(outcome.postedOn), title: "The IRS posts it",
        card: { paper: "s-cancelled", statusLine: `Posted ${late} days after it took effect.`, dateLabel: "Ask for backdating by", date: d(outcome.until), stamp: "Cancelled" },
        caption: `A treasurer waiting for the IRS list learns ${late} days late. Backdating can still restore the status.`,
      },
    ],
  };
}
