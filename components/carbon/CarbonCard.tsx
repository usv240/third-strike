import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import type { InfoId } from "@/content/info";
import { cardCopy, type OrgLike } from "@/lib/explain";
import { cardCopyEs, longDateEs } from "@/lib/explain-es";
import { formatEin, longDate } from "@/lib/format";
import { DaysLeft } from "./DaysLeft";

type Props = { org: OrgLike & { ein: number; city: string | null; state: string | null }; animate?: boolean; headingLevel?: 1 | 2; lang?: "en" | "es" };

const WORDS = {
  en: { onFile: "Name on file", check: "Check first", when: "When", of3: (n: number) => `${n} of 3 missing`, marks: (n: number) => `${n} of 3 yearly forms missing in a row`, asOf: "IRS file date" },
  es: { onFile: "Nombre en el archivo", check: "Verifique primero", when: "Cuándo", of3: (n: number) => `${n} de 3 sin presentar`, marks: (n: number) => `${n} de 3 formularios anuales seguidos sin presentar`, asOf: "Fecha del archivo del IRS" },
};

/** The carbonless form: white original, canary and pink copies behind, a stamp on top. */
export function CarbonCard({ org, animate = true, headingLevel = 1, lang = "en" }: Props) {
  const c = lang === "es" ? cardCopyEs(org) : cardCopy(org);
  const w = WORDS[lang];
  const day = lang === "es" ? longDateEs : longDate;
  // The Spanish card uses the Spanish twin of each info entry.
  const info = (id: InfoId) => (lang === "es" ? (`es.${id}` as InfoId) : id);
  const H = headingLevel === 1 ? "h1" : "h2";
  const marks = Math.min(3, org.missing);
  const tilt = org.status === "two" || org.status === "two_recent" ? "-1.5deg" : "0deg";
  return (
    <div className={`stack${animate ? " animate" : ""}`} data-paper={c.paper} data-ui={headingLevel === 2 ? "" : undefined}>
      <span className="copy c1" aria-hidden="true" />
      <span className="copy c2" aria-hidden="true" />
      <article className={`card ${c.paper} on-colour`} style={{ ["--tilt" as string]: tilt }} aria-labelledby="card-name">
        <div className="inner">
          <H className="name" id="card-name">{org.display_name}</H>
          {org.name.toLowerCase().replace(/[^a-z0-9]/g, "") !== org.display_name.toLowerCase().replace(/[^a-z0-9]/g, "") ? (
            <p className="meta">
              {w.onFile}: {org.name}
              <InfoButton id={info("card.legal-name")} />
            </p>
          ) : null}
          <p className="meta tnum">
            {[org.city, org.state, `EIN ${formatEin(org.ein)}`].filter(Boolean).join(", ")}
            <InfoButton id={info("card.ein")} />
          </p>

          <div className="status-row">
            <p className="status-line">
              {c.statusLine}
              <InfoButton id={info("card.status")} />
            </p>
            {c.stamp ? <span className={`stamp${c.stamp.kind === "filed" ? " filed" : ""}`} aria-hidden="true">{c.stamp.text}</span> : null}
          </div>
          <InfoInline id={info("card.status")} />
          {c.check ? (
            <p className="check-step">
              <strong>{w.check}:</strong> {c.check}
            </p>
          ) : null}
          {c.opens ? (
            <p className="check-step">
              <strong>{w.when}:</strong> {c.opens}
            </p>
          ) : null}

          {org.status !== "not_required" && org.status !== "unclear" ? (
            <>
              <div className="marks-row">
                <div className="marks" role="img" aria-label={w.marks(marks)}>
                  {[0, 1, 2].map((i) => <span key={i} className={i < marks ? "on" : undefined} />)}
                </div>
                <span className="t-small">{w.of3(marks)}</span>
                <InfoButton id={info("card.missing")} />
              </div>
            </>
          ) : null}

          {c.dateLabel && c.date ? (
            <>
              <p className="date-label">
                {c.dateLabel}
                <InfoButton id={info(org.status === "revoked_window" ? "card.backdating" : "card.file-by")} />
              </p>
              <p className="date tnum">{day(c.date)}</p>
              <p className="days">
                <DaysLeft date={c.date} lang={lang} />
                <InfoButton id={info("card.days-left")} />
              </p>
            </>
          ) : null}

          {c.note ? (
            <p className="note">
              {c.note}
              {org.extended_last_day && /8868/.test(c.note) ? <InfoButton id={info("card.extension")} /> : <InfoButton id={info("card.note")} />}
            </p>
          ) : null}

          <p className="note t-small tnum">
            {w.asOf} {day(org.as_of)}
            <InfoButton id={info("card.as-of")} />
          </p>
        </div>
      </article>
    </div>
  );
}
