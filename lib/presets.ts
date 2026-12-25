import "server-only";
import { unstable_cache } from "next/cache";
import { query } from "./db";
import { tidyName } from "./shown-name";

// Ready-made lists for "Check a whole list", drawn from the IRS files so they always match the loaded release.
// Each preset is a plain list of names, cities and EINs, the way a district or league office might keep one.

export type PresetRow = { name: string; city: string; state: string; ein: string };
export type Preset = { id: string; title: string; what: string; rows: PresetRow[] };

export const PRESET_META: { id: string; title: string; what: string }[] = [
  { id: "ga-pta", title: "Georgia PTA units", what: "School parent groups across Georgia, by city." },
  { id: "atlanta-boosters", title: "Atlanta-area booster clubs", what: "Band, sports and school booster clubs in metro Atlanta cities." },
  { id: "little-leagues", title: "Georgia little leagues", what: "Youth baseball and softball leagues." },
  { id: "new-groups", title: "New Georgia groups", what: "Groups recognised in the last 18 months, with each first due date." },
  { id: "tx-boosters", title: "Texas booster clubs", what: "High school band, sports and spirit boosters across Texas, from the national IRS file." },
  { id: "messy", title: "A messy real-world list", what: "Typos, odd spacing and missing EINs, to show the matching at work." },
];

const COLS = `display_name as name, coalesce(initcap(lower(city)), '') as city, coalesce(state, '') as state, lpad(ein::text, 9, '0') as ein`;
// A spread across the state: a stable random sample of up to 150, then sorted by city for reading.
const spread = (where: string, state = "GA") =>
  `select name, city, state, ein from (select ${COLS}, md5(ein::text || 'spread') as k from public.org where state = '${state}' and ein <> 1234567 and ${where}
     order by k limit 150) s order by city, name`;
const METRO = ["ATLANTA", "MARIETTA", "DECATUR", "ALPHARETTA", "ROSWELL", "SANDY SPRINGS", "SMYRNA", "LAWRENCEVILLE", "DULUTH", "KENNESAW", "SUWANEE", "CUMMING", "PEACHTREE CITY", "MCDONOUGH", "SNELLVILLE"];

async function rowsFor(id: string): Promise<PresetRow[]> {
  switch (id) {
    case "ga-pta":
      return query<PresetRow>(spread(`(display_name ~* '\\mPTA\\M' or name ~* 'parent teacher assoc')`));
    case "atlanta-boosters":
      return query<PresetRow>(spread(`upper(city) = any($1::text[]) and (display_name ~* 'booster' or name ~* 'booster')`), [METRO]);
    case "little-leagues":
      return query<PresetRow>(
        spread(`(display_name ~* 'little league|\\mLL\\M|youth (baseball|softball)' or name ~* 'little league')`),
      );
    case "tx-boosters":
      // A school's boosters, not a city league: the name says booster and names a school level.
      return query<PresetRow>(
        spread(`(display_name ~* 'booster' or name ~* 'booster') and (display_name ~* '\\m(high|hs|middle|ms|isd)\\M' or name ~* '\\m(high|isd)\\M')`, "TX"),
      );
    case "new-groups":
      return query<PresetRow>(
        `select ${COLS} from public.org o where state = 'GA' and ein <> 1234567 and o.status = 'new'
           and ruling_ym >= (select (extract(year from as_of - interval '18 months') * 100 + extract(month from as_of - interval '18 months'))::int
                             from public.data_release order by id desc limit 1)
         order by file_by, display_name limit 150`,
      );
    case "messy": {
      const base = await query<PresetRow>(
        `select ${COLS} from public.org where state = 'GA' and ein <> 1234567
           and display_name ~* '(booster|pta|league|band|club)' and length(display_name) between 14 and 40
         order by md5(ein::text || 'messy-2026') limit 30`,
      );
      return base.map((r, i) => {
        let name = r.name;
        if (i % 5 === 0) name = name.toLowerCase();
        if (i % 5 === 1) name = name.replace(/([A-Z])[A-Z](?=[A-Z])/, "$1");
        if (i % 5 === 2) name = `  ${name.replace(/ INC\.?$/i, "")}  `;
        if (i % 5 === 3) name = name.replace(/BOOSTER CLUB/i, "Boosters").replace(/ASSOCIATION/i, "Assn");
        if (i % 5 === 4) name = name.replace(/ /, "  ");
        return { name, city: i % 3 === 0 ? "" : r.city, state: r.state, ein: i % 4 === 0 ? `${r.ein.slice(0, 2)}-${r.ein.slice(2)}` : "" };
      });
    }
    default:
      return [];
  }
}

export function getPreset(id: string): Promise<Preset | null> {
  const meta = PRESET_META.find((p) => p.id === id);
  if (!meta) return Promise.resolve(null);
  // The messy list keeps its odd spelling; the rest read the way the site shows each name.
  const tidy = (r: PresetRow): PresetRow => (id === "messy" ? r : { ...r, name: tidyName(r.name), city: tidyName(r.city) });
  return unstable_cache(async () => ({ ...meta, rows: (await rowsFor(id)).map(tidy) }), ["preset-v5", id], { tags: ["release"] })();
}
