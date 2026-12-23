import "server-only";
import { CloudWatchClient, DescribeAlarmsCommand, GetMetricDataCommand, type MetricDataQuery } from "@aws-sdk/client-cloudwatch";
import { unstable_cache } from "next/cache";

// What Amplify Gen 3 itself measures about this site (namespace AWS/AmplifyGen3), and the state of the production
// alarms in infra/alarms/template.yaml. Read with the production role's one read-only CloudWatch statement and kept
// for ten minutes, so a busy /status page makes at most six reads an hour.

const REGION = "us-east-1";
const APP = process.env.AMPLIFY_APP_NAME ?? "third-strike";
const cw = new CloudWatchClient({ region: REGION });

export type AmplifyDay = {
  hours: { at: string; requests: number }[];
  requests: number;
  errors5xx: number;
  cacheHitRate: number | null;
  firewallBlocked: number;
  slowestHourP99: number | null;
  maxConnections: number | null;
  serverRuns: number;
};
export type AlarmState = { name: string; state: "OK" | "ALARM" | "INSUFFICIENT_DATA"; since: string; description: string };

function env(): string {
  return process.env.AMPLIFY_ENVIRONMENT_NAME ?? "production";
}

function q(id: string, metric: string, stat: string, dims: Record<string, string>, period = 3600): MetricDataQuery {
  return {
    Id: id,
    MetricStat: {
      Metric: { Namespace: "AWS/AmplifyGen3", MetricName: metric, Dimensions: Object.entries(dims).map(([Name, Value]) => ({ Name, Value })) },
      Period: period,
      Stat: stat,
    },
  };
}

async function readDay(e: string): Promise<AmplifyDay | null> {
  const site = { AppName: APP, EnvironmentName: e };
  const end = new Date(Math.floor(Date.now() / 3_600_000) * 3_600_000);
  const start = new Date(end.getTime() - 24 * 3_600_000);
  try {
    const r = await cw.send(
      new GetMetricDataCommand({
        StartTime: start,
        EndTime: end,
        ScanBy: "TimestampAscending",
        MetricDataQueries: [
          q("requests", "WebRequests", "Sum", site),
          q("errors", "Web5xxErrors", "Sum", site),
          q("hit", "WebCacheHitRate", "Average", site),
          q("blocked", "WafBlockedRequests", "Sum", site),
          q("p99", "WebLatency", "p99", site),
          q("conns", "DatabaseConnections", "Maximum", { ...site, Branch: e }),
          q("runs", "ComputeInvocations", "Sum", site),
        ],
      }),
    );
    const by = Object.fromEntries((r.MetricDataResults ?? []).map((m) => [m.Id!, { t: m.Timestamps ?? [], v: m.Values ?? [] }]));
    const sum = (id: string) => Math.round((by[id]?.v ?? []).reduce((a, b) => a + b, 0));
    const max = (id: string) => (by[id]?.v.length ? Math.round(Math.max(...by[id].v)) : null);
    const req = by.requests ?? { t: [], v: [] };
    // The hit rate is an average per hour; weight each hour by its requests so a quiet hour counts for little.
    const hitHours = (by.hit?.t ?? []).map((t, i) => ({ v: by.hit.v[i], w: req.v[req.t.findIndex((x) => x.getTime() === t.getTime())] ?? 0 }));
    const w = hitHours.reduce((a, h) => a + h.w, 0);
    const hours = Array.from({ length: 24 }, (_, i) => {
      const at = new Date(start.getTime() + i * 3_600_000);
      const k = req.t.findIndex((x) => x.getTime() === at.getTime());
      return { at: at.toISOString(), requests: k >= 0 ? Math.round(req.v[k]) : 0 };
    });
    return {
      hours,
      requests: sum("requests"),
      errors5xx: sum("errors"),
      cacheHitRate: w ? Math.round(hitHours.reduce((a, h) => a + h.v * h.w, 0) / w) : null,
      firewallBlocked: sum("blocked"),
      slowestHourP99: max("p99"),
      maxConnections: max("conns"),
      serverRuns: sum("runs"),
    };
  } catch (err) {
    console.error("amplify-metrics", (err as Error).name);
    return null;
  }
}

async function readAlarms(): Promise<AlarmState[] | null> {
  try {
    const r = await cw.send(new DescribeAlarmsCommand({ AlarmNamePrefix: `${APP}-`, AlarmTypes: ["MetricAlarm"] }));
    return (r.MetricAlarms ?? []).map((a) => ({
      name: a.AlarmName!,
      state: (a.StateValue ?? "INSUFFICIENT_DATA") as AlarmState["state"],
      since: (a.StateUpdatedTimestamp ?? new Date()).toISOString(),
      description: a.AlarmDescription ?? "",
    }));
  } catch (err) {
    console.error("amplify-alarms", (err as Error).name);
    return null;
  }
}

/** Amplify's own figures for the last 24 hours, read once every ten minutes. Null when CloudWatch cannot be read. */
export function amplifyDay(): Promise<AmplifyDay | null> {
  const e = env();
  return unstable_cache(() => readDay(e), ["amplify-day", e], { revalidate: 600 })();
}

/** The production alarms and their states, read once every ten minutes. */
export function alarmStates(): Promise<AlarmState[] | null> {
  return unstable_cache(readAlarms, ["alarm-states"], { revalidate: 600 })();
}
