import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { CarbonCard } from "@/components/carbon/CarbonCard";
import { InfoButton } from "@/components/info/InfoButton";
import { ProofBars } from "@/components/proof/ProofBars";
import { SearchBox } from "@/components/search/SearchBox";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { GUARD_CODE, guardSays } from "@/content/guard-words";
import { STATS, fmt, headline, pct } from "@/content/stats";
import { REAPPLY_FEE } from "@/content/fees";
import { SAMPLE_EIN, longDate } from "@/lib/format";
import { VISIBLE, getOrg } from "@/lib/org";
import { twoMissingEverywhere } from "@/lib/release";
import { tally } from "@/lib/tamper";
import { SAMPLE_ORG } from "@/content/sample";
import { videoLink } from "@/content/video";

export const revalidate = 3600;

// The home page has a Spanish twin at /es; search engines read this as hreflang.
export const metadata: Metadata = { alternates: { languages: { en: "/", es: "/es" } } };

// Three made-up groups a visitor can open without typing, one for each answer the site gives. No real group is named
// on this page: a real group's record shows only where a visitor searches for it.
const SAMPLES = [
  { href: "/org/sample-good", label: "On track" },
  { href: "/org/sample", label: "Two years behind" },
  { href: "/org/sample-cancelled", label: "Already cancelled" },
];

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
  // Every try on /change-the-answer, from visitors and the automated check. Read once an hour with the page.
  const tries = await tally().catch(() => null);
  const [b24, b25] = STATS.backtest;
  const recallLo = Math.min(pct(b24.caught, b24.revoked), pct(b25.caught, b25.revoked));
  const recallHi = Math.max(pct(b24.caught, b24.revoked), pct(b25.caught, b25.revoked));
  // One set of headline figures for every page, each with its own count (content/stats.ts).
  const h = headline();
  const video = videoLink();
  // What the two-minute check promises, read from the same data the linked pages show. Every step uses the made-up
  // sample group, already filled in, and the last one is the step a visitor can try to break.
  const sampleName = sample.display_name.replace(/ Inc$/, "");
  const CHECKS: { href: string; label: string; see: string; says?: string }[] = [
    {
      href: `/check/results?q=${encodeURIComponent(sampleName)}`, label: "Search for the sample group",
      see: `${sample.display_name} in ${sample.city}, ${sample.state} at the top of the list, tagged "${VISIBLE[sample.status]}". It is made up. Any names under it are real groups whose names come close.`,
    },
    {
      href: "/org/sample", label: "Open its card",
      see: `A card that reads "File by ${longDate(sample.file_by)}", the steps to file, and a calendar file with that day in it.`,
    },
    {
      href: "/proof", label: "Open the test behind the date",
      see: `${h.found.pct}% (${fmt(h.found.n)} of ${fmt(h.found.of)}) of one year's Georgia cancellations were on the list first, against ${h.usual.pct}% for the usual three-year count.`,
    },
    {
      href: "/change-the-answer?try=invent#try-invent", label: "Try to store a made-up answer",
      see: `The try that writes "all clear" for the sample group, open with its last result: a "Held" stamp, "Held by: The database rule", and the database's reply, code ${GUARD_CODE}. Press the button to run it live and the database answers in its own words.`,
      says: guardSays("file_now", SAMPLE_EIN, "all_clear"),
    },
  ];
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
            Third Strike shows the last day to file, free and with no account. One free form by that day, or a new
            application and an IRS fee of ${REAPPLY_FEE.ez} or ${REAPPLY_FEE.full} after it.
          </p>
          <div className="mt-10 rise d2 hero-search">
            <SearchBox label="Check your group" id="check-search" />
          </div>
          <div className="hero-try rise d2">
            <p className="hero-try-label">Nothing to type? Open a made-up sample group:</p>
            <ul>
              {SAMPLES.map((x) => (
                <li key={x.href}><Link href={x.href}>{x.label}</Link></li>
              ))}
            </ul>
          </div>
          <p className="mt-4 t-small hero-links">
            <Link href="/tour">Take the two-minute tour</Link>
            <span className="muted"> or </span>
            <Link href="/bring-your-list">check a whole list</Link>
            <span className="muted">. </span>
            <Link href="/es" lang="es" hrefLang="es">También en español</Link>
            {video ? <>{" "}<a href={video.href}>{video.label}</a></> : null}
          </p>
          <Link href="/proof" className="hero-proof rise d3">
            <span className="hero-proof-num tnum">{h.found.pct}%</span>
            <span className="hero-proof-text">
              of the {fmt(h.found.of)} Georgia groups the IRS cancelled in the year after November 2024 were on Third Strike&apos;s list
              first. The usual three-year count finds {h.usual.pct}%. <span className="hero-proof-cta">See the test</span>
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

      {/* 1b. What a visitor in a hurry can check, and what each link should show. */}
      <section className="band-2 check-band" aria-labelledby="check-h">
        <div className="wrap check-grid">
          <div>
            <h2 id="check-h" className="text-3xl font-black tracking-tight">Check it in two minutes</h2>
            <p className="mt-4 measure">
              Four steps with the sample group already filled in, and what each one should show. None needs an account
              or anything typed. The last one is yours to break.
            </p>
            <p className="mt-4 measure t-small muted">
              Third Strike was made for the AWS Amplify Your Ideas competition, so that a treasurer who never got the IRS
              letter can still learn the date. <Link href="/about">Why we built it</Link>
            </p>
          </div>
          <ol className="check-list">
            {CHECKS.map((c) => (
              <li key={c.href}>
                <Link href={c.href}>{c.label}</Link>
                <span className="check-see">
                  <span className="check-see-label">You should see: </span>{c.see}
                  {c.says ? <code className="check-says">{c.says}</code> : null}
                </span>
              </li>
            ))}
          </ol>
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
            <p className="mt-6 measure">
              The day is the form&apos;s legal due date, and the IRS records that due date as the day a status ends. The IRS says
              of its own list: &quot;System limitations cause some inaccurate revocation dates.&quot;
            </p>
            <p className="mt-6"><Link href="/proof/method#cases">See both records</Link> or <Link href="/proof/replay">follow one booster club from the IRS file to its cancellation</Link></p>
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
              <p className="status-line">The IRS list dates its cancellation that day.</p>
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
                <a href={REAPPLY_FEE.source}>${REAPPLY_FEE.ez} or more</a>. The surprise in
                our Georgia data: about half of the cancelled groups had never filed a single form ({neverLo}% and {neverHi}%
                in our two tests, counted among must-file groups cancelled within a year). The biggest risk is a new group
                that has yet to learn the form exists.
                <InfoButton id="stat.never-filed-share" />
              </p>
              <p className="mt-6">
                In the IRS files loaded here, {fmt(twoMissing)} groups across the country that must file have two years missing.
                That counts groups that have never filed as well as groups that filed before. Of the parent groups among them
                that we could match to a school by name, {STATS.schools.ptaShare}% are at schools that serve free meals to every
                student, against {STATS.schools.ptaAll}% of parent groups overall. Free meals for all is a stand-in for need,
                not a measured poverty rate.
                <InfoButton id="proof.school" />
              </p>
              <p className="mt-6"><Link href="/map">See your state on the map</Link></p>
              <p className="t-small muted mt-6">
                Sources: <Link href="/learn#sources">IRS revocation list</Link>; <Link href="/proof">our Georgia test</Link>;{" "}
                <Link href="/learn#sources">Indiana Nonprofits Project</Link>; <Link href="/learn#sources">NCES school data</Link>.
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
              <InfoButton id="proof.recall" /> On both tests together, {h.rightBoth.pct}% of the groups it flagged were later
              cancelled ({fmt(h.rightBoth.n)} of {fmt(h.rightBoth.of)}), and more than half of the rest filed in time.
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

      {/* 5b. The live bench, brought to the home page: the one thing a visitor can try to break. */}
      <section className="section band-2" aria-labelledby="break-h">
        <div className="wrap debate-grid" data-reveal>
          <div>
            <h2 id="break-h" className="t-head">Try to change the date.</h2>
            <p className="t-lead measure mt-6">
              The date is held by a rule inside the database, not by the page or the AI. Press a button and the live database
              refuses a wrong answer in its own words.
            </p>
          </div>
          <div>
            {tries && tries.total > 0 ? (
              <p className="measure">
                <span className="t-display stat-num tnum">{fmt(tries.changed)}</span>
                <span className="block mt-2">
                  of {fmt(tries.total)} tries have changed an answer so far, from every visitor and the automated check.
                </span>
              </p>
            ) : null}
            <p className="mt-6"><Link href="/change-the-answer#bench" className="btn btn-primary">Try to break it</Link></p>
          </div>
        </div>
      </section>

      {/* 6. The limits, said plainly. The second opinion and the "try to change the answer" page stay live, off this page. */}
      <section className="section" aria-labelledby="limits-h">
        <div className="wrap">
          <h2 id="limits-h" className="t-head" data-reveal>Could this be wrong?</h2>
        </div>
        <div className="wrap debate-grid mt-12" data-reveal>
          <p className="t-lead measure">
            Yes, in two ways. IRS files run a few weeks behind, so a form filed last month may not show yet. And the IRS
            says of its own list of cancelled groups: &quot;System limitations cause some inaccurate revocation dates.&quot;
          </p>
          <div>
            <p className="measure">
              So every group page shows the date of the IRS file it was read from, links to the group&apos;s own IRS record, and
              takes a correction. The date comes from a rule in code. AI explains it and never sets it: the database works
              the rule out again on every write and refuses a row that differs.
            </p>
            <p className="mt-6"><Link href="/proof/method">Method and limits</Link></p>
          </div>
        </div>
      </section>

      {/* 7. Close */}
      <section className="section band-carbon" aria-labelledby="close-h">
        <div className="wrap close-grid" data-reveal>
          <div className="reply-card" data-ui="">
            <h2 id="close-h" className="text-4xl font-black tracking-tight">Check your group.</h2>
            <p className="mt-2">Free, with no account and no sign-in.</p>
            <div className="mt-6"><SearchBox label="Group name, school, or EIN" /></div>
          </div>
          <div>
            <p className="t-lead measure">
              Know a treasurer? Send them this page. A short free form, filed by its date once they can sign in, keeps their group&apos;s
              status for another year.
            </p>
            <ul className="mt-8 grid gap-3">
              <li><Link href="/bring-your-list">Check a whole list</Link></li>
              <li><Link href="/for-districts">For districts and councils</Link></li>
              <li><Link href="/learn">Learn the rules</Link></li>
              <li><Link href="/stack">How it is built</Link></li>
            </ul>
          </div>
        </div>
      </section>
      <BuiltWith />
    </>
  );
}
