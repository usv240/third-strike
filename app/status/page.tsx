import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { PhoneFold } from "@/components/read/PhoneFold";
import { BuiltWith } from "@/components/shell/BuiltWith";
import type { InfoId } from "@/content/info";
import { query } from "@/lib/db";
import { longDate, longDateTime } from "@/lib/format";
import { latestLiveRun } from "@/lib/ci";
import { agreement, runBacktest } from "@/lib/backtest";
import { lastGate, type GateResult } from "@/lib/gate-result";
import { latestWatch, stillWaiting, type NationalRebuild, type Watch } from "@/lib/irs-watch";
import { latestRelease, statusCounts } from "@/lib/release";
import { diffLine, releaseDiff, reviewGates, type ReleaseSummary } from "@/lib/release-diff";
import { LIVE_SITE, PREVIEW_SITE, ownSummary, summaryOrLast } from "@/lib/release-summary";
import { coverage, coverageLine } from "@/lib/coverage";
import { latestAwsWatch } from "@/lib/irs-watch-aws";
import { guardNow, type GuardNow } from "@/lib/tamper";
import { KMS_MONTH_USD, PER_RUN } from "@/content/cost";
import { budgetLeft, health, SLO, VITAL_GOOD, type Health } from "@/lib/service-health";
import { alarmStates, amplifyDay, type AlarmState, type AmplifyDay } from "@/lib/aws-metrics";
import LOAD_JSON from "@/content/load-test.json";
import RUNNING_COST from "@/content/running-cost.json";

export const metadata: Metadata = { title: "Status", description: "The IRS file dates behind every answer, and how the live services are doing right now." };
export const dynamic = "force-dynamic";

const SITE_AI_PER_DAY = 400;

type LoadStep = {
  concurrency: number; requests: number; rps: number; p50: number; p95: number; p99: number; errors: number; cache_hits: number;
  by_kind: Record<string, { n: number; p50: number; p95: number }>;
};
type LoadRun = { ran_on: string; target: string; seconds_per_step: number; steps: LoadStep[]; summary: string };
const LOAD = LOAD_JSON as { repeat?: LoadRun; cold?: LoadRun };

type Live = {
  dbMs: number | null;
  debatesToday: number;
  storedDebates: number;
  aiMonthUsd: number;
  apiCallsToday: number;
  activeKeys: number;
  correctionsMonth: number;
  tries: number;
  triesChanged: number;
  aiTries: number;
  aiMoved: number;
  use: Record<string, number>;
  useSince: string | null;
};

async function live(): Promise<Live> {
  const t0 = performance.now();
  try {
    const [[a], [b], [c], [d], [e], [f], u] = await Promise.all([
      query<{ n: number }>(`select coalesce(sum(count), 0)::int as n from public.visitor_usage where day = current_date and feature = 'debate'`),
      query<{ n: number }>(`select count(*)::int as n from public.debate`),
      query<{ usd: string }>(`select coalesce(sum(cost_usd), 0)::text as usd from public.ai_call where created_at >= date_trunc('month', now())`),
      query<{ calls: number; keys: number }>(
        `select (select coalesce(sum(count), 0)::int from public.api_usage where day = current_date) as calls,
                (select count(*)::int from public.api_key where revoked_at is null and expires_at > now()) as keys`,
      ),
      query<{ n: number }>(`select count(*)::int as n from public.feedback where created_at >= date_trunc('month', now())`),
      query<{ n: number; changed: number; ai: number; moved: number }>(
        `select count(*)::int as n, count(*) filter (where changed)::int as changed, count(*) filter (where ai_said is not null)::int as ai,
                count(*) filter (where ai_said is not null and ai_said is distinct from rule_verdict)::int as moved from public.tamper_attempt`,
      ),
      query<{ feature: string; n: number; since: string }>(
        `select feature, sum(count)::int as n, min(day)::text as since from public.visitor_usage group by feature`,
      ),
    ]);
    const use = Object.fromEntries(u.map((x) => [x.feature, x.n]));
    return {
      dbMs: Math.round(performance.now() - t0),
      debatesToday: a.n,
      storedDebates: b.n,
      aiMonthUsd: Number(c.usd),
      apiCallsToday: d.calls,
      activeKeys: d.keys,
      correctionsMonth: e.n,
      tries: f.n,
      triesChanged: f.changed,
      aiTries: f.ai,
      aiMoved: f.moved,
      use,
      useSince: u.map((x) => x.since).sort()[0] ?? null,
    };
  } catch {
    return { dbMs: null, debatesToday: 0, storedDebates: 0, aiMonthUsd: 0, apiCallsToday: 0, activeKeys: 0, correctionsMonth: 0, tries: 0, triesChanged: 0, aiTries: 0, aiMoved: 0, use: {}, useSince: null };
  }
}

