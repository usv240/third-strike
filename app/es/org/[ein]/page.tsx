import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { CarbonCard } from "@/components/carbon/CarbonCard";
import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { LetterEs } from "@/components/org/LetterEs";
import { PrintCopy } from "@/components/org/PrintCopy";
import { SendToTreasurer } from "@/components/org/SendToTreasurer";
import { StepsEs } from "@/components/org/StepsEs";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { letterEs, longDateEs, meaningEs } from "@/lib/explain-es";
import { isMadeUp, madeUp, madeUpSlug } from "@/content/sample";
import { SAMPLE_EIN, slugFor, todayET } from "@/lib/format";
import { asShown, getOrg, type Org } from "@/lib/org";
import { masterFileUrl } from "@/lib/coverage";
import { PRINT_ES, SEND_ES, SOURCES_ES, TIMELINE_ES, onEnglishPageEs, shareMessageEs, timelineEs } from "@/lib/es-labels";
import { cancelledGroup, postcardAnswers, timeline } from "@/lib/explain";
import { remindable } from "@/lib/remind-plan";

function parseEin(raw: string): number | null {
  if (raw === "sample") return SAMPLE_EIN;
  const d = raw.replace(/[^0-9]/g, "");
  if (d.length < 7 || d.length > 9) return null;
  return Number(d);
}

/** The same lookup as the English page: the two made-up groups kept in a file are read from it, the rest from the database. */
async function find(raw: string): Promise<Org | null> {
  const sample = madeUp(raw, todayET());
  if (sample) return asShown(sample);
  const ein = parseEin(raw);
  return ein ? getOrg(ein) : null;
}
const pageSlug = (ein: number) => madeUpSlug(ein) ?? slugFor(ein);

// The same for every visitor and from monthly IRS data, so the Amplify edge keeps each page for an hour.
export const revalidate = 3600;
// No page is built ahead: each is rendered on its first visit, then served from the cache.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/es/org/[ein]">): Promise<Metadata> {
  const org = await find((await params).ein);
  if (!org) return { title: "Grupo no encontrado" };
  const slug = pageSlug(org.ein);
  return {
    title: `${org.display_name}, en español`,
    description: `La situación de ${org.display_name} ante el IRS: los años sin presentar, la fecha límite y los pasos, en español.`,
    alternates: { languages: { en: `/org/${slug}`, es: `/es/org/${slug}` } },
    // The same rule as the English page: groups with missing years stay out of search engines; the sample is indexed.
    robots: org.ein === SAMPLE_EIN || (!madeUpSlug(org.ein) && ["clear", "new", "reinstated", "not_required"].includes(org.status)) ? undefined : { index: false, follow: true },
  };
}

