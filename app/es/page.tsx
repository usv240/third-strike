import type { Metadata } from "next";
import Link from "next/link";
import { BuiltWith } from "@/components/shell/BuiltWith";

export const metadata: Metadata = {
  title: "Third Strike en español",
  description: "La fecha límite del formulario anual del IRS para grupos pequeños sin fines de lucro, en español.",
  alternates: { languages: { en: "/", es: "/es" } },
};

/** The Spanish way in: what the site does in three sentences, and where each group's Spanish page lives. */
export default function EsHome() {
  return (
    <>
      <section className="wrap py-16 lg:py-24" lang="es">
        <h1 className="t-head max-w-[14ch]">Third Strike en español</h1>
        <p className="t-lead mt-6 measure">
          Un grupo que pasa tres años sin presentar su formulario anual pierde la exención de impuestos. Third Strike lee
          los archivos públicos del IRS y muestra, para cada grupo pequeño sin fines de lucro, cuántos
          formularios anuales faltan y el último día para presentar el próximo. Presentarlo a tiempo es gratis y conserva la
          exención de impuestos.
        </p>
        <p className="mt-6 measure">
          Cada grupo tiene su página en español, con la misma tarjeta, las mismas fechas y los mismos pasos que la página en
          inglés. La dirección es la misma, con <span className="tnum">/es</span> delante.
        </p>
        <ul className="mt-8 grid gap-3 measure">
          <li><Link href="/es/org/sample">Ver una respuesta completa con el grupo de ejemplo</Link></li>
          <li>
            <Link href="/check" hrefLang="en">Buscar un grupo por su nombre, su escuela o su EIN (en inglés)</Link>. En la página del
            grupo, el enlace &ldquo;Ver esta página en español&rdquo; abre la versión en español.
          </li>
        </ul>
      </section>
      <BuiltWith extra="Versión en español escrita por código, con las mismas fechas" />
    </>
  );
}