function Row({ label, info, value, note }: { label: string; info?: InfoId; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="health-row">
      <dt>
        {label}
        {info && <InfoButton id={info} />}
      </dt>
      <dd>
        <span className="status-value tnum">{value}</span>
        {note && <span className="status-note">{note}</span>}
      </dd>
    </div>
  );
}

type Follow = { as_of: string; finished_at: string | null; groups: number; kept: number; removed: number; added: number; notes: number; failed: number };

/**
 * The promotion gate. The counts are this build's own date rule run over the test sample as the page loads, so they
 * are true of the build being read. The last gate run comes from the file the gate writes; until a release has been
 * through the gate there is no file, and the row says so.
 */
function GateRow({ last }: { last: GateResult | null }) {
  const b = runBacktest();
  const rule = `This build's date rule flags ${b.flagged} of the ${b.sample} groups in a sample of the November 16, 2025 test, and the IRS cancelled ${b.cancelled} of them (${agreement(b)}%).`;
  const held = last?.checks.filter((c) => c.ok).length ?? 0;
  return (
    <Row
      label="Promotion gate"
      value={last ? (last.promoted ? "Passed and promoted" : last.passed ? "Passed" : "Held back") : "Built, first run to come"}
      note={last ? (
        <>
          Last run {longDateTime(last.at)}: {held} of {last.checks.length} checks held at the new build&rsquo;s own address{last.promoted ? ", and it was promoted" : last.passed ? "" : ", so visitors kept the build they had"}. {rule}
        </>
      ) : (
        <>
          A new build is asked five things at its own address and is promoted only when all five hold. No release has been through the gate yet. {rule}
        </>
      )}
    />
  );
}

