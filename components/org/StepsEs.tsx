import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { opensAhead, taxYearOfDue, type OrgLike } from "@/lib/explain";
import { checkFirstStepEs, longDateEs, opensSentenceEs } from "@/lib/explain-es";

// The IRS page in Spanish where one exists (checked December 2026); the e-Postcard and Form 990 pages are in English.
const EPOSTCARD = "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard";
const FORM990 = "https://www.irs.gov/charities-non-profits/form-990-series-which-forms-do-exempt-organizations-file-filing-phase-in";
const REINSTATE = "https://www.irs.gov/es/charities-non-profits/automatic-revocation-of-exemption";
const TEOS = "https://apps.irs.gov/app/eos/";

/** "Qué hacer ahora": the same steps as components/org/Steps.tsx, in Spanish, for the same group and dates. */
export function StepsEs({ org, english }: { org: OrgLike & { ein: number }; english: string }) {
  const cancelled = org.status === "revoked" || org.status === "revoked_window";
  if (org.status === "not_required") return null;
  const lastDay = org.status === "three_pending" ? org.extended_last_day ?? org.cancel_on : null;
  const reapply = (
    <>
      <li>Lea la página del IRS sobre <a href={REINSTATE} hrefLang="es">la revocación y la reincorporación</a> para elegir el camino que le corresponde al grupo.</li>
      <li>La mayoría de los grupos pequeños solicitan con el Formulario 1023-EZ en Pay.gov. Los grupos más grandes usan el Formulario 1023.</li>
      <li>Si solicita dentro de los 15 meses siguientes al aviso de cancelación, la exención puede contar desde la fecha de la cancelación.</li>
    </>
  );
  const first = cancelled ? null : checkFirstStepEs(org);
  const check = first ? <li><strong>Verifique primero:</strong> {first}</li> : null;
  const opens = cancelled ? null : opensSentenceEs(org);
  const from = cancelled || !opens ? null : opensAhead(org);
  return (
    <section aria-labelledby="todo-h" className="mt-16">
      <h2 id="todo-h" className="text-2xl font-black tracking-tight">
        Qué hacer ahora
        <InfoButton id="es.todo" />
      </h2>
      <InfoInline id="es.todo" />
      {cancelled ? (
        <ol className="steps mt-4 measure">
          {reapply}
          <li>Una vez restablecida, ponga un recordatorio para cada formulario anual, así la cuenta se queda en cero.</li>
        </ol>
      ) : lastDay ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Verifique primero:</strong> pregunte al tesorero o a la tesorera si el formulario anual se presentó a más tardar el{" "}
            <strong className="tnum">{longDateEs(lastDay)}</strong>
            {org.extended_last_day ? ", el último día con el Formulario 8868 para más tiempo" : ""}, y busque el grupo en la búsqueda de
            organizaciones exentas del IRS (Tax Exempt Organization Search). Si se presentó, la próxima actualización mensual del IRS lo
            mostrará, y no hace falta nada más.
          </li>
          <li>Si no se presentó, la exención termina ese día y el IRS publica el cambio unos meses después. Para restablecerla, se vuelve a solicitar:</li>
          {reapply}
        </ol>
      ) : org.status === "unclear" ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Verifique primero:</strong> busque el grupo en la <a href={TEOS} hrefLang="en">búsqueda de organizaciones exentas del IRS</a> (Tax Exempt
            Organization Search, en inglés). Muestra cada formulario que el IRS tiene registrado para el grupo y dice si el grupo está en la lista de cancelados.
          </li>
          <li>
            Pregunte al tesorero o la tesorera qué formulario cubre al grupo. A un capítulo de una organización estatal o nacional muchas veces lo cubre el
            formulario anual de la organización matriz, y entonces el capítulo no presenta nada por su cuenta.
          </li>
          <li>
            Si el grupo presenta por su cuenta, presente ahora el formulario anual del año fiscal más reciente:{" "}
            {org.filing_req === 2
              ? <a href={EPOSTCARD} hrefLang="en">la e-Postcard, que es gratis</a>
              : <a href={FORM990} hrefLang="en">el formulario que indica la guía del IRS para un grupo de este tamaño</a>}. Un formulario registrado pone la cuenta en cero.
          </li>
          <li>Vuelva después de la próxima actualización mensual del IRS. Con un formulario registrado, esta tarjeta mostrará una fecha límite.</li>
        </ol>
      ) : org.filing_req === 2 ? (
        <ol className="steps mt-4 measure">
          {check}
          <li>
            Use una computadora y abra la <a href={EPOSTCARD} hrefLang="en">página de la e-Postcard del IRS</a> (en inglés).
            <InfoButton id="es.todo.computer" />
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
          {org.file_by && from ? (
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
          {org.file_by && from ? (
            <li>{opens} Preséntelo entre el <strong className="tnum">{longDateEs(from)}</strong> y el <strong className="tnum">{longDateEs(org.file_by)}</strong>, o a más tardar en la fecha de la prórroga si el Formulario 8868 se presentó a tiempo.</li>
          ) : org.file_by ? (
            <li>Preséntelo a más tardar el <strong className="tnum">{longDateEs(org.file_by)}</strong>, o en la fecha de la prórroga si el Formulario 8868 se presentó a tiempo.</li>
          ) : null}
        </ol>
      )}
    </section>
  );
}
