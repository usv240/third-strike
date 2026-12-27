import "server-only";
import { query } from "./db";

// Figures that only change when an IRS file loads (public.release_fact), shared by every copy of the server code.
//
// Next's own cache lives in each copy's memory. Under load Amplify starts many copies, and each one used to add up
// every row again for the same figure. Here the first copy stores the figure with the release it came from, and the
// others read one row by its key.
//
// The table is a help, never a requirement: if it is missing (the migration has not run yet), slow to answer or
// refuses a write, the figure is worked out the way it always was.

export type KeepOptions = {
  /** How long a stored figure stays good, for the few that move between loads. Left out: until the next release. */
  maxAgeSeconds?: number;
};

type Read = { stamp: string; value: unknown; computed_at: string | null };

/** The latest release's stamp, and the stored figure for it when there is one that is fresh enough. */
const READ = `select s.stamp, f.value, f.computed_at::text as computed_at
  from (select r.id::text || ':' || r.built_at::text as stamp from public.data_release r order by r.id desc limit 1) s
  left join public.release_fact f
    on f.key = $1 and f.release = s.stamp
   and ($2::int is null or f.computed_at > now() - make_interval(secs => $2::int))`;

const WRITE = `insert into public.release_fact (key, release, value) values ($1, $2, $3::jsonb)
  on conflict (key) do update set release = excluded.release, value = excluded.value, computed_at = now()`;

const LAST = `select value, computed_at::text as computed_at, release from public.release_fact where key = $1`;

async function read(key: string, maxAgeSeconds?: number): Promise<Read | null> {
  try {
    const rows = await query<Read>(READ, [key, maxAgeSeconds ?? null]);
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

async function write(key: string, stamp: string, value: unknown): Promise<void> {
  if (value === null || value === undefined) return;
  try {
    await query(WRITE, [key, stamp, JSON.stringify(value)]);
  } catch {
    // The figure was worked out and is on its way to the visitor; storing it is a saving for the next copy only.
  }
}

/**
 * The stored figure for the latest release, or `compute()` and store it.
 *
 * The release stamp is read before the figure is worked out. If a new file loads while `compute()` runs, the result is
 * stored under the old stamp and no reader of the new release will take it.
 */
export async function kept<T>(key: string, compute: () => Promise<T>, options: KeepOptions = {}): Promise<T> {
  const found = await read(key, options.maxAgeSeconds);
  if (found && found.value !== null && found.value !== undefined) return found.value as T;
  const value = await compute();
  if (found) await write(key, found.stamp, value);
  return value;
}

export type Remembered<T> = { value: T; at: string };

/** Stores a reading under the latest release, whatever was there before. Never throws. */
export async function remember(key: string, value: unknown): Promise<void> {
  const found = await read(key);
  if (found) await write(key, found.stamp, value);
}

/** The last reading stored under a key, from any release, with the time it was stored. Null when there is none. */
export async function lastKnown<T>(key: string): Promise<Remembered<T> | null> {
  try {
    const rows = await query<{ value: T; computed_at: string }>(LAST, [key]);
    return rows[0] ? { value: rows[0].value, at: rows[0].computed_at } : null;
  } catch {
    return null;
  }
}
