// The Spanish words for the card, the summary, the steps and the letter. Written by code from the same IRS fields and
// the same rule as lib/explain.ts: only the words change, never the dates or the answer. Formal "usted" throughout.
import { businessDayOnOrAfter } from "./date-rule";
import { addMonthsDay, formatEin, parseDay } from "./format";
import { ruleFromRecord } from "./tamper-attacks";
import { REAPPLY_FEE } from "@/content/fees";
import { cardCopy, nextFormIsTheStep, opensAhead, passedSinceFile, taxYear, type CardCopy, type OrgLike } from "./explain";

/** "17 de mayo de 2027". */
export function longDateEs(d: string | null | undefined): string {
  if (!d) return "";
  return parseDay(d).toLocaleDateString("es-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
}

const dayMonthShort = (d: string) => parseDay(d).toLocaleDateString("es-US", { timeZone: "UTC", month: "short", day: "numeric" }).replace(".", "");

export { daysLeftEs } from "./days-left-es";

/** The one check before filing, in Spanish. Matches CHECK_STEP in lib/explain.ts. */
export const CHECK_STEP_ES = {
  recent: "Pregunte al tesorero o a la tesorera si el formulario anual se presentó después de la fecha del archivo del IRS, y busque el grupo en la búsqueda de organizaciones exentas del IRS (Tax Exempt Organization Search). Luego, preséntelo.",
  long: "Busque el Formulario 990 o 990-EZ más reciente del grupo en la búsqueda de organizaciones exentas del IRS (Tax Exempt Organization Search), y pregunte al tesorero o a la tesorera si se presentó el Formulario 8868 para pedir más tiempo. Luego, preséntelo.",
  any: "Busque la presentación más reciente del grupo en la búsqueda de organizaciones exentas del IRS (Tax Exempt Organization Search). Luego, preséntelo.",
} as const;

export function checkFirstStepEs(o: { filing_req: number | null; status: string }): string | null {
  if (ruleFromRecord(o) !== "check_first") return null;
  if (o.status === "two_recent") return CHECK_STEP_ES.recent;
  return o.filing_req === 1 ? CHECK_STEP_ES.long : CHECK_STEP_ES.any;
}

/** The tax year a due date belongs to, as the IRS names it: the year it begins. */
function taxYearOf(due: string): string {
  const end = parseDay(addMonthsDay(due, -5));
  return taxYear(end.getUTCFullYear(), end.getUTCMonth() + 1).year;
}

export function opensSentenceEs(o: { next_due: string | null; status?: string }, now: Date = new Date()): string | null {
  if (!nextFormIsTheStep(o)) return null;
  const d = opensAhead(o, now);
  if (!d || !o.next_due) return null;
  return `El formulario del año fiscal ${taxYearOf(o.next_due)} se puede presentar desde el ${longDateEs(d)}, el día después de que termina ese año.`;
}

export function passedNoteEs(o: Pick<OrgLike, "status" | "cancel_on" | "as_of" | "missing" | "filing_req" | "pf_filing_req">, now: Date = new Date()): string | null {
  const [d] = passedSinceFile(o, now);
  if (!d) return null;
  const more = o.filing_req === 1 || o.pf_filing_req === 1 ? ` Si el Formulario 8868 se presentó para entonces, el grupo tiene hasta el ${longDateEs(businessDayOnOrAfter(addMonthsDay(d, 6)))}.` : "";
  return o.status === "one"
    ? `Un segundo formulario vencía el ${longDateEs(d)}, después de la fecha del archivo del IRS. Si se presentó, un archivo posterior del IRS lo mostrará y seguirá faltando un año.${more} Si no, ahora faltan dos años, y presentar el próximo formulario a tiempo conserva la exención.`
    : `Un formulario vencía el ${longDateEs(d)}, después de la fecha del archivo del IRS. Si se presentó, un archivo posterior del IRS lo mostrará.${more} Si no, presentarlo ahora mantiene el historial en orden.`;
}

export function formNameEs(o: Pick<OrgLike, "filing_req" | "pf_filing_req">): string {
  if (o.pf_filing_req === 1) return "el Formulario 990-PF";
  if (o.filing_req === 2) return "el Formulario 990-N (e-Postcard)";
  if (o.filing_req === 1) return "el Formulario 990 o 990-EZ";
  return "el formulario anual";
}

/** The card in Spanish. The paper colour, the date and the stamp's kind come from the English card, so they always match. */
export function cardCopyEs(o: OrgLike & { next_due: string | null }, now: Date = new Date()): CardCopy {
  const en = cardCopy(o, now);
  const ahead = opensAhead(o, now);
  const passed = passedNoteEs(o, now);
  const ext = o.extended_last_day ? `Si el grupo presentó el Formulario 8868 para pedir más tiempo, su último día es el ${longDateEs(o.extended_last_day)}.` : null;
  const base = { paper: en.paper, date: en.date, check: null, opens: null };
  switch (o.status) {
    case "two":
    case "two_recent":
      return {
        ...base, statusLine: "Faltan 2 años", dateLabel: "Fecha límite",
        stamp: { text: ruleFromRecord(o) === "check_first" ? "Verificar y presentar" : ahead ? `Presentar desde ${dayMonthShort(ahead)}` : "Presentar ya", kind: "stamp" },
        check: checkFirstStepEs(o),
        opens: opensSentenceEs(o, now),
        note: o.status === "two_recent" ? "Puede que haya una presentación en camino: una fecha límite pasó después de la fecha del archivo del IRS." : ext,
      };
    case "one":
      return { ...base, statusLine: "Falta 1 año", dateLabel: "Fecha límite", stamp: null, note: passed };
    case "three_pending":
      return {
        ...base, statusLine: `Faltan tres años según el archivo al ${longDateEs(o.cancel_on)}. El IRS publica el cambio unos meses después.`,
        dateLabel: null, stamp: { text: "Plazo vencido", kind: "stamp" },
        note: o.extended_last_day
          ? `Puede que el último día haya pasado. Si el grupo presentó el Formulario 8868 a tiempo, tiene hasta el ${longDateEs(o.extended_last_day)}.`
          : "Una presentación reciente aparecerá en la próxima actualización mensual. Abajo están los pasos para volver a solicitar.",
      };
    case "revoked":
    case "revoked_window":
      return {
        ...base, statusLine: `Exención cancelada el ${longDateEs(o.revoked_on)}. Puede volver a solicitarla: los pasos están abajo.`,
        dateLabel: o.status === "revoked_window" ? "Plazo para pedir la fecha original" : null,
        stamp: { text: "Cancelada", kind: "stamp" },
        note: o.status === "revoked_window" ? "Está dentro del plazo de 15 meses para pedir que la exención cuente desde la fecha original." : null,
      };
    case "not_required":
      return { ...base, statusLine: "Este tipo de grupo no tiene que presentar el formulario anual.", dateLabel: null, stamp: null, note: null };
    default: {
      const y = o.latest_period ? taxYear(Math.floor(o.latest_period / 100), o.latest_period % 100).year : null;
      return {
        ...base,
        statusLine: o.status === "new" ? "Todo en orden. Un grupo reciente." : y ? `Todo en orden. Presentado para ${y}.` : "Todo en orden.",
        dateLabel: o.status === "new" ? "Primer formulario vence" : "Próximo formulario vence",
        stamp: o.status === "new" ? null : { text: "Presentado", kind: "filed" },
        note: passed ?? (o.status === "new" && o.file_by ? `Es un grupo reciente. Su primer formulario vence el ${longDateEs(o.file_by)}.` : o.status === "reinstated" ? "Exención restablecida, y los formularios anuales están al día." : null),
      };
    }
  }
}

/** The plain-words summary in Spanish, written by code, never by the AI. One paragraph for each English one. */
export function meaningEs(o: OrgLike, now: Date = new Date()): string[] {
  const out: string[] = [];
  const passed = passedNoteEs(o, now);
  const form = formNameEs(o);
  if (o.status === "two" || o.status === "two_recent") {
    out.push(`Los archivos del IRS no muestran el formulario anual de los últimos dos años. El grupo presenta ${form}.`);
    out.push(`Presentar el próximo a más tardar el ${longDateEs(o.file_by)} pone la cuenta en cero y conserva la exención de impuestos del grupo.`);
    const opens = opensSentenceEs(o, now);
    if (opens) out.push(opens);
    out.push("No hace falta presentar los años anteriores que faltan para conservar la exención, aunque ponerse al día es una buena práctica.");
    if (o.filing_req === 2) out.push(`El Formulario 990-N es gratis. Presentarlo a tiempo ahorra los $${REAPPLY_FEE.ez} o más que cobra el IRS para volver a solicitar.`);
  } else if (o.status === "one") {
    out.push(`Falta un formulario anual. El grupo presenta ${form}.`);
    out.push(`Presentarlo ahora, o el próximo a más tardar el ${longDateEs(o.file_by)}, mantiene todo al día.`);
    if (passed) out.push(passed);
  } else if (o.status === "three_pending") {
    out.push("La tercera fecha límite ya pasó según el archivo del IRS. El IRS suele publicar la cancelación unos meses después.");
    out.push("Si el grupo presentó hace poco, la próxima actualización mensual lo mostrará. Si no, se siguen los pasos para restablecer la exención.");
  } else if (o.status === "revoked" || o.status === "revoked_window") {
    out.push(`El IRS canceló la exención de este grupo el ${longDateEs(o.revoked_on)}, después de tres años sin el formulario anual.`);
    out.push(`Los grupos pueden solicitar que se restablezca, y muchos grupos pequeños califican para el Formulario 1023-EZ, más corto, con una tarifa del IRS de $${REAPPLY_FEE.ez} ($${REAPPLY_FEE.full} para el Formulario 1023).`);
  } else if (o.status === "not_required") {
    out.push("Las iglesias, las entidades de gobierno y algunos otros grupos no presentan un formulario anual, así que la regla de los tres años no se aplica.");
  } else {
    out.push(`Todo en orden. El grupo presenta ${form}, y el próximo vence el ${longDateEs(o.file_by)}.`);
    if (passed) out.push(passed);
  }
  return out;
}

export type LetterEs = { subject: string; paragraphs: string[]; text: string; sms: string; mailto: string };

/**
 * A short letter in Spanish for whoever files: the group, the answer, the date and the page with the steps.
 * Written by code from the card, so it says only what the IRS files say.
 */
export function letterEs(o: OrgLike & { ein: number; city: string | null; state: string | null; next_due: string | null }, url: string, now: Date = new Date()): LetterEs {
  const c = cardCopyEs(o, now);
  const m = meaningEs(o, now);
  const place = [o.city, o.state].filter(Boolean).join(", ");
  const line = /[.!?]$/.test(c.statusLine) ? c.statusLine : `${c.statusLine}.`;
  const when = c.dateLabel && c.date ? ` ${c.dateLabel}: ${longDateEs(c.date)}.` : "";
  const paragraphs = [
    "Hola:",
    `Le escribo sobre ${o.display_name} (${place ? `${place}, ` : ""}EIN ${formatEin(o.ein)}). Según los archivos del IRS al ${longDateEs(o.as_of)}: ${line}${when}`,
    ...m.slice(0, 2),
    `Los pasos en español y las fuentes del IRS están aquí: ${url}`,
    "Gracias.",
  ];
  const text = paragraphs.join("\n\n");
  const subject = `${o.display_name}: ${c.statusLine.replace(/\.$/, "")}`;
  const short = `${o.display_name} (EIN ${formatEin(o.ein)}): ${line}${when} Los pasos: ${url}`;
  return {
    subject, paragraphs, text,
    sms: `sms:?&body=${encodeURIComponent(short)}`,
    mailto: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`,
  };
}
