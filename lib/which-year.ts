// Which yearly form a group files today, and where it can be sent. Pure code from the IRS record and the day: no
// model, no network. The card, the steps and the e-Postcard answers in lib/explain.ts name the same form;
// tests/unit/which-year.test.ts holds the two together.
import { businessDayOnOrAfter } from "./date-rule";
import { addMonthsDay, parseDay } from "./format";

/** What the IRS says, word for word, and the page it says it on. Read on December 25, 2026. */
export const SOURCES = {
  priorYear: {
    url: "https://www.irs.gov/charities-non-profits/annual-electronic-notice-form-990-n-for-small-organizations-faqs-when-to-file",
    reviewed: "2026-06-28",
    quotes: [
      "You can file Form 990-N for a prior year through one of our approved e-file service providers.",
      "However, you cannot file Form 990-N (e-Postcard) for a prior year through the link on our site to the filing system.",
      "the filing system only will allow you to file for 2015.",
      "you will not be assessed a penalty for late filing an e-Postcard.",
    ],
  },
  late: {
    url: "https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard",
    reviewed: "2026-10-09",
    quotes: [
      "Organizations should submit the required form, even if they are late.",
      "There is no penalty for late submissions.",
      "Revocation of the organization's tax-exempt status will happen on the filing due date of the third consecutively-missed year.",
    ],
  },
  due: {
    url: "https://www.irs.gov/charities-non-profits/annual-electronic-notice-form-990-n-for-small-organizations-faqs-when-to-file",
    reviewed: "2026-06-28",
    quotes: [
      "Form 990-N is due every year by the 15th day of the 5th month after the close of your tax year",
      "If the due date falls on a Saturday, Sunday or legal holiday, the due date is the next business day.",
    ],
  },
  filingYear: {
    url: "https://www.irs.gov/pub/irs-pdf/p5248.pdf",
    reviewed: null,
    quotes: [
      "An organization cannot file Form 990-N until after the end of its tax year.",
      "The IRS determines the filing year using the beginning date of the organization's tax year.",
    ],
  },
} as const;

/** Where an e-Postcard for one tax year can be sent on a given day. */
export type Where = "irs_site" | "provider";

export type YearForm = {
  /** The tax year as the IRS names it: the year it begins. */
  taxYear: string;
  begins: string;
  ends: string;
  /** The 15th day of the fifth month after the year ends, and the business day that date moves to. */
  due: string;
  lastDay: string;
  /** The first day the form can be filed: the day after the tax year ends. */
  opens: string;
  open: boolean;
  /** The last day to file on time is behind. */
  late: boolean;
  /** e-Postcard filers only, once the form is open; null for the other forms. */
  where: Where | null;
  /** e-Postcard filers only: the last day the IRS filing system takes this tax year, the day the next year ends. */
  siteUntil: string | null;
};

export type Why =
  /** The next form on the record. */
  | "next"
  /** A due date went by after the IRS file was made, so the file cannot show the form yet. */
  | "passed_since_file"
  /** One year is missing and the next form cannot be filed yet. */
  | "missing_year"
  /** Two years are missing and the third due date went by after the IRS file was made. */
  | "third_passed";

export type WhichYear = {
  /** The form the card, the steps and the e-Postcard answers name. */
  form: YearForm;
  why: Why;
  /** Missing years before it, newest first. */
  earlier: YearForm[];
};

export type YearInput = {
  status: string;
  missing: number;
  cancel_on: string | null;
  next_due: string | null;
  file_by: string | null;
  as_of: string;
  filing_req: number | null;
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The day after the tax year for this due date ends. */
function opensDay(due: string): string {
  const t = parseDay(due);
  return iso(new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - 4, 1)));
}

