import type { Metadata } from "next";
import Link from "next/link";
import { CarbonCard } from "@/components/carbon/CarbonCard";
import { InfoButton } from "@/components/info/InfoButton";
import { SearchBox } from "@/components/search/SearchBox";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { ReplaySlider } from "@/components/landing/ReplaySlider";
import { REPLAY } from "@/content/replay";
import { SAMPLE_ORG } from "@/content/sample";
import { backdatingEnds } from "@/lib/explain";
import { longDateEs } from "@/lib/explain-es";
import { SAMPLE_EIN } from "@/lib/format";
import { getOrg } from "@/lib/org";
import { replayStops } from "@/lib/replay-stops";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Third Strike en español",
  description: "La fecha límite del formulario anual del IRS para grupos pequeños sin fines de lucro, en español.",
  alternates: { languages: { en: "/", es: "/es" } },
};

// The same three made-up groups as the English home page, each opening its Spanish page. No real group is named here.
const SAMPLES = [
  { href: "/es/org/sample-good", label: "Al día" },
  { href: "/es/org/sample", label: "Dos años de atraso" },
  { href: "/es/org/sample-cancelled", label: "Exención ya cancelada" },
];

const RULE_FIELDS = [
  { cls: "f-white", head: "Cada año, un formulario corto.", body: <>Los grupos que reciben $50,000 o menos al año envían al IRS la <span className="whitespace-nowrap">e-Postcard</span>. Son pocas preguntas y es gratis.</>, info: "es.rule.epostcard" as const },
  { cls: "f-canary", head: "Un año sin presentar, y sale una carta.", body: "Va a la dirección que tiene el IRS, muchas veces la de un tesorero anterior. Presentar tarde no tiene multa, así que es fácil dejarlo para después." },
  { cls: "f-pink", head: "Dos años, y aquí está la fecha.", body: "Third Strike ve el segundo año que falta y calcula el día en que contaría el tercero." },
  { cls: "f-carbon", head: "Preséntelo a tiempo y la exención sigue.", body: "Un formulario corto pone la cuenta en cero. La página de su grupo da los pasos, también para entrar al sitio del IRS.", info: "es.todo.sign-in" as const },
];

/** The Spanish way in: what the site does, a search that opens each group's Spanish page, the sample card and the rule. */
export default async function EsHome() {
  const sample = (await getOrg(SAMPLE_EIN).catch(() => null)) ?? SAMPLE_ORG;
  // The same replayed club as the English home page, with the same live dates and the stored copy as the fallback.
  const club = await getOrg(REPLAY.ein).catch(() => null);
  const replay = replayStops({
    revokedOn: club?.revoked_on ?? REPLAY.outcome.revokedOn,
    postedOn: club?.posted_on ?? REPLAY.outcome.postedOn,
    until: (club && backdatingEnds(club)) || REPLAY.outcome.backdatingUntil,
  }, "es");
  return (
    <>
      <section className="wrap hero" lang="es">
        <div className="hero-copy">
          <h1 className="t-head max-w-[14ch]">Third Strike en español</h1>
          <p className="t-lead mt-8 measure">
            Un tesorero voluntario puede dejar de presentar un formulario gratuito del IRS tres años seguidos, y el club pierde
            la exención de impuestos. Third Strike muestra el último día para presentarlo, gratis y sin crear una cuenta.
          </p>
          <div className="mt-10 hero-search"><SearchBox lang="es" id="buscar" /></div>
          <div className="hero-try">
            <p className="hero-try-label">¿Nada que escribir? Abra un grupo de ejemplo inventado:</p>
            <ul>
              {SAMPLES.map((x) => (
                <li key={x.href}><Link href={x.href}>{x.label}</Link></li>
              ))}
            </ul>
          </div>
          <p className="mt-6 measure">
            Cada grupo tiene su página en español, con la misma tarjeta, las mismas fechas y los mismos pasos que la página en
            inglés. <Link href="/es/org/sample">Ver una respuesta completa con el grupo de ejemplo</Link>.
          </p>
        </div>
        <div className="hero-card">
          <CarbonCard org={sample} headingLevel={2} lang="es" />
          <p className="t-small muted mt-4">Maple Ridge Band Boosters, un grupo de ejemplo inventado.</p>
        </div>
      </section>
      <section className="section" aria-labelledby="caso-h" lang="es">
        <div className="wrap replay-grid">
          <div data-reveal>
            <h2 id="caso-h" className="t-head">
              Un club, tres días.
              <InfoButton id="es.replay.slider" />
            </h2>
            <p className="t-lead measure mt-6">
              Un club de apoyo real de Snellville, Georgia, revisado con Third Strike en el archivo del IRS del {longDateEs(REPLAY.file.asOf)}. Elija un día.
            </p>
            <p className="mt-6"><Link href="/proof/replay" hrefLang="en">Siga el caso completo</Link> (en inglés)</p>
          </div>
          <ReplaySlider {...replay} lang="es" />
        </div>
      </section>
      <section className="section band-2" aria-labelledby="regla-h" lang="es">
        <div className="wrap">
          <h2 id="regla-h" className="t-head">Tres años. Una fecha.</h2>
          <ol className="rule-strip mt-12" data-reveal>
            {RULE_FIELDS.map((f) => (
              <li key={f.head} className={`rule-field ${f.cls}`}>
                <h3 className="text-2xl font-black leading-tight tracking-tight">{f.head}</h3>
                <p className="mt-4">{f.body}{f.info ? <InfoButton id={f.info} /> : null}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <BuiltWith lang="es" extra="la versión en español, escrita por código con las mismas fechas" />
    </>
  );
}
