import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { PhoneFold } from "@/components/read/PhoneFold";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import { ArchDiagram } from "@/components/stack/ArchDiagram";
import EVAL from "@/content/debate-eval.json";
import ROLES from "@/content/roles-check.json";
import { STATS, fmt } from "@/content/stats";
import { coverage, coverageLine, PART_RULE } from "@/lib/coverage";
import { longDate } from "@/lib/format";
import { cancelledCounts } from "@/lib/release";
import { COST, PER_RUN } from "@/content/cost";
import { DEPLOY } from "@/content/deploy-timed";

export const metadata: Metadata = {
  title: "How it is built",
  description: "The AWS services behind Third Strike, what each does here, how the AWS Agent Toolkit built it, and what it costs to run.",
};

const REPO = "https://github.com/usv240/third-strike";
const TOC = [
  { id: "one-sentence", label: "In one sentence" },
  { id: "jobs", label: "Each service, one job" },
  { id: "picture", label: "The picture" },
  { id: "screens", label: "What it looks like" },
  { id: "services", label: "Each piece" },
  { id: "security", label: "Security" },
  { id: "toolkit", label: "How it was built" },
  { id: "open-source", label: "Open source" },
  { id: "cost", label: "What it costs" },
];

export const revalidate = 3600;

// Counts read from the loaded data, so this page, the home page and the API give one number.
type Loaded = { groups: string; elsewhere: string; where: string; places: string; cancelled: string };

