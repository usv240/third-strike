// The name a group is shown under. The IRS lists a chapter under its parent's name and keeps the chapter's own name in
// a second field, which is what the site shows. When that field is a single word or a place ("Trailside", "California"),
// it cannot be recognised alone, so the parent's name leads and the chapter's name follows in brackets.
import { STATE_NAME } from "./states";

const CAPS = new Set("PTA PTO PTSA PTC LL FFA USBC NAACP YMCA YWCA VFW AMVETS II III IV USA US NCNW FBLA HOSA DECA JROTC ROTC AARP BPOE IBEW AFL-CIO AAU YFL".split(" "));
const SMALL = new Set(["of", "and", "the", "for", "in", "on", "at", "to", "a", "an", "by"]);
const PLACES = new Set(Object.values(STATE_NAME).map((s) => s.toLowerCase()));

const nice = (s: string) =>
  s.trim().split(/\s+/).map((w, i) => {
    if (CAPS.has(w.toUpperCase())) return w.toUpperCase();
    if (i > 0 && SMALL.has(w.toLowerCase())) return w.toLowerCase();
    return w.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join("-");
  }).join(" ");

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(" ").filter(Boolean);

export function shownName(display: string, legal: string): string {
  const d = words(display), l = words(legal);
  const alone = d.length <= 1 || PLACES.has(d.join(" "));
  if (!alone || !l.length || d.join(" ") === l.join(" ")) return display;
  // "Lulac" for LULAC INC is the group's own short name.
  if (l.length <= 2 && d.length === 1 && l[0] === d[0]) return display;
  const parent = nice(legal.replace(/[\s,]+(inc|incorporated|corp|corporation)\.?$/i, ""));
  return !d.length || d.every((w) => l.includes(w)) ? parent : `${parent} (${display})`;
}

export const withShownName = <T extends { display_name: string; name: string }>(o: T): T => {
  const n = shownName(o.display_name, o.name);
  return n === o.display_name ? o : { ...o, display_name: n };
};
