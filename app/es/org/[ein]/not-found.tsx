import Link from "next/link";
import { releaseInfo } from "@/lib/org";
import { longDateEs } from "@/lib/explain-es";

/** The Spanish twin of the group not-found page: what was searched, and the three ways on from here. */
export default async function OrgNotFoundEs() {
  const rel = await releaseInfo().catch(() => null);
  return (
    <section className="wrap py-16 lg:py-24" lang="es">
      <h1 className="t-head max-w-[18ch]">No está entre los grupos cargados</h1>
      <p className="t-lead mt-6 measure">
        Buscamos ese EIN en los archivos del IRS{rel ? ` del ${longDateEs(rel.as_of)}` : ""}. Están cargados todos los grupos de
        Georgia y, en los demás estados, los grupos escolares, los clubes de apoyo, las ligas juveniles y los grupos cercanos a
        su fecha límite. También están, de cualquier estado, los grupos que el IRS canceló y publicó en los últimos tres años.
      </p>
      <ul className="mt-8 grid gap-3 measure">
        <li><Link href="/es/org/sample">Ver una respuesta completa con el grupo de ejemplo</Link></li>
        <li><Link href="/check" hrefLang="en">Buscar un grupo por su nombre, su escuela o su EIN (en inglés)</Link></li>
        <li>
          <a href="https://apps.irs.gov/app/eos/" rel="noopener" hrefLang="en">
            Buscar el grupo en la búsqueda de organizaciones exentas del IRS (en inglés)
          </a>
        </li>
      </ul>
    </section>
  );
}
