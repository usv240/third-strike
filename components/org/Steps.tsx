import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { longDate } from "@/lib/format";
import { checkFirstStep, opensAhead, opensSentence, taxYearOfDue, type OrgLike } from "@/lib/explain";

const EPOSTCARD = "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard";
const FORM990 = "https://www.irs.gov/charities-non-profits/form-990-series-which-forms-do-exempt-organizations-file-filing-phase-in";
const REINSTATE = "https://www.irs.gov/charities-non-profits/reinstating-tax-exempt-status";
const TEOS = "https://apps.irs.gov/app/eos/";

export function Steps({ org }: { org: OrgLike & { ein: number } }) {
  const cancelled = org.status === "revoked" || org.status === "revoked_window";
  if (org.status === "not_required") return null;
  // Past the last day in the IRS file: first check whether a form went in by then, and only then apply again.
  const lastDay = org.status === "three_pending" ? org.extended_last_day ?? org.cancel_on : null;
  const reapply = (
    <>
      <li>Read the IRS page on <a href={REINSTATE}>restoring tax-exempt status</a> to pick the right path for this group.</li>
      <li>Most small groups apply with Form 1023-EZ on Pay.gov. Larger groups use Form 1023.</li>
      <li>Applying within 15 months of the cancellation notice can restore the status back to the cancellation date.</li>
    </>
  );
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
          {reapply}
          <li>Once restored, set a reminder for each yearly form so the count stays at zero.</li>
        </ol>
      ) : lastDay ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Check first:</strong> ask the treasurer whether the yearly form went in by <strong className="tnum">{longDate(lastDay)}</strong>
            {org.extended_last_day ? ", the last day with Form 8868 for more time" : ""}, and look the group up on the IRS Tax Exempt Organization Search. If it did, the next monthly IRS update shows it, and nothing more is needed.
          </li>
          <li>If it did not, the status ends on that day and the IRS posts the change a few months later. Applying again restores it:</li>
          {reapply}
        </ol>
      ) : org.status === "unclear" ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Check first:</strong> look the group up on the IRS <a href={TEOS}>Tax Exempt Organization Search</a>. It lists every form the IRS has on
            record for the group and says whether the group is on the cancelled list.
          </li>
          <li>
            Ask the treasurer which form covers the group. A chapter of a state or national organization is often covered by the parent&apos;s yearly
            form, and then the chapter files nothing of its own.
          </li>
          <li>
            If the group files for itself, file the yearly form for the most recent tax year now:{" "}
            {org.filing_req === 2 ? <a href={EPOSTCARD}>the free e-Postcard</a> : <a href={FORM990}>the form the IRS guide names for a group this size</a>}. A form on
            record starts the count again at zero.
          </li>
          <li>Come back after the next monthly IRS update. A form on record turns this card into one with a date to file by.</li>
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
          <li>Enter the EIN, the tax year, and confirm gross receipts are normally $50,000 or less.{" "}
            <span className="no-print"><a href="#pc-h">Your e-Postcard answers</a> below has each one ready to copy.</span></li>
          <li>Add the group&apos;s legal name and mailing address, a principal officer&apos;s name and address, and a website if there is one.</li>
          <li>Submit, then save the confirmation page. The IRS file shows the filing within a few weeks.</li>
          {org.file_by && from ? (
            <li>{opens} File it from <strong className="tnum">{longDate(from)}</strong> to <strong className="tnum">{longDate(org.file_by)}</strong>. Filing the most recent year resets the count.</li>
          ) : org.file_by && org.next_due ? (
            <li>File the e-Postcard for tax year {taxYearOfDue(org.next_due)} by <strong className="tnum">{longDate(org.file_by)}</strong>. Filing the most recent year resets the count.</li>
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