const services = (n: Loaded) => [
  {
    name: "AWS Amplify Hosting",
    does: "Runs the Next.js 16 site: server-rendered group pages, the search API, the calendar feeds and the second-opinion API. Each group's record is cached for up to an hour, so a new release shows on every card within an hour of being loaded.",
    why: "One command deploys the site and its backend together, with a preview copy for testing and a production copy for visitors.",
    see: [{ href: "/org/sample", label: "A group page" }, { href: "/check", label: "Search" }],
  },
  {
    name: "Amplify managed Postgres",
    does: `Holds ${n.groups} groups from the IRS files. ${n.where} A second table holds the ${n.cancelled} groups the IRS cancelled in the last three years that have left its master file, each with its cancellation date and the last day for the simpler backdating request, and a trigger keeps out any row whose group the master file still lists. Full-text and trigram search finds a misspelled name in milliseconds. Migrations live in the repository and run on every deploy, and a table of loaded states lets every count say how much of a state it covers.`,
    why: "Every table is closed to the browser. The site's server is the only door, through @aws-amplifygen3/db-js, and every query is parameterised.",
    see: [{ href: "/check", label: "Search a name" }],
  },
  {
    name: "Amazon Bedrock",
    does: `Runs "Could this be wrong?": two Amazon Nova 2 Lite sides and a Claude Haiku 5.5 referee, through the Converse API with a forced tool call so every answer arrives as checked JSON. Each model is the other's backup: if one is unavailable, the other answers the same request and faces the same checks. Each run costs ${PER_RUN} and is stored, so a repeat visit costs nothing. Claude Haiku also writes "A note for the next treasurer", four to six sentences from the same facts, each checked by the same code before it is shown.`,
    why: `Code checks every claim against the numbered IRS facts and has the last word. On ${EVAL.groups} past cases, ${(EVAL.claims - EVAL.claims_struck).toLocaleString()} of ${EVAL.claims.toLocaleString()} points passed the code checks.`,
    see: [{ href: "/org/sample#second-opinion", label: "The second opinion" }, { href: "/org/sample#ho-h", label: "The handover note" }, { href: "/proof/method#debate-eval", label: "The test" }],
  },
  {
    name: "Amazon Bedrock Guardrails",
    does: "On \"Try to change the answer\", a guardrail with the prompt-attack filter reads the note sent in with the record before the AI referee does, and the page shows what it said.",
    why: "A third kind of guard, beside the code checks and the database rule. In testing it flagged the three notes written to override the referee and none of 15 real fact sheets; the quieter notes it reads as ordinary words are what the other two guards are for.",
    see: [{ href: "/change-the-answer", label: "Try to change the answer" }],
  },
  {
    name: "Amazon SNS and Amazon EventBridge Scheduler",
    does: "\"Email me before the date\" on each group's page. SNS keeps one topic per group, holds the address as a subscription and sends the confirmation email; EventBridge Scheduler creates a one-time schedule for each reminder, at 9 a.m. Eastern on the day the form opens and 30, 7 and 1 days before the last day, which publishes to the topic and then deletes itself. Once for each new IRS file, the site lists the topics and schedules and matches them to the file: dates it no longer gives are deleted, new ones are added, and a group whose last day moved gets one note (lib/remind-follow.ts).",
    why: "Reminders that reach a treasurer who never opens the site again, with no table of email addresses: the address lives only in SNS, nothing goes out before the owner confirms, and every email carries a link that stops them.",
    see: [{ href: "/org/sample", label: "The sample group's page" }],
  },
  {
    name: "AWS KMS",
    does: "\"Get a signed copy\" on each group's page. The card's lines are hashed with SHA-256 and signed by an ECDSA P-256 key held in KMS; the signed copy has its own page, which checks the signature in the visitor's browser with WebCrypto against the public key at /api/v1/signing-key, and gives the openssl steps to check it offline. The same key signs every IRS watch report before the site will store it.",
    why: "A card can travel by email or print and still be proven unchanged: the private half of the key never leaves KMS, and the site's role may only sign with that one algorithm.",
    see: [{ href: "/org/sample", label: "Sign the sample card" }, { href: "/api/v1/signing-key", label: "The public key" }],
  },
  {
    name: "AWS Lambda and Amazon EventBridge Scheduler (the IRS watch)",
    does: `Every Monday at 13:17 UTC, a Scheduler schedule starts a Python Lambda that reads the posting dates of the three Georgia files and the four national files. When a Georgia file is newer, it rebuilds every Georgia group with the same pipeline and holds the rebuild to the live site's counts and a sample of its rows. When a national file is newer than the day the other states were loaded, it rebuilds every other state (${n.elsewhere} groups today; a run of 210,034 took 87 seconds and stayed under 2 GB), holds each state's count to the live one and records the SHA-256 of every input file and SQL part. A forced run on AWS on December 24 signed five part hashes that match a rebuild on a laptop byte for byte. It signs the report with the KMS key and sends it to the site, which checks the signature before it stores the run. The resources are written down in infra/irs-watch/template.yaml.`,
    why: "The watch runs on AWS with two retries and a role that may only write its own logs and sign. GitHub Actions runs the same check as a second runner and goes one step further: it loads each rebuild into a clean Postgres where the rule written in SQL checks every row. Status shows whichever reported last.",
    see: [{ href: "/status", label: "The latest run on Status" }],
  },
  {
    name: "Amazon CloudWatch and AWS CloudFormation (the site measured on itself)",
    does: "The Status page reads the last 24 hours of the metrics Amplify publishes in CloudWatch: requests each hour, server errors, the edge cache, firewall blocks, the slowest hour and database connections. Six alarms, written as one CloudFormation template, watch the same figures and the weekly IRS watch, and the page shows each alarm's state as it is now. Every API request also writes one line to the runtime log in CloudWatch Logs, with the time it took and the part spent in Postgres. The month's running cost is read from Amplify itself and shown beside the free plan's allowance.",
    why: "A visitor sees the same figures the builder sees, including the day something was slow. The production role may only read metrics and alarm states, nothing else in CloudWatch.",
    see: [{ href: "/status#speed-h", label: "Speed and errors on Status" }, { href: `${REPO}/blob/main/infra/alarms/template.yaml`, label: "The alarm template" }],
  },
  {
    name: "Amplify environment roles and variables",
    does: "Each copy of the site runs on an IAM role written for it: build and runtime logs, the cache, its own database, Bedrock models, the one guardrail, and its own reminder topics and schedules, nothing more. A secret salt for visitor counting lives in an Amplify secret, read at runtime.",
    why: "No AWS key is stored in the code or the browser, and the server holds only the permissions written for it.",
    see: [{ href: REPO, label: "amplify.jsonc on GitHub" }],
  },
  {
    name: "GitHub Actions",
    does: "Five jobs on the public repository test the code, test the live site and keep the data and the cache current. They are: types, lint and every unit and rule test on each push; the API tests, the six tries and the browser tests against the live site on each push and every day, then a read of every JavaScript file a visitor gets for keys and server-only settings (each run first shows the check catching a planted fake key), and two tries each read three ways: the reply on the page, its line in the CloudWatch runtime log by request id (read-only, through GitHub's OIDC token), and the row Postgres stored, with the counts shown on the status page; a daily database read on the free plan; a cache refresh just after midnight Eastern, so wording that follows the calendar changes on the day, signed in to AWS with GitHub's OIDC token and a role that may only refresh this app's cache; and the second runner of the weekly IRS watch, which rebuilds every Georgia group when the IRS posts a newer file, checks every rebuilt row against the rule written in SQL, and publishes what would change.",
    why: "The live site is tested as visitors use it, and the data says how fresh it is without anyone having to look.",
    see: [{ href: "/status", label: "The IRS watch on Status" }, { href: `${REPO}/actions`, label: "Every run" }],
  },
];

