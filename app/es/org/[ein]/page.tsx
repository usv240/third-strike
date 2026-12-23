import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CarbonCard } from "@/components/carbon/CarbonCard";
import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { LetterEs } from "@/components/org/LetterEs";
import { PrintCopy } from "@/components/org/PrintCopy";
import { StepsEs } from "@/components/org/StepsEs";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { letterEs, longDateEs, meaningEs } from "@/lib/explain-es";
import { SAMPLE_EIN, slugFor } from "@/lib/format";
import { getOrg } from "@/lib/org";

function parseEin(raw: string): number | null {
  if (raw === "sample") return SAMPLE_EIN;
  const d = raw.replace(/[^0-9]/g, "");
  if (d.length < 7 || d.length > 9) return null;
  return Number(d);
}

// The same for every visitor and from monthly IRS data, so the Amplify edge keeps each page for an hour.
export const revalidate = 3600;
// No page is built ahead: each is rendered on its first visit, then served from the cache.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/es/org/[ein]">): Promise<Metadata> {
  const ein = parseEin((await params).ein);
  const org = ein ? await getOrg(ein) : null;
  if (!org) return { title: "Grupo no encontrado" };
  const slug = slugFor(org.ein);
  return {
    title: `${org.display_name}, en español`,
    description: `La situación de ${org.display_name} ante el IRS: los años sin presentar, la fecha límite y los pasos, en español.`,
    alternates: { languages: { en: `/org/${slug}`, es: `/es/org/${slug}` } },
    // The same rule as the English page: groups with missing years stay out of search engines; the sample is indexed.
    robots: ein === SAMPLE_EIN || ["clear", "new", "reinstated", "not_required"].includes(org.status) ? undefined : { index: false, follow: true },
  };
}

/** The group page in Spanish: the same card, the same dates and the same rule, in words written by code. */
export default async function OrgPageEs({ params }: PageProps<"/es/org/[ein]">) {
  const ein = parseEin((await params).ein);
  if (!ein) notFound();
  const org = await getOrg(ein);
  if (!org) notFound();

  const slug = slugFor(org.ein);
  const site = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const english = `/org/${slug}`;
  const icsHref = org.file_by ? `/feeds/org/${slug}.ics` : null;
  const letter = letterEs(org, `${site}/es/org/${slug}`);

  return (
    <div lang="es">
      <p className={`no-print ${ein === SAMPLE_EIN ? "band-canary" : "band-2"}`}>
        <span className="wrap block py-3 t-small">
          {ein === SAMPLE_EIN ? "Este es un grupo de ejemplo inventado, para ver una respuesta completa antes de buscar. " : null}
          Versión en español: las mismas fechas y la misma respuesta que la página en inglés.
          <InfoButton id="es.page" />{" "}
          <Link href={english} hrefLang="en" lang="en">English version</Link>
        </span>
      </p>
      <div className="wrap org-sheet grid gap-16 py-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-24 lg:py-20">
        <div className="lg:sticky lg:top-8 self-start min-w-0">
          <CarbonCard org={org} lang="es" />
          <div className="flex flex-wrap gap-3 mt-8 no-print">
            {icsHref ? (
              <span className="inline-flex items-center">
                <a className="btn btn-primary" href={icsHref}>Añadir al calendario</a>
                <InfoButton id="es.calendar" />
              </span>
            ) : null}
            <span className="inline-flex items-center">
              <PrintCopy ein={org.ein === SAMPLE_EIN ? "sample" : String(org.ein)} lang="es" />
              <InfoButton id="es.print" />
            </span>
          </div>
          <div id="print-verify" className="print-only print-verify" />
        </div>

        <div className="min-w-0">
          <section aria-labelledby="mean-h">
            <h2 id="mean-h" className="text-2xl font-black tracking-tight">
              Qué significa
              <InfoButton id="es.meaning" />
            </h2>
            <InfoInline id="es.meaning" />
            <div className="mt-4 grid gap-3 measure t-lead">
              {meaningEs(org).map((p, i) => <p key={i}>{p}</p>)}
            </div>
          </section>

          <StepsEs org={org} english={english} />
          {/* The paper copy is the card, what it means and the steps: one sheet. The letter stays on screen. */}
          {org.status !== "not_required" ? <div className="no-print"><LetterEs letter={letter} /></div> : null}

          <section aria-labelledby="src-h" className="mt-16 no-print">
            <h2 id="src-h" className="text-2xl font-black tracking-tight">De dónde sale esto</h2>
            <p className="mt-4 measure">
              Del archivo maestro del IRS al {longDateEs(org.as_of)}, la lista de la e-Postcard del IRS y la lista de revocaciones
              automáticas del IRS. Las fechas salen de la misma regla que la página en inglés, y la IA no escribe ninguna frase de esta
              página.
            </p>
            <ul className="steps mt-3 measure">
              {org.ein !== SAMPLE_EIN ? (
                <li>
                  Busque el grupo en la{" "}
                  <a href={`https://apps.irs.gov/app/eos/details/?ein=${String(org.ein).padStart(9, "0")}`} rel="noopener" hrefLang="en">
                    búsqueda de organizaciones exentas del IRS
                  </a>{" "}
                  (en inglés), que muestra sus presentaciones y cualquier revocación.
                </li>
              ) : (
                <li>Este grupo de ejemplo es inventado, así que la búsqueda del IRS no lo tiene. Cada página de un grupo real enlaza aquí a su registro del IRS.</li>
              )}
              <li>
                La <Link href={english} hrefLang="en">página en inglés</Link> tiene además la línea de tiempo, las respuestas de la
                e-Postcard listas para copiar, los recordatorios por correo y la segunda opinión de la IA.
              </li>
            </ul>
          </section>
        </div>
      </div>
      <BuiltWith lang="es" extra="Postgres en Amplify para la búsqueda; las palabras en español las escribe código a partir de los archivos del IRS" />
    </div>
  );
}
