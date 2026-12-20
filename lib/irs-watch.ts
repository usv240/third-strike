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
};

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
