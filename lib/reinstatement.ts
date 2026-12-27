// Which of the four IRS paths back fits a group the IRS has cancelled. Pure code from the IRS record and two answers
// the person gives: no model, no network. The four paths are sections 4, 5, 6 and 7 of Revenue Procedure 2014-11, as
// the IRS sets them out on its own page. Every figure here is quoted from an IRS page named in SOURCES.
// This is information with its sources. It is not advice, and it does not write a group's reasons for it.
import { REAPPLY_FEE } from "@/content/fees";

/** What the IRS says, word for word, and the page it says it on. Read on December 25, 2026. */
export const SOURCES = {
  paths: {
    label: "IRS: how to have tax-exempt status reinstated",
    url: "https://www.irs.gov/charities-non-profits/charitable-organizations/automatic-revocation-how-to-have-your-tax-exempt-status-reinstated",
    reviewed: "2026-07-06",
    quotes: [
      "explains the four procedures an organization may use to apply for reinstatement.",
      "eligible to file Form 990-EZ or 990-N (ePostcard) for the three years that caused their revocation",
      "Have not previously had their tax-exempt status automatically revoked.",
      "reasonable cause for its failure to file a required annual return for at least one of the three consecutive years.",
      "must establish reasonable cause for its failure to file a required annual return for all three consecutive years",
      "Organizations may apply for reinstatement effective from the post-mark date of their application if they:",
      "exercised ordinary business care and prudence in determining and attempting to comply with its annual reporting requirement.",
    ],
  },
  procedure: {
    label: "Revenue Procedure 2014-11",
    url: "https://www.irs.gov/pub/irs-drop/rp-14-11.pdf",
    reviewed: null,
    quotes: [],
  },
  fee: {
    label: "IRS: user fee for Form 1023 and Form 1023-EZ",
    url: REAPPLY_FEE.source,
    reviewed: "2026-10-09",
    quotes: ["The user fee for Form 1023 is $600.", "The user fee for Form 1023-EZ is $275.", "The user fees must be paid through Pay.gov when the application is filed."],
  },
  timing: {
    label: "IRS: where is my application for tax-exempt status",
    url: "https://www.irs.gov/charities-non-profits/charitable-organizations/wheres-my-application-for-tax-exempt-status",
    reviewed: "2026-12-21",
    quotes: [
      "We issue 80% of Form 1023-EZ application determinations within 22 days.",
      "We issue 80% of Form 1023 application determinations within 191 days.",
      "We issue 80% of Form 1024 application determinations within 210 days.",
      "We issue 80% of Form 1024-A application determinations within 229 days.",
    ],
  },
} as const;

export type FormName = "Form 1023-EZ" | "Form 1023" | "Form 1024" | "Form 1024-A";

/** The IRS's own sentence on how long each form takes, from the page in SOURCES.timing. */
export const TIMING: Record<FormName, string> = {
  "Form 1023-EZ": SOURCES.timing.quotes[0],
  "Form 1023": SOURCES.timing.quotes[1],
  "Form 1024": SOURCES.timing.quotes[2],
  "Form 1024-A": SOURCES.timing.quotes[3],
};

/** What the IRS record says about a cancelled group, on one day. */
export type Facts = {
  /** The day the status ended. */
  revokedOn: string | null;
  /** The last day to ask for backdating inside 15 months, and whether that day is still ahead. */
  ends: string | null;
  inside: boolean;
  /** On the IRS list of cancelled groups more than once. */
  again: boolean;
  /** How many times it is on that list, when the IRS files here say. */
  times: number | null;
  /** The short application, for a charity; null for other kinds of group. */
  short: FormName | null;
  full: FormName;
};

/** What reapply() in lib/explain.ts works out from the record: the 15 months and the forms for this kind of group. */
export type Reapplying = { inside: boolean; ends: string | null; again: boolean; short: string | null; full: string };

