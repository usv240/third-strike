import { Suspense } from "react";
import { EmailReminder } from "@/components/org/EmailReminder";
import { HandoverNote } from "@/components/org/HandoverNote";
import { remindable } from "@/lib/remind-plan";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import QRCode from "qrcode";
import { CarbonCard } from "@/components/carbon/CarbonCard";
import { Timeline } from "@/components/carbon/Timeline";
import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { OrgActions } from "@/components/org/OrgActions";
import { Steps } from "@/components/org/Steps";
import { PostcardAnswers } from "@/components/org/PostcardAnswers";
import { TourPanel } from "@/components/org/TourPanel";
import { TourGate } from "@/components/org/TourGate";
import { SecondOpinion } from "@/components/debate/SecondOpinion";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { PEERS, peerKey } from "@/content/peers";
import { approvalMonth, cancelledGroup, meaning, recordKind, verdictWords } from "@/lib/explain";
import { SAMPLE_EIN, longDate, slugFor } from "@/lib/format";
import { getOrg } from "@/lib/org";
import { shareMessage } from "@/lib/share";
import { masterFileUrl } from "@/lib/coverage";
import { factSheet } from "@/lib/facts";
import { factsHash } from "@/lib/ai/debate";
import { getStoredDebate } from "@/lib/debate-store";

function parseEin(raw: string): number | null {
  if (raw === "sample") return SAMPLE_EIN;
  const d = raw.replace(/[^0-9]/g, "");
  if (d.length < 7 || d.length > 9) return null;
  return Number(d);
}

// Each group's page is the same for every visitor and its IRS data changes monthly, so the Amplify edge keeps it for an
// hour. In a deadline week the busiest pages are then served without reaching the server or the database.
export const revalidate = 3600;
// No page is built ahead: each is rendered on its first visit, then served from the cache.
export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: PageProps<"/org/[ein]">): Promise<Metadata> {
  const ein = parseEin((await params).ein);
  const org = ein ? await getOrg(ein) : null;
  if (!org) return { title: "Group not found" };
  return {
    title: org.display_name,
    description: cancelledGroup(org)
      ? `IRS record for ${org.display_name}${org.city ? `, ${org.city}` : ""}: the day its tax-exempt status was cancelled, and the steps to restore it.`
      : `IRS filing status for ${org.display_name}${org.city ? `, ${org.city}` : ""}: missing years, the last day to file, and the steps.`,
    alternates: { languages: { en: `/org/${slugFor(org.ein)}`, es: `/es/org/${slugFor(org.ein)}` } },
    // Pages with missing years or a cancellation stay out of search engines (04 section 1); the sample is indexed.
    robots: ein === SAMPLE_EIN || ["clear", "new", "reinstated", "not_required"].includes(org.status) ? undefined : { index: false, follow: true },
  };
}

