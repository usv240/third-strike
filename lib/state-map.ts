import { STATE_NAME } from "./states";

// The tile map on /map: one equal square per state, so a small state is as easy to read and press as a large one.
// Column and row of each square, eleven columns by eight rows, roughly where the state sits.
const ROWS: [row: number, col: number, codes: string][] = [
  [1, 1, "AK"], [1, 11, "ME"],
  [2, 10, "VT NH"],
  [3, 1, "WA ID MT ND MN IL WI MI NY RI MA"],
  [4, 1, "OR NV WY SD IA IN OH PA NJ CT"],
  [5, 1, "CA UT CO NE MO KY WV VA MD DE"],
  [6, 2, "AZ NM KS AR TN NC SC DC"],
  [7, 4, "OK LA MS AL GA"],
  [8, 1, "HI"], [8, 4, "TX"], [8, 9, "FL"], [8, 11, "PR"],
];
export const TILES = ROWS.flatMap(([row, col, codes]) => codes.split(" ").map((state, i) => ({ state, row, col: col + i })));

/** One state's groups with two years missing, by their last day to file. A few have no day the files can settle: null. */
export type StateDates = { state: string; inFile: number; dates: [day: string | null, groups: number][] };
export type StateFigure = {
  state: string; name: string; inFile: number; two: number;
  /** Per cent of every group the IRS file lists in the state, to one decimal. */
  share: number;
  next: { day: string; groups: number } | null;
  soon: number;
};

/** Lower edge of each shade after the first, in per cent. */
export const EDGES = [2.5, 3, 3.5, 4];
export const shade = (share: number): number => EDGES.filter((e) => share >= e).length;
export const SHADE_LABELS = ["Under 2.5%", "2.5% to 2.9%", "3% to 3.4%", "3.5% to 3.9%", "4% or more"];
export const SHADE_LABELS_ES = ["Menos de 2.5%", "2.5% a 2.9%", "3% a 3.4%", "3.5% a 3.9%", "4% o más"];

// The states whose name is written differently in Spanish.
const NAME_ES: Record<string, string> = {
  DC: "Distrito de Columbia", HI: "Hawái", LA: "Luisiana", MS: "Misisipi", MO: "Misuri", NH: "Nuevo Hampshire", NJ: "Nueva Jersey",
  NM: "Nuevo México", NY: "Nueva York", NC: "Carolina del Norte", ND: "Dakota del Norte", OR: "Oregón", PA: "Pensilvania",
  SC: "Carolina del Sur", SD: "Dakota del Sur", WV: "Virginia Occidental",
};
export const stateName = (code: string, lang: "en" | "es"): string => (lang === "es" && NAME_ES[code]) || STATE_NAME[code] || code;

export const SOON_DAYS = 90;

function plusDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function figures(rows: StateDates[], today: string): StateFigure[] {
  const end = plusDays(today, SOON_DAYS);
  return rows
    .filter((r) => r.state in STATE_NAME && r.inFile > 0)
    .map((r) => {
      const two = r.dates.reduce((n, [, g]) => n + g, 0);
      const ahead = r.dates.filter((d): d is [string, number] => d[0] !== null && d[0] >= today).sort(([a], [b]) => a.localeCompare(b));
      return {
        state: r.state, name: STATE_NAME[r.state], inFile: r.inFile, two,
        share: Math.round((1000 * two) / r.inFile) / 10,
        next: ahead.length ? { day: ahead[0][0], groups: ahead[0][1] } : null,
        soon: ahead.filter(([day]) => day <= end).reduce((n, [, g]) => n + g, 0),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}
