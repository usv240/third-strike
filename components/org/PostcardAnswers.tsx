import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { CopyText } from "@/components/org/CopyText";
import { isMadeUp } from "@/content/sample";
import { longDate } from "@/lib/format";
import { postcardAnswers, type OrgLike } from "@/lib/explain";

const EPOSTCARD_FILE = "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard";

/** The e-Postcard, filled in from the IRS record, so the loop ends at a form that is nearly done. */
export function PostcardAnswers({ org }: { org: OrgLike & { ein: number; city: string | null; state: string | null; zip5: string | null } }) {
  const a = postcardAnswers(org);
  if (!a) return null;
  const all = [
    `e-Postcard answers for tax year ${a.taxYear}`,
    ...a.rows.map((r) => `${r.label}: ${r.value}`),
    "Mailing address (street): add the group's own",
    "Principal officer, name and address: add one",
    "Website: add it if the group has one",
  ].join("\n");
  return (
    <section aria-labelledby="pc-h" className="mt-16">
      <h2 id="pc-h" className="text-2xl font-black tracking-tight">
        Your e-Postcard answers
        <InfoButton id="todo.answers" />
      </h2>
      <InfoInline id="todo.answers" />
      <p className="mt-4 measure">
        Filled in from the IRS record for tax year <span className="tnum">{a.taxYear}</span>. Keep this page open beside the IRS
        form and copy each answer across.
        {a.passedDue ? (
          <> This form was due <strong className="tnum">{longDate(a.passedDue)}</strong>, after the IRS file date. If it has gone in, a
          later IRS file shows it; if not, the e-Postcard can still be filed today, and these are its answers.</>
        ) : null}
        {a.missedDue ? (
          <> This is the missing form, due <strong className="tnum">{longDate(a.missedDue)}</strong>. It can be filed today.</>
        ) : null}
        {a.opensLater ? <> The form opens on <strong className="tnum">{longDate(a.opensLater)}</strong>, so keep these for that day.</> : null}
        {isMadeUp(org.ein) ? " This sample group is made up, so these answers are an example." : null}
      </p>
      <div className="answers mt-6" data-ui>
        <dl>
          {a.rows.map((r) => (
            <div key={r.label} className="answers-row">
              <dt>{r.label}</dt>
              <dd>
                <span className="tnum">{r.value}</span>
                {r.copy ? <CopyText text={r.value} label={`Copy ${r.label.startsWith("City") ? "city, state and ZIP" : r.label === "EIN" ? "EIN" : r.label.toLowerCase()}`} /> : null}
              </dd>
            </div>
          ))}
        </dl>
        <p className="answers-add">
          <strong>You add:</strong> the street of the mailing address, a principal officer&apos;s name and address, and a website if
          the group has one. The IRS files list the city, not the street or the officers.
        </p>
        <p className="answers-foot">
          <CopyText text={all} label="Copy all answers" big />
          <a href={EPOSTCARD_FILE} rel="noopener">Open the IRS e-Postcard page</a>
        </p>
      </div>
    </section>
  );
}
