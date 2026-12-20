import "server-only";
import { CreateTopicCommand, SNSClient, SubscribeCommand } from "@aws-sdk/client-sns";
import { ConflictException, CreateScheduleCommand, SchedulerClient } from "@aws-sdk/client-scheduler";
import type { Reminder } from "./remind-plan";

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
      await scheduler.send(new CreateScheduleCommand({
        Name: `ts-${env}-${ein}-${r.day}-${r.kind}`,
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
