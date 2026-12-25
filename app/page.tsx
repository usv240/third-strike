import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CarbonCard } from "@/components/carbon/CarbonCard";
import { InfoButton } from "@/components/info/InfoButton";
import { FactSheet } from "@/components/landing/FactSheet";
import { ProofBars } from "@/components/proof/ProofBars";
import { SearchBox } from "@/components/search/SearchBox";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { STATS, fmt, pct } from "@/content/stats";
import { REAPPLY_FEE } from "@/content/fees";
import { verdictWords } from "@/lib/explain";
import { factSheet, ruleVerdict } from "@/lib/facts";
import { SAMPLE_EIN } from "@/lib/format";
import { getOrg } from "@/lib/org";
import { twoMissingEverywhere } from "@/lib/release";
import { SAMPLE_ORG } from "@/content/sample";
import ROLES from "@/content/roles-check.json";

export const revalidate = 3600;

// The home page has a Spanish twin at /es; search engines read this as hreflang.
export const metadata: Metadata = { alternates: { languages: { en: "/", es: "/es" } } };

const RULE_FIELDS = [
  { cls: "f-white", head: "Every year, one short form.", body: <>Groups that take in $50,000 or less a year send the IRS an <span className="whitespace-nowrap">e-Postcard</span>. A few questions, free to file.</>, info: "rule.epostcard" as const },
  { cls: "f-canary", head: "Miss it once, and a letter goes out.", body: "It goes to the address on file, often a past treasurer's. Late filing carries no fine, so it is easy to put off." },
  { cls: "f-pink", head: "Miss it twice, and we can show you the date.", body: "Third Strike spots the second missing year and works out the day the third would count." },
  { cls: "f-carbon", head: "File by the date, and you keep your status.", body: "One short form, once you can sign in to the IRS site, resets the count. We show you how, sign-in included.", info: "todo.sign-in" as const },
];

