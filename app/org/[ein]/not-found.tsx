import Link from "next/link";
import { SearchBox } from "@/components/search/SearchBox";
import { MissingEin } from "@/components/shell/MissingEin";
import { releaseInfo } from "@/lib/org";
import { longDate } from "@/lib/format";

export default async function OrgNotFound() {
  const rel = await releaseInfo().catch(() => null);
  return (
    <section className="wrap py-16 lg:py-24">
      <h1 className="t-head max-w-[18ch]">Not in the Georgia files yet</h1>
      <p className="t-lead mt-6 measure">
        We looked for <MissingEin /> in the IRS files for Georgia{rel ? ` dated ${longDate(rel.as_of)}` : ""}. Georgia is
        loaded today and more states follow. A group from another state can{" "}
        <Link href="/check#any-state">work out its date from two answers</Link>, and look itself up on the{" "}
        <a href="https://apps.irs.gov/app/eos/" rel="noopener">IRS Tax Exempt Organization Search</a>.
      </p>
      <p className="mt-4 measure">A Georgia group can search by its name, its school or its EIN:</p>
      <div className="mt-6"><SearchBox /></div>
      <p className="t-small mt-8">
        <Link href="/org/sample">See a full result for the made-up sample group</Link>
      </p>
    </section>
  );
}
