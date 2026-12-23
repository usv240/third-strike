import { NextResponse } from "next/server";
import { apiError, authenticate, parseEin, preflight, releaseId, siteOrigin, toApiOrg } from "@/lib/api";
import { meaning, verdictWords } from "@/lib/explain";
import { longDate } from "@/lib/format";
import { matchList } from "@/lib/match";
import { normName } from "@/lib/match-confidence";
import { getOrg, searchOrgs, type Org } from "@/lib/org";
import { LEDGER, latestRelease } from "@/lib/release";
import { observed } from "@/lib/telemetry";

// MCP server over Streamable HTTP in stateless mode: each POST carries one JSON-RPC message and gets one JSON answer.
// Handshake calls check the key without counting; each tool call counts as one API call.

export const OPTIONS = preflight;
export const maxDuration = 30;

const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const KIND = "Please use this data kindly: contact groups gently and build no public lists of groups with missing years. Third Strike explains public IRS rules; the IRS makes every decision.";
const FILING_NOTE = "The IRS asks filers to use a computer, not a phone or tablet.";

const TOOLS = [
  {
    name: "check_group",
    title: "Check a group",
    description: `Where one small nonprofit stands with its yearly IRS form: status, missing years, the date to file by, and a link to its page. Give an EIN, or a name with an optional city and state. ${KIND}`,
    inputSchema: {
      type: "object",
      properties: {
        ein: { type: ["string", "number"], description: "9-digit EIN, with or without the dash or a leading 'EIN', as text or a number, or 'sample'" },
        name: { type: "string", description: "The group's name, as on its bank account or school site" },
        state: { type: "string", description: "Two-letter state code, such as GA" },
        city: { type: "string", description: "The city, which tells apart groups that share a name" },
      },
    },
  },
  {
    name: "search_groups",
    title: "Search groups",
    description: `Find small nonprofits by name; forgiving of spelling. Returns up to 10 groups with status and file-by date. ${KIND}`,
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: { query: { type: "string" }, state: { type: "string" }, limit: { type: "integer", minimum: 1, maximum: 10 } },
    },
  },
  {
    name: "explain_rule",
    title: "Explain a rule",
    description: "Plain-words explanation of an IRS rule for small nonprofits, with IRS source links.",
    inputSchema: {
      type: "object",
      required: ["topic"],
      properties: { topic: { enum: ["three_year_rule", "e_postcard", "sign_in", "reinstatement", "due_dates"] } },
    },
  },
];

const RULES: Record<string, string> = {
  three_year_rule:
    "If a tax-exempt group misses its yearly IRS form three years in a row, the IRS cancels its status automatically, on the due date of the third missing year. Filing any one of the three years in time resets the count. Source: https://www.irs.gov/charities-non-profits/automatic-revocation-of-exemption",
  e_postcard:
    "Groups that normally take in $50,000 or less a year can file the e-Postcard (Form 990-N): eight short items, free, online, about ten minutes. Larger groups file Form 990-EZ or 990. Source: https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard",
  sign_in:
    `The e-Postcard is filed on IRS.gov after signing in with Login.gov or ID.me. Have ready: the EIN, the tax year dates, the principal officer's name and address, a phone that can get codes, and a photo ID. ${FILING_NOTE} Source: https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard`,
  reinstatement:
    "A cancelled group can apply again with Form 1023, 1023-EZ or 1024. Applying within 15 months of the revocation letter, or of appearing on the revocation list, lets an eligible group ask for the status to count from the original date (Rev. Proc. 2014-11). The IRS pages and forms decide the details. Source: https://www.irs.gov/charities-non-profits/charitable-organizations/automatic-revocation-how-to-have-your-tax-exempt-status-reinstated",
  due_dates:
    "The yearly form is due on the 15th day of the 5th month after the tax year ends: May 15 for a calendar year. When that day is a weekend or federal holiday, the last day to file is the next business day. Source: https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard",
};

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const reply = (id: Rpc["id"], result: unknown) => NextResponse.json({ jsonrpc: "2.0", id, result }, { headers: { "cache-control": "private, no-store" } });
const fail = (id: Rpc["id"], code: number, message: string) =>
  NextResponse.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, { headers: { "cache-control": "private, no-store" } });

