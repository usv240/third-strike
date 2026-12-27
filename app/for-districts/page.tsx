import type { Metadata } from "next";
import Link from "next/link";
import { DistrictBuilder } from "@/components/district/DistrictBuilder";
import { InfoButton } from "@/components/info/InfoButton";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { STATS, pct, schoolBoth } from "@/content/stats";
import { SAMPLE_ZIPS } from "@/lib/district";

export const metadata: Metadata = {
  title: "For districts and councils",
  description: "For a school district office, a PTA council or a state body: every PTA, PTO, booster club and school foundation in your ZIP codes, checked against the IRS file, with each group's date and a CSV to keep.",
};

export default function ForDistrictsPage() {
  const P = STATS.pilot;
  const T = STATS.schoolBacktest;
  const S = schoolBoth();
  return (
    <>
      <header className="wrap read-head no-print">
        <h1 className="t-head read-title">For districts and councils</h1>
        <div className="t-lead measure mt-6">
          <p>
            For a school district office, a PTA council or a state body that looks after many groups. Type the ZIP codes your
            schools serve. Third Strike gathers every PTA, PTO, booster club and school foundation there from the IRS file and
            shows each one&apos;s date to file by, most urgent first, with a CSV to keep.
            <InfoButton id="district.overview" />
          </p>
        </div>
      </header>

      <div className="wrap list-wrap">
        <section aria-labelledby="gets-h" className="list-step">
          <h2 id="gets-h" className="list-h">What the office gets</h2>
          <dl className="district-gets">
            <div>
              <dt>The whole list, built for you</dt>
              <dd>Parent groups and boosters found by the IRS code for parent-teacher groups and by name, so the start is a full list rather than a blank sheet.</dd>
            </div>
            <div>
              <dt>Each group&apos;s date, checked</dt>
              <dd>Every group is matched by its EIN and shown most urgent first: by years missing, then by the nearest day. Names that read clearly as school groups start ticked; you tick or untick the rest, and only ticked rows go into the letters and the CSV.</dd>
            </div>
            <div>
              <dt>Something to send</dt>
              <dd>One CSV of the ticked groups with each status and file-by date, and a short letter for each ticked group with a missing year, written for the volunteer treasurer.</dd>
            </div>
          </dl>
        </section>

        {/* The ZIP code search runs by script in the browser. With scripts off the button would do nothing, so say what works instead. */}
        <noscript>
          <p className="noscript-note">
            Gathering a district&apos;s groups runs in your browser, so this page needs JavaScript switched on. With JavaScript off,{" "}
            <Link href="/#check-search">the group search on the home page</Link> checks one group at a time.
          </p>
        </noscript>
        <DistrictBuilder sampleZips={SAMPLE_ZIPS} />

        <section aria-labelledby="why-d-h" className="list-step no-print">
          <h2 id="why-d-h" className="list-h">Why a district or council</h2>
          <div className="measure grid gap-4">
            <p>
              School parent groups and boosters change treasurers every year or two, and the IRS letter goes to whoever was on file. A district
              office, a council or a state body stays put, so it is well placed to pass the date on.
            </p>
            <p>
              We ran the rules on two past years of Georgia files, for school groups alone. The IRS cancelled {S.cancelled} of them, and{" "}
              <strong>{S.found} were on our list first ({pct(S.found, S.cancelled)}%)</strong>. The usual three-year count finds {S.usual} (
              {pct(S.usual, S.cancelled)}%). By year: {T.map((t) => `${t.found} of ${t.cancelled} from the ${t.file} file`).join(", and ")}.{" "}
              <Link href="/proof/method#schools">How the test works</Link>
            </p>
            <p>
              Being on the list is a reason to call, and most of these groups can still be helped. Of the {S.listed} school groups
              listed, {S.listedCancelled} ({pct(S.listedCancelled, S.listed)}%) were later cancelled. Of the {S.filedBefore} listed that
              had filed before, {S.filedInTime} ({pct(S.filedInTime, S.filedBefore)}%) sent their form in time and kept their status.
            </p>
            <p>
              Some dates are close. On {P.sealed} we sealed a list of {P.jan.n + P.feb.n} Georgia groups with two years missing whose last
              day is January 15 or February 16, 2027. <Link href="/map">The state map</Link> has today&apos;s count for every state.
            </p>
            <p>
              Across the country, {STATS.schools.ptaShare}% of the parent groups with two years missing that we could match to a
              school by name are at schools that serve free meals to every student, against {STATS.schools.ptaAll}% of parent
              groups overall. Free meals for all is a stand-in for need, not a measured poverty rate.
              <InfoButton id="proof.school" />
            </p>
          </div>
        </section>

        <section aria-labelledby="parent-h" className="list-step no-print">
          <h2 id="parent-h" className="list-h">If your body holds a group exemption</h2>
          <div className="measure grid gap-4">
            <p>
              The IRS set new terms for group exemptions in Revenue Procedure 2026-8, which &quot;modifies and supersedes Rev. Proc.
              80-27&quot;. Its transition period &quot;ends on January 22, 2027&quot;.
            </p>
            <p>
              Under it, a central organization &quot;Annually obtains, reviews, and retains information on the subordinate
              organization&apos;s finances, activities, and compliance with annual filing requirements&quot;. A unit comes off
              the group ruling when &quot;The subordinate organization&apos;s exemption is automatically revoked&quot;.
            </p>
            <p>
              <strong>What this page does for that, and what it does not.</strong> It helps with the filing check only: which of
              your units the IRS files show with a year missing, and each one&apos;s last day. It does not meet the rule for you.
              The same document says: &quot;A copy of the subordinate organization&apos;s Form 990-N is not sufficient to satisfy
              the requirement to obtain the information&quot;.
            </p>
            <p>
              Have your units&apos; EINs already? Paste the roster into <Link href="/bring-your-list">Check a whole list</Link>.
            </p>
            <p className="t-small muted">
              Source: <a href="https://www.irs.gov/pub/irs-drop/rp-26-08.pdf">IRS Revenue Procedure 2026-8 (PDF)</a>. This is not legal advice.
            </p>
          </div>
        </section>

        <section aria-labelledby="gtk-d-h" className="list-step no-print">
          <h2 id="gtk-d-h" className="list-h">Good to know</h2>
          <ul className="list-notes">
            <li>School groups are loaded for every state. A ZIP code list is the quickest start; a district&apos;s own roster works on <Link href="/bring-your-list">Check a whole list</Link>.</li>
            <li>The name test reads names, so a booster club for a church team can appear. Those start unticked, so nothing goes out for them unless you tick it.</li>
            <li>The IRS files run a few weeks behind, so a group that filed recently may still show a missing year.</li>
            <li>A nightly check from the district&apos;s own system fits the <Link href="/developers">API</Link>: up to 500 groups a call.</li>
            <li>Please contact groups gently, and keep lists of groups with missing years inside the office.</li>
          </ul>
        </section>
      </div>
      <div className="no-print">
        <BuiltWith extra="the district search, which reads the IRS parent-teacher group code and names in Postgres for each ZIP code" />
      </div>
    </>
  );
}
