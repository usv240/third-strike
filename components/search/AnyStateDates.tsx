"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { standing } from "@/lib/date-rule";
import { opensSentence } from "@/lib/explain";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const long = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", weekday: "long", month: "long", day: "numeric", year: "numeric" });

const pad = (n: number) => String(n).padStart(2, "0");
const subscribe = () => () => {};
/** Today on this device. The first render uses the day the server rendered the page, then the browser swaps in its own. */
const localToday = () => {
  const n = new Date();
  return `${n.getFullYear()}-${pad(n.getMonth() + 1)}-${pad(n.getDate())}`;
};

/**
 * The date rule for a group in any state. The rule is federal, so it needs no state file: only the month
 * the tax year ends and the last year filed. Runs in the browser; nothing typed here leaves the device.
 */
export function AnyStateDates({ serverToday }: { serverToday: string }) {
  const today = useSyncExternalStore(subscribe, localToday, () => serverToday);
  const thisYear = Number(today.slice(0, 4));
  const [month, setMonth] = useState(12);
  const [last, setLast] = useState<string>(String(thisYear - 3));
  const [apYear, setApYear] = useState(thisYear - 2);
  const [apMonth, setApMonth] = useState(1);
  const ids = { month: useId(), last: useId(), apYear: useId(), apMonth: useId() };
  const never = last === "never";
  const s = standing(never ? { periodEndMonth: month, approved: { year: apYear, month: apMonth } } : { periodEndMonth: month, lastFiledYearEnd: Number(last) }, today);
  // Judged against the same "today" as the count, so the page and the answer always agree.
  // Only with two years missing is the next form the step; with one, the missing year can be filed now.
  const opens = s.nextDue && s.missing === 2 ? opensSentence({ next_due: s.nextDue }, new Date(`${today}T17:00:00Z`)) : null;
  const years = Array.from({ length: 7 }, (_, i) => thisYear - i);

  return (
    <div className="any-state" data-ui>
      <div className="any-fields">
        <div>
          <label htmlFor={ids.month} className="console-label">Month the group&rsquo;s tax year ends</label>
          <select id={ids.month} className="console-input" value={month} onChange={(e) => setMonth(Number(e.target.value))}>
            {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor={ids.last} className="console-label">Last tax year it filed for ended in</label>
          <select id={ids.last} className="console-input" value={last} onChange={(e) => setLast(e.target.value)}>
            {years.map((y) => <option key={y} value={y}>{MONTHS[month - 1]} {y}</option>)}
            <option value="never">It has never filed</option>
          </select>
        </div>
        {never ? (
          <>
            <div>
              <label htmlFor={ids.apMonth} className="console-label">Month the IRS approved the group</label>
              <select id={ids.apMonth} className="console-input" value={apMonth} onChange={(e) => setApMonth(Number(e.target.value))}>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={ids.apYear} className="console-label">Year the IRS approved it</label>
              <select id={ids.apYear} className="console-input" value={apYear} onChange={(e) => setApYear(Number(e.target.value))}>
                {years.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </div>
          </>
        ) : null}
      </div>

      {/* Coloured by the count, like the cards: white on track, canary for one, pink for two, a red outline past the third. */}
      <div className="any-answer" data-missing={Math.min(3, s.missing)} role="status" aria-live="polite">
        <p className="any-count tnum">
          {s.missing === 0 ? "On track" : s.missing >= 3 ? "Three years missing" : `${s.missing} year${s.missing === 1 ? "" : "s"} missing`}
        </p>
        {s.fileBy ? (
          <>
            <p className="any-label">File by<InfoButton id="card.file-by" /></p>
            <p className="any-date tnum">{long(s.fileBy)}</p>
            {opens ? <p className="t-small">{opens}</p> : null}
            {s.fileBy !== s.nextDue ? (
              <p className="t-small">The due date, {long(s.nextDue!)}, is a weekend or federal holiday, so the last day moves to the next business day.</p>
            ) : null}
            <p className="t-small">
              {s.missing === 2
                ? "Filing by this day resets the count to zero and keeps the tax-exempt status."
                : `A third missed year in a row would cancel the status on ${long(s.cancelOn)}. Filing on time each year keeps the count at zero.`}
            </p>
          </>
        ) : (
          <p className="t-small">
            The third due date, {long(s.cancelOn)}, has passed. If a form went in since, the count is back to zero. Otherwise the IRS
            posts the change a few months later and the group can apply again, often with the short Form 1023-EZ.
          </p>
        )}
      </div>
      <p className="t-small muted any-note">
        Worked out on this device from the federal rule and what you chose above. For a group outside Georgia, confirm the last
        form on file at the <a href="https://apps.irs.gov/app/eos/" rel="noopener">IRS Tax Exempt Organization Search</a>.
      </p>
    </div>
  );
}
