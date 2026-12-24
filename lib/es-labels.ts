// Spanish words for the parts of the Spanish group page that lib/explain-es.ts leaves to the page: the year strip, the
// message "Enviar a quien presenta" fills in, the printed code and the source list. As in lib/explain-es.ts, code
// writes every sentence from the same IRS fields and the same rule as the English page, so only the words change.
import type { SendWords } from "@/components/org/SendToTreasurer";
import { holidayName } from "./date-rule";
import type { Cell, OrgLike } from "./explain";
import { cardCopyEs, longDateEs } from "./explain-es";
import { addMonthsDay, formatEin, parseDay } from "./format";
import type { ShareMessage } from "./share";

/** The heading and the row label of the year strip. */
export const TIMELINE_ES = {
  heading: "Año por año",
  year: (y: string) => `Año fiscal ${y}`,
};

/** One word or phrase for each kind of year the English strip shows. */
export const CELL_LABEL_ES: Record<Cell["kind"], string> = {
  filed: "Presentado",
  missing: "Falta",
  passed: "Venció después del archivo del IRS",
  due: "Vence",
  last: "Último día",
  upcoming: "Próximo",
};

export type CellEs = { kind: Cell["kind"]; year: string; label: string; detail: string };

const weekdayEs = (d: string) => parseDay(d).toLocaleDateString("es-US", { timeZone: "UTC", weekday: "long" });

/**
 * The year strip in Spanish. `cells` is what timeline() in lib/explain.ts returns for the group, so the years, their
 * order and their kinds are the English strip's own; this adds the Spanish label and sentence for each. The last three
 * cells are the three due dates the rule counts, one year apart and ending on the third, which is how timeline() makes
 * them. tests/unit/es-labels.test.ts checks that every date written here is the date in the English sentence.
 */
export function timelineEs(cells: Cell[], o: Pick<OrgLike, "cancel_on" | "file_by" | "as_of">): CellEs[] {
  const firstDue = cells.length - 3;
  return cells.map((c, i) => {
    const base = { kind: c.kind, year: c.year, label: CELL_LABEL_ES[c.kind] };
    const n = i - firstDue;
    if (c.kind === "filed" || n < 0 || !o.cancel_on) return { ...base, detail: "Es el formulario más reciente que muestra el archivo del IRS." };
    const due = addMonthsDay(o.cancel_on, -12 * (2 - n));
    const day = longDateEs(due);
    // A tax year that is not the calendar year is named by its months, as the English strip does.
    const end = parseDay(addMonthsDay(due, -5));
    const month = (d: Date) => d.toLocaleDateString("es-US", { timeZone: "UTC", month: "long", year: "numeric" });
    const span = end.getUTCMonth() === 11 ? "" : ` De ${month(new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1)))} a ${month(end)}.`;
    if (c.kind === "missing") return { ...base, detail: `Vencía el ${day}.${span}` };
    if (c.kind === "passed") {
      return { ...base, detail: `Vencía el ${day}, después del archivo del IRS del ${longDateEs(o.as_of)}. Si se presentó, un archivo posterior del IRS lo mostrará.${span}` };
    }
    // A due date on a weekend or a federal holiday moves to the next business day, the date the card shows.
    const moved = (c.kind === "due" || c.kind === "last") && o.file_by && o.file_by > due && parseDay(o.file_by).getTime() - parseDay(due).getTime() <= 4 * 86400000;
    if (moved && o.file_by) {
      const why = holidayName(due) ? "que es día feriado federal" : `que cae en ${weekdayEs(due)}`;
      return { ...base, detail: `Vence el ${day}, ${why}, así que el último día para presentar es el ${weekdayEs(o.file_by)} ${longDateEs(o.file_by)}.${span}` };
    }
    return { ...base, detail: `Vence el ${day}.${span}` };
  });
}

/** The words of "Send to the treasurer" in Spanish. "Quien presenta" is the person the letter is also written for. */
export const SEND_ES: SendWords = {
  button: "Enviar a quien presenta",
  copied: "Mensaje copiado",
  sms: "Mensaje de texto",
  email: "Correo electrónico",
  copy: "Copiar el mensaje",
  tail: "Los pasos y las fuentes del IRS:",
};

/**
 * The message "Enviar a quien presenta" fills in: the Spanish card's own words and date, short enough for a text
 * message, with the group's Spanish page. The Spanish twin of shareMessage() in lib/share.ts.
 */
export function shareMessageEs(
  o: OrgLike & { ein: number; city: string | null; state: string | null; next_due: string | null },
  url: string,
  now: Date = new Date(),
): ShareMessage {
  const c = cardCopyEs(o, now);
  const place = [o.city, o.state].filter(Boolean).join(", ");
  const line = /[.!?]$/.test(c.statusLine) ? c.statusLine : `${c.statusLine}.`;
  const when = c.dateLabel && c.date ? ` ${c.dateLabel}: ${longDateEs(c.date)}.` : "";
  const body = `${o.display_name} (${place ? `${place}, ` : ""}EIN ${formatEin(o.ein)}): ${line}${when}`;
  const text = `${body} ${SEND_ES.tail} ${url}`;
  const subject = `${o.display_name}: ${c.statusLine.replace(/\.$/, "")}`;
  return {
    subject,
    // The phone's share sheet gets the link on its own, so an app that adds it shows it once.
    text: body,
    url,
    sms: `sms:?&body=${encodeURIComponent(text)}`,
    mailto: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`,
  };
}

/**
 * The words beside the code on the printed Spanish sheet. The code opens the group's Spanish page. Kept to two short
 * lines: the sheet is one page, and the steps printed above the code already say how to file.
 */
export const PRINT_ES = {
  /** With a date to file by, the page the code opens also has the calendar file. */
  scan: (hasDate: boolean) =>
    hasDate
      ? "Escanee para abrir esta página en español y añadir la fecha a su calendario."
      : "Escanee para abrir esta página en español, con los pasos y las fuentes del IRS.",
  file: (asOf: string) => `Archivo del IRS del ${longDateEs(asOf)}.`,
};

/**
 * What a group's English page has that the Spanish page leaves to it, as one Spanish list for the sentence that links
 * there. The signed copy is on every group's English page; the rest depends on the group, as it does in English.
 */
export function onEnglishPageEs(has: { reminders: boolean; answers: boolean; secondOpinion: boolean }): string {
  const items = [
    ...(has.reminders ? ["los recordatorios por correo"] : []),
    "la copia firmada",
    ...(has.answers ? ["las respuestas de la e-Postcard listas para copiar"] : []),
    ...(has.secondOpinion ? ["la segunda opinión de la IA"] : []),
  ];
  return items.length === 1 ? items[0] : `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

/**
 * "De dónde sale esto": the whole sentences of the source list. The sentences that carry a link are written in the
 * page, around the same addresses the English page links to.
 */
export const SOURCES_ES = {
  /** The latest yearly form on record, as month and year, the way the English page writes it. */
  latest: (period: number | null) =>
    period
      ? `El formulario anual más reciente en el archivo es del período que termina en ${String(period).slice(4)}/${String(period).slice(0, 4)}.`
      : "El archivo aún no muestra ningún formulario anual.",
  checkHeading: "Compruébelo con el IRS",
  /** An IRS field with nothing in it. */
  blank: "en blanco",
};
