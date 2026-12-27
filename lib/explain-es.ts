// The Spanish words for the card, the summary, the steps and the letter. Written by code from the same IRS fields and
// the same rule as lib/explain.ts: only the words change, never the dates or the answer. Formal "usted" throughout.
import { businessDayOnOrAfter } from "./date-rule";
import { addMonthsDay, formatEin, parseDay, todayET } from "./format";
import { ruleFromRecord } from "./tamper-attacks";
import { REAPPLY_FEE } from "@/content/fees";
import { whereNote } from "./which-year";
import {
  beforeTheRule, cardCopy, cancelledGroup, extensionAhead, lastDayPassed, nextFormIsTheStep, onTrack, opensAhead, listIsNewer, passedForm, reapply, recordKind, restart, taxYear,
  type CardCopy, type OrgLike,
} from "./explain";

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

export function checkFirstStepEs(o: { filing_req: number | null; status: string; cancel_on?: string | null }): string | null {
  if (ruleFromRecord(o) !== "check_first" || onTrack(o)) return null;
  if (o.status === "two_recent" && o.cancel_on) {
    return `Pregunte al tesorero o a la tesorera si el formulario anual se presentó a más tardar el ${longDateEs(businessDayOnOrAfter(o.cancel_on))}, y busque el grupo en la búsqueda de organizaciones exentas del IRS (Tax Exempt Organization Search).`;
  }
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

export function passedNoteEs(o: Pick<OrgLike, "status" | "cancel_on" | "as_of" | "missing" | "filing_req" | "pf_filing_req" | "epostcard_date">, now: Date = new Date()): string | null {
  const f = passedForm(o, now);
  if (!f) return null;
  const more = f.until ? ` Si el Formulario 8868, la solicitud de más tiempo, se presentó para entonces, el grupo tiene hasta el ${longDateEs(f.until)}.` : "";
  const read = listIsNewer(o) ? ` La lista de la e-Postcard más reciente leída aquí es del ${longDateEs(o.epostcard_date)}.` : "";
  return o.status === "one"
    ? `Un segundo formulario, el del año fiscal ${f.taxYear}, vencía el ${longDateEs(f.due)}, después de la fecha del archivo del IRS.${read} Si se presentó, un archivo posterior del IRS lo mostrará y seguirá faltando un año.${more} Si no, presentarlo ahora pone la cuenta en cero.`
    : `El formulario del año fiscal ${f.taxYear} vencía el ${longDateEs(f.due)}, después de la fecha del archivo del IRS.${read} Si se presentó, un archivo posterior del IRS lo mostrará.${more} Si no, presentarlo ahora mantiene el historial en orden.`;
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** Rule R in Spanish: the month the IRS approved the reinstatement and the tax year the new count starts with. */
function restartEs(o: OrgLike): { month: string; year: string } | null {
  const again = restart(o);
  if (!again || !o.reinstated_on) return null;
  const r = parseDay(o.reinstated_on);
  const ym = Math.max(r.getUTCFullYear() * 100 + r.getUTCMonth() + 1, o.ruling_ym ?? 0);
  return { month: `${MESES[(ym % 100) - 1]} de ${Math.floor(ym / 100)}`, year: again.year };
}

function lastOnRecordEs(o: Pick<OrgLike, "latest_period">): string {
  if (!o.latest_period) return "El archivo del IRS no muestra ningún formulario anual";
  const y = Math.floor(o.latest_period / 100), m = o.latest_period % 100;
  return `El archivo del IRS no muestra ningún formulario anual desde el año fiscal ${taxYear(y, m).year}`;
}

export function formNameEs(o: Pick<OrgLike, "filing_req" | "pf_filing_req">): string {
  if (o.pf_filing_req === 1) return "el Formulario 990-PF";
  if (o.filing_req === 2) return "el Formulario 990-N (e-Postcard)";
  if (o.filing_req === 1) return "el Formulario 990 o 990-EZ";
  return "el formulario anual";
}

/** The month the IRS approved the group, in Spanish words, or null when the file has none. */
function approvalMonthEs(o: Pick<OrgLike, "ruling_ym">): string | null {
  return o.ruling_ym ? `${MESES[(o.ruling_ym % 100) - 1]} de ${Math.floor(o.ruling_ym / 100)}` : null;
}

/** "Form 1023-EZ" as the Spanish pages write it. */
const formEs = (f: string) => `el ${f.replace(/^Form /, "Formulario ")}`;

const PARENT_ES = "El formulario anual de la organización matriz puede cubrir a sus capítulos, y un capítulo cubierto no presenta nada por su cuenta.";

/** The card in Spanish. The paper colour, the date and the stamp's kind come from the English card, so they always match. */
export function cardCopyEs(o: OrgLike & { next_due: string | null }, now: Date = new Date()): CardCopy {
  const en = cardCopy(o, now);
  const ahead = opensAhead(o, now);
  const passed = passedNoteEs(o, now);
  const ext = o.extended_last_day ? `Si el grupo presentó el Formulario 8868 para pedir más tiempo, su último día es el ${longDateEs(o.extended_last_day)}.` : null;
  const base = { paper: en.paper, date: en.date, check: null, opens: null };
  const none = { ...base, dateLabel: null };
  switch (o.status) {
    case "two":
    case "two_recent": {
      const gone = lastDayPassed(o);
      return {
        ...base, statusLine: "Faltan 2 años", dateLabel: gone ? "El último día fue" : o.file_by ? "Fecha límite" : null,
        stamp: { text: gone ? "Verifique el plazo" : ruleFromRecord(o) === "check_first" ? "Verificar y presentar" : ahead ? `Presentar desde ${dayMonthShort(ahead)}` : "Presentar ya", kind: "stamp" },
        check: checkFirstStepEs(o),
        opens: opensSentenceEs(o, now),
        note: gone
          ? `Puede que haya una presentación en camino: este día pasó después de la fecha del archivo del IRS.${o.extended_last_day ? ` Con el Formulario 8868, la solicitud de más tiempo, presentado para entonces, el último día es el ${longDateEs(o.extended_last_day)}.` : ""}`
          : ext,
      };
    }
    case "one":
      return { ...base, statusLine: "Falta 1 año", dateLabel: o.file_by ? "Fecha límite" : null, stamp: null, note: passed };
    case "three_pending": {
      const more = extensionAhead(o, now);
      return {
        ...none,
        statusLine: o.cancel_on ? `Faltan tres años desde el ${longDateEs(o.cancel_on)}. El IRS publica el cambio unos meses después.` : "Faltan tres años. El IRS publica el cambio unos meses después.",
        stamp: { text: more ? "Verifique el plazo" : "Plazo vencido", kind: "stamp" },
        note: more
          ? `Puede que el último día haya pasado. Si el grupo presentó el Formulario 8868 a tiempo, tiene hasta el ${longDateEs(o.extended_last_day)}.`
          : o.extended_last_day
            ? `El último día ya pasó, y también el ${longDateEs(o.extended_last_day)}, el día al que lo habría movido el Formulario 8868. Una presentación reciente aparecerá en la próxima actualización mensual. Abajo están los pasos para volver a solicitar.`
            : "Una presentación reciente aparecerá en la próxima actualización mensual. Abajo están los pasos para volver a solicitar.",
      };
    }
    case "unclear": {
      const stamp = { text: "Revise el registro", kind: "stamp" } as const;
      const kind = recordKind(o);
      if (kind === "lists_disagree") {
        return {
          ...none, statusLine: "Dos listas del IRS no coinciden sobre este grupo.", stamp,
          note: `La lista de grupos cancelados del IRS muestra una cancelación el ${longDateEs(o.revoked_on)} sin restablecimiento, y el archivo maestro del IRS de grupos exentos sigue incluyendo al grupo. Los pasos muestran cómo aclararlo.`,
        };
      }
      if (kind === "no_date") {
        return {
          ...none, statusLine: "Sin formulario anual ni mes de aprobación en el archivo.", stamp,
          note: o.group_exemption ? `El grupo está en la lista del IRS bajo una organización matriz. ${PARENT_ES}` : "El archivo del IRS no da una fecha desde la cual contar los tres años. Los pasos muestran dónde encontrarla.",
        };
      }
      const since = approvalMonthEs(o);
      return {
        ...none, stamp,
        statusLine: o.latest_period ? `Sin formulario registrado desde el año fiscal ${taxYear(Math.floor(o.latest_period / 100), o.latest_period % 100).year}.`
          : since ? `Sin formulario anual registrado desde la aprobación del IRS en ${since}.` : "Sin formulario anual registrado.",
        note: o.group_exemption
          ? `El grupo sigue en la lista del IRS. ${PARENT_ES}`
          : "El grupo sigue en la lista del IRS, así que lo más probable es que el registro esté atrasado, no que el grupo esté por ser cancelado. Los pasos muestran cómo verificarlo.",
      };
    }
    case "revoked":
    case "revoked_window": {
      const r = reapply(o);
      return {
        ...base,
        statusLine: o.revoked_on ? `Exención cancelada el ${longDateEs(o.revoked_on)}. Los pasos para restablecerla están abajo.` : "Exención cancelada. Los pasos para restablecerla están abajo.",
        dateLabel: r.inside ? "Plazo para pedir la fecha original" : null,
        stamp: { text: "Cancelada", kind: "stamp" },
        note: r.inside
          ? `${o.posted_on ? `El IRS publicó la cancelación el ${longDateEs(o.posted_on)}. ` : ""}Una solicitud enviada a más tardar este día puede restablecer la exención desde la fecha de la cancelación.`
          : r.ends
            ? `Los 15 meses para pedir la fecha original por la vía más sencilla terminaron el ${longDateEs(r.ends)}. El grupo puede solicitar en cualquier momento, y los pasos muestran las dos vías.`
            : "El grupo puede solicitar en cualquier momento, y los pasos muestran cómo.",
      };
    }
    case "not_required":
      return {
        ...none, stamp: null, note: null,
        statusLine: o.filing_req === 3 ? "El formulario de grupo de la organización matriz cubre a este grupo." : "Este tipo de grupo no tiene que presentar el formulario anual.",
      };
    default: {
      const y = o.latest_period ? taxYear(Math.floor(o.latest_period / 100), o.latest_period % 100).year : null;
      const again = restartEs(o);
      if (again) {
        return {
          ...base, statusLine: `Todo en orden. Exención restablecida en ${again.month}.`,
          dateLabel: !o.file_by ? null : passed ? "Próximo formulario vence" : "Primer formulario vence", stamp: { text: "Restablecida", kind: "filed" },
          note: passed ?? `La cuenta de tres años empezó de nuevo con el año fiscal ${again.year}.`,
        };
      }
      return {
        ...base,
        statusLine: o.status === "new" ? "Todo en orden. Un grupo reciente." : y ? `Todo en orden. Presentado para ${y}.` : "Todo en orden.",
        dateLabel: !o.file_by ? null : o.status === "new" && !passed ? "Primer formulario vence" : "Próximo formulario vence",
        stamp: o.status === "new" ? null : { text: "Presentado", kind: "filed" },
        note: passed ?? (o.status === "new" && o.file_by ? `Es un grupo reciente. Su primer formulario vence el ${longDateEs(o.file_by)}.` : o.status === "reinstated" ? "Exención restablecida, y los formularios anuales están al día." : null),
      };
    }
  }
}

/** Where each e-Postcard goes, in Spanish. One sentence for each one whereSentence in lib/explain.ts writes. */
export function whereSentenceEs(o: OrgLike, now: Date = new Date()): string | null {
  const n = whereNote(o, todayET(now));
  if (!n) return null;
  const provider = "por medio de un proveedor de presentación electrónica aprobado por el IRS";
  if (n.kind === "late_on_site") {
    return `Hasta que se pueda presentar el formulario del año fiscal ${n.next}, el sistema de presentación del IRS acepta la e-Postcard del año fiscal ${n.year}, que está atrasada. El IRS pide presentar el formulario aunque esté atrasado, y no cobra nada por una e-Postcard atrasada.`;
  }
  if (n.kind === "provider") {
    return `El sistema de presentación del IRS acepta solo el último año fiscal que terminó, así que la e-Postcard del año fiscal ${n.year} se presenta ${provider}.`;
  }
  if (n.kind === "latest_only") {
    return `El sistema de presentación del IRS acepta solo el último año fiscal que terminó, el año fiscal ${n.year}. ${n.missing ? `El formulario que falta, del año fiscal ${n.missing}, se presenta` : "Un formulario de un año anterior se presenta"} ${provider}.`;
  }
  return `El sistema de presentación del IRS acepta la e-Postcard del año fiscal ${n.year} hasta el ${longDateEs(n.until)}. Después de ese día acepta solo el año fiscal siguiente, y un año anterior se presenta ${provider}.`;
}

/** The plain-words summary in Spanish, written by code, never by the AI. One paragraph for each English one. */
export function meaningEs(o: OrgLike, now: Date = new Date()): string[] {
  const out: string[] = [];
  const passed = passedNoteEs(o, now);
  const where = whereSentenceEs(o, now);
  const form = formNameEs(o);
  const parent = o.group_exemption ? `El grupo pertenece a la exención de grupo ${o.group_exemption}. ${PARENT_ES}` : null;
  if (o.status === "two" || o.status === "two_recent") {
    out.push(`Los archivos del IRS no muestran el formulario anual de los últimos dos años. El grupo presenta ${form}.`);
    if (lastDayPassed(o) && o.cancel_on) {
      out.push(`El tercer formulario vencía el ${longDateEs(businessDayOnOrAfter(o.cancel_on))}, después de la fecha del archivo del IRS (${longDateEs(o.as_of)}), así que el archivo todavía no puede mostrar si se presentó. Si se presentó, el grupo conserva la exención y un archivo posterior del IRS lo mostrará.`);
      if (o.extended_last_day) out.push(`Con el Formulario 8868, la solicitud de más tiempo, presentado para ese día, el grupo tiene hasta el ${longDateEs(o.extended_last_day)}.`);
      out.push(`Si no se presentó, el IRS considera que la exención terminó el ${longDateEs(o.cancel_on)} y publica el cambio unos meses después. Los pasos de abajo cubren los dos casos.`);
    } else {
      out.push(o.file_by
        ? `Presentar el próximo a más tardar el ${longDateEs(o.file_by)} pone la cuenta en cero y conserva la exención de impuestos del grupo.`
        : "Presentar el próximo a tiempo pone la cuenta en cero y conserva la exención de impuestos del grupo.");
      const opens = opensSentenceEs(o, now);
      if (opens) out.push(opens);
      out.push("No hace falta presentar los años anteriores que faltan para conservar la exención, aunque ponerse al día es una buena práctica.");
      if (where) out.push(where);
      if (o.filing_req === 2) out.push(`El Formulario 990-N es gratis. Presentarlo a tiempo ahorra los $${REAPPLY_FEE.ez} o más que cobra el IRS para volver a solicitar.`);
    }
  } else if (o.status === "one") {
    out.push(`Falta un formulario anual. El grupo presenta ${form}.`);
    out.push(o.file_by ? `Presentarlo ahora, o el próximo a más tardar el ${longDateEs(o.file_by)}, mantiene todo al día.` : "Presentarlo ahora mantiene todo al día.");
    if (passed) out.push(passed);
    if (where) out.push(where);
  } else if (o.status === "three_pending") {
    out.push("La tercera fecha límite ya pasó según el archivo del IRS. El IRS suele publicar la cancelación unos meses después.");
    out.push("Si el grupo presentó hace poco, la próxima actualización mensual lo mostrará. Si no, se siguen los pasos para restablecer la exención.");
  } else if (o.status === "unclear") {
    const kind = recordKind(o);
    if (kind === "lists_disagree") {
      out.push(`La lista de grupos cancelados del IRS muestra que la exención de este grupo se canceló el ${longDateEs(o.revoked_on)}${o.posted_on ? `, con publicación el ${longDateEs(o.posted_on)}` : ""}, sin fecha de restablecimiento.`);
      out.push(`El archivo maestro del IRS al ${longDateEs(o.as_of)} sigue incluyendo al grupo, y ese archivo solo contiene grupos que el IRS considera exentos. Los dos registros no coinciden, y ninguno da una fecha desde la cual contar los tres años.`);
      out.push("La búsqueda de organizaciones exentas del IRS (Tax Exempt Organization Search) lo aclara. Una carta de determinación con fecha posterior a la cancelación, o una entrada en Pub. 78 Data, muestra que la exención se restableció. Una entrada solo en Auto-Revocation List significa que la cancelación sigue vigente.");
    } else if (kind === "no_date") {
      out.push(`El archivo maestro del IRS al ${longDateEs(o.as_of)} no muestra ningún formulario anual de este grupo ni un mes de aprobación, así que no hay una fecha desde la cual contar los tres años.`);
      if (parent) out.push(parent);
      out.push("La carta de determinación del IRS del grupo indica el mes de aprobación, y la búsqueda de organizaciones exentas del IRS muestra cualquier formulario registrado.");
    } else {
      const since = approvalMonthEs(o);
      const first = o.latest_period || !since ? lastOnRecordEs(o) : `El archivo del IRS no muestra ningún formulario anual propio de este grupo desde que el IRS lo aprobó en ${since}`;
      if (beforeTheRule(o)) {
        out.push(`${first}. La cuenta de tres años comenzó con los años fiscales iniciados en 2007, así que la tercera fecha límite pasó hace más de diez años.`);
        out.push("El IRS publica nueve de cada diez cancelaciones dentro de los nueve meses siguientes a la tercera fecha límite, y este grupo sigue en su lista de grupos exentos. Lo más probable es que el registro esté atrasado, no que el grupo esté por ser cancelado.");
      } else {
        out.push(o.latest_period || !since
          ? `${first}, así que la tercera fecha límite pasó el ${longDateEs(o.cancel_on)}.`
          : `${first}. Contando desde ese mes, la tercera fecha límite pasó el ${longDateEs(o.cancel_on)}.`);
        out.push("El IRS publica nueve de cada diez cancelaciones dentro de los nueve meses siguientes a esa fecha, y este grupo sigue en su lista de grupos exentos. Lo más probable es que el registro esté atrasado, no que el grupo esté por ser cancelado.");
      }
      if (parent) out.push(parent);
    }
    out.push("Los pasos de abajo muestran cómo confirmar la situación del grupo.");
  } else if (cancelledGroup(o)) {
    const r = reapply(o);
    out.push(`El IRS canceló la exención de impuestos de este grupo${o.revoked_on ? ` el ${longDateEs(o.revoked_on)}` : ""}, después de tres años seguidos sin el formulario anual${o.posted_on ? `, y publicó el cambio el ${longDateEs(o.posted_on)}` : ""}.`);
    out.push(`El grupo está en la lista de grupos cancelados del IRS y no aparece en el archivo maestro del IRS de grupos exentos al ${longDateEs(o.as_of)}, así que la cancelación consta en los dos registros.`);
    if (r.inside && r.ends) {
      out.push(`Hasta el ${longDateEs(r.ends)}, 15 meses después de la publicación, el grupo puede pedir que la exención cuente desde la fecha de la cancelación. ${r.again
        ? `La lista del IRS muestra ${o.times_cancelled} cancelaciones de este grupo, así que su solicitud explica el motivo de al menos uno de los años sin presentar (Rev. Proc. 2014-11, sección 5).`
        : "Un grupo que podía presentar el Formulario 990-EZ o la e-Postcard en cada año sin presentar, en su primera cancelación, no necesita explicar el motivo por escrito (Rev. Proc. 2014-11, sección 4). Un grupo más grande explica el motivo de al menos un año (sección 5)."}`);
    } else {
      out.push(`Los 15 meses para pedir la fecha original por la vía más sencilla terminaron${r.ends ? ` el ${longDateEs(r.ends)}` : ""}. El grupo puede solicitar en cualquier momento. Si explica el motivo de cada uno de los tres años sin presentar, la exención todavía puede contar desde la fecha de la cancelación (Rev. Proc. 2014-11, sección 6). Sin explicar motivos, cuenta desde el día en que se envía la solicitud (sección 7).`);
    }
    out.push(r.short
      ? `La tarifa del IRS es de $${REAPPLY_FEE.ez} con ${formEs(r.short)}, para el que califican muchos grupos pequeños, y de $${REAPPLY_FEE.full} con ${formEs(r.full)}.`
      : `Un grupo de este tipo solicita con ${formEs(r.full)}, y la página de tarifas del IRS indica el costo.`);
  } else if (o.status === "not_required") {
    if (o.filing_req === 3) {
      out.push("El archivo del IRS tiene a este grupo con el código de presentación 03: está incluido en el formulario de grupo que su organización matriz presenta cada año, así que no presenta un formulario anual por su cuenta.");
      out.push(`${o.group_exemption ? `El grupo pertenece a la exención de grupo ${o.group_exemption}. ` : ""}Preguntar cada año a la organización matriz confirma que el grupo sigue en ese formulario.`);
    } else {
      out.push("Las iglesias, las entidades de gobierno y algunos otros grupos no presentan un formulario anual, así que la regla de los tres años no se aplica.");
    }
  } else {
    const again = restartEs(o);
    if (again) {
      out.push(`El IRS restableció la exención de este grupo en ${again.month}. La cuenta de tres años sin presentar empezó de nuevo con el año fiscal ${again.year} (Rev. Proc. 2014-11, sección 9.01).`);
      out.push(!o.file_by ? `El grupo presenta ${form}.` : passed ? `El grupo presenta ${form}, y el próximo vence el ${longDateEs(o.file_by)}.` : `El grupo presenta ${form}, y el primer formulario de la nueva cuenta vence el ${longDateEs(o.file_by)}.`);
    } else {
      out.push(o.file_by ? `Todo en orden. El grupo presenta ${form}, y el próximo vence el ${longDateEs(o.file_by)}.` : `Todo en orden. El grupo presenta ${form}.`);
    }
    if (passed) out.push(passed);
    if (where) out.push(where);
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
  // "Fecha límite: 17 de mayo de 2027." reads as a label; "El último día fue el 15 de diciembre de 2026." as a sentence.
  const when = c.dateLabel && c.date ? ` ${c.dateLabel}${/ fue$/.test(c.dateLabel) ? " el" : ":"} ${longDateEs(c.date)}.` : "";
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
