import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { ProofBars } from "@/components/proof/ProofBars";
import { TryIt } from "@/components/proof/TryIt";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import EVAL from "@/content/debate-eval.json";
import EVAL_V1 from "@/content/debate-eval-v1.json";
import EVAL_V2 from "@/content/debate-eval-v2.json";
import EVAL_V3 from "@/content/debate-eval-v3.json";
import EVAL_V5 from "@/content/debate-eval-v5.json";
import EVAL_V5_NOW from "@/content/debate-eval-v5-rescored.json";
import SAMPLES from "@/content/proof-samples.json";
import { STATS, fmt, pct } from "@/content/stats";
import { longDate } from "@/lib/format";
import ROLES from "@/content/roles-check.json";

export const metadata: Metadata = {
  title: "Track record",
  description: "How Third Strike did on two past years of IRS files, the sealed pilot, who it reaches, and the test of its AI second opinion.",
};

const TOC = [
  { id: "figures", label: "What it caught" },
  { id: "cases", label: "Two groups, one last day" },
  { id: "baseline", label: "Against the usual rule" },
  { id: "try", label: "Try it yourself" },
  { id: "second-source", label: "A second source" },
  { id: "pilot", label: "Sealed before the date" },
  { id: "who-it-reaches", label: "Who it reaches" },
  { id: "debate-eval", label: "The AI, measured" },
  { id: "guards", label: "The guards, measured" },
  { id: "good-to-know", label: "Good to know" },
];

const REPO = "https://github.com/usv240/third-strike/blob/main";
const share = (x: { n: number; filed: number }) => (x.n ? `${x.filed} of ${x.n} (${pct(x.filed, x.n)}%)` : "no groups");

// The summary checks arrived with version 5, so earlier result files carry no summary counts.
const setAside = (v: object) => {
  const r = v as { summaries_replaced?: number; summaries?: number };
  return r.summaries_replaced !== undefined ? `${r.summaries_replaced} of ${r.summaries}` : "Added in v5";
};

