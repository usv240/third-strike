import Link from "next/link";
import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { REAPPLY_FEE } from "@/content/fees";
import { businessDayOnOrAfter } from "@/lib/date-rule";
import { cancelledGroup, extensionAhead, lastDayPassed, missedFormNow, opensAhead, passedForm, reapply, recordKind, taxYearOfDue, type OrgLike } from "@/lib/explain";
import { checkFirstStepEs, longDateEs, opensSentenceEs } from "@/lib/explain-es";
import { isMadeUp } from "@/content/sample";
import { todayET } from "@/lib/format";

// The IRS page in Spanish where one exists (checked December 2026); the e-Postcard and Form 990 pages are in English.
const EPOSTCARD = "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard";
const FORM990 = "https://www.irs.gov/charities-non-profits/form-990-series-which-forms-do-exempt-organizations-file-filing-phase-in";
const REINSTATE = "https://www.irs.gov/es/charities-non-profits/automatic-revocation-of-exemption";
const TEOS = "https://apps.irs.gov/app/eos/";

const formEs = (f: string) => f.replace(/^Form /, "Formulario ");

/** "Qué hacer ahora": the same steps as components/org/Steps.tsx, in Spanish, for the same group and dates. */
export function StepsEs({ org, english }: { org: OrgLike & { ein: number }; english: string }) {
  if (org.status === "not_required") return null;
  const cancelled = cancelledGroup(org);
  const r = reapply(org);
  const search = (
    <>
      <a href={isMadeUp(org.ein) ? TEOS : `${TEOS}details/?ein=${String(org.ein).padStart(9, "0")}`} rel="noopener" hrefLang="en">
        búsqueda de organizaciones exentas del IRS
      </a>{" "}
      (Tax Exempt Organization Search, en inglés)
    </>
  );
  const yearlyForm = org.filing_req === 2
    ? <a href={EPOSTCARD} hrefLang="en">la e-Postcard, que es gratis</a>
    : <a href={FORM990} hrefLang="en">el formulario que indica la guía del IRS para un grupo de este tamaño</a>;
  const gone = org.status === "three_pending" || lastDayPassed(org);
  const lastDay = gone && org.cancel_on ? businessDayOnOrAfter(org.cancel_on) : null;
  const applyAgain = (
    <>
      <li>Lea la página del IRS sobre <a href={REINSTATE} hrefLang="es">la revocación y la reincorporación</a> para elegir el camino que le corresponde al grupo.</li>
      <li>
        {r.short
          ? `La mayoría de los grupos pequeños solicitan con el ${formEs(r.short)} en Pay.gov. Los grupos más grandes usan el ${formEs(r.full)}.`
          : `Un grupo de este tipo solicita con el ${formEs(r.full)} en Pay.gov.`}
      </li>
      <li>Una solicitud enviada dentro de los 15 meses siguientes al día en que el IRS publica la cancelación puede restablecer la exención desde la fecha de la cancelación.</li>
    </>
  );
  const passed = cancelled || gone ? null : passedForm(org);
  const first = cancelled || gone || passed ? null : checkFirstStepEs(org);
  const check = passed ? (
    <li>
      <strong>Verifique primero:</strong> pregunte al tesorero o a la tesorera si se presentó el formulario del año fiscal {passed.taxYear}. Vencía el{" "}
      <strong className="tnum">{longDateEs(passed.due)}</strong>, después de la fecha del archivo del IRS, así que un archivo posterior lo mostrará. Si ya se
      presentó, el próximo formulario es el del último paso.
    </li>
  ) : first ? <li><strong>Verifique primero:</strong> {first}</li> : null;
  const opens = cancelled || gone ? null : opensSentenceEs(org);
  const from = !opens ? null : opensAhead(org);
  // One year missing: until the next form opens, the missing one is the form to file.
  const late = missedFormNow(org);
  const nextOpens = opensAhead(org);
  const nextForm = org.file_by && org.next_due ? (
    nextOpens ? (
      <>El formulario del año fiscal {taxYearOfDue(org.next_due)} se presenta entre el <strong className="tnum">{longDateEs(nextOpens)}</strong> y el <strong className="tnum">{longDateEs(org.file_by)}</strong>.</>
    ) : (
      <>El formulario del año fiscal {taxYearOfDue(org.next_due)} vence el <strong className="tnum">{longDateEs(org.file_by)}</strong>.</>
    )
  ) : null;
  const kind = org.status === "unclear" ? recordKind(org) : null;
  return (
    <section aria-labelledby="todo-h" className="mt-16">
      <h2 id="todo-h" className="text-2xl font-black tracking-tight">
        Qué hacer ahora
        <InfoButton id="es.todo" />
      </h2>
      <InfoInline id="es.todo" />
      {cancelled ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Verifique primero:</strong> busque el grupo en la {search}.{" "}
            {org.revoked_on
              ? <>Una carta de determinación con fecha posterior al <strong className="tnum">{longDateEs(org.revoked_on)}</strong> significa</>
              : "Una carta de determinación más reciente significa"}{" "}
            que la exención ya se restableció, y un archivo posterior del IRS lo traerá a esta página.
          </li>
          <li>
            Elija el camino en la página del IRS sobre <a href={REINSTATE} hrefLang="es">la revocación y la reincorporación</a>.{" "}
            {r.inside
              ? r.again
                ? "Este grupo está dentro de los 15 meses y ya fue cancelado antes, así que su solicitud explica el motivo de al menos uno de los años sin presentar."
                : "Este grupo está dentro de los 15 meses. Un grupo pequeño en su primera cancelación usa la solicitud simplificada, sin explicar el motivo por escrito. Un grupo más grande explica el motivo de al menos uno de los años sin presentar."
              : "Los 15 meses ya pasaron, y quedan dos caminos: pedir la fecha original explicando el motivo de cada uno de los tres años sin presentar, o solicitar sin explicar motivos y empezar desde el día en que se envía la solicitud."}
            <InfoButton id="es.todo.backdating" />
          </li>
          <li>
            Solicite en Pay.gov con{" "}
            {r.short ? (
              <>
                el {formEs(r.short)} (<span className="tnum">${REAPPLY_FEE.ez}</span>), para un grupo que cumple su lista de requisitos, o el{" "}
                {formEs(r.full)} (<span className="tnum">${REAPPLY_FEE.full}</span>). Una solicitud que explica motivos por escrito va en el {formEs(r.full)}.
              </>
            ) : (
              <>el {formEs(r.full)}. La <a href={REAPPLY_FEE.source} hrefLang="en">página de tarifas del IRS</a> (en inglés) indica el costo.</>
            )}
          </li>
          {r.inside && r.ends ? (
            <li>
              Envíela a más tardar el <strong className="tnum">{longDateEs(r.ends)}</strong> para pedir que la exención cuente desde la fecha de la cancelación
              {org.revoked_on ? <>, el <span className="tnum">{longDateEs(org.revoked_on)}</span></> : null}.
            </li>
          ) : null}
          <li>
            Cuando el IRS la apruebe, la cuenta de tres años empieza de nuevo con el año fiscal de la aprobación. Un recordatorio para cada formulario
            anual mantiene la cuenta en cero.
          </li>
        </ol>
      ) : lastDay ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Verifique primero:</strong> pregunte al tesorero o a la tesorera si el formulario anual se presentó a más tardar el{" "}
            <strong className="tnum">{longDateEs(lastDay)}</strong>, y busque el grupo en la {search}. Si se presentó, la próxima actualización mensual del
            IRS lo mostrará, y no hace falta nada más.
          </li>
          {org.extended_last_day ? (
            <li>
              Pregunte también si el Formulario 8868 para pedir más tiempo se presentó para ese día.{" "}
              {extensionAhead(org)
                ? <>Si se presentó, el último día es el <strong className="tnum">{longDateEs(org.extended_last_day)}</strong>, y el formulario anual todavía se puede presentar.</>
                : <>Si se presentó, el último día fue el <strong className="tnum">{longDateEs(org.extended_last_day)}</strong>.</>}
            </li>
          ) : null}
          <li>
            {org.extended_last_day ? "Si ninguno de los dos se presentó" : "Si no se presentó"}, la exención {org.cancel_on && org.cancel_on < todayET() ? "terminó" : "termina"} el{" "}
            <span className="tnum">{longDateEs(org.cancel_on)}</span> y el IRS publica el cambio unos meses después. Para restablecerla, se vuelve a solicitar:
          </li>
          {applyAgain}
        </ol>
      ) : kind === "lists_disagree" ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Verifique primero:</strong> busque el grupo en la {search}. Una carta de determinación con fecha posterior al{" "}
            <strong className="tnum">{longDateEs(org.revoked_on)}</strong>, o una entrada en Pub. 78 Data, muestra que la exención se restableció. Una
            entrada solo en Auto-Revocation List significa que la cancelación sigue vigente.
          </li>
          <li>
            Busque la carta de determinación más reciente del IRS para el grupo. Un capítulo le pregunta a su organización matriz, cuya carta de
            exención de grupo lo cubre. La carta indica el mes en que la exención entró en vigor.
          </li>
          <li>
            Si la exención se restableció, presente el formulario anual del año fiscal más reciente: {yearlyForm}. Un formulario registrado le da a
            esta página una fecha desde la cual contar.
          </li>
          <li>
            Si la cancelación sigue vigente, volver a solicitar la restablece. La página del IRS sobre{" "}
            <a href={REINSTATE} hrefLang="es">la revocación y la reincorporación</a> muestra cada camino.{" "}
            {r.short
              ? `La mayoría de los grupos pequeños solicitan con el ${formEs(r.short)} en Pay.gov, y los grupos más grandes usan el ${formEs(r.full)}.`
              : `Un grupo de este tipo solicita con el ${formEs(r.full)} en Pay.gov.`}
          </li>
          <li>Vuelva después de la próxima actualización mensual del IRS. Cuando las dos listas del IRS coincidan, esta tarjeta mostrará la situación del grupo y su fecha.</li>
        </ol>
      ) : kind === "no_date" ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Verifique primero:</strong> busque el grupo en la {search}. Muestra cada formulario que el IRS tiene registrado para el grupo, y su
            carta de determinación cuando el IRS la ha publicado.
          </li>
          <li>
            Busque el mes de aprobación en la carta de determinación del IRS para el grupo. Un capítulo le pregunta a su organización matriz, cuya
            carta de exención de grupo lo cubre y cuyo formulario anual también puede cubrir al capítulo.
          </li>
          <li>
            Con el mes de aprobación, o con el último año fiscal presentado, <Link href="/check#any-state" hrefLang="en">calcule la fecha con dos respuestas</Link>{" "}
            (en inglés).
          </li>
          <li>Si el grupo presenta por su cuenta, presente el formulario anual del año fiscal más reciente: {yearlyForm}. Un formulario registrado pone la cuenta en cero.</li>
          <li>Vuelva después de la próxima actualización mensual del IRS. Con un formulario registrado, esta tarjeta mostrará una fecha límite.</li>
        </ol>
      ) : org.status === "unclear" ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Verifique primero:</strong> busque el grupo en la {search}. Muestra cada formulario que el IRS tiene registrado para el grupo y dice
            si el grupo está en la lista de cancelados.
          </li>
          <li>
            Pregunte al tesorero o la tesorera qué formulario cubre al grupo. A un capítulo de una organización estatal o nacional muchas veces lo cubre el
            formulario anual de la organización matriz, y entonces el capítulo no presenta nada por su cuenta.
          </li>
          <li>Si el grupo presenta por su cuenta, presente ahora el formulario anual del año fiscal más reciente: {yearlyForm}. Un formulario registrado pone la cuenta en cero.</li>
          <li>Vuelva después de la próxima actualización mensual del IRS. Con un formulario registrado, esta tarjeta mostrará una fecha límite.</li>
        </ol>
      ) : org.filing_req === 2 ? (
        <ol className="steps mt-4 measure">
          {check}
          <li>
            En una computadora, que es lo que pide el IRS en lugar de un teléfono, abra la{" "}
            <a href={EPOSTCARD} hrefLang="en">página de la e-Postcard del IRS</a> (en inglés).
          </li>
          <li>
            Entre con una cuenta de Login.gov o de ID.me. Crear la cuenta es lo que más tarda, así que empiece por aquí.
            <InfoButton id="es.todo.sign-in" />
          </li>
          <li>
            Escriba el EIN y el año fiscal, y confirme que los ingresos brutos son normalmente de $50,000 o menos. La{" "}
            <a href={`${english}#pc-h`} hrefLang="en">página en inglés</a> tiene cada respuesta lista para copiar, con las mismas palabras
            que pide el formulario.
          </li>
          <li>Añada el nombre legal y la dirección postal del grupo, el nombre y la dirección de un directivo principal y un sitio web, si lo hay.</li>
          <li>Envíe el formulario y guarde la página de confirmación. El archivo del IRS muestra la presentación en unas semanas.</li>
          {passed ? (
            <li>Si todavía no se presentó la e-Postcard del año fiscal {passed.taxYear}, preséntela ahora. {nextForm}</li>
          ) : org.file_by && late ? (
            <li>
              Presente ahora la e-Postcard del año fiscal {late.taxYear}, que vencía el <strong className="tnum">{longDateEs(late.due)}</strong>. Con ese
              formulario la cuenta vuelve a cero. {nextForm}
            </li>
          ) : org.file_by && from ? (
            <li>{opens} Preséntelo entre el <strong className="tnum">{longDateEs(from)}</strong> y el <strong className="tnum">{longDateEs(org.file_by)}</strong>. Presentar el año más reciente pone la cuenta en cero.</li>
          ) : org.file_by && org.next_due ? (
            <li>Presente la e-Postcard del año fiscal {taxYearOfDue(org.next_due)} a más tardar el <strong className="tnum">{longDateEs(org.file_by)}</strong>. Presentar el año más reciente pone la cuenta en cero.</li>
          ) : null}
        </ol>
      ) : (
        <ol className="steps mt-4 measure">
          {check}
          <li>Este grupo presenta el {org.pf_filing_req === 1 ? "Formulario 990-PF" : "Formulario 990 o 990-EZ"}. Vea la <a href={FORM990} hrefLang="en">guía del IRS sobre qué formulario presentar</a> (en inglés).</li>
          <li>Presente por vía electrónica con un proveedor autorizado por el IRS. Muchos ofrecen planes de bajo costo para organizaciones pequeñas.</li>
          <li>¿Necesita más tiempo? El Formulario 8868 da seis meses más si se presenta a más tardar en la fecha límite.</li>
          {passed ? (
            <li>
              Si todavía no se presentó el formulario del año fiscal {passed.taxYear}, preséntelo ahora
              {passed.until ? <>, o a más tardar el <strong className="tnum">{longDateEs(passed.until)}</strong> si el Formulario 8868 se presentó antes de la fecha límite</> : null}. {nextForm}
            </li>
          ) : org.file_by && late ? (
            <li>
              Presente ahora el formulario del año fiscal {late.taxYear}, que vencía el <strong className="tnum">{longDateEs(late.due)}</strong>. Con ese
              formulario la cuenta vuelve a cero. {nextForm}
            </li>
          ) : org.file_by && from ? (
            <li>{opens} Preséntelo entre el <strong className="tnum">{longDateEs(from)}</strong> y el <strong className="tnum">{longDateEs(org.file_by)}</strong>, o a más tardar en la fecha de la prórroga si el Formulario 8868 se presentó a tiempo.</li>
          ) : org.file_by ? (
            <li>Preséntelo a más tardar el <strong className="tnum">{longDateEs(org.file_by)}</strong>, o en la fecha de la prórroga si el Formulario 8868 se presentó a tiempo.</li>
          ) : null}
        </ol>
      )}
    </section>
  );
}