/** The group page in Spanish: the same card, the same dates and the same rule, in words written by code. */
export default async function OrgPageEs({ params }: PageProps<"/es/org/[ein]">) {
  const org = await find((await params).ein);
  if (!org) notFound();

  const slug = pageSlug(org.ein);
  // A made-up group read from a file has no database row, so its page has no calendar file.
  const fileOnly = madeUpSlug(org.ein) !== null;
  const site = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const english = `/org/${slug}`;
  const icsHref = org.file_by && !fileOnly ? `/feeds/org/${slug}.ics` : null;
  const letter = letterEs(org, `${site}/es/org/${slug}`);
  // Added parts of the page: the code on the printed sheet, which opens this Spanish page, the year strip, the
  // message for whoever files, and what the English page has that this page leaves to it.
  const spanish = `${site}/es/org/${slug}`;
  const qr = await QRCode.toString(spanish, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).catch(() => null);
  const years = timelineEs(timeline(org), org);
  const cancelled = cancelledGroup(org);
  const onEnglish = onEnglishPageEs({
    reminders: remindable(org) && !fileOnly,
    answers: Boolean(postcardAnswers(org)),
    secondOpinion: ["one", "two", "two_recent"].includes(org.status) && !fileOnly,
  });

  return (
    <div lang="es">
      <p className={`no-print ${isMadeUp(org.ein) ? "band-canary" : "band-2"}`}>
        <span className="wrap block py-3 t-small">
          {isMadeUp(org.ein) ? "Este es un grupo de ejemplo inventado, para ver una respuesta completa antes de buscar. " : null}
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
            <span className="inline-flex items-center">
              <SendToTreasurer share={shareMessageEs(org, spanish)} words={SEND_ES} />
              <InfoButton id="es.card.send" />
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

          {years.length ? (
            // On screen only. Spanish runs longer than English, so on the one printed sheet the years give way to the code below.
            <section aria-labelledby="tl-h" className="mt-16 no-print">
              <h2 id="tl-h" className="text-2xl font-black tracking-tight">
                {TIMELINE_ES.heading}
                <InfoButton id="es.timeline" />
              </h2>
              <ol className="timeline mt-4">
                {years.map((c, i) => (
                  <li key={i}>
                    <span className={`cell ${c.kind}`} aria-hidden="true" />
                    <p className="y tnum">{TIMELINE_ES.year(c.year)}</p>
                    <p className="l"><strong>{c.label}</strong>. {c.detail}</p>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          <StepsEs org={org} english={english} />
          {/* On paper only, at the foot of the steps: a code that opens this Spanish page. The card's column keeps its
              room for the signed copy's code, so the sheet stays one page with both. */}
          {qr ? (
            <div className="print-only print-qr">
              <div className="print-qr-code" dangerouslySetInnerHTML={{ __html: qr }} />
              <div>
                <p>{PRINT_ES.scan(Boolean(icsHref))}</p>
                <p className="t-small mt-1">{PRINT_ES.file(org.as_of)} {spanish.replace(/^https?:\/\//, "")}</p>
              </div>
            </div>
          ) : null}
          {/* The paper copy is the card, what it means and the steps: one sheet. The letter stays on screen. */}
          {org.status !== "not_required" ? <div className="no-print"><LetterEs letter={letter} /></div> : null}

          <section aria-labelledby="src-h" className="mt-16 no-print">
            <h2 id="src-h" className="text-2xl font-black tracking-tight">De dónde sale esto</h2>
            <p className="mt-4 measure">
              Del archivo maestro del IRS al {longDateEs(org.as_of)}, la lista de la e-Postcard del IRS{org.epostcard_date ? ` del ${longDateEs(org.epostcard_date)}` : ""} y la lista de revocaciones
              automáticas del IRS. Las fechas salen de la misma regla que la página en inglés, y la IA no escribe ninguna frase de esta
              página.{cancelled ? null : <> {SOURCES_ES.latest(org.latest_period)}</>}{" "}
              <Link href="/learn" hrefLang="en">Cómo se calculan las fechas</Link> (en inglés)
            </p>
            <h3 className="mt-8 font-black text-lg">{SOURCES_ES.checkHeading}</h3>
            <ul className="steps mt-3 measure">
              {!isMadeUp(org.ein) ? (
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
              {!isMadeUp(org.ein) && (org.filing_req === 1 || org.pf_filing_req === 1) ? (
                <li>
                  <a href={`https://projects.propublica.org/nonprofits/organizations/${org.ein}`} rel="noopener" hrefLang="en">Nonprofit Explorer de ProPublica</a>{" "}
                  (en inglés) muestra las declaraciones del Formulario 990 que el IRS ha publicado de este grupo, un segundo lugar
                  donde mirar. <Link href="/proof/method#second-source" hrefLang="en">Con qué frecuencia coincide con esta página</Link> (en inglés)
                </li>
              ) : null}
              {cancelled ? null : (
                <li>
                  El formulario que presenta el grupo, el mes en que el IRS lo aprobó y su último año registrado salen del{" "}
                  <a href={masterFileUrl(org.state)} hrefLang="en">archivo maestro del IRS{org.state ? ` de ${org.state}` : ""}</a> (en inglés).
                  <details className="trace mt-2">
                  <summary>Los campos exactos del IRS</summary>
                  <span className="tnum">
                    TAX_PERIOD {org.latest_period ?? SOURCES_ES.blank}, FILING_REQ_CD {String(org.filing_req ?? 0).padStart(2, "0")}, RULING{" "}
                    {org.ruling_ym ?? SOURCES_ES.blank}
                  </span>.
                  </details>
                </li>
              )}
              <li>
                La <a href="https://apps.irs.gov/pub/epostcard/data-download-epostcard.zip" hrefLang="en">lista de la e-Postcard</a> añade
                cualquier período más reciente del Formulario 990-N, y la{" "}
                <a href="https://apps.irs.gov/pub/epostcard/data-download-revocation.zip" hrefLang="en">lista de revocaciones</a> añade
                cualquier cancelación. Las dos son archivos de datos del IRS, en inglés. La{" "}
                <Link href="/status" hrefLang="en">página de estado</Link> (en inglés) muestra la fecha de cada archivo y la revisión
                semanal de los archivos del IRS.
              </li>
            </ul>
            <p className="mt-4 measure">
              La <Link href={english} hrefLang="en">página en inglés</Link> de este grupo tiene además {onEnglish}.
            </p>
            <p className="mt-4 measure">
              ¿Algo se ve distinto de lo que usted sabe? <Link href={`/about?ein=${slug}#feedback`} hrefLang="en">Avísenos</Link> (el
              formulario está en inglés) y lo comprobamos con los próximos archivos del IRS.
            </p>
          </section>
        </div>
      </div>
      <BuiltWith lang="es" extra="Postgres en Amplify para la búsqueda; las palabras en español las escribe código a partir de los archivos del IRS" />
    </div>
  );
}
