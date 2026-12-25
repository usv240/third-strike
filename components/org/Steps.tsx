import Link from "next/link";
import { InfoButton, InfoInline } from "@/components/info/InfoButton";
import { REAPPLY_FEE } from "@/content/fees";
import { businessDayOnOrAfter } from "@/lib/date-rule";
import { SAMPLE_EIN, longDate, todayET } from "@/lib/format";
import {
  cancelledGroup, checkFirstStep, extensionAhead, lastDayPassed, missedFormNow, opensAhead, opensSentence, passedForm, reapply, recordKind, taxYearOfDue, type OrgLike,
} from "@/lib/explain";

const EPOSTCARD = "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard";
const FORM990 = "https://www.irs.gov/charities-non-profits/form-990-series-which-forms-do-exempt-organizations-file-filing-phase-in";
const REINSTATE = "https://www.irs.gov/charities-non-profits/charitable-organizations/automatic-revocation-how-to-have-your-tax-exempt-status-reinstated";
const TEOS = "https://apps.irs.gov/app/eos/";

export function Steps({ org }: { org: OrgLike & { ein: number } }) {
  if (org.status === "not_required") return null;
  const cancelled = cancelledGroup(org);
  const r = reapply(org);
  // The group's own record on the IRS search; the made-up sample has none, so its link opens the search itself.
  const search = (
    <a href={org.ein === SAMPLE_EIN ? TEOS : `${TEOS}details/?ein=${String(org.ein).padStart(9, "0")}`} rel="noopener">Tax Exempt Organization Search</a>
  );
  const yearlyForm = org.filing_req === 2 ? <a href={EPOSTCARD}>the free e-Postcard</a> : <a href={FORM990}>the form the IRS guide names for a group this size</a>;
  // Past the last day in the IRS file: first check whether a form went in by then, and only then apply again.
  const gone = org.status === "three_pending" || lastDayPassed(org);
  const lastDay = gone && org.cancel_on ? businessDayOnOrAfter(org.cancel_on) : null;
  const applyAgain = (
    <>
      <li>Read the IRS page on <a href={REINSTATE}>how to have tax-exempt status reinstated</a> to pick the right path for this group.</li>
      <li>{r.short ? `Most small groups apply with ${r.short} on Pay.gov. Larger groups use ${r.full}.` : `A group of this kind applies with ${r.full} on Pay.gov.`}</li>
      <li>An application sent within 15 months of the day the IRS posts the cancellation can restore the status back to the cancellation date.</li>
    </>
  );
  // A form that was due after the IRS file date comes first: whether it went in decides which form to file today.
  const passed = cancelled || gone ? null : passedForm(org);
  const first = cancelled || gone || passed ? null : checkFirstStep(org);
  const check = passed ? (
    <li>
      <strong>Check first:</strong> ask the treasurer whether the tax year {passed.taxYear} form went in. It was due{" "}
      <strong className="tnum">{longDate(passed.due)}</strong>, after the IRS file date, so a later file shows it. If it went in, the next form is the
      one in the last step.
    </li>
  ) : first ? <li><strong>Check first:</strong> {first}</li> : null;
  // Before the next form opens, the last step names the day it opens, so no one tries to file it too early.
  const opens = cancelled || gone ? null : opensSentence(org);
  const from = !opens ? null : opensAhead(org);
  // One year missing: until the next form opens, the missing one is the form to file.
  const late = missedFormNow(org);
  const nextOpens = opensAhead(org);
  /** When the form after this one can be filed: from the day its tax year ends to its last day. */
  const nextForm = org.file_by && org.next_due ? (
    nextOpens ? (
      <>The tax year {taxYearOfDue(org.next_due)} form can be filed from <strong className="tnum">{longDate(nextOpens)}</strong> to <strong className="tnum">{longDate(org.file_by)}</strong>.</>
    ) : (
      <>The tax year {taxYearOfDue(org.next_due)} form is due by <strong className="tnum">{longDate(org.file_by)}</strong>.</>
    )
  ) : null;
  const kind = org.status === "unclear" ? recordKind(org) : null;
  return (
    <section aria-labelledby="todo-h" className="mt-16">
      <h2 id="todo-h" className="text-2xl font-black tracking-tight">
        What to do now
        <InfoButton id="todo.overview" />
      </h2>
      <InfoInline id="todo.overview" />
      {cancelled ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Check first:</strong> look the group up on the IRS {search}.{" "}
            {org.revoked_on ? <>A determination letter there dated after <strong className="tnum">{longDate(org.revoked_on)}</strong> means</> : "A newer determination letter there means"}{" "}
            the status is already restored, and a later IRS file brings that to this page.
          </li>
          <li>
            Pick the path on the IRS page <a href={REINSTATE}>How to have your tax-exempt status reinstated</a>. Backdating asks the IRS to treat the group as if its status never stopped.{" "}
            {r.inside
              ? r.again
                ? "This group is inside the 15 months and has been cancelled before, so its request gives a reason for at least one of the missed years."
                : "This group is inside the 15 months. A small group on its first cancellation uses the streamlined request, with no written reason. A larger group gives a reason for at least one of the missed years."
              : "The 15 months have passed, which leaves two ways: ask for backdating with a reason for each of the three missed years, or apply with no reason given and start from the day the application is sent."}
            <InfoButton id="todo.backdating" />
          </li>
          <li>
            Apply on Pay.gov with{" "}
            {r.short ? (
              <>
                {r.short} (<span className="tnum">${REAPPLY_FEE.ez}</span>), for a group that passes its eligibility worksheet, or {r.full} (
                <span className="tnum">${REAPPLY_FEE.full}</span>). A request with a written reason goes on {r.full}.
              </>
            ) : (
              <>{r.full}. The IRS <a href={REAPPLY_FEE.source}>user fee page</a> lists the fee.</>
            )}
          </li>
          {r.inside && r.ends ? (
            <li>
              Send it by <strong className="tnum">{longDate(r.ends)}</strong> to ask for the status back to the cancellation date
              {org.revoked_on ? <>, <span className="tnum">{longDate(org.revoked_on)}</span></> : null}.
            </li>
          ) : null}
          <li>Once the IRS approves it, the count of three years starts again with the tax year of the approval. A reminder for each yearly form keeps the count at zero.</li>
        </ol>
      ) : lastDay ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Check first:</strong> ask the treasurer whether the yearly form went in by <strong className="tnum">{longDate(lastDay)}</strong>, and
            look the group up on the IRS {search}. If it did, the next monthly IRS update shows it, and nothing more is needed.
          </li>
          {org.extended_last_day ? (
            <li>
              Ask too whether Form 8868 for more time went in by that day.{" "}
              {extensionAhead(org)
                ? <>If it did, the last day is <strong className="tnum">{longDate(org.extended_last_day)}</strong>, and the yearly form can still go in.</>
                : <>If it did, the last day was <strong className="tnum">{longDate(org.extended_last_day)}</strong>.</>}
              <InfoButton id="rule.extension" />
            </li>
          ) : null}
          <li>
            {org.extended_last_day ? "If neither went in" : "If it did not"}, the status {org.cancel_on && org.cancel_on < todayET() ? "ended" : "ends"} on{" "}
            <span className="tnum">{longDate(org.cancel_on)}</span> and the IRS posts the change a few months later. Applying again restores it:
          </li>
          {applyAgain}
        </ol>
      ) : kind === "lists_disagree" ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Check first:</strong> look the group up on the IRS {search}. A determination letter dated after{" "}
            <strong className="tnum">{longDate(org.revoked_on)}</strong>, or a listing under Pub. 78 Data, shows the status was restored. A listing under
            Auto-Revocation List alone means the cancellation stands.
          </li>
          <li>
            Find the group&apos;s latest IRS determination letter. A chapter asks its parent organization, whose group exemption letter covers it. The
            letter names the month the status took effect.
          </li>
          <li>
            If the status was restored, file the yearly form for the most recent tax year: {yearlyForm}. A form on record gives this page a date to
            count from.
          </li>
          <li>
            If the cancellation stands, applying again restores it. The IRS page on <a href={REINSTATE}>how to have tax-exempt status reinstated</a>{" "}
            shows each path. {r.short ? `Most small groups apply with ${r.short} on Pay.gov, and larger groups use ${r.full}.` : `A group of this kind applies with ${r.full} on Pay.gov.`}
          </li>
          <li>Come back after the next monthly IRS update. Once the two IRS lists agree, this card shows the group&apos;s status and its date.</li>
        </ol>
      ) : kind === "no_date" ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Check first:</strong> look the group up on the IRS {search}. It lists every form the IRS has on record for the group, and its
            determination letter when the IRS has released it.
          </li>
          <li>
            Find the approval month on the group&apos;s IRS determination letter. A chapter asks its parent organization, whose group exemption letter
            covers it and whose yearly form may cover the chapter too.
          </li>
          <li>
            With the approval month, or the last tax year a form went in for, <Link href="/check#any-state">work out the date from two answers</Link>.
          </li>
          <li>If the group files for itself, file the yearly form for the most recent tax year: {yearlyForm}. A form on record starts the count at zero.</li>
          <li>Come back after the next monthly IRS update. A form on record turns this card into one with a date to file by.</li>
        </ol>
      ) : org.status === "unclear" ? (
        <ol className="steps mt-4 measure">
          <li>
            <strong>Check first:</strong> look the group up on the IRS {search}. It lists every form the IRS has on record for the group and says whether
            the group is on the cancelled list.
          </li>
          <li>
            Ask the treasurer which form covers the group. A chapter of a state or national organization is often covered by the parent&apos;s yearly
            form, and then the chapter files nothing of its own.
          </li>
          <li>If the group files for itself, file the yearly form for the most recent tax year now: {yearlyForm}. A form on record starts the count again at zero.</li>
          <li>Come back after the next monthly IRS update. A form on record turns this card into one with a date to file by.</li>
        </ol>
      ) : org.filing_req === 2 ? (
        <ol className="steps mt-4 measure">
          {check}
          <li>
            On a computer, which the IRS asks for in place of a phone, open the IRS <a href={EPOSTCARD} className="whitespace-nowrap">e-Postcard page</a>.
          </li>
          <li>
            Sign in with a Login.gov or ID.me account. Setting this up takes the longest, so start here.
            <InfoButton id="todo.sign-in" />
          </li>
          <li>Enter the EIN, the tax year, and confirm gross receipts are normally $50,000 or less.{" "}
            <span className="no-print"><a href="#pc-h">Your e-Postcard answers</a> below has each one ready to copy.</span></li>
          <li>Add the group&apos;s legal name and mailing address, a principal officer&apos;s name and address, and a website if there is one.</li>
          <li>Submit, then save the confirmation page. The IRS file shows the filing within a few weeks.</li>
          {passed ? (
            <li>If the tax year {passed.taxYear} e-Postcard has yet to go in, file it now. The answers below are for that year. {nextForm}</li>
          ) : org.file_by && late ? (
            <li>
              File the tax year {late.taxYear} e-Postcard now. It was due <strong className="tnum">{longDate(late.due)}</strong>, and filing it brings the
              count of missing years back to zero. {nextForm}
            </li>
          ) : org.file_by && from ? (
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
          {passed ? (
            <li>
              If the tax year {passed.taxYear} form has yet to go in, file it now
              {passed.until ? <>, or by <strong className="tnum">{longDate(passed.until)}</strong> if Form 8868 was filed by the due date</> : null}. {nextForm}
            </li>
          ) : org.file_by && late ? (
            <li>
              File the tax year {late.taxYear} form now. It was due <strong className="tnum">{longDate(late.due)}</strong>, and filing it brings the
              count of missing years back to zero. {nextForm}
            </li>
          ) : org.file_by && from ? (
            <li>{opens} File it from <strong className="tnum">{longDate(from)}</strong> to <strong className="tnum">{longDate(org.file_by)}</strong>, or by the extended date if Form 8868 was filed in time.</li>
          ) : org.file_by ? (
            <li>File by <strong className="tnum">{longDate(org.file_by)}</strong>, or by the extended date if Form 8868 was filed in time.</li>
          ) : null}
        </ol>
      )}
    </section>
  );
}
