import "server-only";

// The latest result of the weekly IRS watch (.github/workflows/irs-watch.yml), published as watch.json on the
// repository's irs-watch release. Read on the server and kept for an hour.
const URL = "https://github.com/usv240/third-strike/releases/download/irs-watch/watch.json";

export type WatchFile = { key: string; name: string; url: string; posted_on: string | null; loaded_on: string | null; newer: boolean; sha256?: string };
export type Watch = {
  checked_at: string;
  files: WatchFile[];
  newer: string[];
  rebuild: null | { as_of: string; rows: number; live_rows: number; change_vs_live: Record<string, number>; row_gate: boolean; sample_gate: boolean };
  /** Gate, part 3: the rebuild loaded into a clean Postgres through the SQL date rule. Absent on runs before it existed. */
  sql_rule?: null | { ok: boolean; rows?: number; agree?: number; failed_at?: string; seconds: number };
  /** The four national master files behind the other states, against the date those states were loaded. */
  national_files?: { key?: string; name: string; posted_on: string | null; loaded_on?: string | null; newer?: boolean; sha256?: string }[];
  /** The other states rebuilt with pipeline/build_national.py, when a national file was newer (or on a forced run). */
  national_rebuild?: null | NationalRebuild;
};

export type NationalRebuild = {
  as_of: string;
  today: string;
  groups: number;
  live_groups: number | null;
  states: number;
  change_by_state: Record<string, number>;
  gone_states: string[];
  georgia_gate: boolean;
  total_gate: boolean;
  state_gate: boolean;
  parts: { file: string; bytes: number; sha256: string }[];
  seconds: number;
};

/**
 * The files the watch found newer that are still to be loaded, and those loaded since it ran. The watch runs once a
 * week, so what it said is held against the dates of the files loaded now.
 */
export function stillWaiting(files: WatchFile[], loaded: { bmf_date: string; epostcard_date: string; revocation_date: string } | null): { waiting: WatchFile[]; since: WatchFile[] } {
  const now: Record<string, string | undefined> = { bmf: loaded?.bmf_date, epostcard: loaded?.epostcard_date, revocation: loaded?.revocation_date };
  const newer = files.filter((f) => f.newer);
  const done = (f: WatchFile) => !!f.posted_on && !!now[f.key] && f.posted_on <= now[f.key]!;
  return { waiting: newer.filter((f) => !done(f)), since: newer.filter(done) };
}

export async function latestWatch(): Promise<Watch | null> {
  try {
    const r = await fetch(URL, { next: { revalidate: 3600 }, headers: { "user-agent": "third-strike" } });
    if (!r.ok) return null;
    const w = (await r.json()) as Watch;
    return Array.isArray(w.files) ? w : null;
  } catch {
    return null;
  }
}
