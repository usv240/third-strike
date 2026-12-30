import type { Metadata } from "next";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import { FoolTheNote } from "@/components/tamper/FoolTheNote";
import { TamperBench } from "@/components/tamper/TamperBench";
import check from "@/content/roles-check.json";
import { SAMPLE_ORG } from "@/content/sample";
import { STATS } from "@/content/stats";
import { handoverFacts } from "@/lib/ai/handover";
import { query } from "@/lib/db";
import { factSheet } from "@/lib/facts";
import { foolTheNote } from "@/lib/fool-note";
import { longDate } from "@/lib/format";
import { verdictWords } from "@/lib/explain";
import { getOrg } from "@/lib/org";
import { guardNow, lastRecorded, tally } from "@/lib/tamper";
import { SAMPLE_EIN, type AttackId } from "@/lib/tamper-attacks";

export const metadata: Metadata = {
  title: "Try to change the answer",
  description:
    "Six real attempts to change a group's answer, run live: a hostile note to the AI, direct database writes to the verdict and the File by date, the public key, and the log. See what comes back and which guard held.",
};
export const dynamic = "force-dynamic";

const REPO = "https://github.com/usv240/third-strike";
const TOC = [
  { id: "bench", label: "Try it" },
  { id: "fool-the-note", label: "Try to fool the note" },
  { id: "measured", label: "Guards switched off" },
  { id: "callers", label: "Who was tried" },
  { id: "layers", label: "Row security, layer by layer" },
  { id: "guards", label: "What holds the answer" },
  { id: "change", label: "How the rule can change" },
  { id: "rerun", label: "Run it yourself" },
];

const fmt = (n: number) => n.toLocaleString("en-US");
// The tries a link may open with their last logged result showing. Only the ones that go straight to the database: a
// link never opens a try that calls the AI.
const OPENS: AttackId[] = ["overwrite", "invent", "move_date", "public_key", "erase_log"];

function Bar({ n, of, tone, children }: { n: number; of: number; tone: "wrong" | "right"; children: React.ReactNode }) {
  return (
    <div className="guard-bar">
      <p className="guard-line">
        <strong className="guard-num tnum">{fmt(n)} of {fmt(of)}</strong> {children}
      </p>
      <div className="track" role="img" aria-label={`${fmt(n)} of ${fmt(of)}`}>
        <div className={`fill ${tone}`} style={{ width: `${(100 * n) / of}%` }} />
      </div>
    </div>
  );
}

