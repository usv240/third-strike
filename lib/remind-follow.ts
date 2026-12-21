// Reminders follow the IRS file. A group's reminders are written from the IRS file of the day someone signed up.
// When a newer file is loaded, each group's waiting reminders are matched to what that file says:
// - a reminder still in the new plan stays as it is;
// - a reminder the new plan no longer has is set aside (its schedule is deleted);
// - a reminder the new plan adds is scheduled;
// - when the last day itself moved, or the group's next step changed, one short note says so.
// Pure, so it is tested without AWS. lib/remind.ts does the AWS calls.
import { nineEastern, reminderPlan, type Reminder } from "./remind-plan";
import type { OrgLike } from "./explain";
import { longDate, parseDay } from "./format";

export type Held = { name: string; ein: number; day: string; kind: Reminder["kind"] };

const BEFORE: Record<string, number> = { d30: 30, d7: 7, d1: 1 };

/** `ts-<env>-<ein>-<YYYY-MM-DD>-<kind>`, the name lib/remind.ts gives each schedule. */
export function parseName(name: string, env: string): Held | null {
  const m = new RegExp(`^ts-${env}-(\\d{1,9})-(\\d{4}-\\d{2}-\\d{2})-(opens|d30|d7|d1)$`).exec(name);
  if (!m) return null;
  return { name, ein: Number(m[1]), day: m[2], kind: m[3] as Held["kind"] };
}

export const scheduleName = (env: string, ein: number, r: Pick<Reminder, "day" | "kind">) => `ts-${env}-${ein}-${r.day}-${r.kind}`;

const addDays = (day: string, n: number) => new Date(parseDay(day).getTime() + n * 86400000).toISOString().slice(0, 10);

/** The last day a set of reminders was written for: a "30, 7 or 1 days before" reminder gives it exactly. */
export function heldLastDay(held: Held[]): string | null {
  const h = held.find((x) => x.kind in BEFORE);
  return h ? addDays(h.day, BEFORE[h.kind]) : null;
}

export type FollowPlan = {
  keep: Held[];
  remove: Held[];
  add: Reminder[];
  note: { subject: string; message: string } | null;
  why: "same" | "moved" | "new_dates" | "next_step";
};

/**
 * What to do with one group's waiting reminders, given the group as the newest IRS file has it.
 * A reminder due within the hour is always kept, so a run never races one that is about to go out.
 */
export function followPlan(
  held: Held[],
  org: (OrgLike & { ein: number }) | null,
  page: string,
  now: Date = new Date(),
): FollowPlan {
  const plan = org ? reminderPlan(org, page, now) : [];
  const wanted = new Set(plan.map((r) => `${r.day}-${r.kind}`));
  const soon = (h: Held) => nineEastern(h.day).getTime() - now.getTime() < 3600000;
  const keep = held.filter((h) => soon(h) || wanted.has(`${h.day}-${h.kind}`));
  const remove = held.filter((h) => !keep.includes(h));
  const have = new Set(held.map((h) => `${h.day}-${h.kind}`));
  const add = plan.filter((r) => !have.has(`${r.day}-${r.kind}`));

  // The last day of the reminders being set aside, which is the one the note names.
  const was = heldLastDay(remove) ?? heldLastDay(held);
  const name = org?.display_name ?? "this group";
  const file = org?.as_of ? `the IRS file of ${longDate(org.as_of)}` : "the newest IRS file";
  const head = org ? `${org.display_name} (EIN ${String(org.ein).padStart(9, "0").replace(/^(\d{2})/, "$1-")})` : "";
  const foot = [
    `The group's page always shows the newest file: ${page}`,
    `From public IRS data, via Third Strike. The IRS makes every decision.`,
    `You get this because someone asked for reminders for this group on Third Strike and confirmed by email. The link below stops them.`,
  ].join("\n\n");

  if (!remove.length && !add.length) return { keep, remove, add, note: null, why: "same" };

  // The group's next step is no longer "file by a date": cancelled, no form needed, or the last day has passed.
  if (!plan.length) {
    return {
      keep, remove, add, why: "next_step",
      note: remove.length
        ? {
            subject: `New IRS file: the next step for ${name}`.slice(0, 99),
            message: `${head}\n\n${file[0].toUpperCase()}${file.slice(1)} changes this group's next step, so the reminders${was ? ` for ${longDate(was)}` : ""} are set aside. The group's page has the steps that fit now.\n\n${foot}`,
          }
        : null,
    };
  }

  const nowLast = org!.file_by!;
  if (was && nowLast > was) {
    return {
      keep, remove, add, why: "moved",
      note: {
        subject: `On record: ${name} has a new last day`.slice(0, 99),
        message: `${head}\n\n${file[0].toUpperCase()}${file.slice(1)} has the group's yearly form on record, so the reminders for ${longDate(was)} are set aside. The next last day to file is ${longDate(nowLast)}, and its reminders are set.\n\n${foot}`,
      },
    };
  }
  if (!held.length) {
    return {
      keep, remove, add, why: "new_dates",
      note: {
        subject: `Next year's reminders are set: ${name}`.slice(0, 99),
        message: `${head}\n\n${file[0].toUpperCase()}${file.slice(1)} gives the group its next last day to file, ${longDate(nowLast)}, and its reminders are set.\n\n${foot}`,
      },
    };
  }
  // Same last day; only which reminders still lie ahead changed (for example, the day the form opens has passed).
  return { keep, remove, add, note: null, why: "same" };
}
