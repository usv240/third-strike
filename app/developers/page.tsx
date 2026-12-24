import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { CopyBlock } from "@/components/dev/CopyBlock";
import { Console } from "@/components/dev/Console";
import { InfoButton } from "@/components/info/InfoButton";
import { ReadLayout, ReadSection } from "@/components/read/ReadLayout";
import { VISIBLE_STATUS_CODES } from "@/lib/openapi";

export const metadata: Metadata = {
  title: "Build with Third Strike",
  description: "A free API and MCP server for checking where small nonprofits stand with their yearly IRS form. Get a starter key and try it live.",
};

async function siteUrl(): Promise<string> {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const TOC = [
  { id: "try", label: "Try it live" },
  { id: "endpoints", label: "Endpoints" },
  { id: "mcp", label: "AI assistants (MCP)" },
  { id: "calendars", label: "Calendars" },
  { id: "limits", label: "Limits and kind use" },
];

const ENDPOINTS: [string, string, string][] = [
  ["GET /api/v1/orgs/{ein}", "One group by EIN, with or without the dash, or sample", "Org"],
  ["GET /api/v1/orgs/{ein}/timeline", "The group's filed and missing years", "{ ein, years }"],
  ["GET /api/v1/search?q=", "Find groups by name, forgiving spelling; state, limit (1 to 25)", "{ query, results: Org[] }"],
  ["POST /api/v1/batch", "Up to 500 groups by EIN or name and city", "{ results: [{ confidence, match, candidates }] }"],
  ["GET /api/v1/stats", "Counts by status for the loaded release", "{ release, counts_by_visible_status }"],
  ["GET /api/v1/coverage", "Which states are loaded, how many groups each holds, and its IRS file date", "{ total, part_as_of, states }"],
  ["GET /api/v1/releases/latest", "The IRS file dates and the sealed ledger fingerprint", "{ as_of, ledger }"],
  ["GET /api/v1/rules", "The rules in machine-readable form, with IRS sources", "{ rules }"],
  ["DELETE /api/v1/keys/self", "Revokes the starter key in the header; not counted against the limit", "{ revoked, revoked_at }"],
];

const setup = (MCP: string): { label: string; code: string }[] => [
  { label: "Claude Code", code: `claude mcp add --transport http third-strike ${MCP} \\\n  --header "Authorization: Bearer $THIRD_STRIKE_KEY"` },
  {
    label: "Cursor (.cursor/mcp.json) and Kiro (.kiro/settings/mcp.json)",
    code: JSON.stringify({ mcpServers: { "third-strike": { url: MCP, headers: { Authorization: "Bearer YOUR_KEY" } } } }, null, 2),
  },
  {
    label: "VS Code (.vscode/mcp.json)",
    code: JSON.stringify({ servers: { "third-strike": { type: "http", url: MCP, headers: { Authorization: "Bearer YOUR_KEY" } } } }, null, 2),
  },
  { label: "Codex (~/.codex/config.toml)", code: `[mcp_servers.third-strike]\nurl = "${MCP}"\nbearer_token_env_var = "THIRD_STRIKE_KEY"` },
  {
    label: "Claude Desktop (claude_desktop_config.json, through mcp-remote)",
    code: JSON.stringify(
      { mcpServers: { "third-strike": { command: "npx", args: ["-y", "mcp-remote", MCP, "--header", "Authorization:Bearer ${THIRD_STRIKE_KEY}"], env: { THIRD_STRIKE_KEY: "YOUR_KEY" } } } },
      null,
      2,
    ),
  },
];

export default async function DevelopersPage() {
  const SITE = await siteUrl();
  const MCP = `${SITE}/api/mcp`;
  const HOST = SITE.replace(/^https?:\/\//, "");
  const SETUP = setup(MCP);
  return (
    <ReadLayout
      title="Build with Third Strike"
      lead={
        <p>
          A free API and MCP server over the same IRS data as the site. Get a starter key in one click, ready without an account,
          and call it right here.<InfoButton id="dev.api" />
        </p>
      }
      toc={TOC}
      extra="the API and MCP server, both running in the same Next.js app on Amplify"
    >
      <ReadSection id="try" title="Try it live" wide info={<InfoButton id="dev.starter-key" />}>
        <p className="measure">
          A starter key gives 200 calls a day for 30 days. Leave the key empty to use the shared demo key, 300 calls a day.
        </p>
        <Console />
      </ReadSection>

      <ReadSection id="endpoints" title="Endpoints" info={<InfoButton id="dev.endpoints" />}>
        <p>
          Every call sends <code>Authorization: Bearer ts_live_...</code>. Answers are JSON, with the rate-limit headers and the data
          release on each one. The full description is in the{" "}
          <a href="/api/v1/openapi.json">OpenAPI 3.1 document</a>
          <InfoButton id="dev.openapi" />.
        </p>
        <div data-ui data-reveal>
          <table className="table dev-table">
            <thead>
              <tr><th scope="col">Request</th><th scope="col">What it does</th><th scope="col">Returns</th></tr>
            </thead>
            <tbody>
              {ENDPOINTS.map(([r, w, o]) => (
                <tr key={r}><td><code>{r}</code></td><td>{w}</td><td><code>{o}</code></td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Apps should show <code>visible_status</code>, one of the {VISIBLE_STATUS_CODES.length} statuses the site uses. <code>file_by</code> is the due date
          moved to the next business day, and <code>cancel_on</code> is the legal date of the third missing year. Errors share one
          shape: <code>{"{ error: { code, message, next, request_id } }"}</code>.
        </p>
      </ReadSection>

      <ReadSection id="mcp" title="Connect an AI assistant" info={<InfoButton id="dev.mcp" />}>
        <p>
          The MCP server lives at <code>{MCP}</code> (Streamable HTTP, stateless). It offers three tools:{" "}
          <strong>check_group</strong> (by EIN or name), <strong>search_groups</strong> and <strong>explain_rule</strong>, plus the
          latest data release as a resource. Each tool call counts as one API call; the handshake is free.
        </p>
        <div className="copy-stack">
          {SETUP.map((s) => <CopyBlock key={s.label} label={s.label} code={s.code} />)}
        </div>
        <h3 className="mt-8">A conversation, for example</h3>
        <div className="chat mt-4" data-ui data-reveal>
          <p className="you">Is Maple Ridge Band Boosters in good standing?</p>
          <p className="tool">Called check_group with name &quot;Maple Ridge Band Boosters&quot;</p>
          <p className="bot">
            Its IRS record shows 2 years missing. Filing the e-Postcard by May 17, 2027 resets the count and keeps its tax-exempt
            status. The IRS asks filers to use a computer, not a phone or tablet. Its page: <Link href="/org/sample">/org/sample</Link>.
          </p>
        </div>
      </ReadSection>

      <ReadSection id="calendars" title="Calendars" info={<InfoButton id="remind.subscribe" />}>
        <p>
          Every group with a date has a calendar file, open and keyless, with reminders 30, 7 and 1 days before. Subscribing keeps it
          current each month, so next year&apos;s treasurer gets the reminder too.
        </p>
        <CopyBlock label="Pattern" code={`${SITE}/feeds/org/{ein}.ics\nwebcal://${HOST}/feeds/org/{ein}.ics`} />
        <p>
          Try the sample: <a href="/feeds/org/sample.ics">sample.ics</a>.
        </p>
      </ReadSection>

      <ReadSection id="limits" title="Limits and kind use" info={<InfoButton id="dev.limits" />}>
        <ul>
          <li>Starter keys: 200 calls a day, 10 a second, for 30 days. Up to 3 new keys per visitor a day. Revoke a key any time with <code>DELETE /api/v1/keys/self</code> and the key in the header, or with the button in the console.</li>
          <li>Shared demo key <code>ts_demo_shared</code>: 300 calls a day per visitor.</li>
          <li>Every answer is private and never cached at the edge, because the edge cache cannot carry your key.</li>
          <li>Over a limit, the API answers 429 with a Retry-After header and the time it resets.</li>
          <li>Please send a User-Agent header; the managed firewall turns away requests without one.</li>
        </ul>
        <div className="note-panel">
          <p className="font-black">Using this data kindly</p>
          <p className="mt-2">
            This is public IRS data about volunteer groups. Please contact groups gently, and build no public lists of groups with
            missing years. When you show the data, a credit line helps others find the source: &quot;Data: IRS via Third Strike&quot;.
          </p>
        </div>
      </ReadSection>
    </ReadLayout>
  );
}
