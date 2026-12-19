import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { longDate } from "@/lib/format";
import { checkFirstStep, opensAhead, opensSentence, type OrgLike } from "@/lib/explain";

const EPOSTCARD = "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard";
const FORM990 = "https://www.irs.gov/charities-non-profits/form-990-series-which-forms-do-exempt-organizations-file-filing-phase-in";
const REINSTATE = "https://www.irs.gov/charities-non-profits/reinstating-tax-exempt-status";

export function Steps({ org }: { org: OrgLike & { ein: number } }) {
  const cancelled = org.status === "revoked" || org.status === "revoked_window";
  if (org.status === "not_required") return null;
  const first = cancelled ? null : checkFirstStep(org);
  const check = first ? <li><strong>Check first:</strong> {first}</li> : null;
  // Before the next form opens, the last step names the day it opens, so no one tries to file it too early.
  const opens = cancelled ? null : opensSentence(org);
  const from = cancelled || !opens ? null : opensAhead(org);
  return (
    <section aria-labelledby="todo-h" className="mt-16">
      <h2 id="todo-h" className="text-2xl font-black tracking-tight">
        What to do now
        <InfoButton id="todo.overview" />
      </h2>
      <InfoInline id="todo.overview" />
      {cancelled ? (
        <ol className="steps mt-4 measure">
          <li>Read the IRS page on <a href={REINSTATE}>restoring tax-exempt status</a> to pick the right path for this group.</li>
          <li>Most small groups apply with Form 1023-EZ on Pay.gov. Larger groups use Form 1023.</li>
          <li>Applying within 15 months of the cancellation notice can restore the status back to the cancellation date.</li>
          <li>Once restored, set a reminder for each yearly form so the count stays at zero.</li>
        </ol>
      ) : org.filing_req === 2 ? (
        <ol className="steps mt-4 measure">
          {check}
          <li>
            Use a computer and open the IRS <a href={EPOSTCARD}>e-Postcard page</a>.
            <InfoButton id="todo.computer" />
          </li>
          <li>
            Sign in with a Login.gov or ID.me account. Setting this up takes the longest, so start here.
            <InfoButton id="todo.sign-in" />
          </li>
          <li>Enter the EIN, the tax year, and confirm gross receipts are normally $50,000 or less. <a href="#pc-h">Your e-Postcard answers</a> below has each one ready to copy.</li>
          <li>Add the group&apos;s legal name and mailing address, a principal officer&apos;s name and address, and a website if there is one.</li>
          <li>Submit, then save the confirmation page. The IRS file shows the filing within a few weeks.</li>
          {org.file_by && from ? (
            <li>{opens} File it from <strong className="tnum">{longDate(from)}</strong> to <strong className="tnum">{longDate(org.file_by)}</strong>. Filing the most recent year resets the count.</li>
          ) : org.file_by ? (
            <li>Do it by <strong className="tnum">{longDate(org.file_by)}</strong>. Filing the most recent year resets the count.</li>
          ) : null}
        </ol>
      ) : (
        <ol className="steps mt-4 measure">
          {check}
          <li>This group files {org.pf_filing_req === 1 ? "Form 990-PF" : "Form 990 or 990-EZ"}. See the IRS <a href={FORM990}>guide to which form to file</a>.</li>
          <li>File electronically through an IRS-approved e-file provider. Many offer low-cost plans for small nonprofits.</li>
          <li>Need more time? Form 8868 gives six more months if it is filed by the due date.<InfoButton id="rule.extension" /></li>
          {org.file_by && from ? (
            <li>{opens} File it from <strong className="tnum">{longDate(from)}</strong> to <strong className="tnum">{longDate(org.file_by)}</strong>, or by the extended date if Form 8868 was filed in time.</li>
          ) : org.file_by ? (
            <li>File by <strong className="tnum">{longDate(org.file_by)}</strong>, or by the extended date if Form 8868 was filed in time.</li>
          ) : null}
        </ol>
      )}
    </section>
  );
}
