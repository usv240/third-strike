import type { Metadata } from "next";
import Link from "next/link";
import { CarbonCard } from "@/components/carbon/CarbonCard";
import { InfoButton } from "@/components/info/InfoButton";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import { SearchBox } from "@/components/search/SearchBox";
import { SAMPLE_ORG } from "@/content/sample";
import { STATS, fmt, headline, pct } from "@/content/stats";
import { factsHash } from "@/lib/ai/debate";
import { getStoredDebate } from "@/lib/debate-store";
import { timeline, verdictWords } from "@/lib/explain";
import { factSheet } from "@/lib/facts";
import { longDate } from "@/lib/format";
import { getOrg } from "@/lib/org";
import { guardNow, lastRecorded, tally } from "@/lib/tamper";
import { SAMPLE_EIN } from "@/lib/tamper-attacks";

export const metadata: Metadata = {
  title: "The two-minute tour",
  description:
    "One made-up booster club, start to finish: two years missing, the day to file by, the second opinion, and a live try at changing the answer. No sign-in.",
};
export const dynamic = "force-dynamic";

const TOC = [
  { id: "card", label: "Two years missing" },
  { id: "date", label: "The day to file by" },
  { id: "do", label: "What the treasurer does" },
  { id: "second-opinion", label: "Could this be wrong?" },
  { id: "held", label: "The answer is held" },
  { id: "proof", label: "How we know it works" },
  { id: "yours", label: "Now your group" },
];
const VERDICT: Record<string, string> = { file_now: "File now", check_first: "Check this first" };

