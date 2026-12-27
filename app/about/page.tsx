import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { FeedbackForm } from "@/components/about/FeedbackForm";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import CREDITS from "@/docs/photo-credits.json";
import { statusCounts } from "@/lib/release";

export const metadata: Metadata = {
  title: "About",
  description: "Why Third Strike exists, how it treats privacy and public data, how to send a correction, accessibility, and credits.",
};
export const revalidate = 3600;

const REPO = "https://github.com/usv240/third-strike";
const PHOTOS = ["/photos/pta-meeting.webp", "/photos/pta-meeting-standing.webp", "/photos/georgia-tech-band-1917.jpg", "/photos/student-council-1942.jpg"];

const TOC = [
  { id: "why", label: "Why it exists" },
  { id: "new", label: "What is new here" },
  { id: "privacy", label: "Privacy" },
  { id: "ethics", label: "Using public data kindly" },
  { id: "feedback", label: "Corrections" },
  { id: "accessibility", label: "Accessibility" },
  { id: "credits", label: "Credits" },
  { id: "source", label: "Source code" },
];

export default async function AboutPage() {
  let c: Awaited<ReturnType<typeof statusCounts>> | null = null;
  try {
    c = await statusCounts();
  } catch {}
  const one = c?.by_visible["1 year missing"];
  const two = c?.by_visible["2 years missing"];
  return (
    <ReadLayout
      title="About Third Strike"
      lead={<p>A free checker for the one yearly IRS form that keeps a PTA, booster club or youth league tax-exempt, built from public IRS files.</p>}
      toc={TOC}
      extra="this page, served from Amplify with the counts read from Postgres"
    >
      <ReadSection id="why" title="Why it exists">
        <p>
          Small volunteer groups keep their tax-exempt status by filing one short form a year, often the free e-Postcard. When three
          years in a row go missing, the IRS cancels the status automatically. The usual reason is ordinary: the treasurer changed, and
          the reminder went to last year&apos;s address.
        </p>
        {c && (
          <p>
            In Georgia today, {two?.toLocaleString()} groups show two missing years and {one?.toLocaleString()} show one, out of{" "}
            {c.total.toLocaleString()} in the IRS files. Most can fix it in about ten minutes once someone knows the date: the e-Postcard is eight short items online.
          </p>
        )}
        <p>
          Third Strike shows that date, explains the steps in plain words, and puts a reminder on the group&apos;s calendar. The IRS makes
          every decision; Third Strike reads the public files and counts the days.
        </p>
      </ReadSection>

      <ReadSection id="new" title="What is new here">
        <p>
          The IRS once published a list of groups close to losing their status, and stopped. Its own questions and answers
          say:
        </p>
        <blockquote className="note-panel">
          <p>
            &quot;Will the IRS continue to publish a list of organizations &quot;at risk&quot; of losing tax-exempt status? No. The
            IRS published the &quot;at-risk&quot; list in June 2010 in conjunction with a one-time voluntary compliance program
            that ended on October 15, 2010.&quot;
          </p>
        </blockquote>
        <p>
          Others already count missed years. 990.tax tells you by EIN which of the last three years are missing. File 990
          Enterprise sells an at-risk filter to national bodies.
        </p>
        <p>
          Third Strike builds the list from the IRS&apos;s public files and checks every week for newer ones. It is free, by name or ZIP code, with the
          computed last day and the things a volunteer hands to the next volunteer. We found no free tool that gives a group the
          last day to file before its status ends.
        </p>
        <p className="t-small muted">
          Source for the quote: <a href="https://www.irs.gov/pub/irs-tege/auto_rev_faqs.pdf">IRS, automatic revocation questions and answers (PDF)</a>.
        </p>
      </ReadSection>

      <ReadSection id="privacy" title="Privacy">
        <ul>
          <li>Ready to use without an account, with no tracking cookies and no analytics scripts.</li>
          <li>A list you check is read on your device. Only the names, cities and EINs are sent to be matched, and they are kept only for the match.</li>
          <li>Daily limits use a salted hash of the address and the date, so no address is stored and no hash links one day to the next.</li>
          <li>API keys are stored as hashes; the full key is shown once, to you.</li>
          <li>An email address for reminders goes to Amazon SNS, which asks the owner to confirm and puts a stop link in every email. Third Strike&apos;s database never stores it.</li>
          <li>A correction keeps the EIN, the reason and your short note. Please leave out names and contact details.</li>
        </ul>
      </ReadSection>

      <ReadSection id="ethics" title="Using public data kindly">
        <ul>
          <li>Every fact comes from public IRS files, with the file date on each page.</li>
          <li>Words stay kind and plain: a missing year is a date to file by, never a mark against a group.</li>
          <li>Pages for groups with missing years ask search engines to stay away, and no share image shows a group&apos;s status.</li>
          <li>Pictures and the worked example use a made-up sample group, Maple Ridge Band Boosters. The track record and the list presets use public IRS records.</li>
          <li>The API asks builders to build no public lists of groups with missing years.</li>
        </ul>
      </ReadSection>

      <ReadSection id="feedback" title="Corrections">
        <p>Know something the IRS files have yet to show? Tell us, and we check it against the next monthly files.</p>
        <FeedbackForm />
      </ReadSection>

      <ReadSection id="accessibility" title="Accessibility">
        <p>Third Strike aims to meet WCAG 2.2 at level AA, on phones and computers, in light and dark.</p>
        <ul>
          <li>Every control works with a keyboard, with a visible focus ring.</li>
          <li>Every chart and diagram has a text version, and the three-year diagram works with the arrow keys.</li>
          <li>Motion follows the reduced-motion setting, and colour is never the only sign of a status.</li>
          <li>Each &quot;i&quot; button explains a term in plain words, with a reason it matters.</li>
          <li>The group card prints as a one-page reminder with a QR code to its page.</li>
        </ul>
        <p>Something hard to use? Please <a href={`${REPO}/issues`}>open an issue on GitHub</a> and we will fix it.</p>
      </ReadSection>

      <ReadSection id="credits" title="Credits" wide>
        <div className="credits">
          {CREDITS.map((p, i) => (
            <figure key={p.ref} className="credit" data-reveal>
              <Image src={PHOTOS[i]} alt={p.title.replace(/^\[|:$/g, "")} width={p.width ?? 800} height={p.height ?? 600} sizes="(min-width: 900px) 300px, 50vw" />
              <figcaption className="t-small mt-2">
                {p.credit}.{" "}
                {"original" in p && p.original ? <><a href={p.original}>Library of Congress record</a>, <a href={p.page}>copy used</a></> : <a href={p.page}>Source</a>}
              </figcaption>
            </figure>
          ))}
        </div>
        <div className="read-text-inner mt-8">
          <ul>
            <li>Data: IRS Exempt Organizations Business Master File, the e-Postcard (Form 990-N) list and the automatic revocation list, all public domain.</li>
            <li>Type: Epilogue by Etcetera Type Co, under the SIL Open Font License.</li>
            <li>Built with AWS Amplify, Amplify managed Postgres and Amazon Bedrock, made with the AWS Agent Toolkit. <Link href="/stack">How it is built</Link>.</li>
          </ul>
        </div>
      </ReadSection>

      <ReadSection id="source" title="Source code">
        <p>
          The code is open on <a href={REPO}>GitHub</a> under the MIT licence, with the sealed pilot list, the test scripts and the build
          log. Made for the AWS Amplify Your Ideas competition.
        </p>
      </ReadSection>
    </ReadLayout>
  );
}
