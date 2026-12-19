import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { cardCopy, type OrgLike } from "@/lib/explain";
import { formatEin, longDate } from "@/lib/format";
import { DaysLeft } from "./DaysLeft";

type Props = { org: OrgLike & { ein: number; city: string | null; state: string | null }; animate?: boolean; headingLevel?: 1 | 2 };

/** The carbonless form: white original, canary and pink copies behind, a stamp on top. */
export function CarbonCard({ org, animate = true, headingLevel = 1 }: Props) {
  const c = cardCopy(org);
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
              Name on file: {org.name}
              <InfoButton id="card.legal-name" />
            </p>
          ) : null}
          <p className="meta tnum">
            {[org.city, org.state].filter(Boolean).join(", ")}, EIN {formatEin(org.ein)}
            <InfoButton id="card.ein" />
          </p>

          <div className="status-row">
            <p className="status-line">
              {c.statusLine}
              <InfoButton id="card.status" />
            </p>
            {c.stamp ? <span className={`stamp${c.stamp.kind === "filed" ? " filed" : ""}`} aria-hidden="true">{c.stamp.text}</span> : null}
          </div>
          <InfoInline id="card.status" />
          {c.check ? (
            <p className="check-step">
              <strong>Check first:</strong> {c.check}
            </p>
          ) : null}
          {c.opens ? (
            <p className="check-step">
              <strong>When:</strong> {c.opens}
            </p>
          ) : null}

          {org.status !== "not_required" ? (
            <>
              <div className="marks-row">
                <div className="marks" role="img" aria-label={`${marks} of 3 yearly forms missing in a row`}>
                  {[0, 1, 2].map((i) => <span key={i} className={i < marks ? "on" : undefined} />)}
                </div>
                <span className="t-small">{marks} of 3 missing</span>
                <InfoButton id="card.missing" />
              </div>
            </>
          ) : null}

          {c.dateLabel && c.date ? (
            <>
              <p className="date-label">
                {c.dateLabel}
                <InfoButton id="card.file-by" />
              </p>
              <p className="date tnum">{longDate(c.date)}</p>
              <p className="days">
                <DaysLeft date={c.date} />
                <InfoButton id="card.days-left" />
              </p>
            </>
          ) : null}

          {c.note ? (
            <p className="note">
              {c.note}
              {org.extended_last_day && /8868/.test(c.note) ? <InfoButton id="card.extension" /> : <InfoButton id="card.note" />}
            </p>
          ) : null}

          <p className="note t-small tnum">
            IRS file date {longDate(org.as_of)}
            <InfoButton id="card.as-of" />
          </p>
        </div>
      </article>
    </div>
  );
}