/**
 * The facts for a cancelled group, or null for a group the IRS has not cancelled. `r` is reapply(o) from
 * lib/explain.ts, so this page and the steps above it count the 15 months the same way. `today` is a day in Eastern time.
 */
export function recordFacts(
  o: { status: string; revoked_on: string | null; times_cancelled?: number | null },
  r: Reapplying,
  today: string,
): Facts | null {
  if (o.status !== "revoked" && o.status !== "revoked_window") return null;
  return {
    revokedOn: o.revoked_on,
    ends: r.ends,
    inside: r.inside && r.ends !== null && today <= r.ends,
    again: r.again,
    times: o.times_cancelled ?? null,
    short: r.short as FormName | null,
    full: r.full as FormName,
  };
}

/** The two things the record cannot say. Null means not answered yet. */
export type Answers = {
  /** In each of the three missed years the group was small enough for Form 990-EZ or the e-Postcard. */
  small: boolean | null;
  /** The group can give a reason in writing: for at least one year inside the 15 months, for all three after them. */
  reason: boolean | null;
};

export type Question = {
  id: keyof Answers;
  text: string;
  /** One line under the question, in plain words. */
  help: string;
};

export type RouteId = "streamlined" | "within" | "after" | "postmark";

export type FormChoice = {
  form: FormName;
  /** In dollars, from the IRS user fee page; null where that page does not give this form's fee. */
  fee: number | null;
  /** Where on the form the request for this path goes. */
  box: string;
  /** For the short form only: who can use it. */
  who: string | null;
  /** The IRS's own sentence on how long this form takes. */
  timing: string;
};

export type Route = {
  id: RouteId;
  /** The section of Revenue Procedure 2014-11. */
  section: 4 | 5 | 6 | 7;
  name: string;
  /** True when the status is restored back to the cancellation date. */
  backdated: boolean;
  /** The last day to send it, for the two paths inside the 15 months. */
  sendBy: string | null;
  /** How many of the three missed years need a written reason. */
  reasonYears: 0 | 1 | 3;
  forms: FormChoice[];
  /** What goes with the application, one sentence each. */
  sendWith: string[];
};

export type Finder = {
  /** The questions to show, in order. A later one appears once the answer before it calls for it. */
  questions: Question[];
  /** The path that fits, once the questions shown are answered. */
  route: Route | null;
  /** Another path that is open as well, when the first one backdates. */
  other: Route | null;
  /** Why this path and not another, in plain words. */
  why: string[];
};

const NAMES: Record<RouteId, string> = {
  streamlined: "Streamlined backdating",
  within: "Backdating inside 15 months, with a reason",
  after: "Backdating after 15 months, with a reason for each year",
  postmark: "A fresh start from the day the application is sent",
};

const PAPER = `Each yearly form for the three missed years, and any year since, goes in on paper with "Retroactive Reinstatement" written on it, to the IRS address in Ogden, Utah on the IRS page.`;

function box(form: FormName, section: 4 | 5 | 6 | 7): string {
  if (form === "Form 1023") return `Schedule E, Section ${section}`;
  if (form === "Form 1023-EZ") return "Part V";
  return section === 4 ? "Part VI" : `Part VI, Section ${section}`;
}

function choice(form: FormName, section: 4 | 5 | 6 | 7): FormChoice {
  return {
    form,
    fee: form === "Form 1023-EZ" ? REAPPLY_FEE.ez : form === "Form 1023" ? REAPPLY_FEE.full : null,
    box: box(form, section),
    who: form === "Form 1023-EZ" ? "for a group that passes its eligibility worksheet" : null,
    timing: TIMING[form],
  };
}