function summary(o: Org, site: string): string {
  const api = toApiOrg(o, site);
  // meaning() can open with the status label itself ("All good. ..."); the label is said once.
  const said = meaning(o).map((l, i) => (i === 0 ? l.replace(new RegExp(`^${api.status_label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.\\s*`), "") : l)).filter(Boolean);
  const lines = [`${api.name} (${api.city ?? ""}, ${api.state ?? ""}, EIN ${api.ein}): ${api.status_label}.`, ...said];
  if (api.verdict) lines.push(api.verdict === "check_first" ? `What to do first, from the measured rule: check one thing, then file. The check: ${api.check_first_step}` : `What to do first, from the measured rule: ${verdictWords("file_now", o).replace(/^File/, "file")}.`);
  if (o.status === "unclear") lines.push("What to do first: look the group up on the IRS Tax Exempt Organization Search and ask the treasurer whether a parent organization's yearly form covers it. The IRS file shows no recent form, the third due date passed more than a year ago, and the group is still on the IRS list, so the record is to be checked.");
  if (o.status === "three_pending") lines.push(`What to do first: ask the treasurer whether the yearly form went in by ${longDate(o.extended_last_day ?? o.cancel_on)}${o.extended_last_day ? " (the date with Form 8868 for more time)" : ""}. If it did, the next monthly IRS update shows it. If not, the group applies again; the steps are on the page.`);
  // The IRS advice about a computer is for the e-Postcard; 990 and 990-EZ filers use an e-file provider.
  if (o.file_by && o.missing > 0 && o.filing_req === 2) lines.push(FILING_NOTE);
  lines.push(`Page: ${api.links.page}`);
  return lines.join(" ");
}

async function callTool(name: string, args: Record<string, unknown>, site: string) {
  const text = (t: string, data?: unknown) => ({ content: [{ type: "text", text: t }], ...(data ? { structuredContent: data } : {}) });
  if (name === "explain_rule") {
    const t = RULES[String(args.topic)];
    return t ? text(t) : { isError: true, content: [{ type: "text", text: `topic must be one of: ${Object.keys(RULES).join(", ")}` }] };
  }
  if (name === "search_groups") {
    const q = String(args.query ?? "").trim();
    if (q.length < 2) return { isError: true, content: [{ type: "text", text: "query needs at least 2 characters." }] };
    const limit = Math.min(10, Math.max(1, Number(args.limit ?? 10) || 10));
    const st = typeof args.state === "string" ? args.state.toUpperCase() : null;
    const hits = (await searchOrgs(q, 25, st || null)).slice(0, limit);
    const orgs = (await Promise.all(hits.map((h) => getOrg(h.ein)))).filter((o): o is Org => o !== null);
    const results = orgs.map((o) => toApiOrg(o, site));
    const t = results.length
      ? results.map((r) => `- ${r.name}, ${r.city ?? ""} (EIN ${r.ein}): ${r.status_label}${r.filing.file_by && r.missing_years ? `, file by ${r.filing.file_by}` : ""}. ${r.links.page}`).join("\n")
      : "No group matched. Try the school's name on its own, or the EIN.";
    return text(`${t}\n\n${KIND}`, { results });
  }
  if (name === "check_group") {
    const given = typeof args.ein === "number" || (typeof args.ein === "string" && args.ein.trim()) ? (args.ein as string | number) : null;
    const ein = given !== null ? parseEin(given) : null;
    if (given !== null && !ein) return { isError: true, content: [{ type: "text", text: "That EIN is not in the right shape. An EIN has 9 digits, like 12-3456789; a leading zero may be left off." }] };
    if (ein) {
      const o = await getOrg(ein);
      if (!o) return text("No group with that EIN is among the groups loaded: every Georgia group, and in other states the school groups, youth leagues and every group with two years missing or past its last day. explain_rule works out the dates for any group.");
      return text(summary(o, site), { match: toApiOrg(o, site), candidates: [] });
    }
    const nm = typeof args.name === "string" ? args.name.trim() : "";
    if (nm.length < 2) return { isError: true, content: [{ type: "text", text: "Give an ein, or a name of at least 2 characters." }] };
    const st = typeof args.state === "string" && /^[a-z]{2}$/i.test(args.state.trim()) ? args.state.trim().toUpperCase() : null;
    const [r] = await matchList([{ name: nm, city: typeof args.city === "string" ? args.city : null, state: st }]);
    if (!r.match && !r.candidates.length) return text("No group matched that name. Try the school's name on its own, or the EIN.");
    const cands = r.candidates.filter((c) => c.ein !== r.match?.ein).slice(0, 3).map((c) => toApiOrg(c, site));
    const list = cands.map((c) => `${c.name}, ${[c.city, c.state].filter(Boolean).join(", ")} (EIN ${c.ein})`).join("; ");
    // Groups that share the name exactly are named as several groups, never one of them as the likely match.
    const twins = r.match && !(r.confidence === "high" || r.confidence === "exact")
      ? r.candidates.filter((c) => normName(c.display_name) === normName(r.match!.display_name)).length : 0;
    if (twins > 1) {
      const all = r.candidates.slice(0, 4).map((c) => toApiOrg(c, site));
      return text(
        `Several groups share this name (${twins} or more): ${all.map((c) => `${c.name}, ${[c.city, c.state].filter(Boolean).join(", ")} (EIN ${c.ein})`).join("; ")}. Ask which city it is in, then call check_group again with the city and state, or with the EIN.`,
        { match: null, confidence: "low", candidates: all },
      );
    }
    // With no clear match, the reply says so and counts what is close; with one, it lists the others after the summary.
    // A medium match is named as a likely match to confirm, never answered as if it were certain.
    const sure = r.confidence === "high" || r.confidence === "exact";
    const head = r.match && sure ? summary(r.match, site)
      : r.match ? `Likely match, please confirm it is the right group before relying on it: ${r.match.display_name}, ${r.match.city ?? ""} (EIN ${toApiOrg(r.match, site).ein}).\n${summary(r.match, site)}`
      : cands.length === 1 ? `No clear match. The closest group is ${list}.` : `No clear match. ${cands.length} groups come close: ${list}.`;
    const more = r.match && cands.length ? `\nOther close matches: ${list}.` : "";
    return text(`${head}${more}`, { match: r.match ? toApiOrg(r.match, site) : null, confidence: r.confidence, candidates: cands });
  }
  return null;
}