export default async function OrgPage({ params }: PageProps<"/org/[ein]">) {
  const raw = (await params).ein;
  const ein = parseEin(raw);
  if (!ein) notFound();
  const org = await getOrg(ein);
  if (!org) notFound();

  const two = org.status === "two" || org.status === "two_recent";
  // The peer line names the day to file by, so it shows only while that day is on the card.
  // The two tests measured e-Postcard and Form 990 or 990-EZ filers, so a private foundation gets no comparison.
  const peer = two && org.file_by && org.pf_filing_req !== 1 ? PEERS[peerKey(org.filing_req, org.ruling_ym, org.as_of)] : null;
  const cancelled = cancelledGroup(org);
  const since = approvalMonth(org);
  // What the dates are counted from, in one sentence, for the kind of record this is.
  const basis = org.status === "not_required" ? "The IRS filing code shows no yearly form of the group's own."
    : org.status === "unclear" && recordKind(org) === "lists_disagree" ? "The two IRS lists disagree about this group, so no dates are worked out until they agree."
    : org.status === "unclear" && recordKind(org) === "no_date" ? "The file holds no yearly form and no approval month for this group, so there is no date to count from."
    : org.rule === "R" ? "The IRS restored the group's status, so the dates count from the tax year of that approval."
    : org.latest_period ? `The latest yearly form on record is for the period ending ${String(org.latest_period).slice(4)}/${String(org.latest_period).slice(0, 4)}, and the dates count from it.`
    : `No yearly form is on record yet, so the dates count from the IRS approval month${since ? `, ${since}` : ""}.`;
  const icsHref = org.file_by ? `/feeds/org/${slugFor(org.ein)}.ics` : null;
  // The second opinion weighs "file now" against "check first", so it shows while a day to file by is still ahead.
  const debatable = ["one", "two", "two_recent"].includes(org.status) && Boolean(org.file_by);
  const facts = debatable ? factSheet(org) : [];
  const site = (process.env.SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const qr = icsHref ? await QRCode.toString(`${site}${icsHref}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).catch(() => null) : null;
  const stored = debatable ? await getStoredDebate(org.ein, factsHash(org, facts)).catch(() => null) : null;

  return (
    <>
      {ein === SAMPLE_EIN ? (
        <p className="band-canary no-print">
          <span className="wrap block py-3 t-small">
            This is a made-up sample group, so you can see a full result before you search.
            <InfoButton id="hero.card" />{" "}
            <Link href="/check">Check a real group</Link>
          </span>
        </p>
      ) : null}
      <div className="wrap org-sheet grid gap-16 py-12 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)] lg:gap-24 lg:py-20">
        <div className="lg:sticky lg:top-8 self-start min-w-0">
          <CarbonCard org={org} />
          <OrgActions
            icsHref={icsHref}
            reportHref={`/about?ein=${slugFor(org.ein)}&kind=wrong_date#feedback`}
            ein={org.ein === SAMPLE_EIN ? "sample" : String(org.ein)}
            share={shareMessage(org, `${site}/org/${slugFor(org.ein)}`)}
          />
          {qr && (
            <div className="print-only print-qr">
              <div className="print-qr-code" dangerouslySetInnerHTML={{ __html: qr }} />
              <p>
                Scan to add this date to any calendar. Next year&apos;s treasurer can scan it too. File from a computer, signing in with
                Login.gov or ID.me.
              </p>
              <p className="t-small">IRS file date {longDate(org.as_of)}. {site.replace(/^https?:\/\//, "")}/org/{slugFor(org.ein)}</p>
            </div>
          )}
          {/* "Print the carbon copy" puts the signed copy's code here, so the paper can be checked at /verify. */}
          <div id="print-verify" className="print-only print-verify" />
        </div>

        <div className="min-w-0">
          {ein === SAMPLE_EIN ? <Suspense fallback={null}><TourGate><TourPanel /></TourGate></Suspense> : null}
          <p className="t-small mb-6 no-print" lang="es">
            <Link href={`/es/org/${slugFor(org.ein)}`} hrefLang="es">Ver esta página en español</Link>
            <InfoButton id="es.page" />
          </p>
          <section aria-labelledby="mean-h">
            <h2 id="mean-h" className="text-2xl font-black tracking-tight">
              What this means
              <InfoButton id="meaning.overview" />
            </h2>
            <InfoInline id="meaning.overview" />
            <div className="mt-4 grid gap-3 measure t-lead">
              {meaning(org).map((p, i) => <p key={i}>{p}</p>)}
            </div>
            {peer ? (
              <p className="mt-6 measure">
                <strong>Groups like yours:</strong> in our {peer.tests[0].year} and {peer.tests[1].year} tests,{" "}
                <span className="tnum">{peer.tests[0].filed} of {peer.tests[0].n}</span> and{" "}
                <span className="tnum">{peer.tests[1].filed} of {peer.tests[1].n}</span> Georgia {peer.label} with two years
                missing filed in time and kept their status. Filing by {longDate(org.file_by)} puts {org.display_name} with them.
                <InfoButton id="card.peers" />
              </p>
            ) : null}
          </section>

          <Timeline org={org} />
          <Steps org={org} />
          {/* The paper copy is the card, what it means and the steps: one sheet. The tools below stay on screen. */}
          <div className="no-print">
            {remindable(org) ? <EmailReminder ein={org.ein === SAMPLE_EIN ? "sample" : String(org.ein)} /> : null}
            {remindable(org) ? <HandoverNote ein={org.ein} page={`${site}/org/${slugFor(org.ein)}`} /> : null}
            <PostcardAnswers org={org} />
            {debatable ? <SecondOpinion ein={org.ein} facts={facts} initial={stored} name={org.display_name} fileWords={verdictWords("file_now", org)} /> : null}
          </div>

          <section aria-labelledby="src-h" className="mt-16 no-print">
            <h2 id="src-h" className="text-2xl font-black tracking-tight">
              Where this comes from
              <InfoButton id="history.source" />
            </h2>
            <p className="mt-4 measure">
              {cancelled
                ? `The IRS automatic revocation list, and the IRS master file dated ${longDate(org.as_of)}, which no longer lists this group.`
                : `The IRS master file dated ${longDate(org.as_of)}, the IRS e-Postcard list and the IRS automatic revocation list. ${basis}`}{" "}
              <Link href="/learn">How the dates are worked out</Link>
            </p>
            {/* Everything a reader needs to check this answer at the source, with no trust in this site. */}
            <h3 className="mt-8 font-black text-lg">Check it with the IRS</h3>
            <ul className="steps mt-3 measure">
              {org.ein !== SAMPLE_EIN ? (
                <li>
                  Look the group up on the <a href={`https://apps.irs.gov/app/eos/details/?ein=${String(org.ein).padStart(9, "0")}`} rel="noopener">IRS Tax Exempt Organization Search</a>, which shows its filings and any revocation.
                </li>
              ) : (
                <li>This sample group is made up, so the IRS search has no record of it. Every real group page links to its IRS record here.</li>
              )}
              {org.ein !== SAMPLE_EIN && (org.filing_req === 1 || org.pf_filing_req === 1) ? (
                <li>
                  <a href={`https://projects.propublica.org/nonprofits/organizations/${org.ein}`} rel="noopener">ProPublica&apos;s Nonprofit Explorer</a> lists
                  the Form 990 returns the IRS has released for this group, a second place to look.{" "}
                  <Link href="/proof#second-source">How often it agrees with this page</Link>
                </li>
              ) : null}
              {cancelled ? (
                <li>
                  The entry read from the IRS <a href="https://apps.irs.gov/pub/epostcard/data-download-revocation.zip">automatic revocation list</a>:{" "}
                  <span className="tnum">
                    cancelled {longDate(org.revoked_on)}{org.posted_on ? `, posted ${longDate(org.posted_on)}` : ""}
                    {(org.times_cancelled ?? 1) > 1 ? `, on the list ${org.times_cancelled} times` : ""}
                  </span>. The <a href={masterFileUrl(org.state)}>IRS master file{org.state ? ` for ${org.state}` : ""}</a> dated {longDate(org.as_of)} has no row
                  for this EIN. The <Link href="/status">status page</Link> shows the date of each file and the weekly IRS watch.
                </li>
              ) : (
                <>
                  <li>
                    Which form the group files, when the IRS approved it and its latest year on record come from the{" "}
                    <a href={masterFileUrl(org.state)}>IRS master file{org.state ? ` for ${org.state}` : ""}</a>.
                    <details className="trace mt-2">
                    <summary>The exact IRS fields</summary>
                    <span className="tnum">
                      FILING_REQ_CD {String(org.filing_req ?? 0).padStart(2, "0")}, PF_FILING_REQ_CD {org.pf_filing_req ?? 0}
                      {org.acct_pd ? `, ACCT_PD ${String(org.acct_pd).padStart(2, "0")}` : ""}, {org.ruling_ym ? `RULING ${org.ruling_ym}` : "RULING with no usable month"}
                    </span>.{" "}
                    {org.latest_period
                      ? <>Latest tax period on record: <span className="tnum">{org.latest_period}</span>, the newer of TAX_PERIOD in the master file and the period on the e-Postcard list.</>
                      : "No tax period is on record, in the master file or on the e-Postcard list."}
                    </details>
                  </li>
                  <li>
                    The <a href="https://apps.irs.gov/pub/epostcard/data-download-epostcard.zip">e-Postcard list</a> adds any newer 990-N period, and the{" "}
                    <a href="https://apps.irs.gov/pub/epostcard/data-download-revocation.zip">revocation list</a> adds any cancellation
                    {org.revoked_on ? <> (for this group: <span className="tnum">{longDate(org.revoked_on)}{org.posted_on ? `, posted ${longDate(org.posted_on)}` : ""}</span>)</> : null}
                    {org.reinstated_on && org.reinstated_on !== org.revoked_on ? <> and reinstatement (<span className="tnum">{longDate(org.reinstated_on)}</span>)</> : null}. The{" "}
                    <Link href="/status">status page</Link> shows the date of each file and the weekly IRS watch.
                  </li>
                </>
              )}
            </ul>
            <p className="mt-4 measure">
              Something look different from what you know? <Link href={`/about?ein=${slugFor(org.ein)}#feedback`}>Tell us</Link> and we check it
              against the next IRS files.
              <InfoButton id="feedback.overview" />
            </p>
          </section>
        </div>
      </div>
      <BuiltWith extra="Postgres on Amplify for the lookup, cached per group for up to an hour" />
    </>
  );
}
