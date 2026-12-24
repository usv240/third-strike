import type { Metadata } from "next";
import Link from "next/link";
import { DistrictBuilder } from "@/components/district/DistrictBuilder";
import { InfoButton } from "@/components/info/InfoButton";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { STATS } from "@/content/stats";
import { SAMPLE_ZIPS } from "@/lib/district";

export const metadata: Metadata = {
  title: "For school districts",
  description: "Every PTA, PTO, booster club and school foundation in your district's ZIP codes, checked against the IRS file, with each group's date and a CSV to keep.",
};

export default function ForDistrictsPage() {
  return (
    <>
      <header className="wrap read-head no-print">
        <h1 className="t-head read-title">For school districts</h1>
        <div className="t-lead measure mt-6">
          <p>
            Type the ZIP codes your schools serve. Third Strike gathers every PTA, PTO, booster club and school foundation there from the
            IRS file and shows each one&apos;s date to file by, ready for a family engagement or finance office to share.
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
              <dd>Every group is matched by its EIN and shown most urgent first. Names that read clearly as school groups start ticked; you tick or untick the rest, and only ticked rows go into the letters and the CSV.</dd>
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
          <h2 id="why-d-h" className="list-h">Why districts</h2>
          <div className="measure grid gap-4">
            <p>
              School parent groups and boosters change treasurers every year or two, and the IRS letter goes to whoever was on file. A district
              office stays put, so it is well placed to pass the date on.
            </p>
            <p>
              Across the country, {STATS.schools.ptaShare}% of the parent groups with two years missing are at schools that serve free meals
              to every student, against {STATS.schools.ptaAll}% of parent groups overall. The groups closest to the line are often at the
              schools with the least to spare.
              <InfoButton id="proof.school" />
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