export default function ProofPage() {
  const [b24, b25] = STATS.backtest;
  const [n24, n25] = STATS.baselines;
  const [m24] = STATS.misses;
  const later24 = b24.revokedA + b24.revokedB;
  const listed24 = b24.flaggedA + b24.flaggedB;
  const P = STATS.pilot;
  const X = STATS.crosscheck;
  const G = STATS.schoolGroups;
  const rule = EVAL.rule_only;
  const referee = EVAL.referee_raw.check_first;
  const { guard_on: on, guard_off: off } = ROLES.local.server;
  const visitor = (ROLES.deployed ?? ROLES.local).visitor;

  return (
    <ReadLayout
      title="Track record"
      lead={<p>We ran Third Strike on past IRS files, then read what the IRS did next. Every number here comes from public data.</p>}
      toc={TOC}
      extra="figures computed by the pipeline scripts in the GitHub repository"
    >
      <ReadSection id="figures" title="What it caught" wide>
        <div className="figure-lead on-colour" data-reveal>
          <p className="figure-lead-num split tnum">{fmt(b24.caught)} <span>of {fmt(b24.revoked)}</span></p>
          <p className="figure-lead-label">
            Georgia groups that lost their status in the year after November 25, 2024 were on Third Strike&apos;s list first,{" "}
            {fmt(n24.site.exact)} of them with the exact day.
            <InfoButton id="proof.recall" />
          </p>
          <div>
            <div className="lead-bar" role="img" aria-label={`${fmt(b24.caught)} on the list first, ${fmt(m24.missed)} others`}>
              <span style={{ flexGrow: b24.caught }} />
              <span style={{ flexGrow: m24.missed }} />
            </div>
            <p className="t-small mt-3">
              Of the other {fmt(m24.missed)}, {fmt(m24.newGroupsUnflagged)} had no form on record and fell outside the count for new
              groups, and {fmt(m24.notInFile)} joined the IRS file after that day.
            </p>
          </div>
        </div>
        <div className="figure-row three">
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{pct(b25.caught, b25.revoked)}%</p>
            <p className="figure-label">in the second test, on the file of November 16, 2025: {fmt(b25.caught)} of {fmt(b25.revoked)}, and {fmt(n25.site.exact)} of those on the exact day.</p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{pct(later24, listed24)}%</p>
            <p className="figure-label">of the groups it listed in the first test were later cancelled, {fmt(later24)} of {fmt(listed24)}.<InfoButton id="proof.precision" /> Most of the rest filed in time.</p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{pct(b24.filedA, b24.flaggedA)}%</p>
            <p className="figure-label">of the groups with two missing years filed in time and kept their status ({fmt(b24.filedA)} of {fmt(b24.flaggedA)}).</p>
          </div>
        </div>
        <div className="proof-grid mt-8">
          <div className="grid gap-4">
            <h3>How the test worked</h3>
            <p>
              We took the Georgia IRS master file as it stood on each day, ran the rules on it, and read the later cancellation
              list and master file to see what happened within the year. Only what each file held was used, so nothing from the
              future leaks in.
            </p>
            <p>
              Rule A counts three due dates from the latest form on file. Rule B counts them from IRS approval, for groups that
              never filed. Rule R, for groups the IRS has approved again, joined on December 23, 2026 and is checked by its own
              tests and by the database guard on every row.
            </p>
            <p className="t-small muted">
              Scripts: <a href={`${REPO}/pipeline/analysis/README.md`}>pipeline/analysis</a>, with the command behind each figure.
            </p>
          </div>
          <ProofBars />
        </div>
      </ReadSection>

      <ReadSection id="cases" title="Two groups, one last day" wide>
        <p className="measure">
          On the November 2024 file both had last filed for 2021, so Third Strike gives both May 15, 2025. Their names are left
          out here; the IRS records behind both EINs are public.
        </p>
        <div className="figure-row">
          <div className="note-panel" data-reveal>
            <h3>Filed in time</h3>
            <p className="t-small mt-1 tnum">EIN 90-0456006, a football booster club in Smyrna</p>
            <p className="mt-2">
              The November 2025 file shows its form for 2024, and today&apos;s shows 2025. Its status stands. The same club had lost
              it twice before, in 2012 and 2017, and won it back each time.
            </p>
          </div>
          <div className="note-panel" data-reveal>
            <h3>Cancelled on the day</h3>
            <p className="t-small mt-1 tnum">EIN 47-3866314, a group in Suwanee</p>
            <p className="mt-2">
              The IRS list dates its cancellation May 15, 2025. The IRS posted it on August 12, 2025, more than eight months after
              the file that already gave the day.
            </p>
          </div>
        </div>
      </ReadSection>

      <ReadSection id="baseline" title="Against the usual rule" info={<InfoButton id="proof.baseline" />} wide>
        <p className="measure">
          The rule is usually told as &ldquo;three years without a filing and the status is gone&rdquo;. On the same files, that rule
          lists fewer groups and never lands on the day: its day comes a median of {n24.usual.gapDays} days early, so a treasurer going by it
          would think the group was cancelled while it could still file.
        </p>
        <div className="table-scroll mt-2" data-ui="">
          <table className="table stack-table">
            <thead>
              <tr><th scope="col">Test</th><th scope="col">Rule</th><th scope="col">Cancelled groups listed first</th><th scope="col">With the exact day</th></tr>
            </thead>
            <tbody>
              {STATS.baselines.flatMap((b) => [
                <tr key={`${b.snapshot}-site`}>
                  <td data-label="Test">{b.snapshot}</td>
                  <td data-label="Rule"><strong>Third Strike</strong></td>
                  <td data-label="Listed first" className="tnum"><strong>{fmt(b.site.caught)} of {fmt(b.revoked)} ({pct(b.site.caught, b.revoked)}%)</strong></td>
                  <td data-label="Exact day" className="tnum"><strong>{fmt(b.site.exact)} of {fmt(b.site.of)}</strong></td>
                </tr>,
                <tr key={`${b.snapshot}-usual`}>
                  <td data-label="Test">{b.snapshot}</td>
                  <td data-label="Rule">The usual rule</td>
                  <td data-label="Listed first" className="tnum">{fmt(b.usual.caught)} of {fmt(b.revoked)} ({pct(b.usual.caught, b.revoked)}%)</td>
                  <td data-label="Exact day" className="tnum">{b.usual.exact} of {fmt(b.usual.caught)}</td>
                </tr>,
              ])}
            </tbody>
          </table>
        </div>
      </ReadSection>

      <ReadSection id="try" title="Try it yourself" wide>
        <div data-ui="">
          <TryIt tests={SAMPLES} />
        </div>
      </ReadSection>

      <ReadSection id="second-source" title="Checked against a second source" wide>
        <p className="measure">
          <a href="https://projects.propublica.org/nonprofits/">ProPublica&apos;s Nonprofit Explorer</a> keeps its own copy of the IRS
          master file, read by another team with other code. We drew {X.n} groups that file Form 990 or 990-EZ with a fixed seed,{" "}
          {X.two.n} of them with two years missing, and compared each one on {X.checked}.
        </p>
        <div className="table-scroll mt-2" data-ui="">
          <table className="table stack-table">
            <thead>
              <tr><th scope="col">Compared</th><th scope="col">Same as ours</th><th scope="col">Different, and why</th></tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="Compared">Latest tax year in the IRS master file</td>
                <td data-label="Same as ours" className="tnum"><strong>{X.bmf.agree} of {X.n}</strong></td>
                <td data-label="Different">{X.bmf.oursNewer} are one year newer here: our file is of {X.ours}, theirs of {X.theirs}.</td>
              </tr>
              <tr>
                <td data-label="Compared">Newest return ProPublica lists</td>
                <td data-label="Same as ours" className="tnum"><strong>{X.returns.agree} of {X.n}</strong></td>
                <td data-label="Different">
                  {X.returns.olderThere} older there, since the IRS releases returns months later; {X.returns.none} with none listed;{" "}
                  {X.returns.newerThere} newer there.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="measure">
          That one newer return is the case that matters: a group we show as missing years had filed (EIN 04-2439882). Its card
          already sends the reader to the IRS search first, where the return shows. Every group that files Form 990 or 990-EZ
          with a year missing gets that step.
        </p>
      </ReadSection>

      <ReadSection id="pilot" title="Sealed before the date" info={<InfoButton id="proof.ledger" />}>
        <p>
          A prediction is easy to make look good after the fact. So on {P.sealed}, before the first note, we sealed a list of
          Georgia groups with their last days still ahead in a <a href={P.release}>public GitHub Release</a>, with
          a <a href={P.wayback}>Wayback Machine capture</a>.
        </p>
        <p>
          <strong>Who is on it.</strong> {P.jan.n + P.feb.n} groups have two years missing and a third form due January 15 or February 15, 2027, a
          federal holiday, so the February cards say the 16th.{" "}
          {P.jan.reached + P.feb.reached} of them list a public contact and get one short, kind note with their date. {P.dec} groups due
          December 15, too late to write to, are the comparison. {P.newGroups.n} new groups have a first form due from January to March; the{" "}
          {P.newGroups.reached} with a public contact get a welcome sheet.
        </p>
        <p>
          <strong>Decided in advance.</strong> The measure is the share of all {P.ePostcardN} e-Postcard filers in the January and
          February groups that file in time. In 2025 it was {P.baseline.filed} of {P.baseline.n}; {P.signal} or more
          of {P.ePostcardN} would be a clear sign. <a href={`${REPO}/pilot/pilot-preregistration.md`}>Read the pre-registration</a>
          <InfoButton id="proof.pilot-prereg" />
        </p>
        <p>
          {STATS.pilotSent
            ? `Sent so far, as of ${longDate(STATS.pilotSent.on)}: ${STATS.pilotSent.notes} of ${P.jan.reached + P.feb.reached} notes and ${STATS.pilotSent.sheets} of ${P.newGroups.reached} welcome sheets.`
            : `The notes are written and sent by hand before each last day, and the count of every batch goes here.`}{" "}
          Results arrive with the IRS files after each last day and are published whatever they show.
        </p>
        <p id="ledger" className="t-small muted">
          Fingerprint: <code title={P.hash}>{P.hash.slice(0, 16)}</code>, the start of the SHA-256 of the sorted
          lines <code>ein,cohort,reached</code> followed by a private salt. Both are published once the IRS has posted every
          outcome, so anyone can work it out again.
        </p>
        {STATS.firstPerson && (
          <div className="note-panel">
            <h3>The first person to use it</h3>
            <p className="t-small mt-1 tnum">{STATS.firstPerson.who}, {longDate(STATS.firstPerson.on)}</p>
            <blockquote className="mt-2"><p>{STATS.firstPerson.said}</p></blockquote>
          </div>
        )}
      </ReadSection>

      <ReadSection id="who-it-reaches" title="Who it reaches" wide>
        <div className="learn-why">
          <div className="grid gap-4">
            <p>
              <strong>In Georgia today.</strong> {fmt(G.school.mustFile)} school parent groups and booster clubs file a yearly
              form. {fmt(G.school.behind)} of them ({pct(G.school.behind, G.school.mustFile)}%) have a form missing or a record to
              check.
              <InfoButton id="proof.school-groups" /> A further {fmt(G.gone.school)} were cancelled in the last three years. Each has a
              page here with the steps back, and {fmt(G.gone.open)} were still inside the 15 months for the simpler request
              on {longDate(G.gone.countedOn)}.
              <InfoButton id="proof.school-gone" />
            </p>
            <p>
              <strong>Why it matters.</strong> These groups pay for band instruments, field trips, uniforms and classroom
              supplies. When the IRS cancels one, gifts to it stop being tax-deductible, grant makers can turn it away, and getting
              the status back means a new application, an IRS fee and months of waiting. For most of them, keeping it is a free
              form of about ten minutes.
            </p>
            <p>
              <strong>Schools.</strong> Across the country, {STATS.schools.ptaShare}% of the parent groups with two missing years are at
              schools that serve free meals to every student, against {STATS.schools.ptaAll}% of parent groups overall.
              <InfoButton id="proof.school" /> By ZIP code income the spread is close to even: the lowest-income fifth
              holds {STATS.income.lowestFifthShare}%. So the case rests on schools, volunteer turnover and new groups.
            </p>
            <p className="t-small muted">Sources: IRS master files of December 2026; NCES Common Core of Data; Census ACS 2019 to 2023.</p>
          </div>
          <figure className="learn-photo" data-reveal>
            <Image src="/photos/pta-meeting.webp" alt="Parents, teachers and children seated in rows of wooden chairs at a grade school meeting." width={1024} height={781} sizes="(min-width: 1024px) 40vw, 100vw" />
            <figcaption>Groups like these are run by volunteers. A parent-teacher association meeting, Library of Congress.</figcaption>
          </figure>
        </div>
      </ReadSection>

      <ReadSection id="debate-eval" title="The AI, measured" wide>
        <p className="measure">
          Some groups have a form on its way that the IRS file does not show yet, and should check before they file. We asked the
          AI referee, and a measured rule with no AI, to pick them out of {EVAL.groups} past Georgia groups whose outcome is now known.
        </p>
        <div className="figure-row three">
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{rule.check_first.filed} of {rule.check_first.n}</p>
            <p className="figure-label">groups the rule picked had in fact filed ({pct(rule.check_first.filed, rule.check_first.n)}%). Among the rest it was {pct(rule.file_now.filed, rule.file_now.n)}%.<InfoButton id="proof.rule" /></p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{referee.filed} of {referee.n}</p>
            <p className="figure-label">groups the AI referee picked had ({pct(referee.filed, referee.n)}%), on the version live today.</p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{fmt(EVAL.claims - EVAL.claims_struck)} of {fmt(EVAL.claims)}</p>
            <p className="figure-label">points the AI wrote passed every code check, for ${EVAL.cost_usd.toFixed(2)} on Amazon Bedrock in all.</p>
          </div>
        </div>
        <p className="measure">
          <strong>So the rule gives the answer, and the AI does what a rule cannot:</strong> it argues both sides from numbered IRS
          facts, puts the answer in plain words, and writes the note for next year&apos;s treasurer, with code checking every
          sentence. The rule gives the same answer on every visit, and a note cannot talk it round.
        </p>
        <details className="fold">
          <summary>Every prompt version, side by side</summary>
          <div className="table-scroll mt-4">
            <table className="table stack-table">
              <thead>
                <tr><th scope="col">Prompt version</th><th scope="col">Points crossed out</th><th scope="col">Summaries set aside</th><th scope="col">Referee said check first (filed in time)</th><th scope="col">Referee overruled</th><th scope="col">Final check first (filed in time)</th></tr>
              </thead>
              <tbody>
                {[EVAL_V1, EVAL_V2, EVAL_V3, EVAL_V5, EVAL_V5_NOW, EVAL].map((v, i) => (
                  <tr key={`${v.prompt_version}-${i}`}>
                    <td data-label="Prompt version">{v.prompt_version}{v === EVAL ? " (live)" : v === EVAL_V5 ? ", checks of the time" : v === EVAL_V5_NOW ? ", today's checks" : ""}</td>
                    <td data-label="Points crossed out" className="tnum">{v.claims_struck} of {fmt(v.claims)}</td>
                    <td data-label="Summaries set aside" className="tnum">{setAside(v)}</td>
                    <td data-label="Referee said check first" className="tnum">{share(v.referee_raw.check_first)}</td>
                    <td data-label="Referee overruled" className="tnum">{v.guard_overrides}</td>
                    <td data-label="Final check first" className="tnum">{share(v.final.check_first)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="measure mt-4">
            From version 4 the rule gives the answer; that version kept version 3&apos;s wording, so it shares its row. Version 5
            named each tax year on the fact sheet and had code check the summary. Version 6 adds the rules on advice and timing,
            and the day each form opens. The fact sheets quote only the November 2024 test, so no fact gives an outcome away.{" "}
            <a href={`${REPO}/docs/debate-eval.md`}>Full write-up</a>
          </p>
        </details>
      </ReadSection>

      <ReadSection id="guards" title="The guards, measured" wide>
        <p className="measure">
          The rule lives in the database, and a trigger keeps out any stored answer that differs from it. A script tried to store
          three wrong answers for each of {fmt(ROLES.local.groups)} Georgia groups, through the site&rsquo;s own connection.
        </p>
        <div className="figure-row">
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{fmt(on.wrong_stored)} of {fmt(on.wrong_tried)}</p>
            <p className="figure-label">wrong answers stored with the guard on. All {fmt(on.right_stored)} right answers went in.</p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{fmt(off.wrong_stored)} of {fmt(off.wrong_tried)}</p>
            <p className="figure-label">stored with the guard switched off, on a test copy.<InfoButton id="tamper.ablation" /></p>
          </div>
        </div>
        <p className="measure">
          A visitor holding the site&rsquo;s publishable key was held on {visitor.held} of {visitor.tried} requests, against every
          table and action. <Link href="/change-the-answer">Try to change an answer yourself</Link>, or{" "}
          <a href={`${REPO}/docs/roles-check.md`}>read the full output</a>.
        </p>
      </ReadSection>

      <ReadSection id="good-to-know" title="Good to know">
        <ul>
          <li>IRS files run a few weeks behind, so a group can have filed after the file we read.</li>
          <li>Some groups use an everyday name that differs from their IRS name; search by EIN to be sure.</li>
          <li>The IRS makes every decision. Third Strike shows the dates the rules give. <Link href="/learn#dates">How they are worked out</Link></li>
          <li>Georgia is loaded in full. In other states the site holds school parent groups, booster clubs, youth leagues and every group with two years missing or past its last day; any other group gets its date from two answers on <Link href="/check">Check a group</Link>.</li>
          <li>Cancelled groups are listed for three years after the IRS posts the cancellation.</li>
          <li id="found-and-fixed">An AI reviewer we set up as a strict contest judge reads the live site against the IRS files, and so do our own tests. <a href={`${REPO}/docs/found-and-fixed.md`}>What they found, what changed and the check that now guards it</a></li>
        </ul>
      </ReadSection>
    </ReadLayout>
  );
}
