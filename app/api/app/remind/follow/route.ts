import { NextResponse } from "next/server";
import { query } from "@/lib/db";
import { slugFor } from "@/lib/format";
import { asShown, GROUPS, ORG_COLS, type Org } from "@/lib/org";
import { followFile, remindersReady } from "@/lib/remind";
import { observed } from "@/lib/telemetry";

// Reminders follow the IRS file. POST matches every group's waiting email reminders to the newest loaded IRS file,
// once per file: the first call for a file does the work and records it, and every later call for the same file
// only reads that record. So anyone may ask, and CI asks after each check of the live site. GET reads the record.
export const maxDuration = 60;

type Row = { as_of: string; started_at: string; finished_at: string | null; groups: number; kept: number; removed: number; added: number; notes: number; failed: number };
const COLS = `as_of::text, started_at::text, finished_at::text, groups, kept, removed, added, notes, failed`;
const NO_STORE = { "cache-control": "private, no-store" };

async function latest(): Promise<Row | null> {
  const rows = await query<Row>(`select ${COLS} from public.remind_follow order by as_of desc limit 1`);
  return rows[0] ?? null;
}

async function handleGET() {
  try {
    return NextResponse.json({ follow: await latest() }, { headers: NO_STORE });
  } catch (e) {
    console.error("remind follow read", (e as Error).name, (e as Error).message);
    return NextResponse.json({ error: "The record did not load just now." }, { status: 503 });
  }
}

async function handlePOST(req: Request) {
  if (!remindersReady()) return NextResponse.json({ error: "Email reminders are resting on this copy of the site." }, { status: 503 });
  try {
    const release = (await query<{ as_of: string }>(`select as_of::text from public.data_release order by id desc limit 1`))[0];
    if (!release) return NextResponse.json({ error: "No IRS file is loaded yet." }, { status: 503 });
    // Claim this file. A claim left unfinished for 15 minutes (a run that stopped part way) may be taken again;
    // every step of a run is safe to repeat.
    const claim = await query<{ as_of: string }>(
      `insert into public.remind_follow (as_of) values ($1::date)
       on conflict (as_of) do update set started_at = now()
         where public.remind_follow.finished_at is null and public.remind_follow.started_at < now() - interval '15 minutes'
       returning as_of::text`,
      [release.as_of],
    );
    if (!claim.length) return NextResponse.json({ ran: false, follow: await latest() }, { headers: NO_STORE });

    const site = (process.env.SITE_URL || new URL(req.url).origin).replace(/\/$/, "");
    const counts = await followFile(
      async (ein) => {
        const [row] = await query<Org>(`select ${ORG_COLS} from ${GROUPS} o join public.data_release r on r.id = o.release_id where o.ein = $1`, [ein]);
        return row ? asShown(row) : null;
      },
      (ein) => `${site}/org/${slugFor(ein)}`,
    );
    await query(
      `update public.remind_follow set finished_at = now(), groups = $2, kept = $3, removed = $4, added = $5, notes = $6, failed = $7 where as_of = $1::date`,
      [release.as_of, counts.groups, counts.kept, counts.removed, counts.added, counts.notes, counts.failed],
    );
    console.log(JSON.stringify({ ev: "remind_follow", as_of: release.as_of, ...counts }));
    return NextResponse.json({ ran: true, follow: await latest() }, { headers: NO_STORE });
  } catch (e) {
    console.error("remind follow", (e as Error).name, (e as Error).message);
    return NextResponse.json({ error: "Matching the reminders to the IRS file did not finish. Asking again in 15 minutes picks it up." }, { status: 503 });
  }
}

export const GET = observed("/api/app/remind/follow", handleGET);
export const POST = observed("/api/app/remind/follow", handlePOST);
