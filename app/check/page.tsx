import type { Metadata } from "next";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { SearchBox } from "@/components/search/SearchBox";
import { BuiltWith } from "@/components/shell/BuiltWith";

export const metadata: Metadata = { title: "Check a group" };

export default function CheckPage() {
  return (
    <>
      <section className="wrap py-16 lg:py-24">
        <h1 className="t-head max-w-[14ch]">Check a group</h1>
        <p className="t-lead mt-6 measure">
          Type the name on the group&apos;s bank account, its school, or its EIN. Georgia groups are loaded today, with
          every state on the way.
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
      <BuiltWith extra="Postgres full-text and trigram search on Amplify" />
    </>
  );
}
