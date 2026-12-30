import type { Metadata } from "next";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { TryIt } from "@/components/proof/TryIt";
import { PhoneFold } from "@/components/read/PhoneFold";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import { REAPPLY_FEE } from "@/content/fees";
import { LIVE_READING, measured, type Measure } from "@/content/measured";
import { MODEL_USE } from "@/content/model-use";
import SAMPLES from "@/content/proof-samples.json";
import { STATS, fmt, headline, lead, oneRound } from "@/content/stats";
import { longDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Proof",
  description: "Third Strike run on a past year of IRS files: how many later cancellations it listed first, against the usual three-year count, and how many of its flags were right.",
};

const TOC = [
  { id: "figures", label: "What it caught" },
  { id: "models", label: "Where a model is used" },
  { id: "worth", label: "What a note is worth" },
  { id: "try", label: "A random sample" },
  { id: "measured", label: "Measured" },
  { id: "more", label: "Method and limits" },
];

function MeasuredList({ rows }: { rows: Measure[] }) {
  return (
    <ul className="measured">
      {rows.map((m) => (
        <li key={m.what} className={m.miss ? "miss" : undefined}>
          <div>
            <p className="measured-fig tnum">{m.figure}</p>
            <p className="measured-what">{m.what}</p>
            {m.miss ? <p className="measured-flag">{m.miss}</p> : null}
          </div>
          <dl>
            {m.range ? <div><dt>95% range</dt><dd className="tnum">{m.range}</dd></div> : null}
            <div><dt>Sample</dt><dd>{m.sample}</dd></div>
            <div><dt>Date</dt><dd>{m.date}</dd></div>
            <div>
              <dt>{m.href ? "Source" : "Command"}</dt>
              <dd>{m.href ? <Link href={m.href}>{m.command}</Link> : <code>{m.command}</code>}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export default function ProofPage() {
  const h = headline();
  const usual = STATS.baselines[0].usual;
  const L = lead();
  const rows = measured();
  const missed = rows.filter((m) => m.miss).length;
  const W = oneRound(REAPPLY_FEE.ez);

  return (
    <ReadLayout
      title="Proof"
      lead={<p>We ran Third Strike on the Georgia IRS file of November 25, 2024, then read what the IRS did in the year after. Every number here comes from public data.</p>}
      toc={TOC}
      extra="figures computed by the pipeline scripts in the GitHub repository"
    >
      <ReadSection id="figures" title="What it caught" wide>
        <div className="figure-lead on-colour" data-reveal>
          <p className="figure-lead-num split tnum">{h.found.pct}% <span>{fmt(h.found.n)} of {fmt(h.found.of)}</span></p>
          <p className="figure-lead-label">
            of the Georgia groups that lost their status in that year were on Third Strike&apos;s list first. The usual
            three-year count finds {h.usual.pct}% ({fmt(h.usual.n)} of {fmt(h.usual.of)}).
            <InfoButton id="proof.recall" />
          </p>
          <p className="t-small mt-3">
            Most of the lead is groups that never filed a form: {fmt(L.neverFiled)} of the {fmt(L.all)}. The usual count starts from the
            last form filed, so it cannot list them. Among groups that had filed before, it is {fmt(L.filedBefore)} against {fmt(L.usual)},
            and there the gain is the right day.
          </p>
          <div className="versus">
            <p className="t-small">Third Strike</p>
            <div className="lead-bar" role="img" aria-label={`Third Strike: ${fmt(h.found.n)} of ${fmt(h.found.of)} on the list first`}>
              <span style={{ flexGrow: h.found.n }} />
              <span style={{ flexGrow: h.found.of - h.found.n }} />
            </div>
            <p className="t-small">The usual three-year count</p>
            <div className="lead-bar" role="img" aria-label={`The usual three-year count: ${fmt(h.usual.n)} of ${fmt(h.usual.of)} on the list first`}>
              <span style={{ flexGrow: h.usual.n }} />
              <span style={{ flexGrow: h.usual.of - h.usual.n }} />
            </div>
          </div>
        </div>
        <div className="figure-row">
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{h.right.pct}%</p>
            <p className="figure-label">
              of the groups it listed on the November 2024 test were later cancelled ({fmt(h.right.n)} of {fmt(h.right.of)}).
              <InfoButton id="proof.precision" /> More than half of the rest filed in time and kept their status.
            </p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{usual.gapDays} days</p>
            <p className="figure-label">
              is how far ahead of the real day the usual three-year count names its day, at the median. A treasurer going by it
              would think the status was gone while the group could still file.
              <InfoButton id="proof.baseline" />
            </p>
          </div>
        </div>
      </ReadSection>

      <ReadSection id="models" title="Where a model is used, and where it is not" info={<InfoButton id="proof.models" />} wide>
        <p className="measure">
          The figures above come from the date rule, which is code. A model writes in two places, the second opinion and the
          handover note, and can be switched on for one more. Code checks every answer a model gives. Each row names the files
          that make the answer.
        </p>
        <div className="table-scroll" data-ui="">
          <table className="table stack-table model-table">
            <caption className="sr-only">Each part of Third Strike, how it is answered, whether a model is used, and what checks it</caption>
            <thead>
              <tr><th scope="col">Part</th><th scope="col">How it is answered</th><th scope="col">Model</th><th scope="col">What checks it</th></tr>
            </thead>
            <tbody>
              {MODEL_USE.map((r) => (
                <tr key={r.part}>
                  <td data-label="Part"><strong>{r.href ? <Link href={r.href}>{r.part}</Link> : r.part}</strong></td>
                  <td data-label="How">{r.how} <span className="model-files t-small muted">{r.files.join(", ")}</span></td>
                  <td data-label="Model"><span className={r.model ? "model-yes" : "model-no"}>{r.model ?? "No model"}</span></td>
                  <td data-label="Checked by">{r.checks}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ReadSection>

      <ReadSection id="worth" title="What one round of notes is worth">
        <p>
          A note to each of the {fmt(W.notes)} groups on the November 2024 list would have reached {fmt(W.reached)} that went on to
          lose their status. That is about {W.notesPerTen} notes for every 10 groups that needed one.
        </p>
        <p>
          Winning the status back means applying again, with an IRS fee of ${REAPPLY_FEE.ez} or ${REAPPLY_FEE.full}. If all{" "}
          {fmt(W.reached)} did, the fees alone would come to at least <strong className="tnum">${fmt(W.fees)}</strong>, in one state
          and one year. The yearly e-Postcard that keeps the status is free.
        </p>
        <p>
          Some of those groups had already closed, and how many would act on a note is the next thing to measure. The{" "}
          <Link href="/proof/method#pilot">pilot list sealed on {STATS.pilot.sealed}</Link> was made for that.
        </p>
      </ReadSection>

      <ReadSection id="try" title="A random sample, row by row" wide>
        <div data-ui="">
          <TryIt tests={SAMPLES} />
        </div>
        <p className="measure">
          Many rows land on the predicted day for a plain reason: that day is the form&apos;s legal due date, and the IRS records
          the due date as the day a status ends. The IRS says of its own list: &quot;System limitations cause some inaccurate
          revocation dates.&quot;
        </p>
      </ReadSection>

      <ReadSection id="measured" title="Measured" wide>
        <p className="measure">
          Each figure with what it was counted over, the day, and the command that prints it. In the commands,{" "}
          <code>&lt;data&gt;</code> is a folder of the public IRS files named in <code>pipeline/analysis/README.md</code>.
          The 95% range says how far a share of that many groups could move by chance from one year to the next.
          {missed ? ` ${missed === 1 ? "The last one is" : `The last ${missed} are`} still under target, and in the list with the rest.` : ""}
        </p>
        <MeasuredList rows={rows.slice(0, 4)} />
        <PhoneFold label={`the other ${rows.length - 4} figures`}>
          <MeasuredList rows={rows.slice(4)} />
        </PhoneFold>
        <p className="measure">
          The two readings of the live site are from {longDate(LIVE_READING.on)}. Of the {LIVE_READING.noError.errors} server
          errors, {LIVE_READING.noError.inOneHalfHour} fell inside one half hour on December 23, 2026, when an AI reviewer we set up as a
          strict judge sent inputs the site did not yet answer plainly. Each of those inputs now gets a plain answer and has a
          test. The count covers {LIVE_READING.days} days, so the errors stay in it for now. Most of the slower replies are the
          list matcher, which compares a whole list of names in one request.{" "}
          <Link href="/status">See today&apos;s reading</Link>
        </p>
      </ReadSection>

      <ReadSection id="more" title="Method and limits">
        <p>
          How the test was run and what it missed, the second test, a check against a second source, the pilot list sealed
          before its dates, who the site reaches, the AI and the database guards measured, and the known limits.
        </p>
        <p><Link className="btn btn-secondary" href="/proof/method">Read the method and limits</Link></p>
        <p>
          One real booster club, run on the IRS file of November 2025 and followed to the IRS cancellation that came on the day
          Third Strike gave: <Link href="/proof/replay">one group, replayed</Link>.
        </p>
      </ReadSection>
    </ReadLayout>
  );
}
