import "server-only";
import { query } from "./db";
import type { Watch } from "./irs-watch";

// The latest report from the watch on AWS (EventBridge Scheduler and a Lambda function), stored by
// /api/app/irs-watch only after its KMS signature checked out. The exact signed text is kept with its signature.

export type AwsWatch = Watch & { runner?: { name: string; region: string; schedule: string }; national_files?: { name: string; posted_on: string | null }[] };

export async function latestAwsWatch(): Promise<{ watch: AwsWatch; signature: string; received_at: string } | null> {
  try {
    const rows = await query<{ report: string; signature: string; received_at: string }>(
      `select report, signature, received_at::text from public.irs_watch_run order by checked_at desc limit 1`,
    );
    if (!rows[0]) return null;
    const watch = JSON.parse(rows[0].report) as AwsWatch;
    return Array.isArray(watch.files) ? { watch, signature: rows[0].signature, received_at: rows[0].received_at } : null;
  } catch {
    return null;
  }
}