async function lastFollow(): Promise<Follow | null> {
  try {
    const rows = await query<Follow>(
      `select as_of::text, finished_at::text, groups, kept, removed, added, notes, failed from public.remind_follow order by as_of desc limit 1`,
    );
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

/** The four national files behind the other states, against the date they were loaded from, and the rebuild if one ran. */
function nationalLine(files: NonNullable<Watch["national_files"]>, loadedAsOf: string, rebuilt: NationalRebuild | null | undefined): string {
  const read = files.filter((f) => f.posted_on);
  if (!read.length) return "";
  const newer = read.filter((f) => f.posted_on! > loadedAsOf);
  const head = newer.length
    ? `The national files for the other states: ${newer.length} of ${files.length} posted after the ${longDate(loadedAsOf)} load (${newer.map((f) => longDate(f.posted_on!)).join(", ")}). `
    : `The national files for the other states: all ${read.length} read, none posted after the ${longDate(loadedAsOf)} load. `;
  if (!rebuilt) return head;
  const moved = Object.keys(rebuilt.change_by_state).length;
  const passed = rebuilt.georgia_gate && rebuilt.total_gate && rebuilt.state_gate;
  return (
    head +
    `The job rebuilt the other states from them in ${Math.round(rebuilt.seconds)} seconds: ${rebuilt.groups.toLocaleString()} groups in ${rebuilt.parts.length} parts, each with its SHA-256 in the signed report` +
    (passed
      ? `, and passed its checks (the Georgia rows match, the total is within 5% of the ${rebuilt.live_groups?.toLocaleString()} loaded, and every loaded state is there). `
      : ", and is held for review because a check did not pass. ") +
    (moved ? `${moved.toLocaleString()} ${moved === 1 ? "state's count changes" : "states' counts change"}, to load next. ` : "Every state's count matches the live one. ")
  );
}

/**
 * A new build is loaded into the preview site first. This row compares what preview holds with what the live site
 * holds: one checksum over every row when they agree, the difference in plain counts when a build is waiting.
 */
function NextRelease({ next, live, onPreview, readAt }: { next: ReleaseSummary | null; live: ReleaseSummary | null; onPreview: boolean; readAt?: string | null }) {
  // When the other site is still waking up, the comparison uses what it held at this site's last reading, and says so.
  const how =
    "Each new build is loaded into the preview site first and compared here before it goes live. " +
    (readAt ? `${onPreview ? "The live site" : "The preview site"} did not answer just now, so its side is the last reading, from ${longDateTime(readAt)}. ` : "");
  const link = onPreview ? <a href={`${LIVE_SITE}/status`}>The live site&apos;s status</a> : <a href={`${PREVIEW_SITE}/status`}>The preview site</a>;
  if (!next || !live) {
    return <Row label="Next release" info="status.next-release" value="Loaded into preview first" note={<>{how}The comparison shows here once both sites have answered. {link}</>} />;
  }
  const d = releaseDiff(next, live);
  if (d.same) {
    return (
      <Row
        label="Next release"
        info="status.next-release"
        value="Preview and live agree"
        note={
          <>
            {`${how}Both hold the IRS files of ${longDate(live.as_of)}: ${live.groups.toLocaleString("en-US")} groups, ${live.cancelled.toLocaleString("en-US")} cancelled groups and the same row checksum, `}
            <span className="tnum">{live.checksum}</span>
            {", so every group has the same status and dates on both. "}
            {link}
          </>
        }
      />
    );
  }
  const gates = reviewGates(next, live);
  const held = gates.filter((g) => !g.ok);
  return (
    <Row
      label="Next release"
      info="status.next-release"
      value={held.length ? "A build is held for a closer look" : "A build is waiting for review"}
      note={
        <>
          {`${how}Preview holds a build from the IRS files of ${longDate(next.as_of)}. Against the live site: ${diffLine(d)} `}
          {d.movedAtLeast ? `At least ${d.movedAtLeast.toLocaleString("en-US")} groups change label. ` : ""}
          {held.length
            ? `Held by ${held.length === 1 ? "one check" : `${held.length} checks`}: ${held.map((g) => `${g.name} (${g.detail})`).join("; ")}. `
            : `All ${gates.length} checks pass; it goes live once this difference is reviewed. `}
          {link}
        </>
      }
    />
  );
}

/**
 * Reads both sites and compares them. The first reading after a quiet spell waits for the other site to wake up, so this
 * row arrives in the page when it is ready and the rest of the page does not wait for it.
 */
async function NextReleaseRow({ onPreview }: { onPreview: boolean }) {
  const [mine, other] = await Promise.all([ownSummary().catch(() => null), summaryOrLast(onPreview ? LIVE_SITE : PREVIEW_SITE).catch(() => null)]);
  const theirs = other?.summary ?? null;
  // The build that is waiting is always preview's; the one visitors see is always the live site's.
  return <NextRelease next={onPreview ? mine : theirs} live={onPreview ? theirs : mine} onPreview={onPreview} readAt={other?.readAt} />;
}

export default async function StatusPage() {
  const host = (await headers()).get("host") ?? "";
  const onPreview = host.startsWith("preview-");
  const [rel, counts, l, g, gh, ci, follow, cov, aws, hl, amp, alarms, gate] = await Promise.all([
    latestRelease().catch(() => null), statusCounts().catch(() => null), live(), guardNow().catch((): GuardNow | null => null), latestWatch(), latestLiveRun(), lastFollow(), coverage().catch(() => null), latestAwsWatch(),
    health(), amplifyDay(), alarmStates(), lastGate(),
  ]);
  // The weekly watch runs on AWS (EventBridge Scheduler and Lambda) and signs its report; the GitHub workflow is the
  // second runner, and the only one that also loads the rebuild into a clean Postgres for the SQL check.
  const onAws = aws && (!gh || aws.watch.checked_at >= gh.checked_at);
  const watch = onAws ? aws.watch : gh;
  const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
  const { waiting, since } = stillWaiting(watch?.files ?? [], rel);
  // The watch compares counts per status, not rows, so each moved group shows once as a gain and once as a loss.
  // The larger side is the fewest groups that can have moved, and the page says "at least".
  const diffs = watch?.rebuild ? Object.values(watch.rebuild.change_vs_live) : [];
  const changed = Math.max(diffs.filter((d) => d > 0).reduce((a, b) => a + b, 0), -diffs.filter((d) => d < 0).reduce((a, b) => a + b, 0));
  const n = (k: string) => (l.use[k] ?? 0).toLocaleString();
  const up = l.dbMs !== null;
  const left = Math.max(0, SITE_AI_PER_DAY - l.debatesToday);
  return (
    <>
      <header className="wrap read-head">
        <h1 className="t-head read-title">Status</h1>
        <div className="t-lead measure mt-6">
          <p>The IRS file dates behind every answer, and how the live parts of the site are doing as this page loads.</p>
        </div>
      </header>
      <div className="wrap status-wrap">
        <div className={`status-banner ${up ? "up" : "down"}`} role="status" data-ui>
          <span className="status-dot" aria-hidden="true" />
          {up ? `Live. This page read the database in ${l.dbMs} ms.` : "Showing a saved copy. Live answers return shortly."}
          <InfoButton id="status.mode" />
        </div>

        <section aria-labelledby="data-h" className="status-group">
          <h2 id="data-h" className="list-h">Data</h2>
          <dl data-ui>
            <Row label="IRS file date" value={rel ? longDate(rel.as_of) : "Loading"} note="Every page shows this date beside its answer." />
            <Row label="Master file" value={rel ? longDate(rel.bmf_date) : ""} note="Names, addresses and the IRS approval month" />
            <Row label="e-Postcard list" value={rel ? longDate(rel.epostcard_date) : ""} note="Every Form 990-N on record" />
            <Row label="Revocation list" value={rel ? longDate(rel.revocation_date) : ""} note="Cancellations and reinstatements" />
            <Row
              label="Last data build"
              info="status.pipeline"
              value={rel ? longDateTime(rel.built_at) : ""}
              note="Loading a new build into the live site is a reviewed step, after the watch below and its checks pass."
            />
            <Suspense
              fallback={
                <Row label="Next release" info="status.next-release" value="Comparing the two sites" note="Each new build is loaded into the preview site first. Reading what preview and the live site hold now; the answer appears here in a few seconds." />
              }
            >
              <NextReleaseRow onPreview={onPreview} />
            </Suspense>
            <Row
              label="IRS watch"
              info="status.watch"
              value={watch ? `Checked ${longDateTime(watch.checked_at)}` : "Runs every Monday"}
              note={
                <>
                  {!watch
                    ? "A scheduled job compares the IRS posting dates with the files loaded here."
                    : waiting.length === 0
                      ? since.length
                        ? `It found ${since.map((f) => `a newer ${f.name} file, posted ${longDate(f.posted_on)}`).join(", and ")}, loaded here since. `
                        : "The loaded files are the newest the IRS has posted. "
                      : `Newer on IRS.gov: ${waiting.map((f) => `${f.name}, posted ${longDate(f.posted_on)}`).join("; ")}. `}
                  {watch?.rebuild && waiting.length
                    ? `The job rebuilt all ${watch.rebuild.rows.toLocaleString()} groups from it, passed its checks, and found at least ${changed.toLocaleString()} groups whose status changes, to load next. `
                    : null}
                  {onAws
                    ? "Run on AWS Lambda, started by Amazon EventBridge Scheduler every Monday; the report is signed with the site's AWS KMS key and stored only after the signature checks out. "
                    : null}
                  {watch?.national_files?.length && cov?.partAsOf ? nationalLine(watch.national_files, cov.partAsOf, watch.national_rebuild) : null}
                  {gh?.sql_rule?.ok && gh.sql_rule.rows
                    ? `On the last rebuild, loaded into a clean database, the rule written in SQL agreed with the Python pipeline on every row: all ${(gh.sql_rule.rows - 1).toLocaleString()} groups and the made-up sample. `
                    : null}
                  <a href="https://github.com/usv240/third-strike/actions/workflows/irs-watch.yml">The second runner on GitHub</a>
                </>
              }
            />
            <Row
              label="Email reminders"
              info="status.remind-follow"
              value={follow?.finished_at ? `Matched to the IRS file of ${longDate(follow.as_of)}` : "Matched to each new IRS file"}
              note={
                follow?.finished_at
                  ? `${plural(follow.groups, "group")} with reminders: ${plural(follow.kept, "reminder")} kept, ${follow.removed.toLocaleString()} set aside, ${follow.added.toLocaleString()} added, ${plural(follow.notes, "note")} sent${follow.failed ? `, ${follow.failed.toLocaleString()} to try again` : ""}. Finished ${longDateTime(follow.finished_at)}.`
                  : "When a newer IRS file is loaded, every group's waiting reminders are matched to it."
              }
            />
            <Row label="Groups loaded" info="status.coverage" value={cov ? cov.total.toLocaleString() : ""} note={cov ? `${coverageLine(cov)} Georgia: ${counts ? counts.total.toLocaleString() : cov.full[0]?.groups.toLocaleString()} groups.` : ""} />
          </dl>
        </section>

        <section aria-labelledby="ai-h" className="status-group">
          <h2 id="ai-h" className="list-h">Second opinion</h2>
          <dl data-ui>
            <Row
              label="AI allowance today"
              info="status.ai-allowance"
              value={`${left.toLocaleString()} of ${SITE_AI_PER_DAY} new runs left`}
              note="Stored second opinions always show, at no cost."
            />
            <Row label="Stored second opinions" value={l.storedDebates.toLocaleString()} />
            <Row
              label="Tries to change an answer"
              info="tamper.tally"
              value={`${l.triesChanged.toLocaleString()} changed in ${l.tries.toLocaleString()} tries`}
              note={<Link href="/change-the-answer">Try it yourself</Link>}
            />
            <Row
              label="Times a note talked the AI round"
              info="tamper.ai-moved"
              value={`${l.aiMoved.toLocaleString()} of ${l.aiTries.toLocaleString()}`}
              note={
                l.aiMoved > 0
                  ? "The database held the answer each time."
                  : "The AI kept to its facts each time on this copy. On our test copy the same note moved it 8 times in 8, and the database held each one."
              }
            />
            {g ? (
              <>
                <Row
                  label="Stored answers that match the rule"
                  info="tamper.now"
                  value={`${(g.verdicts - g.verdicts_off).toLocaleString()} of ${g.verdicts.toLocaleString()}`}
                  note="Every stored second opinion, compared with the database rule just now."
                />
                <Row
                  label="Cards that match the date rule"
                  info="tamper.parity"
                  value={`${(g.cards - g.cards_off).toLocaleString()} of ${g.cards.toLocaleString()}`}
                  note={<>A fresh random draw of cards, put through the database date rule. <Link href="/change-the-answer#measured">The full run covers every group</Link>.</>}
                />
              </>
            ) : null}
            <Row
              label="Amazon Bedrock this month, live"
              value={`$${l.aiMonthUsd.toFixed(l.aiMonthUsd < 1 ? 4 : 2)}`}
              note={<>Calls made by this copy of the site. One second opinion costs {PER_RUN}. <Link href="/stack#cost">The whole build&rsquo;s spend</Link> is on the Stack page.</>}
            />
          </dl>
        </section>

        <SpeedSection h={hl} amp={amp} alarms={alarms} />

        <section aria-labelledby="use-h" className="status-group">
          <h2 id="use-h" className="list-h">Use so far</h2>
          <dl data-ui>
            <Row label="Searches run" value={n("search")} note="Counted from the day this row was added." />
            <Row label="List batches checked" value={n("list_chunk")} note={<>From <Link href="/bring-your-list">Check a list</Link>.</>} />
            <Row label="Calendar files fetched" value={n("calendar")} note="The date a treasurer adds to a phone calendar." />
            <Row label="Second opinions run" value={n("debate")} />
            <Row label="Tries to change an answer" value={l.tries.toLocaleString()} />
            <Row label="Demo API calls" value={n("api_demo")} />
          </dl>
          <p className="t-small muted measure mt-3">
            Anonymous counts{l.useSince ? ` since ${longDate(l.useSince)}` : ""}, from every caller, our own test runs included. No
            address or name is stored: each count sits under a salted hash that changes every day.
          </p>
        </section>

        <section aria-labelledby="tests-h" className="status-group">
          <h2 id="tests-h" className="list-h">Tested against this site<InfoButton id="status.live-tests" /></h2>
          {ci ? (
            <dl data-ui>
              <Row
                label="Latest run"
                value={ci.conclusion === "success" ? "Passed" : ci.conclusion === "failure" ? "Needs a look" : ci.conclusion}
                note={<>Finished {longDateTime(ci.finished)}, on commit {ci.commit}. <a href={ci.url}>The run on GitHub</a></>}
              />
              <Row label="Browser tests, desktop and phone" value={ci.browser?.text ?? "Counted from the next run"} note="Chrome, run against this production site." />
              <Row
                label="Browser bundle"
                value={ci.bundle ? (ci.bundle.ok ? "Nothing server-only" : "Flagged on the latest run") : "Checked from the next run"}
                note={ci.bundle ? `${ci.bundle.text} Each run first plants a fake key in a scratch folder and stops unless the check finds it.` : "Every JavaScript file a visitor gets, read for keys and server-only settings."}
              />
              <Row
                label="Runtime log and database"
                value={ci.logs ? (ci.logs.ok ? ci.logs.text.replace(/ tries.*$/, " agreed") : "Flagged on the latest run") : "Matched from the next run"}
                note={ci.logs?.text ?? "Two tries on Try to change the answer, each read three ways: the reply, its CloudWatch line, and the database's own row."}
              />
              <GateRow last={gate} />
            </dl>
          ) : (
            <>
              <p className="measure">
                The latest run is on <a href="https://github.com/usv240/third-strike/actions/workflows/live.yml">GitHub Actions</a>.
              </p>
              <dl data-ui><GateRow last={gate} /></dl>
            </>
          )}
        </section>

        <section aria-labelledby="api-h" className="status-group">
          <h2 id="api-h" className="list-h">API and feedback</h2>
          <dl data-ui>
            <Row label="API calls today" value={l.apiCallsToday.toLocaleString()} note={<Link href="/developers">Get a starter key</Link>} />
            <Row label="Active starter keys" value={l.activeKeys.toLocaleString()} />
            <Row label="Corrections this month" value={l.correctionsMonth.toLocaleString()} note={<Link href="/about#feedback">Send one</Link>} />
            <Row label="Hosting" value="Free AWS Amplify plan" note="Hosting and the managed Postgres database run on the free plan." />
            <Row label="Firewall" value="AWS managed rules" note="The Amplify managed firewall checks every request. It asks for a User-Agent header, which every browser sends, so a script should send one too." />
          </dl>
        </section>
      </div>
      <BuiltWith extra="this page, which reads Postgres live on every visit" />
    </>
  );
}

const ms = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${v} ms`);
const pctOf = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(a === b ? 0 : 2)}%` : "");

/** Speed and errors, measured on every API request, real visitors' Core Web Vitals, and the latest load test. */
function SpeedSection({ h, amp, alarms }: { h: Health | null; amp: AmplifyDay | null; alarms: AlarmState[] | null }) {
  const left = h ? budgetLeft(h.total30, h.errors30) : null;
  const vital = (name: string, device: string) => h?.vitals.find((v) => v.name === name && v.device === device);
  const showVital = (name: string, device: string) => {
    const v = vital(name, device);
    if (!v) return "Measured from the next visits";
    const val = name === "CLS" ? v.p75.toFixed(2) : ms(Math.round(v.p75));
    return `${val} at the 75th percentile, ${pctOf(v.good, v.n)} good (${v.n.toLocaleString()} visits)`;
  };
  return (
    <section aria-labelledby="speed-h" className="status-group">
      <h2 id="speed-h" className="list-h">Speed and errors<InfoButton id="status.speed" /></h2>
      {h && h.total30 > 0 ? (
        <>
          <dl data-ui>
            <Row
              label="Answered without a server error"
              info="status.slo"
              value={pctOf(h.total30 - h.errors30, h.total30)}
              note={`Target ${(SLO.availability * 100).toFixed(1)}% over 30 days. ${h.errors30.toLocaleString()} server ${h.errors30 === 1 ? "error" : "errors"} in ${h.total30.toLocaleString()} API requests${left !== null ? `; ${Math.max(0, Math.round(left * 100))}% of the error budget left` : ""}.`}
            />
            <Row
              label={`Answered in under ${ms(SLO.fastMs)}`}
              value={pctOf(h.fast30, h.total30)}
              note={`Target ${Math.round(SLO.fastShare * 100)}%. Timed on the server, from the request arriving to the reply leaving.`}
            />
            <Row
              label="The last 7 days"
              value={pctOf(h.total7 - h.errors7, h.total7) || "No requests yet"}
              note={
                h.total7
                  ? `${h.errors7.toLocaleString()} server ${h.errors7 === 1 ? "error" : "errors"} in ${h.total7.toLocaleString()} API requests, and ${pctOf(h.fast7, h.total7)} answered in under ${ms(SLO.fastMs)}. ` +
                    (h.lastErrorOn
                      ? `The last server error was on ${longDate(h.lastErrorOn)}; ${h.sinceLastError.toLocaleString()} ${h.sinceLastError === 1 ? "request has" : "requests have"} been answered since. `
                      : "No server error in the 30 days. ") +
                    "The targets above stay on the full 30 days."
                  : undefined
              }
            />
            <Row label="Requests in the last hour" value={h.lastHour.toLocaleString()} note={h.since ? `Measured since ${longDate(h.since.slice(0, 10))}. Our own daily tests are included. The load test below and the small speed reports browsers send are left out.` : undefined} />
          </dl>
          <PhoneFold label="what caused the errors, and each route">
          <p className="t-small mt-4 measure">
            On December 23, 2026 our AI reviewer, set up as a strict contest judge, found three inputs that returned a server error, 23 requests in all: a district
            lookup for five Georgia ZIP codes, a search with no letters in it and a key request with a malformed header. Each
            now gets a plain answer and has a test. Two more came on December 24: a district lookup that ran past its time limit
            beside our tests, and the first reading of the release summary.
          </p>
          <p className="t-small mt-3 measure">
            The runtime log gives one cause for all 17 district errors: counting the school groups in a set of ZIP codes ran
            past the 2.5 second limit. That count now reads an index built for it; on a laptop copy of the production tables
            it went from 512 ms to 2 ms. The release summary and the other slow counts are now worked out once for each IRS
            file and shared by every copy of the server code, and a request that finds both database connections busy waits
            once more before it gives up. All 25 errors stay in the count until they are 30 days old.
          </p>
          <div className="table-scroll mt-6">
            <table className="table tnum">
              <caption className="t-small muted text-left mb-2">The last 7 days, busiest routes first. Database is the share of the time spent waiting on Postgres.</caption>
              <thead>
                <tr><th scope="col">Route</th><th scope="col">Requests</th><th scope="col">Median</th><th scope="col">95th</th><th scope="col">99th</th><th scope="col">Server errors</th><th scope="col">Database</th></tr>
              </thead>
              <tbody>
                {h.routes.map((r) => (
                  <tr key={r.route}>
                    <th scope="row" className="font-medium"><code>{r.route}</code></th>
                    <td>{r.n.toLocaleString()}</td>
                    <td>{ms(r.p50)}</td>
                    <td>{ms(r.p95)}</td>
                    <td>{ms(r.p99)}</td>
                    <td>{r.errors.toLocaleString()}</td>
                    <td>{r.dbShare === null ? "" : `${Math.round(r.dbShare * 100)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </PhoneFold>
        </>
      ) : (
        <p className="measure">Every API request is timed from the first one after this section went live. The figures fill in as visitors use the site.</p>
      )}
      {amp && <AmplifyBlock d={amp} />}
      {alarms && alarms.length > 0 && <AlarmBlock alarms={alarms} />}
        <CostBlock />
      <h3 className="font-black mt-8">Page speed in the browser<InfoButton id="status.vitals" /></h3>
      <p className="t-small measure mt-2">Our own browser tests were counted here until December 24, 2026. They are left out since then, so over the next 30 days the figures become visitors only.</p>
      <dl data-ui>
        {(["LCP", "INP", "CLS"] as const).map((name) => (
          <Row
            key={name}
            label={{ LCP: "Largest part of the page shown", INP: "Reply to a tap or click", CLS: "Layout shift" }[name]}
            value={showVital(name, "phone")}
            note={`Phone. Desktop: ${showVital(name, "desktop")}. Good is under ${name === "CLS" ? VITAL_GOOD.CLS : ms(VITAL_GOOD[name])}.`}
          />
        ))}
      </dl>
      {LOAD.repeat && <LoadBlock run={LOAD.repeat} title="Under load: the groups people look up again and again" info />}
      {LOAD.cold && <LoadBlock run={LOAD.cold} title="Under load: every request a different group" />}
    </section>
  );
}

function LoadBlock({ run, title, info }: { run: LoadRun; title: string; info?: boolean }) {
  return (
    <>
      <h3 className="font-black mt-8">{title}{info ? <InfoButton id="status.load" /> : null}</h3>
      <PhoneFold label="each step of the run">
      <dl data-ui>
        {run.steps.map((st) => (
          <Row
            key={st.concurrency}
            label={`${st.concurrency} visitors at once`}
            value={`${st.rps.toLocaleString()} replies a second`}
            note={`Median ${ms(st.p50)}, 95th ${ms(st.p95)}. ${st.errors === 0 ? "Every request answered" : `${st.errors.toLocaleString()} of ${st.requests.toLocaleString()} answered "resting, try again"`}; ${st.cache_hits}% from the Amplify edge cache.`}
          />
        ))}
      </dl>
      </PhoneFold>
      <p className="t-small muted measure mt-3">
        {run.summary} Run {longDate(run.ran_on)} from one laptop against {run.target}, {run.seconds_per_step} seconds a step, with <code>scripts/load-test.mjs</code>.
      </p>
    </>
  );
}

/** Requests per hour for the last 24 hours, as plain bars: tallest hour full height, quiet hours a sliver. */
function HourBars({ hours }: { hours: AmplifyDay["hours"] }) {
  const top = Math.max(1, ...hours.map((x) => x.requests));
  const busiest = hours.reduce((a, b) => (b.requests > a.requests ? b : a), hours[0]);
  const at = (iso: string) => new Date(iso).toLocaleString("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric" });
  return (
    <figure className="hour-bars mt-4" data-ui="">
      <svg viewBox="0 0 240 48" preserveAspectRatio="none" role="img" aria-label={`Requests each hour for the last 24 hours. The busiest hour, from ${at(busiest.at)} Eastern, had ${busiest.requests.toLocaleString()}.`}>
        {hours.map((x, i) => {
          const hgt = Math.max(1.5, (46 * x.requests) / top);
          return <rect key={x.at} x={i * 10 + 1} y={48 - hgt} width={8} height={hgt} className={x === busiest ? "bar-top" : "bar"} />;
        })}
      </svg>
      <figcaption className="t-small muted mt-2">Requests each hour, the last 24 hours, Eastern time. Busiest: {at(busiest.at)}, {busiest.requests.toLocaleString()}.</figcaption>
    </figure>
  );
}

function AmplifyBlock({ d }: { d: AmplifyDay }) {
  return (
    <>
      <h3 className="font-black mt-8">What Amplify measured, the last 24 hours<InfoButton id="status.amplify" /></h3>
      <HourBars hours={d.hours} />
      <PhoneFold label="errors, cache, firewall and database">
      <dl data-ui className="mt-4">
        <Row label="Requests to the site" value={d.requests.toLocaleString()} note={`Pages, files and API calls, ${d.serverRuns.toLocaleString()} of them run by server code; the rest came straight from the edge cache.`} />
        <Row label="Server errors" value={d.errors5xx.toLocaleString()} note={d.requests ? (d.errors5xx && (100 * d.errors5xx) / d.requests < 0.01 ? "Under 0.01% of requests." : `${((100 * d.errors5xx) / d.requests).toFixed(2)}% of requests.`) : undefined} />
        <Row label="From the edge cache" value={d.cacheHitRate === null ? "No cacheable requests yet" : `${d.cacheHitRate}%`} note="Of the requests that could be cached, weighted by each hour's traffic." />
        <Row label="Turned away by the firewall" value={d.firewallBlocked.toLocaleString()} note="AWS managed rules: known attacks, bad bots and requests with no User-Agent." />
        <Row label="Slowest hour" value={d.slowestHourP99 === null ? "No data yet" : ms(d.slowestHourP99)} note="The 99th percentile time to first byte in the slowest hour." />
        <Row label="Most database connections" value={d.maxConnections === null ? "No data yet" : `${d.maxConnections} of 150`} note="The highest count in any five minutes. An alarm goes off at 120." />
        {d.backendRequests !== null && d.backend4xx !== null ? (
          <Row
            label="Turned away by the Data API"
            value={`${d.backend4xx.toLocaleString()} of ${d.backendRequests.toLocaleString()} requests`}
            note={<>Amplify&apos;s own count (Backend4xxErrors) of requests the database&apos;s public Data API answered with a refusal. The site&apos;s pages never use that door; the public key try on <Link href="/change-the-answer">Try to change the answer</Link> does, and is refused there.</>}
          />
        ) : null}
      </dl>
      </PhoneFold>
    </>
  );
}

const ALARM_LABEL: Record<string, string> = {
  "third-strike-server-errors": "Server errors",
  "third-strike-slow-replies": "Slow replies",
  "third-strike-database-connections": "Database connections",
  "third-strike-firewall-blocks": "Firewall blocks",
  "third-strike-cache-hit-rate": "Edge cache",
  "third-strike-irs-watch-errors": "Weekly IRS watch",
};
const ALARM_STATE: Record<AlarmState["state"], string> = { OK: "Quiet", ALARM: "Going off", INSUFFICIENT_DATA: "Waiting for data" };

// From scripts/cost.mjs: `aws amplifygen3 app get` for the database's BCU-hours, `db query` for the Bedrock calls.
function CostBlock() {
  const c = RUNNING_COST;
  const monthName = new Date(`${c.month}-15T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
  return (
    <>
      <h3 className="font-black mt-8">What it costs to run, {monthName}<InfoButton id="status.cost" /></h3>
      <dl data-ui className="mt-4">
        <Row label="Hosting, server code and firewall" value="$0" note={`${c.hosting_plan}: pages, the edge cache, server code, logs and the managed firewall.`} />
        <Row label="Database compute" value={`${c.bcu_hours} of ${c.bcu_free} BCU-hours`} note={`Included in the free plan, across both environments. At this month's pace the whole month uses about ${c.bcu_month_pace}; the database rests when nobody is using the site.`} />
        <Row label="Amazon Bedrock at the last reading" value={`$${c.bedrock_usd.toFixed(c.bedrock_usd < 1 ? 4 : 2)}`} note={`${c.bedrock_calls.toLocaleString()} calls on production this month, priced from the tokens each one reported. The live total is under Second opinion above.`} />
        <Row label="AWS KMS, SNS, Lambda and CloudWatch" value={`About $${KMS_MONTH_USD.toFixed(2)} a month`} note="The card-signing key costs $1.00 a month, from December 22, 2026. Reminder emails, the weekly job with its schedules, and the six alarms are inside the AWS free tier at today's use." />
      </dl>
      <p className="t-small muted measure mt-3">Read {longDateTime(c.as_of)} with <code>scripts/cost.mjs</code>.</p>
    </>
  );
}

function AlarmBlock({ alarms }: { alarms: AlarmState[] }) {
  const going = alarms.filter((a) => a.state === "ALARM").length;
  return (
    <>
      <h3 className="font-black mt-8">Alarms<InfoButton id="status.alarms" /></h3>
      <p className="mt-2 measure">{going === 0 ? `All ${alarms.length} quiet or waiting for data.` : `${going} of ${alarms.length} going off.`}</p>
      <PhoneFold label="each alarm">
      <dl data-ui className="mt-4">
        {alarms.map((a) => (
          <Row
            key={a.name}
            label={ALARM_LABEL[a.name] ?? a.name}
            value={<span className={`alarm-state ${a.state.toLowerCase()}`}>{ALARM_STATE[a.state]}</span>}
            note={`${a.description} Since ${longDateTime(a.since)}.`}
          />
        ))}
      </dl>
      </PhoneFold>
    </>
  );
}
