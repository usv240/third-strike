import "server-only";
import { unstable_cache } from "next/cache";
import { query } from "./db";
import { SAMPLE_EIN } from "./format";
import { kept } from "./release-fact";
import type { StateDates } from "./state-map";

/** Groups with two years missing, by state and last day to file. The label is the one the cards use. */
export function stateDates(): Promise<StateDates[]> {
  return unstable_cache(
    () => kept("state-map-2", async () => {
      const rows = await query<{ state: string; in_irs_file: number; day: string | null; n: number }>(
        `select l.state, l.in_irs_file, t.day, coalesce(t.n, 0)::int as n
           from public.state_load l
           left join (select g.state, g.file_by::text as day, count(*)::int as n
                        from public.org g
                       where g.ein <> $1 and g.status in ('two', 'two_recent')
                       group by 1, 2) t on t.state = l.state
          order by l.state, t.day`,
        [SAMPLE_EIN],
      );
      const by = new Map<string, StateDates>();
      for (const r of rows) {
        const s = by.get(r.state) ?? { state: r.state, inFile: Number(r.in_irs_file), dates: [] };
        if (Number(r.n)) s.dates.push([r.day, Number(r.n)]);
        by.set(r.state, s);
      }
      return [...by.values()];
    }),
    ["state-map-2"],
    { tags: ["release"] },
  )();
}
