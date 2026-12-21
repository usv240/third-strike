import "server-only";
import { CreateTopicCommand, ListTopicsCommand, type ListTopicsCommandOutput, PublishCommand, SNSClient, SubscribeCommand } from "@aws-sdk/client-sns";
import {
  ConflictException, CreateScheduleCommand, DeleteScheduleCommand, ListSchedulesCommand, type ListSchedulesCommandOutput, ResourceNotFoundException, SchedulerClient,
} from "@aws-sdk/client-scheduler";
import type { Reminder } from "./remind-plan";
import { followPlan, parseName, scheduleName, type Held } from "./remind-follow";
import type { OrgLike } from "./explain";

// "Email me before the date", built from two AWS services and no table of addresses.
// - Amazon SNS keeps the list: one topic per group, and the email address is a subscription on it. SNS sends the
//   confirmation email, so nothing reaches anyone who did not click Confirm, and every reminder carries SNS's own
//   unsubscribe link. Third Strike's database never sees the address.
// - Amazon EventBridge Scheduler sends each reminder: a one-time schedule per group, date and reminder kind, which
//   publishes to the group's topic at 9 a.m. Eastern and then deletes itself. A second visitor for the same group
//   joins the same topic, and the schedules already exist, so they are left as they are.

const REGION = process.env.BEDROCK_REGION || process.env.AWS_REGION || "us-east-1";
const GROUP = "third-strike-reminders";
let sns: SNSClient | null = null;
let scheduler: SchedulerClient | null = null;

export function remindersReady(): boolean {
  return !!(process.env.REMINDER_ROLE_ARN && process.env.REMINDER_ENV);
}

export async function subscribe(ein: number, email: string, plan: Reminder[]): Promise<{ scheduled: number; existing: number; missed: number }> {
  const env = process.env.REMINDER_ENV!;
  sns ??= new SNSClient({ region: REGION });
  scheduler ??= new SchedulerClient({ region: REGION });
  const topic = await sns.send(new CreateTopicCommand({ Name: `third-strike-${env}-${ein}`, Attributes: { DisplayName: "Third Strike" } }));
  const TopicArn = topic.TopicArn!;
  await sns.send(new SubscribeCommand({ TopicArn, Protocol: "email", Endpoint: email }));
  let scheduled = 0;
  let existing = 0;
  let missed = 0;
  for (const r of plan) {
    try {
      await createReminder(env, ein, TopicArn, r);
      scheduled += 1;
    } catch (e) {
      // The subscription already stands at this point, so a date that does not save is counted, not thrown.
      if (e instanceof ConflictException) existing += 1;
      else {
        missed += 1;
        console.error("remind schedule", r.kind, (e as Error).name, (e as Error).message);
      }
    }
  }
  return { scheduled, existing, missed };
}

function createReminder(env: string, ein: number, TopicArn: string, r: Reminder) {
  scheduler ??= new SchedulerClient({ region: REGION });
  return scheduler.send(new CreateScheduleCommand({
    Name: scheduleName(env, ein, r),
    GroupName: GROUP,
    ScheduleExpression: `at(${r.day}T09:00:00)`,
    ScheduleExpressionTimezone: "America/New_York",
    FlexibleTimeWindow: { Mode: "OFF" },
    ActionAfterCompletion: "DELETE",
    Description: `Third Strike reminder: ${r.kind} for EIN ${ein}`,
    Target: {
      Arn: "arn:aws:scheduler:::aws-sdk:sns:publish",
      RoleArn: process.env.REMINDER_ROLE_ARN!,
      Input: JSON.stringify({ TopicArn, Subject: r.subject, Message: r.message }),
      RetryPolicy: { MaximumRetryAttempts: 3, MaximumEventAgeInSeconds: 3600 },
    },
  }));
}

export type FollowCounts = { groups: number; kept: number; removed: number; added: number; notes: number; failed: number };

/**
 * Matches every group's waiting reminders to the newest IRS file (see lib/remind-follow.ts).
 * The groups are the SNS topics this environment made; the reminders are its schedules. Neither list is copied
 * anywhere else, so there is nothing to fall out of step.
 */
export async function followFile(
  lookup: (ein: number) => Promise<(OrgLike & { ein: number }) | null>,
  pageFor: (ein: number) => string,
  now: Date = new Date(),
): Promise<FollowCounts> {
  const env = process.env.REMINDER_ENV!;
  sns ??= new SNSClient({ region: REGION });
  scheduler ??= new SchedulerClient({ region: REGION });

  const topics = new Map<number, string>();
  const topicName = new RegExp(`:third-strike-${env}-(\\d{1,9})$`);
  let next: string | undefined;
  do {
    const got: ListTopicsCommandOutput = await sns.send(new ListTopicsCommand({ NextToken: next }));
    for (const t of got.Topics ?? []) {
      const m = t.TopicArn ? topicName.exec(t.TopicArn) : null;
      if (m) topics.set(Number(m[1]), t.TopicArn!);
    }
    next = got.NextToken;
  } while (next);

  const held = new Map<number, Held[]>();
  next = undefined;
  do {
    const got: ListSchedulesCommandOutput = await scheduler.send(new ListSchedulesCommand({ GroupName: GROUP, NamePrefix: `ts-${env}-`, NextToken: next }));
    for (const one of got.Schedules ?? []) {
      const h = one.Name ? parseName(one.Name, env) : null;
      if (h) held.set(h.ein, [...(held.get(h.ein) ?? []), h]);
    }
    next = got.NextToken;
  } while (next);

  const counts: FollowCounts = { groups: topics.size, kept: 0, removed: 0, added: 0, notes: 0, failed: 0 };
  for (const [ein, TopicArn] of topics) {
    try {
      const org = await lookup(ein);
      const plan = followPlan(held.get(ein) ?? [], org, pageFor(ein), now);
      counts.kept += plan.keep.length;
      for (const h of plan.remove) {
        try {
          await scheduler.send(new DeleteScheduleCommand({ Name: h.name, GroupName: GROUP }));
          counts.removed += 1;
        } catch (e) {
          // Gone already: it went out, or another run removed it.
          if (e instanceof ResourceNotFoundException) counts.removed += 1;
          else throw e;
        }
      }
      for (const r of plan.add) {
        try {
          await createReminder(env, ein, TopicArn, r);
          counts.added += 1;
        } catch (e) {
          if (!(e instanceof ConflictException)) throw e;
        }
      }
      if (plan.note) {
        await sns.send(new PublishCommand({ TopicArn, Subject: plan.note.subject, Message: plan.note.message }));
        counts.notes += 1;
      }
      console.log(JSON.stringify({ ev: "remind_follow_group", ein, why: plan.why, kept: plan.keep.length, removed: plan.remove.length, added: plan.add.length, note: !!plan.note }));
    } catch (e) {
      counts.failed += 1;
      console.error("remind follow", ein, (e as Error).name, (e as Error).message);
    }
  }
  return counts;
}
