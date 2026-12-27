import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { StateMap } from "@/components/map/StateMap";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { longDateEs } from "@/lib/explain-es";
import { longDate, todayET } from "@/lib/format";
import { latestRelease, twoMissingEverywhere } from "@/lib/release";
import { SOON_DAYS, figures, stateName } from "@/lib/state-map";
import { stateDates } from "@/lib/state-map-store";

/** The state map, in English at /map and in Spanish at /es/map. */
export async function MapView({ lang }: { lang: "en" | "es" }) {
  const es = lang === "es";
  const n = (x: number) => x.toLocaleString("en-US");
  const date = es ? longDateEs : longDate;
  const [rows, release, everywhere] = await Promise.all([stateDates().catch(() => []), latestRelease().catch(() => null), twoMissingEverywhere().catch(() => 0)]);
  const all = figures(rows, todayET()).sort((a, b) => stateName(a.state, lang).localeCompare(stateName(b.state, lang), lang));
  const total = all.reduce((sum, f) => sum + f.two, 0);
  const soon = all.reduce((sum, f) => sum + f.soon, 0);
  // The rest have an address in another territory, at a military post office, or no state on file.
  const outside = everywhere - total;

  return (
    <div lang={es ? "es" : undefined}>
      <header className="wrap read-head">
        <h1 className="t-head read-title">{es ? "A un formulario de perder su exención" : "One form from losing their status"}</h1>
        <p className="t-lead measure mt-6">
          {!all.length ? (
            es
              ? <>Las cuentas por estado descansan un momento. <Link href="/es">Buscar un grupo</Link> sigue funcionando.</>
              : <>The state counts are resting for a moment. <Link href="/check">Checking one group</Link> still works.</>
          ) : es ? (
            <>
              A {n(total)} grupos de los 50 estados, DC y Puerto Rico les faltan dos formularios anuales. Para {n(soon)} de ellos, el
              último día para presentar cae en los próximos {SOON_DAYS} días. Elija un estado.
            </>
          ) : (
            <>
              {n(total)} groups in the 50 states, DC and Puerto Rico have two yearly forms missing. For {n(soon)} of them the last day to
              file falls in the next {SOON_DAYS} days. Pick a state.
            </>
          )}
          <InfoButton id={es ? "es.map.share" : "map.share"} />
        </p>
      </header>
      {all.length ? (
        <div className="wrap list-wrap">
          <StateMap figures={all} lang={lang} />
          <section aria-labelledby="map-table-h" className="list-step">
            <h2 id="map-table-h" className="list-h">{es ? "Todos los estados en una tabla" : "Every state in a table"}</h2>
            <div className="tilemap-table">
              <table className="table tnum">
                <thead>
                  <tr>
                    <th scope="col">{es ? "Estado" : "State"}</th>
                    <th scope="col">{es ? "Faltan dos años" : "Two years missing"}</th>
                    <th scope="col">{es ? "Parte de sus grupos" : "Share of its groups"}</th>
                    <th scope="col">{es ? `Próximos ${SOON_DAYS} días` : `Next ${SOON_DAYS} days`}</th>
                    <th scope="col">{es ? "En el próximo último día" : "On the next last day"}</th>
                  </tr>
                </thead>
                <tbody>
                  {all.map((f) => (
                    <tr key={f.state}>
                      <th scope="row">{stateName(f.state, lang)}</th><td>{n(f.two)}</td><td>{f.share.toFixed(1)}%</td><td>{n(f.soon)}</td>
                      <td>{f.next ? (es ? `${n(f.next.groups)}, el ${date(f.next.day)}` : `${n(f.next.groups)}, on ${date(f.next.day)}`) : es ? "Ninguno por delante" : "None ahead"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="t-small muted mt-6 measure">
              {es ? (
                <>
                  {release ? <>Según el archivo maestro del IRS del {date(release.as_of)} y la lista de la e-Postcard del {date(release.epostcard_date)}. </> : null}
                  Los archivos llevan unas semanas de retraso, así que algunos de estos grupos ya habrán presentado. La parte se calcula sobre
                  todos los grupos que el archivo del IRS tiene en el estado, incluidos los que no presentan un formulario anual.
                  {outside > 0 ? ` Otros ${n(outside)} grupos con dos años faltantes tienen su dirección en otro territorio, en una oficina postal militar o sin estado en el archivo.` : ""}
                </>
              ) : (
                <>
                  {release ? <>From the IRS master file of {date(release.as_of)} and the IRS e-Postcard list of {date(release.epostcard_date)}. </> : null}
                  The files run a few weeks behind, so some of these groups have filed since. The share is counted against every group the IRS
                  file lists in the state, including those with no yearly form to file.
                  {outside > 0 ? ` Another ${n(outside)} groups with two years missing have an address in another territory, at a military post office, or with no state on file.` : ""}{" "}
                  <Link href="/proof/method">Method and limits</Link>
                </>
              )}
            </p>
          </section>
        </div>
      ) : null}
      <BuiltWith lang={lang} extra={es ? "las cuentas por estado, sumadas una vez en Postgres con cada archivo del IRS" : "the state counts, added up once in Postgres for each IRS file and kept for every visitor"} />
    </div>
  );
}
