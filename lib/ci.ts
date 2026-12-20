import "server-only";
import { unstable_cache } from "next/cache";

// The latest run of the "live" workflow, which tests the production site itself, read from GitHub's public API.
// The workflow writes its counts as notices on the run; this reads them back for the status page.

const REPO = "usv240/third-strike";
const API = `https://api.github.com/repos/${REPO}`;
const H = { "user-agent": "third-strike-status/1.0", accept: "application/vnd.github+json" };

export type LiveRun = {
  url: string;
  conclusion: string;
  finished: string;
  commit: string;
  browser: Note | null;
  bundle: Note | null;
  logs: Note | null;
};

/** One annotation on the run: its text, and whether it was a plain notice (true) or a warning or error (false). */
export type Note = { text: string; ok: boolean };

async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${API}${path}`, { headers: H, signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return r.json() as Promise<T>;
}

async function read(): Promise<LiveRun | null> {
  const runs = await get<{ workflow_runs: { id: number; html_url: string; conclusion: string; updated_at: string; head_sha: string }[] }>(
    "/actions/workflows/live.yml/runs?branch=main&status=completed&per_page=1",
  );
  const run = runs.workflow_runs[0];
  if (!run) return null;
  const jobs = await get<{ jobs: { id: number }[] }>(`/actions/runs/${run.id}/jobs`);
  const notes = jobs.jobs[0] ? await get<{ title: string; message: string; annotation_level: string }[]>(`/check-runs/${jobs.jobs[0].id}/annotations`) : [];
  const note = (t: string): Note | null => {
    const n = notes.find((x) => x.title === t);
    return n ? { text: n.message, ok: n.annotation_level === "notice" } : null;
  };
  return {
    url: run.html_url,
    conclusion: run.conclusion,
    finished: run.updated_at,
    commit: run.head_sha.slice(0, 7),
    browser: note("Browser tests on production"),
    bundle: note("Browser bundle on production"),
    logs: note("Logs on production"),
  };
}

export const latestLiveRun = unstable_cache(() => read().catch(() => null), ["live-run-v2"], { revalidate: 900 });