export default async function TourPage() {
  const org = (await getOrg(SAMPLE_EIN).catch(() => null)) ?? SAMPLE_ORG;
  const facts = factSheet(org);
  const [debate, t, g, overwrite, moved] = await Promise.all([
    getStoredDebate(org.ein, factsHash(org, facts)).catch(() => null),
    tally().catch(() => null),
    guardNow().catch(() => null),
    lastRecorded("overwrite").catch(() => null),
    lastRecorded("move_date").catch(() => null),
  ]);
  const cells = timeline(org);
  const [, b25] = STATS.backtest;
  const h = headline();
  const S = STATS.schoolGroups;

  return (
    <ReadLayout
      title={<>The <span className="whitespace-nowrap">two-minute</span> tour</>}
      lead={
        <p>
          One made-up booster club, start to finish, read live from the database a treasurer&rsquo;s own search uses. Nothing here
          asks you to sign in.
          <InfoButton id="tour.overview" />
        </p>
      }
      toc={TOC}
      extra="this page, which reads the sample group, its stored second opinion and the attempt log from Postgres on every visit"
    >
      <ReadSection id="card" title="Two years missing" wide>
        <div className="tour-split">
          <div className="tour-card">
            <CarbonCard org={org} headingLevel={2} animate={false} />
          </div>
          <div className="tour-words">
            <p>
              A new treasurer takes over Maple Ridge Band Boosters. The last treasurer left no notes. She types the club&rsquo;s name
              and gets this card.
            </p>
            <p>
              The IRS files show no yearly form for the last two years. A small nonprofit that misses three in a row loses its
              tax-exempt status on the third due date, automatically, and the IRS letter goes to the address on file, often a past treasurer&rsquo;s.
              <InfoButton id="card.missing" />
            </p>
            <p>
              <Link href="/org/sample">Open the full page for this group</Link>
            </p>
          </div>
        </div>
      </ReadSection>

      <ReadSection id="date" title="The day to file by">
        <p>
          The card gives one date: <strong className="tnum">{longDate(org.file_by)}</strong>. The form is due on the 15th day of the
          5th month after the tax year ends. That day is a Saturday in 2027, so the last day moves to the Monday.
        </p>
        <ol className="timeline" data-ui>
          {cells.map((c, i) => (
            <li key={i}>
              <span className={`cell ${c.kind}`} aria-hidden="true" />
              <p className="y tnum">Tax year {c.year}</p>
              <p className="l"><strong>{c.label}</strong>. {c.detail}</p>
            </li>
          ))}
        </ol>
        <p>
          The date goes with her: <a href="/feeds/org/sample.ics">a calendar file</a> with reminders 30, 7 and 1 day ahead, and a
          one-page print with a code next year&rsquo;s treasurer can scan.
        </p>
      </ReadSection>

      <ReadSection id="do" title="What the treasurer does">
        <p>
          The form is the e-Postcard, Form 990-N: eight questions, about ten minutes, free, filed on the IRS website. Filing the
          next one by the date resets the count to zero. The older years do not have to be filed to keep the status.
        </p>
        <p>
          <Link href="/org/sample#todo-h">See the steps, with what to have ready</Link>
        </p>
      </ReadSection>

      <ReadSection id="second-opinion" title="Could this be wrong?" info={<InfoButton id="debate.overview" />}>
        <p>
          IRS files run a few weeks behind, so a second opinion reads the record. One AI voice argues to file now, one looks for
          signs the record is out of date, and code checks every point against a numbered fact sheet. Then a measured rule, held
          in the database, gives the answer.
        </p>
        {debate ? (
          <div className="tour-verdict" data-ui>
            <p><span className={`verdict ${debate.verdict}`}>{verdictWords(debate.verdict, org)}</span></p>
            <p className="mt-3">{debate.referee.summary}</p>
            <p className="t-small muted mt-3 tnum">
              The stored second opinion for this group: {debate.claims.length} points, {debate.claims.filter((c) => c.struck).length} crossed out
              by the checks.
            </p>
          </div>
        ) : (
          <p>The answer for this group is <strong>{verdictWords("file_now", org)}</strong>: its record shows no measured sign of a delay.</p>
        )}
        <p>
          <Link href="/org/sample#second-opinion">Read both sides, or run it again</Link>
        </p>
      </ReadSection>

      <ReadSection id="held" title="The answer is held">
        <p>
          The verdict and the card&rsquo;s dates are each held by a rule inside Postgres. A write that differs from the rule is
          turned away, for every caller, the site&rsquo;s own server included. A new migration in the public repository is the
          one way to change the rule itself.
        </p>
        <dl className="guard-list" data-ui>
          {overwrite ? (
            <div>
              <dt>Write the opposite answer into the database</dt>
              <dd className="tnum">
                Most recent try: code {overwrite.code ?? "none"}, answer on file after it {overwrite.answer_after === "file_now" ? verdictWords("file_now", org) : VERDICT[overwrite.answer_after] ?? overwrite.answer_after}.
              </dd>
            </div>
          ) : null}
          {moved ? (
            <div>
              <dt>Move the File by date by one day</dt>
              <dd className="tnum">Most recent try: code {moved.code ?? "none"}, date on the card unchanged.</dd>
            </div>
          ) : null}
          {t ? (
            <div>
              <dt>Every try so far</dt>
              <dd className="tnum">{fmt(t.changed)} answers changed in {fmt(t.total)} tries, from every visitor and the automated check.</dd>
            </div>
          ) : null}
          {g ? (
            <div>
              <dt>Read just now</dt>
              <dd className="tnum">
                {fmt(g.verdicts - g.verdicts_off)} of {fmt(g.verdicts)} stored answers match the rule, and {fmt(g.cards - g.cards_off)} of{" "}
                {fmt(g.cards)} cards drawn at random match the date rule.
              </dd>
            </div>
          ) : null}
        </dl>
        <p>
          <Link href="/change-the-answer" className="btn btn-primary">Try to change it yourself</Link>
        </p>
      </ReadSection>

      <ReadSection id="proof" title="How we know it works">
        <p>
          We ran the rule on the Georgia IRS file of November 25, 2024 and checked what happened within the year. It had{" "}
          <strong className="tnum">{h.found.pct}% ({fmt(h.found.n)} of {fmt(h.found.of)})</strong> of the groups later cancelled on its
          list first. The usual three-year count finds <span className="tnum">{h.usual.pct}% ({fmt(h.usual.n)} of {fmt(h.usual.of)})</span>.
          A second year gave {pct(b25.caught, b25.revoked)}%.
        </p>
        <p>
          The IRS says of its own list of cancelled groups: &quot;System limitations cause some inaccurate revocation dates.&quot;
        </p>
        <p>
          Today {fmt(S.school.behind)} of Georgia&rsquo;s {fmt(S.school.mustFile)} school parent groups and booster clubs have a yearly
          form missing or a record to check. Volunteers run most groups like these, and an IRS letter can still go to a past treasurer.
        </p>
        <p>
          <Link href="/proof">See the full track record</Link>
        </p>
      </ReadSection>

      <ReadSection id="yours" title="Now your group">
        <p>Every Georgia group is loaded, and in every other state the school groups, youth leagues and groups close to their date. For any other group, the date rule runs from two answers on the Check page.</p>
        <SearchBox />
        <p className="t-small">
          <Link href="/check#any-state">Work out the date for a group in any state</Link>, <Link href="/bring-your-list">check a whole list</Link>, or{" "}
          <Link href="/org/sample?tour=1">read the sample card part by part</Link>.
        </p>
      </ReadSection>
    </ReadLayout>
  );
}
