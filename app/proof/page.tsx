import type { Metadata } from "next";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { TryIt } from "@/components/proof/TryIt";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import { LIVE_READING, measured } from "@/content/measured";
import SAMPLES from "@/content/proof-samples.json";
import { STATS, fmt, headline, lead } from "@/content/stats";
import { longDate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Proof",
  description: "Third Strike run on a past year of IRS files: how many later cancellations it listed first, against the usual three-year count, and how many of its flags were right.",
};

const TOC = [
  { id: "figures", label: "What it caught" },
  { id: "try", label: "A random sample" },
  { id: "measured", label: "Measured" },
  { id: "more", label: "Method and limits" },
];

export default function ProofPage() {
  const h = headline();
  const usual = STATS.baselines[0].usual;
  const L = lead();
  const rows = measured();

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
          The last two fell short of their own targets, and they are in the list with the rest.
        </p>
        <ul className="measured" data-reveal>
          {rows.map((m) => (
            <li key={m.what} className={m.miss ? "miss" : undefined}>
              <div>
                <p className="measured-fig tnum">{m.figure}</p>
                <p className="measured-what">{m.what}</p>
                {m.miss ? <p className="measured-flag">{m.miss}</p> : null}
              </div>
              <dl>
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
        <p className="measure">
          The two readings under target are from {longDate(LIVE_READING.on)}. Of the {LIVE_READING.noError.errors} server
          errors, {LIVE_READING.noError.inOneHalfHour} fell inside one half hour on December 23, 2026, when an AI reviewer we set up as a
          strict judge sent inputs the site did not yet answer plainly. Each of those inputs now gets a plain answer and has a
          test. The count covers {LIVE_READING.days} days, so the errors stay in it for now.{" "}
          <Link href="/status">See today&apos;s reading</Link>
        </p>
      </ReadSection>

      <ReadSection id="more" title="Method and limits">
        <p>
          How the test was run and what it missed, the second test, a check against a second source, the pilot list sealed
          before its dates, who the site reaches, the AI and the database guards measured, and the known limits.
        </p>
        <p><Link className="btn btn-secondary" href="/proof/method">Read the method and limits</Link></p>
      </ReadSection>
    </ReadLayout>
  );
}