/** One yearly form, from its due date. `today` is a day in Eastern time, as YYYY-MM-DD. */
export function yearForm(due: string, today: string, postcard: boolean): YearForm {
  const end = parseDay(addMonthsDay(due, -5));
  const endY = end.getUTCFullYear(), endM = end.getUTCMonth() + 1;
  const opens = opensDay(due);
  const lastDay = businessDayOnOrAfter(due);
  // The IRS filing system takes the latest tax year that has ended, so this year's turn ends with the year after it.
  const nextOpens = parseDay(opensDay(addMonthsDay(due, 12)));
  const siteUntil = iso(new Date(nextOpens.getTime() - 86_400_000));
  const open = today >= opens;
  return {
    taxYear: String(endM === 12 ? endY : endY - 1),
    begins: iso(new Date(Date.UTC(endY - 1, endM, 1))),
    ends: iso(new Date(Date.UTC(endY, endM, 0))),
    due,
    lastDay,
    opens,
    open,
    late: today > lastDay,
    where: postcard && open ? (today <= siteUntil ? "irs_site" : "provider") : null,
    siteUntil: postcard ? siteUntil : null,
  };
}

/**
 * The form a group files today, or null when the record gives no form to name: a cancelled group, a record to
 * check, a group that files nothing, or a record with no due date.
 */
export function whichYear(o: YearInput, today: string): WhichYear | null {
  const postcard = o.filing_req === 2;
  const form = (due: string) => yearForm(due, today, postcard);
  const onTrack = o.status === "clear" || o.status === "new" || o.status === "reinstated";
  // With no third due date on the record there is no count to place a late year in: only the next form is known.
  if (!o.cancel_on) return onTrack && o.next_due ? { form: form(o.next_due), why: "next", earlier: [] } : null;
  const third = o.cancel_on;
  const dues = [addMonthsDay(third, -24), addMonthsDay(third, -12), third];

  if (onTrack || o.status === "one") {
    const missing = Math.max(0, Math.min(3, o.missing));
    const earlier = dues.slice(0, missing).reverse().map(form);
    // A due date after the IRS file date whose last day is behind: the file cannot show that form yet.
    const passed = dues.slice(missing).find((d) => d > o.as_of && businessDayOnOrAfter(d) < today);
    if (passed) return { form: form(passed), why: "passed_since_file", earlier };
    if (!o.next_due) return null;
    if (o.status === "one" && today < opensDay(o.next_due)) {
      return { form: form(addMonthsDay(o.next_due, -12)), why: "missing_year", earlier: [] };
    }
    return { form: form(o.next_due), why: "next", earlier: o.status === "one" ? [form(addMonthsDay(o.next_due, -12))] : [] };
  }

  if (o.status === "two" || o.status === "two_recent") {
    const earlier = [dues[1], dues[0]].map(form);
    if (o.status === "two_recent" || !o.file_by) return { form: form(third), why: "third_passed", earlier };
    return { form: form(o.next_due ?? third), why: "next", earlier };
  }
  return null;
}

/** What to say about where an e-Postcard goes. The English and Spanish sentences are written from this. */
export type WhereNote =
  /** The next form is not open yet, and the IRS filing system still takes the latest missing year. */
  | { kind: "late_on_site"; next: string; year: string }
  /** The form to file is for a year the IRS filing system no longer takes. */
  | { kind: "provider"; year: string }
  /** The form to file is the latest year, and a missing year before it goes through a provider. */
  | { kind: "latest_only"; year: string; missing: string | null }
  /** The form to file is late or was due since the IRS file, and the IRS filing system takes it until a day. */
  | { kind: "site_until"; year: string; until: string };

/** For an e-Postcard filer with a year to catch up on: where each form goes. Null when there is nothing to add. */
export function whereNote(o: YearInput, today: string): WhereNote | null {
  if (o.filing_req !== 2) return null;
  const w = whichYear(o, today);
  // After a third due date the question is whether the form went in by that day, not where a late one goes.
  if (!w || w.why === "third_passed") return null;
  const f = w.form;
  if (!f.open) {
    const prev = w.earlier[0];
    return prev?.where === "irs_site" ? { kind: "late_on_site", next: f.taxYear, year: prev.taxYear } : null;
  }
  if (f.where === "provider") return { kind: "provider", year: f.taxYear };
  if (w.why === "next") {
    if (!w.earlier.length) return null;
    return { kind: "latest_only", year: f.taxYear, missing: w.earlier.length === 1 ? w.earlier[0].taxYear : null };
  }
  return f.siteUntil ? { kind: "site_until", year: f.taxYear, until: f.siteUntil } : null;
}