async function handleGET() {
  return apiError(405, "bad_request", "This MCP server takes POST requests (Streamable HTTP, stateless).");
}

async function handlePOST(req: Request) {
  let msg: Rpc;
  try {
    msg = await req.json();
  } catch {
    return fail(null, -32700, "Parse error");
  }
  if (Array.isArray(msg)) return fail(null, -32600, "Send one JSON-RPC message per request.");
  const isNotification = msg.id === undefined;
  const counted = msg.method === "tools/call" || msg.method === "resources/read";
  const caller = await authenticate(req, { count: counted });
  if (caller instanceof Response) return caller;
  if (isNotification) return new NextResponse(null, { status: 202 });

  const site = siteOrigin(req);
  try {
    switch (msg.method) {
      case "initialize": {
        const asked = String(msg.params?.protocolVersion ?? "");
        return reply(msg.id, {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : "2025-06-18",
          capabilities: { tools: { listChanged: false }, resources: { listChanged: false } },
          serverInfo: { name: "third-strike", title: "Third Strike", version: "1.0.0" },
          instructions: `Checks where small US nonprofits stand with their yearly IRS form, from public IRS files (every Georgia group; in other states the school groups, youth leagues and groups close to their date). ${KIND}`,
        });
      }
      case "ping":
        return reply(msg.id, {});
      case "tools/list":
        return reply(msg.id, { tools: TOOLS });
      case "tools/call": {
        const name = String(msg.params?.name ?? "");
        const out = await callTool(name, (msg.params?.arguments as Record<string, unknown>) ?? {}, site);
        return out ? reply(msg.id, out) : fail(msg.id, -32602, `Unknown tool: ${name}`);
      }
      case "resources/list":
        return reply(msg.id, {
          resources: [{ uri: "thirdstrike://release/latest", name: "release-latest", title: "Latest data release", mimeType: "application/json" }],
        });
      case "resources/read": {
        if (msg.params?.uri !== "thirdstrike://release/latest") return fail(msg.id, -32602, "Unknown resource");
        const r = await latestRelease();
        return reply(msg.id, {
          contents: [{ uri: "thirdstrike://release/latest", mimeType: "application/json", text: JSON.stringify(r ? { ...r, id: releaseId(r.as_of), ledger: LEDGER } : null) }],
        });
      }
      default:
        return fail(msg.id, -32601, `Method not found: ${msg.method}`);
    }
  } catch {
    return fail(msg.id, -32603, "The data is resting for a moment. Please try again.");
  }
}

export const GET = observed("/api/mcp", handleGET);
export const POST = observed("/api/mcp", handlePOST);
