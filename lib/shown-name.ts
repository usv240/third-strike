// The name a group is shown under. The IRS lists a chapter under its parent's name and keeps the chapter's own name in
// a second field, which is what the site shows. When that field is a single word or a place ("Trailside", "California"),
// it cannot be recognised alone, so the parent's name leads and the chapter's name follows in brackets.
import { STATE_NAME } from "./states";

const SMALL = new Set(["of", "and", "the", "for", "in", "on", "at", "to", "a", "an", "by"]);
const PLACES = new Set(Object.values(STATE_NAME).map((s) => s.toLowerCase()));
const list = (s: string) => new Set(s.split(/\s+/));

// The IRS files write every name in capitals, so title case turns short forms into "Ptso", "Nj" and "Mcdonough". They
// are set right here, where every name is shown, so a file loaded earlier or later reads the same.
const CAPS = list(
  // parent groups, schools and youth leagues
  "PTA PTO PTSA PTSO PTC PTCO PTG PTAC HSA ISD STEM ESOL JROTC ROTC FBLA HOSA DECA FFA LL AAU YFL BMX MTB NFL NBA YMCA YWCA MVP " +
  // civic, veterans and labor groups
  "VFW AMVETS BPOE USBC NAACP NCNW LULAC AARP FOP DAV NWTF GFWC NRA PFLAG LGBT LGBTQ MLK MCL FRG PHA ACM CSTA USO " +
  "AFL CIO IBEW UAW AFSCME SEIU APWU NALC AFGE UFCW CWA IAFF IATSE " +
  // general short forms and numerals
  "US USA USS NFP NPO LLC LLP DBA FBO EMS SOS TLC BBQ CDC HIV PTSD GED TNR UGA II III IV VI VII VIII IX XII XIII XIV XV XVI XVII XVIII XIX XX XXI " +
  // places
  "GA NY AZ KY NYC OKC ATX PDX RVA DFW NTX STX CTX RGV SWFL CSRA DMV PNW CNY STL",
);
// State codes that are also everyday words or names in another language ("Ar Rahman", "Show Me"): a state at the end only.
const END_CAPS = list("AL AR CA CT IA ID IL LA MA MI MO NE OH PA RI UT VA WA WI AK");
// Two consonants are nearly always a short form ("Hs", "Nj", "Fc"); these are the ones people write in lower case.
const TWO_LOWER = list("ST JR SR DR MR MT FT RD CT PT TR CH CL MC BR FR GT LT VS BD PL LN GP SQ PK LK BK CR TH");
const AS_WRITTEN: Record<string, string> = { ptas: "PTAs", ptos: "PTOs", phd: "PhD", dekalb: "DeKalb", lagrange: "LaGrange", desoto: "DeSoto" };
const SCHOOL = /\b(?:pta|pto|ptsa|ptso|boosters?|parents?|school|elementary)\b/i;

function capital(w: string, last: boolean, name: string): string {
  const up = w.toUpperCase();
  const low = w.toLowerCase();
  if (AS_WRITTEN[low]) return AS_WRITTEN[low];
  if (CAPS.has(up) || (last && END_CAPS.has(up))) return up;
  if (w.length === 2 && !/[aeiouy]/.test(low)) return TWO_LOWER.has(up) ? w : up;
  // "Es" is an elementary school in a school group's name, and a Spanish word elsewhere.
  if (low === "es" && SCHOOL.test(name)) return up;
  // A school's initials: "Chs" and "Erhs" for a high school, "Tms" for a middle school.
  if (/^(?:[a-z]{1,2}|[^aeiouy]{3})hs$/.test(low) || /^[^aeiouy]{1,2}ms$/.test(low)) return up;
  if (/^Mc[a-z]{3,}$/.test(w)) return `Mc${w.charAt(2).toUpperCase()}${w.slice(3)}`;
  return w;
}

/** A title-cased IRS name with its short forms in capitals: "S a M E Guam Post" reads "S A M E Guam Post". */
export function tidyName(s: string): string {
  const spots = [...s.matchAll(/[A-Za-z]+/g)];
  const alone = (i: number) => {
    const m = spots[i];
    return !!m && m[0].length === 1 && !/\d/.test(s.charAt(m.index - 1));
  };
  const beside = (a: number, b: number) => alone(a) && alone(b) && s.slice(spots[Math.min(a, b)].index + 1, spots[Math.max(a, b)].index) === " ";
  let i = -1;
  return s.replace(/[A-Za-z]+/g, (w, at: number) => {
    i++;
    // "1st", "4th" and "5K" keep the letters after their number.
    if (/\d/.test(s.charAt(at - 1))) return w;
    if (w.length === 1) return beside(i - 1, i) || beside(i, i + 1) ? w.toUpperCase() : w;
    const out = capital(w, i === spots.length - 1, s);
    return s.charAt(at - 1) === "/" ? out.charAt(0).toUpperCase() + out.slice(1) : out;
  });
}

const nice = (s: string) =>
  tidyName(
    s.trim().split(/\s+/).map((w, i) => {
      if (i > 0 && SMALL.has(w.toLowerCase())) return w.toLowerCase();
      return w.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join("-");
    }).join(" "),
  );

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(" ").filter(Boolean);

export function shownName(display: string, legal: string): string {
  const d = words(display), l = words(legal);
  const own = tidyName(display);
  const alone = d.length <= 1 || PLACES.has(d.join(" "));
  if (!alone || !l.length || d.join(" ") === l.join(" ")) return own;
  // "LULAC" for LULAC INC is the group's own short name.
  if (l.length <= 2 && d.length === 1 && l[0] === d[0]) return own;
  const parent = nice(legal.replace(/[\s,]+(inc|incorporated|corp|corporation)\.?$/i, ""));
  return !d.length || d.every((w) => l.includes(w)) ? parent : `${parent} (${own})`;
}

export const withShownName = <T extends { display_name: string; name: string; city?: string | null }>(o: T): T => {
  const display_name = shownName(o.display_name, o.name);
  const city = o.city && tidyName(o.city);
  return display_name === o.display_name && city === o.city ? o : { ...o, display_name, city };
};