/** One of the four paths, written out for this group. */
export function route(id: RouteId, f: Facts): Route {
  const section = id === "streamlined" ? 4 : id === "within" ? 5 : id === "after" ? 6 : 7;
  // The short form is open on the streamlined path and the fresh start; a request with a written reason goes on the full form.
  const shortOpen = (section === 4 || section === 7) && f.short;
  const forms = [...(shortOpen ? [choice(f.short!, section)] : []), choice(f.full, section)];
  const reasonYears = section === 5 ? 1 : section === 6 ? 3 : 0;
  const sendWith: string[] = [];
  if (section === 4) {
    sendWith.push("No written reason is asked for.");
    sendWith.push(`For a missed year the group was due Form 990-EZ, that form goes in on paper with "Retroactive Reinstatement" written on it, to the IRS address in Ogden, Utah on the IRS page. For a missed year it was due the e-Postcard, the IRS asks for no earlier form.`);
  } else if (section === 5 || section === 6) {
    sendWith.push(
      section === 5
        ? "A statement of the reason the yearly form was missed, for at least one of the three years."
        : "A statement of the reason the yearly form was missed, for each of the three years.",
    );
    sendWith.push("The IRS asks that it say why the forms were missed, how the group found out, and what it has changed so the forms go in from now on. The group writes this in its own words.");
    sendWith.push("A statement that the yearly forms for the three missed years, and for any year since, have been filed.");
    sendWith.push(PAPER);
  } else {
    sendWith.push("No written reason is asked for, and there is no last day to send it.");
  }
  return {
    id,
    section,
    name: NAMES[id],
    backdated: section !== 7,
    sendBy: section === 4 || section === 5 ? f.ends : null,
    reasonYears,
    forms,
    sendWith,
  };
}

const Q_SMALL: Question = {
  id: "small",
  text: "In each of the three missed years, was the group small enough to file Form 990-EZ or the e-Postcard?",
  help: "A group that was due the full Form 990 or Form 990-PF in any of those years answers no.",
};
const Q_ONE: Question = {
  id: "reason",
  text: "Can the group put in writing a reason it missed the form, for at least one of the three years?",
  help: "The IRS looks for ordinary care: what happened, how the group found out, and what it has changed.",
};
const Q_ALL: Question = {
  id: "reason",
  text: "Can the group put in writing a reason it missed the form, for each of the three years?",
  help: "The IRS looks for ordinary care: what happened, how the group found out, and what it has changed.",
};

/** The path that fits, from the record and the answers so far. */
export function findPath(f: Facts, a: Answers): Finder {
  const fresh = route("postmark", f);
  if (!f.inside) {
    const why = [f.ends ? "The 15 months to ask for backdating the shorter way have passed." : "The IRS files give no day to count the 15 months from, so the two paths with no last day are shown."];
    if (a.reason === null) return { questions: [Q_ALL], route: null, other: null, why };
    if (a.reason) return { questions: [Q_ALL], route: route("after", f), other: fresh, why: [...why, "After the 15 months, backdating asks for a reason for each of the three missed years."] };
    return { questions: [Q_ALL], route: fresh, other: null, why: [...why, "With no reason given for each year, the status starts again from the day the application is sent."] };
  }

  const why = ["The group is inside the 15 months to ask for backdating."];
  if (!f.again) {
    if (a.small === null) return { questions: [Q_SMALL], route: null, other: null, why };
    if (a.small) {
      return {
        questions: [Q_SMALL],
        route: route("streamlined", f),
        other: fresh,
        why: [...why, "This is its first time on the IRS list of cancelled groups, and it was small enough in each missed year, so the streamlined request is open to it."],
      };
    }
    why.push("A group that was due the full Form 990 or Form 990-PF in a missed year uses the request with a written reason.");
  } else {
    why.push("The group has been on the IRS list of cancelled groups before, so the streamlined request is closed to it.");
  }
  const questions = f.again ? [Q_ONE] : [Q_SMALL, Q_ONE];
  if (a.reason === null) return { questions, route: null, other: null, why };
  if (a.reason) return { questions, route: route("within", f), other: fresh, why: [...why, "Inside the 15 months, a reason for at least one of the three missed years is enough."] };
  return { questions, route: fresh, other: null, why: [...why, "With no reason given, the status starts again from the day the application is sent."] };
}