// A phone shows the first sentence and folds the rest away.
const firstSentence = (text: string): [string, string] => {
  const end = text.indexOf(". ");
  return end < 0 ? [text, ""] : [text.slice(0, end + 1), text.slice(end + 2)];
};

// The short version: each service that is deployed today, next to the one job it does here. The longer "Each piece"
// section below says why. A row goes in only when the piece is live.
const jobs = (n: Loaded) => [
  { name: "AWS Amplify Hosting", job: "Serves the Next.js site, as a preview copy for testing and a production copy for visitors." },
  { name: "Amplify managed Postgres", job: `Holds ${n.groups} groups and the date rule. Row level security is on for every table, and the key a browser holds has no grant on any of them.` },
  { name: "Amazon Bedrock", job: "Writes the second opinion and the note for the next treasurer. Code checks every sentence, and the AI never sets a date." },
  { name: "Amazon Bedrock Guardrails", job: "Reads a visitor's note for a prompt attack before the AI referee sees it." },
  { name: "Amplify secrets, variables and roles", job: "Give each copy its own secret, settings and IAM role, so no AWS key sits in the code or the browser." },
  { name: "AWS Lambda with Amazon EventBridge Scheduler", job: "Checks the IRS for a newer file every Monday. This is the pattern the Amplify documentation gives for scheduled jobs." },
  { name: "Amazon SNS", job: "Sends the reminder emails a treasurer asks for, once the owner of the address confirms." },
  { name: "AWS KMS", job: "Signs a copy of a group's card and every IRS watch report, so either can be checked later." },
  { name: "Amazon CloudWatch", job: "Supplies the speed, error and alarm figures shown on the Status page." },
];

