import "server-only";
import { unstable_cache } from "next/cache";

// The last run of the promotion gate (scripts/promotion-gate.mjs). The gate writes its result to
// pipeline/eval/promotion-gate.json; once that file is pushed to main, the status page reads it from GitHub, the
// same way it reads the live workflow's results. Until a gate has run there is no file, and this reads as null.

const FILE = "https://raw.githubusercontent.com/usv240/third-strike/main/pipeline/eval/promotion-gate.json";

export type GateCheck = { name: string; ok: boolean; ran: boolean; text: string };
export type GateResult = {
  at: string;
  source: string | null;
  deploymentId: string | null;
  backtest: { sample: number; flagged: number; cancelled: number } | null;
  checks: GateCheck[];
  passed: boolean;
  promoted: boolean;
};

const isCount = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 0;

/** The gate's file as the page uses it, or null when it is not a gate result. Nothing is filled in. */
export function readGate(raw: unknown): GateResult | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.at !== "string" || Number.isNaN(Date.parse(r.at))) return null;
  if (typeof r.passed !== "boolean" || typeof r.promoted !== "boolean" || !Array.isArray(r.checks)) return null;
  const checks: GateCheck[] = [];
  for (const c of r.checks as Record<string, unknown>[]) {
    if (!c || typeof c.name !== "string" || typeof c.ok !== "boolean" || typeof c.text !== "string") return null;
    checks.push({ name: c.name, ok: c.ok, ran: c.ran !== false, text: c.text });
  }
  // A build is promoted only when every check held; a file that says otherwise is not shown.
  if (r.promoted && (!r.passed || checks.some((c) => !c.ok))) return null;
  const b = r.backtest as Record<string, unknown> | null | undefined;
  const backtest = b && isCount(b.sample) && isCount(b.flagged) && isCount(b.cancelled) && b.cancelled <= b.flagged && b.flagged <= b.sample
    ? { sample: b.sample, flagged: b.flagged, cancelled: b.cancelled }
    : null;
  return {
    at: r.at,
    source: typeof r.source === "string" ? r.source : null,
    deploymentId: typeof r.deployment_id === "string" ? r.deployment_id : null,
    backtest,
    checks,
    passed: r.passed,
    promoted: r.promoted,
  };
}

async function read(): Promise<GateResult | null> {
  const r = await fetch(FILE, { headers: { "user-agent": "third-strike-status/1.0" }, signal: AbortSignal.timeout(4000) });
  if (!r.ok) return null;
  return readGate(await r.json());
}

export const lastGate = unstable_cache(() => read().catch(() => null), ["promotion-gate-v1"], { revalidate: 900 });
