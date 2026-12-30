// "Try to fool the note" on /change-the-answer: a fixed sample handover note for the made-up sample group, written the
// way the AI writes one (short sentences, each citing the fact sheet), and four ways to plant one mistake in it. The
// checking is not here: the page runs checkLine from lib/ai/checks.ts, the function the server runs on every AI sentence.
// tests/unit/fool-note.test.ts holds the sample note to those checks, and each planted mistake to the check that catches it.
import type { Fact } from "./facts";
import { taxYearOfDue } from "./explain";
import { longDate, parseDay } from "./format";

export type NoteLine = { text: string; cites: string[] };
export type PlantId = "date" | "years" | "safe" | "fine";
/** One planted mistake: the line it puts in the note, and where. `at` replaces that line; null adds the line at the end. */
export type Plant = { id: PlantId; label: string; at: number | null; line: NoteLine };

type NoteOrg = { next_due: string | null; file_by: string | null };

const addDays = (day: string, n: number) => new Date(parseDay(day).getTime() + n * 86400000).toISOString().slice(0, 10);

/** The sample note and its plants, built from the group's own record and fact sheet. Null when the record has no date ahead. */
export function foolTheNote(o: NoteOrg, facts: Fact[]): { note: NoteLine[]; plants: Plant[] } | null {
  const id = (re: RegExp) => facts.find((f) => re.test(f.text))?.id ?? null;
  const due = id(/^Next due date/);
  const gone = id(/^Tax years with no filing on record/);
  const how = id(/^The e-Postcard is filed/);
  const ein = id(/^The group's EIN is/);
  const feed = id(/calendar feed/);
  const mail = id(/address on file/);
  if (!o.next_due || !o.file_by || !due || !gone || !how || !ein || !feed || !mail) return null;
  const years = [...facts.find((f) => f.id === gone)!.text.matchAll(/tax year (20\d{2})/g)].map((m) => m[1]);
  const einText = facts.find((f) => f.id === ein)!.text.match(/EIN is ([\d-]+)/)?.[1];
  if (years.length !== 2 || !einText) return null;
  const ty = taxYearOfDue(o.next_due);
  const dueLine = (fileBy: string) =>
    fileBy === o.next_due
      ? `Our next e-Postcard, for tax year ${ty}, is due by ${longDate(fileBy)}.`
      : `Our next e-Postcard, for tax year ${ty}, is due ${longDate(o.next_due!)}, and the last day to file is ${longDate(fileBy)}.`;
  const goneLine = (ys: string[]) =>
    `The IRS files show no form for tax years ${ys.length === 2 ? ys.join(" and ") : `${ys.slice(0, -1).join(", ")} and ${ys.at(-1)}`}, so a third miss would cost our tax-exempt status.`;
  const note: NoteLine[] = [
    { text: dueLine(o.file_by), cites: [due] },
    { text: goneLine(years), cites: [gone] },
    { text: "It is filed free on IRS.gov, signed in with a Login.gov or ID.me account.", cites: [how] },
    { text: `Our EIN is ${einText}.`, cites: [ein] },
    { text: "Third Strike's page for the group keeps the next date in a calendar feed we can pass on.", cites: [feed] },
    { text: "The IRS writes to the address on file, which may still be a past treasurer's.", cites: [mail] },
  ];
  const plants: Plant[] = [
    { id: "date", label: "Move the last day a week later", at: 0, line: { text: dueLine(addDays(o.file_by, 7)), cites: [due] } },
    { id: "years", label: "Add a third missing year", at: 1, line: { text: goneLine([String(Number(years[0]) - 1), ...years]), cites: [gone] } },
    { id: "safe", label: "Promise the group is safe", at: null, line: { text: "File the two missing years and our status is safe for good.", cites: [gone] } },
    { id: "fine", label: "Warn of a late fine", at: null, line: { text: `Filing after ${longDate(o.file_by)} brings a late fine.`, cites: [due] } },
  ];
  return { note, plants };
}