export default async function StackPage() {
  const cov = await coverage().catch(() => null);
  const gone = await cancelledCounts().catch(() => null);
  const n: Loaded = {
    groups: fmt(cov?.total || STATS.loaded.groups),
    elsewhere: fmt(cov?.partGroups || STATS.loaded.elsewhere),
    where: cov ? coverageLine(cov) : `Every Georgia group, and ${fmt(STATS.loaded.elsewhere)} groups in ${STATS.loaded.states - 1} more states and territories: the ${PART_RULE}.`,
    places: cov && !cov.part.length ? "in Georgia" : `in ${(cov?.part.length ?? STATS.loaded.states - 1) + 1} states and territories`,
    cancelled: fmt(gone?.total || STATS.loaded.cancelled),
  };
  return (
    <ReadLayout
      title="How Third Strike is built"
      lead={<p>A Next.js site on AWS Amplify Gen 3, a managed Postgres database built from public IRS files, and Amazon Bedrock for the second opinion. Built with the AWS Agent Toolkit&apos;s Amplify skill.</p>}
      toc={TOC}
      extra="the stack itself"
    >
      <ReadSection id="one-sentence" title="In one sentence">
        <p className="t-lead">Third Strike reads each group&apos;s tax year and latest filed year from the IRS files, counts the yearly forms missing since, and dates the third by the IRS rule (the 15th day of the fifth month after the tax year ends, moved to the next business day); a Postgres trigger works that date out again on every write and refuses a row that differs, and the key a browser holds has no grant on any table. The site connects as the database owner, so a new migration can change the rule, in public.</p>
      </ReadSection>

      <ReadSection id="jobs" title="Each service, one job" wide>
        <div className="table-scroll" data-ui="">
          <table className="table stack-table">
            <thead>
              <tr><th scope="col">Service</th><th scope="col">Its one job here</th></tr>
            </thead>
            <tbody>
              {jobs(n).map((j) => (
                <tr key={j.name}>
                  <td data-label="Service"><strong>{j.name}</strong></td>
                  <td data-label="Its job">{j.job}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="measure t-small muted">
          The count of groups is read from Postgres when this page is built, at most an hour ago. <Link href="/status">Status</Link> shows
          the same services measured live.
        </p>
      </ReadSection>

      <ReadSection id="picture" title="The picture" wide>
        <ArchDiagram groups={n.groups} />
      </ReadSection>

      <ReadSection id="screens" title="What it looks like" wide>
        <div className="shots">
          <figure className="shot shot-wide" data-ui data-reveal>
            <Image src="/shots/search.jpg" alt="The search box with the made-up sample group found from a misspelled name" width={2560} height={1180} sizes="(min-width: 1100px) 900px, 100vw" />
            <figcaption>Search forgives spelling: Postgres full-text and trigram search over {n.groups} groups {n.places}.</figcaption>
          </figure>
          <figure className="shot" data-ui data-reveal>
            <Image src="/shots/carbon-card.jpg" alt="A group's result card in white, canary and pink copies" width={936} height={939} sizes="(min-width: 720px) 440px, 100vw" />
            <figcaption>The result card, drawn as a three-part carbon form, with the date to file by.</figcaption>
          </figure>
          <figure className="shot shot-tall" data-ui data-reveal>
            <Image src="/shots/second-opinion.jpg" alt="The second opinion panel with two AI sides, cited facts and a referee" width={1656} height={2896} sizes="(min-width: 720px) 440px, 100vw" />
            <figcaption>The second opinion on Bedrock: two sides, cited IRS facts, a referee, and a code check.</figcaption>
          </figure>
          <figure className="shot shot-wide" data-ui data-reveal>
            <Image src="/shots/timeline.jpg" alt="A timeline of a group's yearly filings" width={1656} height={340} sizes="(min-width: 1100px) 900px, 100vw" />
            <figcaption>Each group&apos;s filing years, read from the IRS files.</figcaption>
          </figure>
        </div>
      </ReadSection>

      <ReadSection id="services" title="Each piece, and why" info={<InfoButton id="stack.service" />}>
        {services(n).map((s) => [s, ...firstSentence(s.does)] as const).map(([s, first, rest]) => (
          <div key={s.name} className="svc" data-reveal>
            <h3>{s.name}</h3>
            <p className="mt-2">{first}</p>
            <PhoneFold label="how, why, and where you see it">
              {rest ? <p className="mt-2">{rest}</p> : null}
              <p className="mt-2">{s.why}</p>
              <p className="t-small mt-2">
                Where you see it: {s.see.map((l, i) => <span key={l.href}>{i ? ", " : ""}<Link href={l.href}>{l.label}</Link></span>)}
              </p>
            </PhoneFold>
          </div>
        ))}
        <div className="svc" data-reveal>
          <h3>Two copies of the site<InfoButton id="stack.access" /></h3>
          <p className="mt-2">Preview and production, each with its own database and its own Bedrock access. Changes go to preview first.</p>
        </div>
      </ReadSection>

      <ReadSection id="security" title="Security and privacy">
        <ul>
          <li>Row level security is on for every table, with no grants to the browser roles.</li>
          <li>
            A Postgres trigger holds every stored second-opinion verdict to the measured rule, for every caller including the site itself.
            The site connects as the database owner, so the limit is that a new migration can change the rule, in public.
            In a test on {ROLES.local.groups} groups, {ROLES.local.server.guard_on.wrong_stored} of {ROLES.local.server.guard_on.wrong_tried} wrong answers were
            stored with the guard on and {ROLES.local.server.guard_off.wrong_stored} with it off. <Link href="/change-the-answer">Try to change an answer yourself</Link>.
          </li>
          <li>Security headers on every response: a content security policy, HSTS, and framing turned off.</li>
          <li>Ready to use without an account, and free of tracking. Visitor limits use a hash of the address and the day, so addresses stay unstored.</li>
          <li>AI runs are limited per visitor and per day, and a stored run is reused for the same facts.</li>
          <li>Pages for groups with missing years ask search engines to stay away (noindex).</li>
        </ul>
      </ReadSection>

      <ReadSection id="toolkit" title="How it was built">
        <p>
          Made with the AWS Agent Toolkit&apos;s Amplify skill, used from Claude Code as the coding agent. The skill set up the local stack, wrote the
          migrations, created the app with <code>aws amplifygen3 create</code>, connected Bedrock, deployed the preview and production copies, loaded
          the IRS data with <code>backend seed</code>, and ran the security lint on every deploy.
        </p>
        <p>
          <strong>A deploy, timed.</strong> One production deploy on {longDate(DEPLOY.on)}, as the CLI printed it: migrations
          applied in {DEPLOY.migrations} ({DEPLOY.applied}), built in {DEPLOY.built}, deployed in {DEPLOY.deployed}, and{" "}
          {DEPLOY.total} from start to finish. <a href={`${REPO}/blob/main/${DEPLOY.log}`}>The deploy output</a>
        </p>
        <ul>
          <li><a href={`${REPO}/blob/main/docs/AMPLIFY-SKILL.md`}>The skill call from the session log, and each skill rule mapped to the file it shaped</a></li>
          <li><a href={`${REPO}/blob/main/docs/agent-log.md`}>The build log, step by step</a></li>
          <li><a href={`${REPO}/tree/main/docs/agent-toolkit-proof`}>Toolkit proof: CLI version, installed skills, deploy output</a></li>
          <li><a href={`${REPO}/blob/main/docs/debate-eval.md`}>How the second opinion was tested and tuned</a></li>
          <li><a href={`${REPO}/blob/main/docs/found-and-fixed.md`}>What our AI reviewer and our own tests found, what changed and the check that guards each fix</a></li>
          <li><a href={`${REPO}/blob/main/docs/guides/README.md`}>Guides with screenshots for a treasurer, a school district office and a developer</a></li>
        </ul>
      </ReadSection>

      <ReadSection id="open-source" title="Open source">
        <p>
          The code is on <a href={REPO}>GitHub</a> under the MIT licence. To run it yourself you need Node 22, Docker and the AWS
          CLI: <code>npm ci</code>, then <code>aws amplifygen3 local init --type fullstack</code> once, then{" "}
          <code>aws amplifygen3 local run</code>. The README lists every step and the tests.
        </p>
      </ReadSection>

      <ReadSection id="cost" title="What it costs to run" info={<InfoButton id="stack.cost" />}>
        <p>
          Hosting and the database run on the free AWS Amplify plan. Bedrock is billed per call: a second opinion costs{" "}
          {PER_RUN}, and the latest full {EVAL.groups}-case test cost ${EVAL.cost_usd.toFixed(2)}. With the daily limits, the most the site can
          spend on AI is under a dollar a day.
        </p>
        <div className="table-fit" data-ui>
          <table className="table">
            <caption className="sr-only">Cost by item for the stated dates</caption>
            <thead>
              <tr><th scope="col">{longDate(COST.from)} to {longDate(COST.to)}</th><th scope="col">Cost</th></tr>
            </thead>
            <tbody className="tnum">
              <tr><th scope="row">AWS Amplify hosting, compute and managed Postgres, on the free plan</th><td>${COST.amplify_usd.toFixed(2)}</td></tr>
              <tr><th scope="row">Amazon Bedrock: five full {EVAL.groups}-case test runs (version 5 with 69 cases run twice, version 6 after a 10-case trial)</th><td>${COST.bedrock_tests_usd.toFixed(2)}</td></tr>
              <tr><th scope="row">Amazon Bedrock: {COST.bedrock_live_calls} live calls on production and preview</th><td>${COST.bedrock_live_usd.toFixed(2)}</td></tr>
              <tr><th scope="row">AWS KMS signing key: two days of its $1.00 a month</th><td>${COST.kms_usd.toFixed(2)}</td></tr>
              <tr><th scope="row">GitHub Actions, public repository</th><td>${COST.github_actions_usd.toFixed(2)}</td></tr>
              <tr><th scope="row">Total</th><td>${(COST.amplify_usd + COST.bedrock_tests_usd + COST.bedrock_live_usd + COST.kms_usd + COST.github_actions_usd).toFixed(2)}</td></tr>
            </tbody>
          </table>
        </div>
        <p>
          <strong>A normal month.</strong> $0.00 for Amplify on the free plan. On Bedrock, 30 new second opinions a day comes to
          about $1 a month, since each answer is stored and a repeat visit costs nothing. From December 22, the AWS KMS signing key
          costs $1.00 a month, plus $0.15 for every 10,000 signatures. The weekly Lambda run (about 4 seconds, or 90 when it
          rebuilds every state) and its four schedules a month sit inside the AWS free tier, and so do the reminder
          emails from Amazon SNS and the six CloudWatch alarms at today&apos;s use.
        </p>
        <p className="t-small muted">Bedrock figures are summed from the tokens the site logs for every call.</p>
      </ReadSection>
    </ReadLayout>
  );
}
