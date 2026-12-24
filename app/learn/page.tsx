import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { ThreeYearDiagram } from "@/components/learn/ThreeYearDiagram";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import { COMPARE, GLOSSARY, SOURCES } from "@/content/reference";

export const metadata: Metadata = {
  title: "Learn the rules",
  description: "The IRS yearly form for small nonprofits in plain words: who files, when it is due, how to sign in, the three-year rule, and what to do if status was cancelled.",
};

const TOC = [
  { id: "status", label: "Tax-exempt status" },
  { id: "form", label: "The yearly form" },
  { id: "sign-in", label: "Signing in to the IRS" },
  { id: "three-years", label: "The three-year rule" },
  { id: "why", label: "Why groups miss it" },
  { id: "cancelled", label: "If it already happened" },
  { id: "dates", label: "How we work out the date" },
  { id: "glossary", label: "Glossary" },
  { id: "sources", label: "Sources" },
  { id: "compare", label: "Compare" },
];

const IRS_990N = "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard";

export default function LearnPage() {
  return (
    <ReadLayout
      title="The rules in plain words"
      lead={<p>Everything a volunteer treasurer needs to keep a small nonprofit&apos;s tax-exempt status, with a link to the IRS source for each rule.</p>}
      toc={TOC}
      extra="static pages from Next.js on Amplify Hosting"
    >
      <ReadSection id="status" title="What tax-exempt status is">
        <div className="learn-why">
        <p>
          When the IRS recognises a group as tax-exempt, the group pays no federal income tax on what it raises, and for most
          charities, donors can deduct their gifts. Many PTAs, booster clubs and youth leagues have this status. Keeping it takes
          one short form a year.
        </p>
          <figure className="learn-photo" data-reveal>
            <Image src="/photos/georgia-tech-band-1917.jpg" alt="A school band of about thirty players in cowboy hats and neckerchiefs, posed around a bass drum." width={1147} height={892} sizes="(min-width: 1024px) 30vw, 100vw" />
            <figcaption>The Georgia Tech band, 1917. Wikimedia Commons.</figcaption>
          </figure>
        </div>
      </ReadSection>

      <ReadSection id="form" title="The one yearly form" info={<InfoButton id="card.status" />}>
        <p>
          Groups that normally take in $50,000 or less a year file the <strong>e-Postcard</strong> (Form 990-N). It is free,
          online, and asks eight things:
        </p>
        <div className="learn-why">
        <ol>
          <li>The group&apos;s EIN.</li>
          <li>The tax year it covers.</li>
          <li>The group&apos;s legal name and mailing address.</li>
          <li>Any other names the group uses.</li>
          <li>The name and address of a principal officer.</li>
          <li>The group&apos;s website, if it has one.</li>
          <li>A yes that gross receipts are normally $50,000 or less.</li>
          <li>Whether the group has stopped operating, if that applies.</li>
        </ol>
          <figure className="learn-photo" data-reveal>
            <Image src="/photos/pta-meeting.webp" alt="Parents, teachers and children seated in rows of wooden chairs at a grade school meeting." width={1024} height={781} sizes="(min-width: 1024px) 30vw, 100vw" />
            <figcaption>A parent-teacher association meeting at a grade school. Library of Congress.</figcaption>
          </figure>
        </div>
        <p>
          It is due on the 15th day of the 5th month after the tax year ends: <strong>May 15</strong> for a group whose year runs
          January to December. When that day is a weekend or federal holiday, the next business day counts. Late filing carries
          no fine, which is part of why it slips. Bigger groups file Form 990-EZ or Form 990 instead, and can ask for six more
          months with Form 8868. <a href={IRS_990N}>IRS: the e-Postcard requirement</a>
        </p>
      </ReadSection>

      <ReadSection id="sign-in" title="Getting into the IRS site" info={<InfoButton id="todo.sign-in" />}>
        <p>The form itself takes a few minutes. Setting up the sign-in takes longest, so start there. Have these ready:</p>
        <ul>
          <li>The group&apos;s EIN and the dates of its tax year.</li>
          <li>The principal officer&apos;s name and address.</li>
          <li>A phone that can receive text codes, and a photo ID for the identity check.</li>
          <li>A computer. The IRS asks e-Postcard filers to use one rather than a phone or tablet.</li>
        </ul>
        <p>
          The IRS signs people in through <strong>Login.gov</strong> or <strong>ID.me</strong>. The identity check often takes a
          few minutes; if it needs a video call, allow longer. Any current officer can file; the account belongs to the person,
          so a new treasurer makes their own rather than using a past treasurer&apos;s. For help, the IRS exempt organizations
          line is 877-829-5500 (Monday to Friday, 8 a.m. to 5 p.m. local time).
        </p>
      </ReadSection>

      <ReadSection id="three-years" title="The three-year rule" info={<InfoButton id="learn.diagram" />}>
        <p>
          If a group&apos;s yearly form is missing three years in a row, the IRS cancels its tax-exempt status automatically. It
          takes effect on the due date of the third missing form. No hearing comes first, and the reminder letter goes to the
          address on file. Move today across three years and watch the carbon copy change.
        </p>
        <ThreeYearDiagram />
        <p>
          Filing the most recent year at any point before the third due date resets the count. Older missing years do not need
          to be filed to keep the status.
        </p>
      </ReadSection>

      <ReadSection id="why" title="Why groups miss it">
        <div className="learn-why">
          <ul>
            <li>Volunteers change every year, and the form is easy to hand over by word of mouth only.</li>
            <li>The IRS letter goes to the address on file, often a past treasurer&apos;s.</li>
            <li>A free form with no late fee is easy to put off.</li>
            <li>The sign-in moved to Login.gov and ID.me, a new step for many.</li>
            <li>A new group may never have heard of the form.</li>
          </ul>
          <figure className="learn-photo" data-reveal>
            <Image src="/photos/pta-meeting-standing.webp" alt="Parents and children standing for a song at a school parent-teacher meeting." width={1024} height={791} sizes="(min-width: 1024px) 30vw, 100vw" />
            <figcaption>A parent-teacher association meeting. Library of Congress.</figcaption>
          </figure>
        </div>
        <p>
          An Indiana University study of the 2011 revocations found losses disproportionately high among small and recently
          recognised nonprofits, and that up to two in five of the revoked groups it followed were still active. In our Georgia
          data, about half of the groups cancelled within a year had never filed a single form.
        </p>
      </ReadSection>

      <ReadSection id="cancelled" title="If it already happened">
        <div className="learn-why">
        <div className="grid gap-4">
        <p>
          Once status is cancelled, the group owes federal income tax on what it raises from that date, gifts stop being
          tax-deductible, and the group appears on the IRS revocation list. It can apply again with Form 1023-EZ, Form 1023 or
          Form 1024. The IRS user fee is $275 for Form 1023-EZ and $600 for Form 1023 or 1024 (the{" "}
          <a href="https://www.irs.gov/charities-non-profits/form-1023-and-1023-ez-amount-of-user-fee">IRS fee page</a>, Revenue Procedure
          2026-5). The yearly e-Postcard is free.
        </p>
        <p>
          Revenue Procedure 2014-11 gives four ways back. Inside 15 months of the later of the revocation letter and the day
          the IRS posted the cancellation, a group that could have filed the e-Postcard or Form 990-EZ in each missed year, on
          its first cancellation, gets its status back to the cancellation date with no written reason (section 4), and other
          groups give a reason for at least one missed year (section 5). After 15 months, backdating takes a reason for all
          three years (section 6). At any time, a group can apply with no reason given, and its status then starts on the day
          the application is sent (section 7). The page of a cancelled group shows the last day of its 15 months. The IRS
          pages and forms decide the details.{" "}
          <a href="https://www.irs.gov/charities-non-profits/charitable-organizations/automatic-revocation-how-to-have-your-tax-exempt-status-reinstated">IRS: how to have status reinstated</a>
        </p>
        </div>
          <figure className="learn-photo" data-reveal>
            <Image src="/photos/student-council-1942.jpg" alt="A student council president holds a gavel as students raise their hands in a school gym." width={1024} height={1024} sizes="(min-width: 1024px) 30vw, 100vw" />
            <figcaption>A student council meeting at Banneker Junior High School, 1942. Library of Congress.</figcaption>
          </figure>
        </div>
      </ReadSection>

      <ReadSection id="dates" title="How Third Strike works out the date" info={<InfoButton id="faq.data-date" />}>
        <p>Third Strike reads three public IRS files: the monthly master file of exempt groups, the e-Postcard file and the automatic revocation list.</p>
        <h3>A group that has filed before</h3>
        <p>
          We take the latest tax period on record and count the three due dates after it. Each one that has passed with no newer
          form is a missing year. The third due date is the day the status would end.
        </p>
        <h3>A group that has never filed</h3>
        <p>
          We start from the month the IRS recognised the group and its accounting year, and count the first three due dates
          from there. About half of the cancelled groups in our Georgia data were in this case.
        </p>
        <h3>A group the IRS reinstated</h3>
        <p>
          After a reinstatement, the count of three years starts again with the tax year in which the IRS approved it (Revenue
          Procedure 2014-11, section 9.01). We take the later of the reinstatement date on the revocation list and the approval
          month in the master file, and count three due dates from the first tax year that ends in or after that month. Once a
          form for that year or a later one is on record, the group is counted from its forms again. The API calls these three
          cases rules A, B and R.
        </p>
        <h3>A record to check</h3>
        <p>
          Three kinds of record get no date from us, because the IRS files do not settle them: a third due date that passed
          more than a year before the IRS file date on a group the master file still lists; a cancellation on the revocation
          list with nothing after it, on a group the master file still lists; and a group with no form and no approval month
          on file. Each of these pages says which kind it is and starts with the IRS search.
        </p>
        <h3>A group the IRS has cancelled</h3>
        <p>
          A group reads as cancelled only when it is on the revocation list with no reinstatement and has left the master
          file, which holds only exempt groups. We load every such group the IRS posted in the last three years, from any
          state, with the day it was cancelled, the day the IRS posted it, and the last day of its 15 months.
        </p>
        <h3>What File by means</h3>
        <p>
          The due date, moved to the next business day when it falls on a weekend or federal holiday. The IRS files run a few
          weeks behind, so a form filed recently may not show yet; each page shows the date of the files it used.{" "}
          <Link href="/proof">How well this worked on past years</Link>
        </p>
      </ReadSection>

      <ReadSection id="glossary" title="Glossary">
        <dl className="def-list">
          {GLOSSARY.map(([t, d]) => (
            <div key={t}><dt>{t}</dt><dd>{d}</dd></div>
          ))}
        </dl>
      </ReadSection>

      <ReadSection id="sources" title="Sources">
        <ul>
          {SOURCES.map((s) => <li key={s.label}>{s.href ? <a href={s.href}>{s.label}</a> : s.label}</li>)}
        </ul>
      </ReadSection>

      <ReadSection id="compare" title="Other ways to check" info={<InfoButton id="compare.teos" />} wide>
        <div className="table-scroll">
          <table className="table stack-table">
            <thead>
              <tr><th scope="col">What you need</th>{COMPARE.cols.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
            </thead>
            <tbody>
              {COMPARE.rows.map(([k, ...v]) => (
                <tr key={k}><th scope="row">{k}</th>{v.map((x, i) => <td key={i} data-label={COMPARE.cols[i]}>{x}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </ReadSection>
    </ReadLayout>
  );
}
