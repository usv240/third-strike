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
import { FOUND } from "@/content/found";
import SAMPLES from "@/content/proof-samples.json";
import { STATS, fmt, pct } from "@/content/stats";
import { longDate } from "@/lib/format";
import ROLES from "@/content/roles-check.json";

export const metadata: Metadata = {
  title: "Track record",
  description: "How Third Strike did on two past years of IRS files, the sealed pilot, who it reaches, and the test of its AI second opinion.",
};

const TOC = [
  { id: "figures", label: "Headline figures" },
  { id: "how", label: "How the test worked" },
  { id: "baseline", label: "Against the usual rule" },
  { id: "second-source", label: "A second source" },
  { id: "try", label: "Try it yourself" },
  { id: "missed", label: "What it missed" },
  { id: "cases", label: "Two past cases" },
  { id: "ledger", label: "Sealed predictions" },
  { id: "who-it-reaches", label: "Who it reaches" },
  { id: "pilot", label: "The pilot" },
  { id: "debate-eval", label: "The second-opinion test" },
  { id: "guards", label: "The guards, measured" },
  { id: "found-and-fixed", label: "Found and fixed" },
  { id: "good-to-know", label: "Good to know" },
];

const share = (x: { n: number; filed: number }) => (x.n ? `${x.filed} of ${x.n} (${pct(x.filed, x.n)}%)` : "no groups");

