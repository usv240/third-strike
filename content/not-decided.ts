// "What the card does not decide", on /proof/method. Each line is something the IRS files cannot answer, read from the
// code that handles it (lib/explain.ts, lib/facts.ts, lib/ai/checks.ts) and docs/RULES.md, with the step the card or
// its page already gives for it. The card links here when its answer is not settled.

export type NotDecided = { what: string; why: string; instead: string; href?: string; link?: string };

const TEOS = "https://apps.irs.gov/app/eos/";
const FORM990 = "https://www.irs.gov/charities-non-profits/form-990-series-which-forms-do-exempt-organizations-file-filing-phase-in";

export const NOT_DECIDED: NotDecided[] = [
  {
    what: "Whether a form went in after the IRS file date",
    why: "IRS files run a few weeks behind, so a form filed last month may not show yet.",
    instead: "Ask the treasurer before you, and look the group up on the IRS Tax Exempt Organization Search.",
    href: TEOS, link: "IRS search",
  },
  {
    what: "Which form the group should file",
    why: "The card reads the form from the group's IRS filing code. It never sees the group's money.",
    instead: "The e-Postcard is for groups that normally take in $50,000 or less a year. Larger groups file Form 990-EZ or Form 990.",
    href: FORM990, link: "IRS guide to which form to file",
  },
  {
    what: "Whether Form 8868 was filed for more time",
    why: "Groups that file Form 990, 990-EZ or 990-PF can get six more months, and the IRS files do not show the request. So the card for a Form 990 or 990-EZ filer two years behind says to check first.",
    instead: "Ask whoever filed whether Form 8868 went in, and look up the latest Form 990 or 990-EZ on the IRS search. Then file.",
  },
  {
    what: "Groups with no yearly form of their own",
    why: "Churches, government units and chapters on a parent organization's group return file no yearly form, so the three-year rule gives them no date.",
    instead: "A chapter asks its parent organization each year whether it is still on that return.",
  },
  {
    what: "A record that needs a look",
    why: "When two IRS lists disagree, the file gives no date to count from, or a third date passed long ago while the IRS still lists the group, the card says \"Check the record\" and gives no date.",
    instead: "Follow the steps on the card. The IRS search settles it, and the group's IRS determination letter gives the month it was approved.",
  },
  {
    what: "Whether the IRS dates are exact",
    why: "The IRS says of its own list of cancelled groups: \"System limitations cause some inaccurate revocation dates.\"",
    instead: "Every group page shows the date of the IRS file it was read from, links to the group's own IRS record, and takes a correction.",
  },
  {
    what: "Whether a cancelled group gets its status back",
    why: "The IRS makes that decision. The card shows the last day for the simpler backdating request and the steps.",
    instead: "Send the application by the day on the card. The steps show both ways back.",
  },
  {
    what: "Whether a note promises too much",
    why: "Code checks every AI sentence for numbers, cites, a late fine, the older years and filing too early. It does not judge a promise with no number in it.",
    instead: "Go by the card's date. The AI explains it and never sets it.",
    href: "/change-the-answer#fool-the-note", link: "Try to fool the note",
  },
];
