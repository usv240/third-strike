import type { Metadata } from "next";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { ListChecker } from "@/components/list/ListChecker";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { PRESET_META } from "@/lib/presets";

export const metadata: Metadata = {
  title: "Check a whole list",
  description: "Check a district's PTAs, a league's teams or a council's clubs at once. Your file is read on your device; only names, cities, states and EINs are looked up.",
};

export default function BringYourListPage() {
  return (
    <>
      <header className="wrap read-head no-print">
        <h1 className="t-head read-title">Check a whole list</h1>
        <div className="t-lead measure mt-6">
          <p>
            Upload a spreadsheet or paste names or EINs. Your file is read on your device; only the names, cities and EINs are looked
            up.<InfoButton id="byod.overview" />
          </p>
        </div>
      </header>
      <div className="wrap list-wrap">
        {/* The list is read and checked by script in the browser. With scripts off the form would sit there doing nothing, so say what works instead. */}
        <noscript>
          <p className="noscript-note">
            Checking a list runs in your browser, so this page needs JavaScript switched on. With JavaScript off,{" "}
            <Link href="/#check-search">the group search on the home page</Link> checks one group at a time, and each preset list below
            still downloads as a CSV file.
          </p>
        </noscript>
        <ListChecker presets={PRESET_META} />
        <section aria-labelledby="gtk-h" className="list-step no-print">
          <h2 id="gtk-h" className="list-h">Good to know</h2>
          <ul className="list-notes">
            <li>Every Georgia group is loaded. In other states the school groups, booster clubs, youth leagues and every group close to its date are loaded, so a PTA or league list from any state works.</li>
            <li>A school district can start from its ZIP codes instead: <Link href="/for-districts">For districts and councils</Link> gathers every PTA and booster there.</li>
            <li>An EIN always gives an exact match. A name alone may need a quick pick between groups with similar names; a City and a State column settle most of those, since many states have a Lincoln Elementary PTA.</li>
            <li>The IRS files run a few weeks behind, so a group that filed recently may still show a missing year.</li>
            <li>Bigger lists, or a nightly check from your own system, fit the <Link href="/developers">API</Link>: up to 500 groups a call.</li>
            <li>Please contact groups gently, and keep lists of groups with missing years private.</li>
          </ul>
        </section>
      </div>
      <div className="no-print">
        <BuiltWith extra="the list matching, which runs Postgres full-text and trigram search for each name" />
      </div>
    </>
  );
}