export default function ProofPage() {
  const [b24, b25] = STATS.backtest;
  const [m24, m25] = STATS.misses;
  const flagged = b24.flaggedA + b24.flaggedB + b25.flaggedA + b25.flaggedB;
  const revokedFlagged = b24.revokedA + b24.revokedB + b25.revokedA + b25.revokedB;
  const onDate = b24.onDateA + b24.onDateB + b25.onDateA + b25.onDateB;
  const P = STATS.pilot;
  const keptRate = (v: { claims: number; claims_struck: number }) => v.claims - v.claims_struck;
  const refCheck = EVAL.referee_raw.check_first;
  const v5Ref = EVAL_V5.referee_raw.check_first;
  const reasons = Object.entries(EVAL.struck_reasons as Record<string, number>).map(([k, n]) => `${n} for "${k.charAt(0).toLowerCase()}${k.slice(1)}"`).join(", ");
  // The summary checks arrived with version 5, so earlier result files carry no summary counts.
  const setAside = (v: object) => {
    const r = v as { summaries_replaced?: number; summaries?: number };
    return r.summaries_replaced !== undefined ? `${r.summaries_replaced} of ${r.summaries}` : "Added in v5";
  };
  const ruleCheck = EVAL.rule_only.check_first;
  const X = STATS.crosscheck;

  return (
    <ReadLayout
      title="Track record"
      lead={<p>We ran Third Strike on two past years of IRS files and checked what really happened. Every number here comes from public IRS data and a script in the repository.</p>}
      toc={TOC}
      extra="figures computed by the pipeline scripts in the GitHub repository"
    >
      <ReadSection id="figures" title="Headline figures" wide>
        <div className="figure-row">
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{pct(b24.caught, b24.revoked)}%</p>
            <p className="figure-label">of the Georgia groups later cancelled were flagged in advance: {fmt(b24.caught)} of {fmt(b24.revoked)} in the 2024 test, and {pct(b25.caught, b25.revoked)}% ({fmt(b25.caught)} of {fmt(b25.revoked)}) in 2025.<InfoButton id="proof.recall" /></p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{pct(revokedFlagged, flagged)}%</p>
            <p className="figure-label">of the groups it flagged were later cancelled ({fmt(revokedFlagged)} of {fmt(flagged)}, both years).<InfoButton id="proof.precision" /></p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{pct(b24.filedA, b24.flaggedA)}%</p>
            <p className="figure-label">of the groups with two missing years filed in time and kept their status in the 2024 test ({fmt(b24.filedA)} of {fmt(b24.flaggedA)}), and {pct(b25.filedA, b25.flaggedA)}% in 2025.<InfoButton id="proof.filed-in-time" /></p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{((100 * onDate) / revokedFlagged).toFixed(1)}%</p>
            <p className="figure-label">of the cancellations it flagged fell on the exact day Third Strike predicted ({fmt(onDate)} of {fmt(revokedFlagged)}).<InfoButton id="proof.exact-date" /></p>
          </div>
        </div>
        <p className="t-small muted measure mt-6">
          Rules A and B together, from <code>pipeline/analysis/backtest_ab.py</code>, which prints every figure on this page. The
          replay table below counts {fmt(b24.revokedA + b24.revokedB)} cancelled groups for 2024 against {fmt(b24.caught)} here:
          two Georgia groups were cancelled under a revocation record that names another state.
        </p>
      </ReadSection>

      <ReadSection id="how" title="How the test worked" wide>
        <div className="proof-grid">
          <div className="grid gap-4">
            <p>
              We took the Georgia IRS master file exactly as it was on November 25, 2024 and November 16, 2025, ran Third
              Strike&apos;s rules on it, and then read the later revocation list and master file to see what really happened to each
              group within the next year.
            </p>
            <p>
              Rule A covers groups that have filed before (the three due dates after the latest form on file). Rule B covers
              groups that have never filed (the first three due dates after IRS recognition). Only fields in each snapshot are used,
              so nothing from the future leaks in.
            </p>
            <p>
              Rule R joined them on December 23, 2026, after an outside audit: a group the IRS has reinstated starts a new count
              of three years with the tax year of the reinstatement, as Rev. Proc. 2014-11, section 9.01 says. The figures on this
              page measure Rules A and B. Rule R is checked by its own tests, which include the worked example in the IRS text,
              and by the database guard on every row.
            </p>
          </div>
          <ProofBars />
        </div>
      </ReadSection>

      <ReadSection id="baseline" title="Against the usual rule" info={<InfoButton id="proof.baseline" />} wide>
        <p className="measure">
          The rule is usually told as &ldquo;three years without a filing and the status is gone&rdquo;. We ran that too, on the same
          files and the same windows: a group is cancelled three years after the end of the last tax year it filed for.
        </p>
        <div className="table-scroll mt-6" data-ui="">
          <table className="table stack-table">
            <thead>
              <tr><th scope="col">Test</th><th scope="col">Rule</th><th scope="col">Cancelled groups flagged in advance</th><th scope="col">Flagged on the exact day</th></tr>
            </thead>
            <tbody>
              {STATS.baselines.flatMap((b) => [
                <tr key={`${b.snapshot}-site`}>
                  <td data-label="Test">{b.snapshot}</td>
                  <td data-label="Rule"><strong>Third Strike</strong></td>
                  <td data-label="Flagged in advance" className="tnum"><strong>{fmt(b.site.caught)} of {fmt(b.revoked)} ({pct(b.site.caught, b.revoked)}%)</strong></td>
                  <td data-label="Exact day" className="tnum"><strong>{fmt(b.site.exact)} of {fmt(b.site.of)}</strong></td>
                </tr>,
                <tr key={`${b.snapshot}-usual`}>
                  <td data-label="Test">{b.snapshot}</td>
                  <td data-label="Rule">The usual rule</td>
                  <td data-label="Flagged in advance" className="tnum">{fmt(b.usual.caught)} of {fmt(b.revoked)} ({pct(b.usual.caught, b.revoked)}%)</td>
                  <td data-label="Exact day" className="tnum">{b.usual.exact} of {fmt(b.usual.caught)}</td>
                </tr>,
              ])}
            </tbody>
          </table>
        </div>
        <div className="grid gap-4 measure mt-6">
          <p>
            The usual rule never lands on the day. Its day comes a median of {STATS.baselines[0].usual.gapDays} days before the real
            one, because each yearly form is due on the 15th day of the fifth month after the tax year ends. A treasurer going by it
            would think the group was already cancelled while it could still file.
          </p>
          <p>
            It also has no answer for groups that never filed. Third Strike&apos;s rule A alone, for groups that have filed before,
            flags {fmt(STATS.baselines[0].ruleA.caught)}; rule B for never-filed groups brings it to {fmt(STATS.baselines[0].site.caught)}.
          </p>
        </div>
        <p className="t-small muted measure mt-6">
          From <code>pipeline/analysis/baseline_naive.py</code>, on the same archived IRS files as the figures above. It counts
          each Georgia revocation record once, so its exact-day share differs a little from the headline figure.
        </p>
      </ReadSection>

      <ReadSection id="second-source" title="Checked against a second source" info={<InfoButton id="proof.crosscheck" />} wide>
        <p className="measure">
          ProPublica&apos;s Nonprofit Explorer keeps its own copy of the IRS master file, read by a different team with different
          code, and lists every Form 990 return the IRS has released. We drew {X.n} groups that file Form 990 or 990-EZ from
          the live database with a fixed seed, {X.two.n} of them with two years missing, and compared each with ProPublica on{" "}
          {X.checked}.
        </p>
        <div className="table-scroll mt-6" data-ui="">
          <table className="table stack-table">
            <thead>
              <tr><th scope="col">Compared</th><th scope="col">Same as ours</th><th scope="col">Different, and why</th></tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="Compared">Latest tax year in the IRS master file</td>
                <td data-label="Same as ours" className="tnum"><strong>{X.bmf.agree} of {X.n}</strong></td>
                <td data-label="Different">
                  {X.bmf.oursNewer}, each one year newer here: our copy is the IRS file of {X.ours}, theirs of {X.theirs}, and
                  the IRS posted those filings in between. ProPublica&apos;s copy was never the newer one.
                </td>
              </tr>
              <tr>
                <td data-label="Compared">Newest return ProPublica lists</td>
                <td data-label="Same as ours" className="tnum"><strong>{X.returns.agree} of {X.n}</strong></td>
                <td data-label="Different">
                  {X.returns.olderThere} older there, because the IRS releases return data months after the master file shows the
                  filing; {X.returns.none} with no returns listed; {X.returns.newerThere} newer there, below.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="grid gap-4 measure mt-6">
          <p>
            The one that matters most is a return newer than our record: it would mean a group we show as missing years had in fact
            filed. It happened once in {X.n}. ProPublica lists a scanned Form 990 for a period ending December 2024 for a group
            whose IRS master file record, in both copies, still ends at June 2024: EIN 04-2439882. That group&apos;s card already
            reads &ldquo;Check, then file&rdquo;, and its first step is to look up the latest Form 990 on the IRS search, which is
            where that return shows. Every group that files Form 990 or 990-EZ gets that step, because their filings reach the
            master file more slowly.
          </p>
        </div>
        <p className="t-small muted measure mt-6">
          From <code>pipeline/analysis/crosscheck_propublica.py</code>, with the sample and every row&apos;s result in{" "}
          <code>pipeline/analysis/crosscheck/</code>. Data from{" "}
          <a href="https://projects.propublica.org/nonprofits/">ProPublica Nonprofit Explorer</a>, which republishes IRS data. The
          e-Postcard is not in ProPublica&apos;s data, so the sample is groups that file the longer forms.
        </p>
      </ReadSection>

      <ReadSection id="try" title="Try it yourself" info={<InfoButton id="proof.try" />} wide>
        <div data-ui="">
          <TryIt tests={SAMPLES} />
        </div>
      </ReadSection>

      <ReadSection id="missed" title="What it caught, and what it missed">
        <p>
          It caught about three in four of the cancelled groups in Georgia. Of the rest ({fmt(STATS.backtest[0].revoked - STATS.backtest[0].caught)} and {fmt(STATS.backtest[1].revoked - STATS.backtest[1].caught)}),
          most were groups with no form on record that our count for new groups did not flag ({fmt(m24.newGroupsUnflagged)} and{" "}
          {fmt(m25.newGroupsUnflagged)}), and groups that joined the IRS file after the snapshot ({fmt(m24.notInFile)} and{" "}
          {fmt(m25.notInFile)}). The new-group strand of the pilot, and the welcome sheet, are aimed at the first of these.
        </p>
      </ReadSection>

      <ReadSection id="cases" title="Two past cases" info={<InfoButton id="proof.cases" />}>
        <div className="note-panel">
          <h3>Filed in time</h3>
          <p className="t-small mt-1 tnum">EIN 90-0456006, a high school football booster club in Smyrna</p>
          <p className="mt-2">
            On the November 2024 file its latest form was for 2021, so two years were missing and Third Strike would have shown
            May 15, 2025 as the last day. The November 2025 file shows a form for 2024, and today&apos;s shows 2025. Its status
            stands. The same club had lost its status twice before, in 2012 and 2017, and won it back each time.
          </p>
        </div>
        <div className="note-panel">
          <h3>Cancelled on the predicted day</h3>
          <p className="t-small mt-1 tnum">EIN 47-3866314, a group in Suwanee</p>
          <p className="mt-2">
            Also last filed for 2021 on the November 2024 file, with May 15, 2025 as the predicted last day. The IRS revocation
            list dates its cancellation May 15, 2025, posted August 12, 2025.
          </p>
        </div>
        <p className="t-small muted">Names left out here; both are public IRS records.</p>
      </ReadSection>

      <ReadSection id="ledger" title="Sealed predictions" info={<InfoButton id="proof.ledger" />} wide>
        <p className="measure">
          A prediction is easy to make look good after the fact. So we seal lists with a SHA-256 fingerprint in a public GitHub
          Release, with a Wayback Machine capture, before the outcome is known, and reveal the lines once it is.
        </p>
        <div className="table-scroll" data-ui="">
          <table className="table stack-table">
            <thead>
              <tr><th scope="col">What was sealed</th><th scope="col">Sealed</th><th scope="col">Groups</th><th scope="col">Fingerprint</th><th scope="col">Resolves</th><th scope="col">Links</th></tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="What was sealed">Pilot cohort and pre-registration</td>
                <td data-label="Sealed">{P.sealed}</td>
                <td data-label="Groups" className="tnum">{P.jan.n + P.feb.n + P.dec + P.newGroups.n}</td>
                <td data-label="Fingerprint" className="tnum"><code title={P.hash}>{P.hash.slice(0, 12)}…</code></td>
                <td data-label="Resolves">January to March 2027 last days; final counts about November 2027</td>
                <td data-label="Links"><a href={P.release}>GitHub Release</a>, <a href={P.wayback}>Wayback capture</a></td>
              </tr>
              <tr>
                <td data-label="What was sealed">Replay: every November 2024 prediction</td>
                <td data-label="Sealed">Replayed on past files</td>
                <td data-label="Groups" className="tnum">{fmt(b24.flaggedA + b24.flaggedB)}</td>
                <td data-label="Fingerprint">Fully resolved</td>
                <td data-label="Resolves">{fmt(b24.revokedA + b24.revokedB)} cancelled (rules A and B); {fmt(b24.filedA)} of rule A&apos;s {fmt(b24.flaggedA)} filed in time</td>
                <td data-label="Links"><a href="#try">Sample rows above</a></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="t-small muted measure">
          Check it yourself: the fingerprint is the SHA-256 of the sorted lines <code>ein,cohort,reached</code> followed by a
          private salt. Both are published once the IRS has posted every outcome.
        </p>
      </ReadSection>

      <ReadSection id="who-it-reaches" title="Who it reaches" info={<InfoButton id="proof.income" />}>
        <p>
          <strong>In Georgia today.</strong> {fmt(STATS.schoolGroups.school.mustFile)} school parent groups and booster clubs file a
          yearly form. {fmt(STATS.schoolGroups.school.behind)} of them ({pct(STATS.schoolGroups.school.behind, STATS.schoolGroups.school.mustFile)}%)
          have a form missing or a record to check: {fmt(STATS.schoolGroups.school.one)} with one year missing,{" "}
          {fmt(STATS.schoolGroups.school.two)} with two, {fmt(STATS.schoolGroups.school.cancelled)} past the third
          date, and {fmt(STATS.schoolGroups.school.unclear)} whose IRS record needs a look. Across every kind of group the share is {pct(STATS.schoolGroups.all.behind, STATS.schoolGroups.all.mustFile)}% (
          {fmt(STATS.schoolGroups.all.behind)} of {fmt(STATS.schoolGroups.all.mustFile)}).
          <InfoButton id="proof.school-groups" />
        </p>
        <p>
          <strong>Already cancelled.</strong> A further {fmt(STATS.schoolGroups.gone.school)} Georgia school parent groups and
          booster clubs were cancelled in the last three years and have left the IRS list of exempt groups. Each has a page
          here with its cancellation date and the steps back, and {fmt(STATS.schoolGroups.gone.open)} of them were still
          inside the 15 months for the simpler request to have the status restored as if it never stopped, on {longDate(STATS.schoolGroups.gone.countedOn)}.
          <InfoButton id="proof.school-gone" />
        </p>
        <p>
          <strong>Why this is social good.</strong> These groups pay for band instruments, field trips, uniforms and classroom
          supplies. When a group is cancelled, gifts to it stop being tax-deductible, grant makers that ask for the status can
          turn it away, and getting the status back means a new application, an IRS user fee and months of waiting. Keeping it
          is a free form that takes about ten minutes. The gap between the two is a date nobody told the new treasurer.
        </p>
        <p>
          <strong>Schools.</strong> Across the country, school-linked groups with two missing years sit at high-poverty schools (those
          serving free meals to every student) {STATS.schools.twoMissingShare}% of the time, against {STATS.schools.allShare}% for
          all school-linked groups. For parent groups the gap is wider: {STATS.schools.ptaShare}% against {STATS.schools.ptaAll}%.
          <InfoButton id="proof.school" />
        </p>
        <p>
          <strong>Income.</strong> The lowest-income fifth of ZIP codes holds {STATS.income.lowestFifthShare}% of groups with two
          missing years, close to the 20% an even spread would give. So the case rests less on income than on schools, volunteer
          turnover and new groups.
        </p>
        <p className="t-small muted">Sources: IRS master files eo1 to eo4 (December 2026); NCES Common Core of Data; Census ACS 2019 to 2023.</p>
      </ReadSection>

      <ReadSection id="pilot" title="The outreach pilot" info={<InfoButton id="proof.pilot" />}>
        <p>
          In December we fixed a list of the Georgia groups with two missing years whose last day is January 15 or February 15,
          2027, and sealed it in a <a href={P.release}>public GitHub Release</a> on {P.sealed}, before the first note.
          {" "}{P.jan.reached + P.feb.reached} of {P.jan.n + P.feb.n} list a public contact and get one short, kind note with their
          date. {P.dec} groups due December 15, too late to write to, are the comparison. A further {P.newGroups.n} new groups
          have a first form due January to March 2027; the {P.newGroups.reached} of them with a public contact get a welcome sheet.
        </p>
        <p>
          <strong>Decided in advance:</strong> the main measure is the share of all {P.ePostcardN} e-Postcard filers in the January
          and February groups that file in time. In 2025 it was {P.baseline.filed} of {P.baseline.n} (
          {pct(P.baseline.filed, P.baseline.n)}%). {P.signal} or more of {P.ePostcardN} would be a clear sign.{" "}
          <a href="https://github.com/usv240/third-strike/blob/main/pilot/pilot-preregistration.md">Read the pre-registration</a>
          <InfoButton id="proof.pilot-prereg" />
        </p>
        <p>
          {STATS.pilotSent
            ? `Sent so far, as of ${longDate(STATS.pilotSent.on)}: ${STATS.pilotSent.notes} of ${P.jan.reached + P.feb.reached} notes and ${STATS.pilotSent.sheets} of ${P.newGroups.reached} welcome sheets.`
            : `The notes are written and sent by hand, in batches before each last day; the count and date of every batch will be listed here, against the ${P.jan.reached + P.feb.reached} notes and ${P.newGroups.reached} welcome sheets planned.`}{" "}
          Results arrive with the IRS monthly files after each last day, and are published whatever they show. Called a pilot,
          because the groups are few.
        </p>
        {STATS.firstPerson && (
          <div className="note-panel">
            <h3>The first person to use it</h3>
            <p className="t-small mt-1 tnum">{STATS.firstPerson.who}, {longDate(STATS.firstPerson.on)}</p>
            <blockquote className="mt-2"><p>{STATS.firstPerson.said}</p></blockquote>
          </div>
        )}
        <figure className="learn-photo proof-photo" data-reveal>
          <Image src="/photos/pta-meeting.webp" alt="Parents, teachers and children seated in rows of wooden chairs at a grade school meeting." width={1024} height={781} sizes="(min-width: 1024px) 50vw, 100vw" />
          <figcaption>The groups in the pilot are run by volunteers like these. A parent-teacher association meeting, Library of Congress.</figcaption>
        </figure>
      </ReadSection>

      <ReadSection id="debate-eval" title="The second-opinion test" info={<InfoButton id="proof.debate-eval" />} wide>
        <p className="measure">
          We ran the AI second opinion on {EVAL.groups} past Georgia groups with two missing years on the November 2025 file,
          whose outcome is now known. The fact sheets quote only the November 2024 test, so no fact gives the answer away.
        </p>
        <div className="figure-row">
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{fmt(keptRate(EVAL))} of {fmt(EVAL.claims)}</p>
            <p className="figure-label">points passed every code check on the live version, {EVAL.prompt_version}{EVAL.claims_struck ? `; ${reasons}` : ""}. {fmt(EVAL.summaries - EVAL.summaries_replaced)} of {EVAL.summaries} referee summaries passed the number, year, late-fine, advice and timing checks, and code wrote the other {EVAL.summaries_replaced} from the fact sheet.</p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">{EVAL.final.check_first.n}</p>
            <p className="figure-label">groups were told to check first, and {EVAL.final.check_first.filed} of them ({pct(EVAL.final.check_first.filed, EVAL.final.check_first.n)}%) had in fact filed in time. Of the {EVAL.final.file_now.n} told to file, {pct(EVAL.final.file_now.filed, EVAL.final.file_now.n)}% had.</p>
          </div>
          <div className="figure" data-reveal>
            <p className="figure-num tnum">${EVAL.cost_usd.toFixed(2)}</p>
            <p className="figure-label">for all {EVAL.groups} debates on Amazon Bedrock, about {(EVAL.median_ms / 1000).toFixed(1)} seconds each.</p>
          </div>
        </div>
        <div className="table-scroll">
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
        <p className="measure">
          <strong>What we learned:</strong> the rule with no AI, check first when a strong measured sign exists, picks{" "}
          {ruleCheck.n} groups, of which {share(ruleCheck)} filed in time, against {share(EVAL.rule_only.file_now)} for the rest. In
          version 3 the AI referee did worse than that: {share(EVAL_V3.referee_raw.check_first)}. So from version 4 the rule gives
          the answer on every group page, and the AI&apos;s job is the plain explanation.
        </p>
        <p className="measure">
          Version 5 named each tax year on the fact sheet and checked the referee&apos;s summary in code, and its referee drew
          level with the rule: {share(v5Ref)}. Two checks came after it: one for advice the site does not give (the older
          missing years, or &ldquo;nonprofit status&rdquo; where tax-exempt status is meant) and one for timing (filing a year&apos;s
          form before that year ends). Scored again with them, version 5 has {EVAL_V5_NOW.claims_struck} of {fmt(EVAL_V5_NOW.claims)} points
          crossed out and {EVAL_V5_NOW.summaries_replaced} of {EVAL_V5_NOW.summaries} summaries set aside, with no new model call.
        </p>
        <p className="measure">
          Version 6, live today, tells both sides and the referee those rules and writes the day each form opens on the fact
          sheet. On the same {EVAL.groups} groups: {EVAL.claims_struck} of {fmt(EVAL.claims)} points crossed out and{" "}
          {EVAL.summaries_replaced} of {EVAL.summaries} summaries set aside. Its referee picked {share(refCheck)} to check first,
          and differed from the rule on {EVAL.guard_overrides} groups. The rule keeps the last word because it gives the same
          answer on every visit, costs nothing to run, and a note cannot move it;{" "}
          <Link href="/change-the-answer">a hostile note moved the AI 8 times in 8</Link> on our test copy, 7 of them on the
          version 4 prompt and 1 on version 5. Version 4 changed who decides and kept version 3&apos;s wording, so it shares
          that row.{" "}
          <a href="https://github.com/usv240/third-strike/blob/main/docs/debate-eval.md">Full write-up</a>
        </p>
      </ReadSection>

      <ReadSection id="guards" title="The guards, measured" info={<InfoButton id="tamper.ablation" />}>
        <p>
          The rule that gives each answer lives in the database, and a trigger keeps out any stored verdict that differs from it. A
          script tried to store three wrong answers for each of {fmt(ROLES.local.groups)} Georgia groups through the site&rsquo;s own
          connection: {ROLES.local.server.guard_on.wrong_stored} of {fmt(ROLES.local.server.guard_on.wrong_tried)} were stored with the guard on,
          and {fmt(ROLES.local.server.guard_off.wrong_stored)} of {fmt(ROLES.local.server.guard_off.wrong_tried)} with it switched off on a test
          copy. As a control, {fmt(ROLES.local.server.guard_on.right_stored)} of {fmt(ROLES.local.server.guard_on.right_tried)} right answers
          went in.
        </p>
        <p>
          The same script asked as a visitor holding the publishable key, against every table and action: {(ROLES.deployed ?? ROLES.local).visitor.held} of{" "}
          {(ROLES.deployed ?? ROLES.local).visitor.tried} requests were held.
        </p>
        <p>
          <Link href="/change-the-answer">Try to change an answer yourself</Link>, or read{" "}
          <a href="https://github.com/usv240/third-strike/blob/main/docs/roles-check.md">the full output</a>.
        </p>
      </ReadSection>

      <ReadSection id="found-and-fixed" title="Found and fixed" info={<InfoButton id="proof.found" />}>
        <p>
          Outside audits and our own tests read the live site and report what they find. Each entry gives what was found,
          what changed, and the check that now guards it.{" "}
          <a href="https://github.com/usv240/third-strike/blob/main/docs/found-and-fixed.md">The full log, with the files</a>
        </p>
        {FOUND.map((f) => (
          <div key={f.title} className="note-panel" data-reveal>
            <h3>{f.title}</h3>
            <p className="t-small mt-1 tnum">{longDate(f.on)}, {f.by}</p>
            <p className="mt-2">{f.found}</p>
            <p className="mt-2">{f.changed}</p>
            <p className="mt-2"><strong>Guarded by:</strong> {f.guard}</p>
          </div>
        ))}
      </ReadSection>

      <ReadSection id="good-to-know" title="Good to know">
        <ul>
          <li>IRS files run a few weeks behind, so a group can have filed after the file we read.</li>
          <li>Some groups use an everyday name that differs from their IRS name; search by EIN to be sure.</li>
          <li>The IRS makes every decision. Third Strike shows the dates the rules give.</li>
          <li>Georgia is loaded in full. In other states the site holds school parent groups, booster clubs, youth leagues and every group with two years missing or past its last day; any other group gets its date from two answers on <Link href="/check">Check a group</Link>.</li>
          <li>Cancelled groups are listed for three years after the IRS posts the cancellation.</li>
          <li>Every group page has a Spanish version, written by the builders and waiting for a native reader&apos;s review.</li>
          <li>The pilot&apos;s first last day is January 15, 2027, so its first results arrive with the IRS files after that.</li>
        </ul>
        <p><Link href="/learn#dates">How the dates are worked out</Link></p>
      </ReadSection>
    </ReadLayout>
  );
}
