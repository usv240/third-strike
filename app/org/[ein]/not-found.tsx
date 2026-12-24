import Link from "next/link";
import { SearchBox } from "@/components/search/SearchBox";
import { MissingEin } from "@/components/shell/MissingEin";
import { releaseInfo } from "@/lib/org";
import { PART_RULE, coverage } from "@/lib/coverage";
import { longDate } from "@/lib/format";

export default async function OrgNotFound() {
  const [rel, cov] = await Promise.all([releaseInfo().catch(() => null), coverage().catch(() => null)]);
  return (
    <section className="wrap py-16 lg:py-24">
      <h1 className="t-head max-w-[18ch]">Not among the groups loaded</h1>
      <p className="t-lead mt-6 measure">
        We looked for <MissingEin /> in the IRS files{rel ? ` dated ${longDate(rel.as_of)}` : ""}. Every Georgia group is
        loaded{cov?.part.length ? <>, and in {cov.part.length} more states and territories the {PART_RULE}</> : null}. Every
        group the IRS cancelled and posted in the last three years is loaded too, from any state. A group outside those lists
        has at most one year missing, needs no yearly form, or was cancelled more than three years ago. Any group
        can <Link href="/check#any-state">work out its date from two answers</Link>, and look itself up on
        the <a href="https://apps.irs.gov/app/eos/" rel="noopener">IRS Tax Exempt Organization Search</a>, where a cancellation
        of any year is listed under &ldquo;Auto-Revocation List&rdquo;.
      </p>
      <p className="mt-4 measure">Search by the group&apos;s name, its school, its city or its EIN:</p>
      <div className="mt-6"><SearchBox /></div>
      <p className="t-small mt-8">
        <Link href="/org/sample">See a full result for the made-up sample group</Link>
      </p>
    </section>
  );
}