export default async function Home() {
  const sample = (await getOrg(SAMPLE_EIN).catch(() => null)) ?? SAMPLE_ORG;
  // Read from the loaded data, so the sentence and /api/v1/stats always give one number.
  const twoMissing = (await twoMissingEverywhere().catch(() => 0)) || STATS.national.twoMissing;
  const facts = sample ? factSheet(sample) : [];
  const rv = ruleVerdict(facts);
  const [b24, b25] = STATS.backtest;
  const recallLo = Math.min(pct(b24.caught, b24.revoked), pct(b25.caught, b25.revoked));
  const recallHi = Math.max(pct(b24.caught, b24.revoked), pct(b25.caught, b25.revoked));
  const precision = pct(b24.revokedA + b24.revokedB + b25.revokedA + b25.revokedB, b24.flaggedA + b24.flaggedB + b25.flaggedA + b25.flaggedB);
  const exact = STATS.baselines[0].site;
  const neverLo = pct(STATS.neverFiled[0].never, STATS.neverFiled[0].n);
  const neverHi = pct(STATS.neverFiled[1].never, STATS.neverFiled[1].n);

  return (
    <>
      {/* 1. Hero */}
      <section className="wrap hero">
        <div className="hero-copy">
          <h1 className="t-display rise">Beat the date.</h1>
          <p className="t-lead mt-8 measure rise d1">
            A volunteer treasurer can miss one free IRS form three years in a row, and the club loses its tax-exempt status.
            Third Strike shows the last day to file, free and in ten seconds.
          </p>
          <div className="mt-10 rise d2 hero-search">
            <SearchBox label="Check your group" id="check-search" />
          </div>
          <p className="mt-2 t-small hero-links">
            <Link href="/tour">Take the two-minute tour</Link>
            <span className="muted"> or </span>
            <Link href="/bring-your-list">check a whole list</Link>
            <span className="muted">. </span>
            <Link href="/es" lang="es" hrefLang="es">También en español</Link>
          </p>
          <Link href="/proof#figures" className="hero-proof rise d3">
            <span className="hero-proof-num tnum">{fmt(b24.caught)}</span>
            <span className="hero-proof-text">
              of the {fmt(b24.revoked)} Georgia groups the IRS cancelled in the year after November 2024 were on Third Strike&apos;s list
              first, {fmt(exact.exact)} of them with the exact day. <span className="hero-proof-cta">See the test</span>
            </span>
          </Link>
        </div>
        <div className="hero-card">
          {sample ? <CarbonCard org={sample} headingLevel={2} /> : null}
          <p className="t-small muted mt-4">
            Maple Ridge Band Boosters, a made-up sample.
          </p>
        </div>
      </section>

      {/* 2. Two real groups, one date */}
      <section className="section" aria-labelledby="pair-h">
        <div className="wrap" data-reveal>
          <h2 id="pair-h" className="t-head">
            Two groups, one last day.
            <InfoButton id="proof.cases" />
          </h2>
          <p className="pair-date mt-6 tnum">May 15, 2025</p>
        </div>
        <div className="wrap pair mt-12" data-reveal>
          <div>
            <p className="t-lead measure">
              In November 2024 two real Georgia groups had the same record with the IRS: two yearly forms missing. Run on that
              file, Third Strike gives both this day, more than five months ahead.
            </p>
            <p className="mt-6"><Link href="/proof#cases">See both records</Link></p>
          </div>
          <div className="pair-cards">
            <div className="card">
              <h3 className="name">A football booster club in Smyrna</h3>
              <p className="status-line">Its next yearly form went in.</p>
              <p className="stamp filed">Filed</p>
              <p className="pair-end">It kept its status.</p>
            </div>
            <div className="card s-two">
              <h3 className="name">A small group in Suwanee</h3>
              <p className="status-line">The IRS cancelled it on that exact day.</p>
              <p className="stamp">Cancelled</p>
              <p className="pair-end">Its status ended.</p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. The rule */}
      <section className="section band-2" aria-labelledby="rule-h">
        <div className="wrap">
          <h2 id="rule-h" className="t-head">
            Three misses. One date.
            <InfoButton id="rule.overview" />
          </h2>
          <ol className="rule-strip mt-12" data-reveal>
            {RULE_FIELDS.map((f) => (
              <li key={f.head} className={`rule-field ${f.cls}`}>
                <h3 className="text-2xl font-black leading-tight tracking-tight">{f.head}</h3>
                <p className="mt-4">{f.body}{f.info ? <InfoButton id={f.info} /> : null}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 4. Why it matters */}
      <section className="section" aria-labelledby="why-h">
        <div className="wrap">
          <div data-reveal>
            <p className="t-display stat-num tnum" aria-hidden="true">{fmt(STATS.revokedLastCompleteYear)}</p>
            <h2 id="why-h" className="t-head why-h">
              <span className="sr-only">{fmt(STATS.revokedLastCompleteYear)} </span>groups lost their status in {STATS.lastCompleteYear}.
              <InfoButton id="stat.revoked-complete-year" />
            </h2>
          </div>
          <div className="why-cols mt-16" data-reveal>
            <p className="t-lead">
              That is how many US nonprofits the IRS cancelled in {STATS.lastCompleteYear} for three yearly forms missing
              in a row. They include school parent groups, booster clubs, youth teams and garden clubs, most of them run by
              volunteers.
            </p>
            <div>
              <p>
                When it happens, gifts stop being tax-deductible and the group applies again from the start, with an IRS fee of{" "}
                <a href={REAPPLY_FEE.source}>${REAPPLY_FEE.ez} or more</a>. Had all {fmt(STATS.revokedLastCompleteYear)} applied again, the fees alone would
                come to at least ${(Math.floor((STATS.revokedLastCompleteYear * REAPPLY_FEE.ez) / 100000) / 10).toFixed(1)} million, for a yearly form that is free. The surprise in
                our Georgia data: about half of the cancelled groups had never filed a single form ({neverLo}% and {neverHi}%
                in our two tests, counted among must-file groups cancelled within a year). The biggest risk is a new group
                that has yet to learn the form exists.
                <InfoButton id="stat.never-filed-share" />
              </p>
              <p className="mt-6">
                Across the country today, {fmt(twoMissing)} groups that must file have two years missing. Of the parent groups among them,{" "}
                {STATS.schools.ptaShare}% are at schools that serve free meals to every student, against {STATS.schools.ptaAll}% of
                parent groups overall.
                <InfoButton id="proof.school" />
              </p>
              <p className="t-small muted mt-6">
                Sources: <Link href="/learn#sources">IRS revocation list</Link>; <Link href="/proof">our Georgia test</Link>;{" "}
                <Link href="/learn#sources">Indiana Nonprofits Project</Link>; <Link href="/learn#sources">NCES school data</Link>.
                An Indiana University study of the 2011 revocations found losses disproportionately high among small and
                recently recognised nonprofits, which matches our Georgia data.
              </p>
            </div>
          </div>
          <div className="photo-row mt-24" data-reveal>
            <figure className="photo-main">
              <Image
                src="/photos/pta-meeting.webp"
                alt="Parents, teachers and children seated in rows of wooden chairs at a grade school meeting."
                width={1024}
                height={781}
                sizes="(min-width: 1024px) 60vw, 100vw"
                loading="eager"
              />
              <figcaption>A parent-teacher association meeting at a grade school. Library of Congress.</figcaption>
            </figure>
            <div className="photo-side">
              <figure>
                <Image
                  src="/photos/georgia-tech-band-1917.jpg"
                  alt="A school band of about thirty players in cowboy hats and neckerchiefs, posed around a bass drum."
                  width={1147}
                  height={892}
                  sizes="(min-width: 1024px) 30vw, 100vw"
                  loading="eager"
                />
                <figcaption>The Georgia Tech band, 1917. Wikimedia Commons.</figcaption>
              </figure>
              <figure>
                <Image
                  src="/photos/student-council-1942.jpg"
                  alt="A student council president holds a gavel as students raise their hands in a school gym."
                  width={1024}
                  height={1024}
                  sizes="(min-width: 1024px) 30vw, 100vw"
                  loading="eager"
                />
                <figcaption>A student council meeting at Banneker Junior High School, 1942. Library of Congress.</figcaption>
              </figure>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Proof */}
      <section className="section band-canary" aria-labelledby="proof-h">
        <div className="wrap">
          <h2 id="proof-h" className="t-head" data-reveal><span>We tested it on two past years</span></h2>
        </div>
        <div className="wrap proof-grid mt-12" data-reveal>
          <div>
            <p className="t-lead measure">
              We ran Third Strike on the IRS files exactly as they stood in November 2024 and November 2025, then checked
              what really happened. It flagged {recallLo}% to {recallHi}% of the Georgia groups later cancelled.
              <InfoButton id="proof.recall" /> Counting both years and both rules, {precision}% of the groups it flagged were
              later cancelled; most of the rest filed in time.
            </p>
            <p className="mt-6 measure">
              Our pilot list was sealed with a public fingerprint before any note went out, so the results can be checked
              rather than taken on trust.
              <InfoButton id="proof.ledger" />
            </p>
            <p className="mt-6"><Link href="/proof">See the full track record</Link></p>
          </div>
          <ProofBars />
        </div>
      </section>

      {/* 6. A second opinion */}
      <section className="section" aria-labelledby="debate-h">
        <div className="wrap">
          <h2 id="debate-h" className="t-head">
            Could this be wrong?
            <InfoButton id="debate.overview" />
          </h2>
        </div>
        <div className="wrap debate-grid mt-12" data-reveal>
          <div>
            <p className="t-lead measure">
              IRS files run a few weeks behind, and names can mix up. Ask for a second opinion: one AI makes the case to
              file now, another looks for signs the record is out of date. Every point cites a numbered IRS fact, and code
              crosses out any point it cannot match. A referee answers File now or Check this first.
            </p>
            <p className="mt-6 measure">
              The answer itself comes from a measured rule that the database enforces. In a test on {ROLES.local.groups} groups, {ROLES.local.server.guard_on.wrong_stored} of{" "}
              {ROLES.local.server.guard_on.wrong_tried} wrong answers were stored with that guard on, and {ROLES.local.server.guard_off.wrong_stored} with it switched off.
            </p>
            <p className="mt-6"><Link href="/org/sample#second-opinion">Open the second opinion for the sample group</Link></p>
            <p className="mt-2"><Link href="/change-the-answer">Try to change the answer yourself</Link></p>
          </div>
          <div className="fact-panel" data-ui="">
            <h3 className="font-black text-xl">
              Fact sheet for Maple Ridge Band Boosters
              <InfoButton id="debate.facts" />
            </h3>
            <div className="mt-4"><FactSheet facts={facts} /></div>
            <p className="mt-6">
              <span className="font-medium">The rule check, with no AI, which gives the answer: </span>
              <span className={`verdict ${rv.verdict}`}>{verdictWords(rv.verdict, sample)}</span>
              <InfoButton id="debate.guard" />
            </p>
            <p className="t-small muted mt-2">{rv.reason}</p>
          </div>
        </div>
      </section>

      {/* 7. Close */}
      <section className="section band-carbon" aria-labelledby="close-h">
        <div className="wrap close-grid" data-reveal>
          <div className="reply-card" data-ui="">
            <h2 id="close-h" className="text-4xl font-black tracking-tight">Check your group.</h2>
            <p className="mt-2">It takes ten seconds, free and without sign-in.</p>
            <div className="mt-6"><SearchBox label="Group name, school, or EIN" /></div>
          </div>
          <div>
            <p className="t-lead measure">
              Know a treasurer? Send them this page. A short free form, filed by its date once they can sign in, keeps their group&apos;s
              status for another year.
            </p>
            <ul className="mt-8 grid gap-3">
              <li><Link href="/bring-your-list">Check a whole list</Link></li>
              <li><Link href="/for-districts">For school districts</Link></li>
              <li><Link href="/developers">Build with the API</Link></li>
              <li><Link href="/learn">Learn the rules</Link></li>
            </ul>
          </div>
        </div>
      </section>
      <BuiltWith />
    </>
  );
}