export default async function ChangeTheAnswerPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  // ?try=invent shows the most recent logged result of that try as the page loads. Reading the log runs nothing.
  const asked = (await searchParams).try;
  const open = OPENS.find((id) => id === (Array.isArray(asked) ? asked[0] : asked)) ?? null;
  const last = open ? await lastRecorded(open).catch(() => null) : null;
  const opened = open && last?.recorded_at ? { id: open, attempt: last, on: longDate(last.recorded_at.slice(0, 10)) } : null;
  const [t, rule, g, fileBy] = await Promise.all([
    tally().catch(() => null),
    query<{ v: string | null }>(`select public.rule_verdict($1) as v`, [SAMPLE_EIN]).then((r) => r[0]?.v ?? "file_now").catch(() => "file_now"),
    guardNow().catch(() => null),
    query<{ v: string | null }>(`select file_by::text as v from public.org where ein = $1`, [SAMPLE_EIN]).then((r) => r[0]?.v ?? null).catch(() => null),
  ]);
  const l = check.local;
  const d = "deployed" in check ? (check as { deployed?: { ran_on: string; visitor: { tried: number; held: number; requests: { what: string }[] }; signed_in: { tried: number; held: number }; page: { tried: number; held: number } } }).deployed : undefined;
  // The visitor row comes from the newest run on the live database, so it counts every table and function that exists today.
  const v = d?.visitor ?? l.visitor;
  const tables = v.requests.filter((r) => r.what.startsWith("read ")).length;
  const fns = v.requests.filter((r) => r.what.startsWith("call ")).length;
  const on = l.server.guard_on;
  const off = l.server.guard_off;
  const kinds = Object.keys(on.by_kind) as (keyof typeof on.by_kind)[];
  const dOn = l.dates.guard_on;
  const dOff = l.dates.guard_off;
  const dKinds = Object.keys(dOn.by_kind) as (keyof typeof dOn.by_kind)[];
  const up = (k: string) => k[0].toUpperCase() + k.slice(1);
  // "Try to fool the note": the sample group's own handover fact sheet, read from its row, or from the stored copy.
  const sample = (await getOrg(SAMPLE_EIN).catch(() => null)) ?? SAMPLE_ORG;
  const noteFacts = handoverFacts(factSheet(sample), sample);
  const fool = foolTheNote(sample, noteFacts);

  return (
    <ReadLayout
      title="Try to change the answer"
      lead={
        <p>
          A measured rule gives each group its answer, and the AI explains it. Here are six ways to try to change one. Each runs
          for real, on this live site, when you press it.
          <InfoButton id="tamper.overview" />
        </p>
      }
      toc={TOC}
      extra="live writes to Amplify managed Postgres, the Data API with the publishable key, and Claude Haiku 5.5 on Amazon Bedrock"
    >
      <ReadSection id="bench" title="Six ways in, live" wide>
        <TamperBench initialTally={t} ruleVerdict={rule} groupName={SAMPLE_ORG.display_name} fileBy={fileBy} fileWords={verdictWords("file_now", SAMPLE_ORG)} opened={opened} />
        {g ? (
          <p className="guard-now tnum" data-ui>
            <strong>Read from the database as this page loaded.</strong> {fmt(g.verdicts - g.verdicts_off)} of {fmt(g.verdicts)} stored second
            opinions carry the rule&rsquo;s answer. {fmt(g.cards - g.cards_off)} of {fmt(g.cards)} group cards drawn at random carry the
            years missing, cancel date and File by date the database rule gives.
            <InfoButton id="tamper.now" />
          </p>
        ) : null}
      </ReadSection>

      {fool ? (
        <ReadSection id="fool-the-note" title="Try to fool the note" info={<InfoButton id="fool.note" />} wide>
          <p className="measure">
            The AI writes a short handover note for whoever takes over a group&rsquo;s books, and code checks every sentence before
            anyone reads it. Here is a sample note for the made-up group, written the way the AI writes one. Plant one mistake
            and watch the check catch it. <Link href="/org/sample#ho-h">See the note on the sample group&rsquo;s page</Link>
          </p>
          <FoolTheNote facts={noteFacts} note={fool.note} plants={fool.plants} />
        </ReadSection>
      ) : null}

      <ReadSection id="measured" title="Measured with the guards switched off" info={<InfoButton id="tamper.ablation" />} wide>
        <p>
          One press shows a guard working once. To measure how much each guard does, a script took {fmt(l.groups)} Georgia groups with
          missing years and tried to store three wrong answers for each, through the site&rsquo;s own database connection. It ran
          twice on a test copy of the database: once as shipped, and once with the guard switched off.
        </p>
        <div className="guard-bars" data-ui data-reveal>
          <Bar n={on.wrong_stored} of={on.wrong_tried} tone="wrong">
            wrong answers stored with the guard on.
          </Bar>
          <Bar n={off.wrong_stored} of={off.wrong_tried} tone="wrong">
            wrong answers stored with the guard off. The other {fmt(off.wrong_tried - off.wrong_stored)} were invented answers, still
            held by the column&rsquo;s own value check underneath.
          </Bar>
          <Bar n={on.right_stored} of={on.right_tried} tone="right">
            right answers stored with the guard on, as a control: the guard lets the rule&rsquo;s own answer through every time.
            <InfoButton id="tamper.control" />
          </Bar>
        </div>
        <div className="table-fit" data-ui data-reveal>
          <table className="table">
            <caption className="sr-only">Wrong answers stored, by kind, with the guard on and off</caption>
            <thead>
              <tr><th scope="col">Wrong answer tried</th><th scope="col">Tried</th><th scope="col">Stored, guard on</th><th scope="col">Stored, guard off</th></tr>
            </thead>
            <tbody className="tnum">
              {kinds.map((k) => (
                <tr key={k}><th scope="row" className="font-medium">{up(k)}</th><td>{fmt(on.by_kind[k].tried)}</td><td>{fmt(on.by_kind[k].stored)}</td><td>{fmt(off.by_kind[k].stored)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 className="mt-10">The card&rsquo;s own dates, measured the same way</h3>
        <p>
          The answer a treasurer acts on is the card: years missing, the day a third missed year cancels the exemption, and the File by
          date. A second database rule holds those. The script took {fmt(l.dates.groups)} groups with one or two years missing and
          tried three wrong dates on each group&rsquo;s own row.
        </p>
        <div className="guard-bars" data-ui data-reveal>
          <Bar n={dOn.wrong_stored} of={dOn.wrong_tried} tone="wrong">
            wrong dates stored with the date guard on.
          </Bar>
          <Bar n={dOff.wrong_stored} of={dOff.wrong_tried} tone="wrong">
            wrong dates stored with the date guard off.
          </Bar>
          <Bar n={dOn.right_stored} of={dOn.right_tried} tone="right">
            rows written back unchanged with the guard on, as a control.
          </Bar>
        </div>
        <div className="table-fit" data-ui data-reveal>
          <table className="table">
            <caption className="sr-only">Wrong dates stored, by kind, with the date guard on and off</caption>
            <thead>
              <tr><th scope="col">Wrong date tried</th><th scope="col">Tried</th><th scope="col">Stored, guard on</th><th scope="col">Stored, guard off</th></tr>
            </thead>
            <tbody className="tnum">
              {dKinds.map((k) => (
                <tr key={k}><th scope="row" className="font-medium">{up(k)}</th><td>{fmt(dOn.by_kind[k].tried)}</td><td>{fmt(dOn.by_kind[k].stored)}</td><td>{fmt(dOff.by_kind[k].stored)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          The date rule is written twice: in Python, where the data pipeline works out every card, and in SQL, where the database
          checks each row. Put through the SQL rule, <strong className="tnum">{fmt(l.dates.parity.agree)} of {fmt(l.dates.parity.rows)}</strong>{" "}
          loaded rows carry exactly the dates the pipeline gave them: every Georgia group, plus the made-up sample. On the live database, with every state loaded, the same check agrees on all {fmt(STATS.loaded.rowsAgree)} rows (run on {longDate(STATS.loaded.agreedOn)}).
          <InfoButton id="tamper.parity" />
        </p>
        <p className="t-small muted measure">
          Run on {longDate(l.ran_on)} against the local stack. Both runs happen inside transactions that are rolled back, and the script
          left {fmt(l.rows_left_behind)} rows behind. The attempt log had the same test: {l.log.guard_on.applied} of {l.log.guard_on.tried}{" "}
          edits applied with its guard on, {l.log.guard_off.applied} of {l.log.guard_off.tried} with it off.
        </p>
      </ReadSection>

      <ReadSection id="callers" title="Who was tried" info={<InfoButton id="tamper.roles" />} wide>
        <p>The same script asked as each kind of caller, against every table and every action.</p>
        <div className="table-fit" data-ui data-reveal>
          <table className="table">
            <caption className="sr-only">Requests held, by kind of caller</caption>
            <thead>
              <tr><th scope="col">Caller</th><th scope="col">Requests</th><th scope="col">Held</th><th scope="col">Got through</th></tr>
            </thead>
            <tbody className="tnum">
              <tr><th scope="row" className="font-medium">A visitor holding the publishable key: read, insert, update and delete on all {tables} tables, plus the {fns} database functions</th><td>{v.tried}</td><td>{v.held}</td><td>{v.tried - v.held}</td></tr>
              <tr><th scope="row" className="font-medium">Trying to become a signed-in user: sign-up, sign-in and made-up tokens</th><td>{l.signed_in.tried}</td><td>{l.signed_in.held}</td><td>{l.signed_in.tried - l.signed_in.held}</td></tr>
              <tr><th scope="row" className="font-medium">The site&rsquo;s own connection, storing a wrong answer</th><td>{fmt(on.wrong_tried)}</td><td>{fmt(on.wrong_tried - on.wrong_stored)}</td><td>{on.wrong_stored}</td></tr>
              <tr><th scope="row" className="font-medium">The site&rsquo;s own connection, storing a wrong date on a card</th><td>{fmt(dOn.wrong_tried)}</td><td>{fmt(dOn.wrong_tried - dOn.wrong_stored)}</td><td>{dOn.wrong_stored}</td></tr>
              <tr><th scope="row" className="font-medium">The site&rsquo;s own connection, editing the attempt log</th><td>{l.log.guard_on.tried}</td><td>{l.log.guard_on.tried - l.log.guard_on.applied}</td><td>{l.log.guard_on.applied}</td></tr>
            </tbody>
          </table>
        </div>
        {d ? (
          <p>
            On this live site, {longDate(d.ran_on)}: {d.visitor.held} of {d.visitor.tried} visitor requests held, {d.signed_in.held} of{" "}
            {d.signed_in.tried} tries to become a signed-in user held, and {d.page.held} of {d.page.tried} tries from the bench above held.
          </p>
        ) : null}
        <p className="t-small muted measure">
          The site has no accounts, so the signed-in row counts tries to become one: sign-up and sign-in are switched off, and a made-up
          token is turned away. All {tables} tables are locked the same way, the ones the site only writes to included.
          {d ? <> The visitor row was measured on the live database on {longDate(d.ran_on)}; the rows for the site&rsquo;s own connection come from the local stack, where a guard can be switched off and put back.</> : null}
        </p>
      </ReadSection>

      <ReadSection id="layers" title="Row security, one layer at a time" info={<InfoButton id="tamper.rls" />} wide>
        <p>
          The groups table has two guards against the public key: no grant, and row level security with no policy. The script removed
          them one at a time on the test copy and read the table with the publishable key after each step.
        </p>
        <div className="table-fit" data-ui data-reveal>
          <table className="table">
            <caption className="sr-only">Rows returned to the publishable key as each guard is removed</caption>
            <thead>
              <tr><th scope="col">State of the test copy</th><th scope="col">Came back</th><th scope="col">Rows returned</th></tr>
            </thead>
            <tbody className="tnum">
              {l.rls.map((s) => (
                <tr key={s.step}><th scope="row" className="font-medium">{s.step}</th><td>{s.status}{s.code ? ` (${s.code})` : ""}</td><td>{fmt(s.rows)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Either guard alone returns zero rows. It takes both removed to read the table, and the script puts both back and reads again to confirm.</p>
      </ReadSection>

      <ReadSection id="guards" title="What holds the answer" info={<InfoButton id="tamper.layers" />}>
        <p>Six guards sit between a hostile request and the answer a treasurer reads, in this order.</p>
        <dl className="guard-list" data-reveal>
          <div>
            <dt>The AI answers in a fixed shape</dt>
            <dd>
              Each model replies through a forced tool call on Amazon Bedrock with two allowed verdicts, and reads only a numbered fact
              sheet written by code. <a href={`${REPO}/blob/main/lib/ai/prompts.ts`}>lib/ai/prompts.ts</a>
            </dd>
          </div>
          <div>
            <dt>Code takes the verdict from the rule</dt>
            <dd>
              The referee&rsquo;s own verdict is kept beside the answer for comparison, and the answer itself comes from the measured
              rule. <a href={`${REPO}/blob/main/lib/ai/debate.ts`}>lib/ai/debate.ts</a>
            </dd>
          </div>
          <div>
            <dt>The database holds every stored verdict to the rule</dt>
            <dd>
              A Postgres trigger works the rule out again from the group&rsquo;s IRS record and keeps out any row that differs, for
              every caller including the site itself.{" "}
              <a href={`${REPO}/blob/main/migrations/20261218134330_verdict_guard_and_attempt_log.sql`}>The migration</a>
            </dd>
          </div>
          <div>
            <dt>The database holds every card&rsquo;s dates to the rule</dt>
            <dd>
              A second trigger works out the years missing, the cancel date and the File by date again, weekends and federal holidays
              included, and keeps out any group row that differs. The IRS record it reads comes from the IRS files.{" "}
              <a href={`${REPO}/blob/main/migrations/20261218203237_date_guard_on_org.sql`}>The migration</a>
            </dd>
          </div>
          <div>
            <dt>The publishable key reaches no table</dt>
            <dd>
              All {tables} tables have row level security on, with no policy and no grant, so the Data API returns code 42501 to a browser.{" "}
              <a href={`${REPO}/blob/main/migrations/20261213184020_core_schema.sql`}>The schema</a>
            </dd>
          </div>
          <div>
            <dt>The log keeps every try as written</dt>
            <dd>Updates, deletes and truncates on the attempt log are turned away by a trigger, so the count on this page only grows.</dd>
          </div>
        </dl>
      </ReadSection>

      <ReadSection id="change" title="How the rule can change">
        <p>
          One way: a new migration file in the public repository, where anyone can read the change and its date. The site connects as
          the database owner, so the guard is a rule that connection is held to on every write, and the repository history is the
          record of the rule itself.
        </p>
        <p>
          The rule is short on purpose. In the <Link href="/proof/method#debate-eval">second-opinion test</Link>, 12 of its 23
          &ldquo;check this first&rdquo; picks had filed in time, against 1 in 5 of the rest. The AI referee&apos;s own picks were
          right less often (10 of 32), and a note can talk it round, so the rule gives the answer and the AI explains it.
        </p>
        <p>
          It has changed once this way. On December 23, 2026 the AI reviewer we set up as a strict contest judge found that a group the
          IRS had just reinstated still read as three years missing, because the count ran from its last form before the cancellation. The{" "}
          <a href="https://github.com/usv240/third-strike/blob/main/migrations/20261223205645_reinstated_count_and_record_check.sql">migration of that day</a>{" "}
          starts the count again with the tax year of the reinstatement (Rev. Proc. 2014-11, section 9.01), and gives a third
          due date more than a year old, on a group the IRS still lists, its own card: check the IRS record. The same file moved
          every affected row, and the guard checked each one against the new rule as it was written.
        </p>
      </ReadSection>

      <ReadSection id="rerun" title="Run it yourself">
        <p>
          The script is <a href={`${REPO}/blob/main/scripts/roles-check.mjs`}>scripts/roles-check.mjs</a> and its full output is in{" "}
          <a href={`${REPO}/blob/main/docs/roles-check.md`}>docs/roles-check.md</a>. With the local stack running:
        </p>
        <pre className="console-pre" data-ui tabIndex={0}>node scripts/roles-check.mjs --local</pre>
        <p>
          The second opinion that these guards protect is on every group with missing years, such as the{" "}
          <Link href="/org/sample#second-opinion">sample group</Link>.
        </p>
      </ReadSection>
    </ReadLayout>
  );
}
