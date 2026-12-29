import type { Metadata } from "next";
import Link from "next/link";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import { REPLAY } from "@/content/replay";
import { standing } from "@/lib/date-rule";
import { backdatingEnds } from "@/lib/explain";
import { longDate } from "@/lib/format";
import { getOrg } from "@/lib/org";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "One group, replayed",
  description: "A real Georgia booster club, run through Third Strike on the IRS file of November 2025, and what the IRS did next.",
};

const TOC = [
  { id: "file", label: "What the IRS file said" },
  { id: "card", label: "What Third Strike gives" },
  { id: "happened", label: "What the IRS did" },
  { id: "now", label: "What the club can do now" },
  { id: "chosen", label: "How this group was chosen" },
];

const days = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const ein = (n: number) => `${String(n).slice(0, 2)}-${String(n).slice(2)}`;

export default async function ReplayPage() {
  const s = standing({ periodEndMonth: REPLAY.periodEndMonth, lastFiledYearEnd: REPLAY.lastFiledYearEnd }, REPLAY.file.asOf);
  // The outcome comes from the live record when the database answers, and from the stored copy when it does not.
  const live = await getOrg(REPLAY.ein).catch(() => null);
  const revokedOn = live?.revoked_on ?? REPLAY.outcome.revokedOn;
  const postedOn = live?.posted_on ?? REPLAY.outcome.postedOn;
  const until = (live && backdatingEnds(live)) || REPLAY.outcome.backdatingUntil;
  const ahead = days(REPLAY.file.asOf, s.fileBy!);
  const late = days(revokedOn, postedOn);

  return (
    <ReadLayout
      title="One group, replayed"
      lead={
        <p>
          {REPLAY.kind} last sent its yearly IRS form for the year ending July {REPLAY.lastFiledYearEnd}. Run on the IRS file of{" "}
          {longDate(REPLAY.file.asOf)}, Third Strike gives it {longDate(s.fileBy)} as the last day to file, {ahead} days ahead. The IRS
          cancelled its exemption on that day, and posted the cancellation {late} days later.
        </p>
      }
      toc={TOC}
    >
      <ReadSection id="file" title="What the IRS file said">
        <p className="measure">
          On <a href={REPLAY.file.source}>the Georgia file as archived on {longDate(REPLAY.file.asOf)}</a>, the club&apos;s latest yearly
          form was for the tax year ending July {REPLAY.lastFiledYearEnd}. Its tax year ends in July, so each form is due on December 15.
          The forms due on {longDate(s.dues[0])} and {longDate(s.dues[1])} were not on file.
        </p>
      </ReadSection>

      <ReadSection id="card" title="What Third Strike gives">
        <div className="pair-cards">
          <div className="card s-two">
            <h3 className="name">{REPLAY.kind}</h3>
            <p className="status-line">{s.missing} years missing. File by {longDate(s.fileBy)}.</p>
            <p className="stamp">File now</p>
            <p className="pair-end">From the IRS file of {longDate(REPLAY.file.asOf)}, with the rule the site runs today.</p>
          </div>
        </div>
        <p className="measure mt-6">
          A third missed form in a row ends the exemption on the day that form is due. That day was {longDate(s.cancelOn)}, and on{" "}
          {longDate(REPLAY.file.asOf)} it was still {ahead} days away.
        </p>
      </ReadSection>

      <ReadSection id="happened" title="What the IRS did">
        <ol className="measure grid gap-3">
          <li><strong>{longDate(revokedOn)}.</strong> The IRS list of cancelled groups dates the club&apos;s cancellation to this day, the day Third Strike gave.</li>
          <li><strong>{longDate(postedOn)}.</strong> The IRS posted the cancellation, {late} days after the day it took effect.</li>
        </ol>
        <p className="measure mt-6">
          A treasurer waiting for the IRS list would have learned of it almost a year late. The IRS file of {longDate(REPLAY.file.asOf)}{" "}
          already held everything needed to give the day.
        </p>
      </ReadSection>

      <ReadSection id="now" title="What the club can do now">
        <p className="measure">
          An application sent by {longDate(until)} can restore the status back to the cancellation date. The club&apos;s page shows the
          steps: <Link href={`/org/${REPLAY.ein}`}>EIN {ein(REPLAY.ein)} on Third Strike</Link>, and{" "}
          <a href={`https://apps.irs.gov/app/eos/details/?ein=${REPLAY.ein}`}>its record on the IRS site</a>.
        </p>
      </ReadSection>

      <ReadSection id="chosen" title="How this group was chosen">
        <p className="measure">
          It is one row of the November 2025 sample on <Link href="/proof">Proof</Link>, where it reads &quot;Cancelled on the predicted
          day&quot;, and the only booster club among the eleven groups there with that outcome. One group shows how the
          rule works; the rates across every Georgia group are on <Link href="/proof">Proof</Link>. The club&apos;s name is left out here,
          as on <Link href="/proof/method#cases">Method and limits</Link>; the IRS records behind the EIN are public.
        </p>
      </ReadSection>
    </ReadLayout>
  );
}
