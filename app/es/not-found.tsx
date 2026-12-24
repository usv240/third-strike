import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Página no encontrada" };

/** The Spanish twin of app/not-found.tsx, for any address under /es that has no page: the ways on from here. */
export default function NotFoundEs() {
  return (
    <section className="wrap py-16 lg:py-24" lang="es">
      <h1 className="t-head max-w-[16ch]">Esta página está en otro lugar</h1>
      <p className="t-lead mt-6 measure">
        Puede que la dirección tenga una letra de más o de menos, o que la página se haya movido. Desde aquí puede seguir
        en español o en inglés.
      </p>
      <ul className="mt-8 grid gap-3 measure">
        <li><Link href="/es">Ir al inicio en español</Link></li>
        <li><Link href="/es/org/sample">Ver una respuesta completa con el grupo de ejemplo</Link></li>
        <li><Link href="/check" hrefLang="en">Buscar un grupo por su nombre, su escuela o su EIN (en inglés)</Link></li>
        <li><Link href="/" hrefLang="en">Ir a la página principal (en inglés)</Link></li>
      </ul>
    </section>
  );
}
