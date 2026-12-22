import type { Metadata } from "next";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { AnyStateDates } from "@/components/search/AnyStateDates";
import { SearchBox } from "@/components/search/SearchBox";
import { BuiltWith } from "@/components/shell/BuiltWith";

export const metadata: Metadata = { title: "Check a group" };
// Rendered again each hour, so the day the date calculator starts from stays current.
export const revalidate = 3600;

export default function CheckPage() {
  return (
    <>
      <section className="wrap py-16 lg:py-24">
        <h1 className="t-head max-w-[14ch]">Check a group</h1>
        <p className="t-lead mt-6 measure">
          Type the name on the group&apos;s bank account, its school, or its EIN. Every Georgia group is loaded from the IRS
          files, and in every other state the school groups, booster clubs, youth leagues and every group close to its date.
        </p>
        <div className="mt-10"><SearchBox autoFocus /></div>
        <ul className="mt-10 grid gap-2 t-small">
          <li><Link href="/org/sample">See a full result for the made-up sample group</Link></li>
          <li>
            <Link href="/bring-your-list">Check a whole list at once</Link>
            <InfoButton id="byod.overview" />
          </li>
        </ul>
      </section>
      <section className="wrap pb-16 lg:pb-24" id="any-state" aria-labelledby="any-h">
        <h2 id="any-h" className="list-h">
          A group in any state
          <InfoButton id="check.any-state" />
        </h2>
        <p className="measure mb-6">
          The three-year rule is federal. Choose two things a treasurer knows, and the same date rule gives the day to file by.
        </p>
        <AnyStateDates serverToday={new Date().toISOString().slice(0, 10)} />
      </section>
      <BuiltWith extra="Postgres full-text and trigram search on Amplify" />
    </>
  );
}
