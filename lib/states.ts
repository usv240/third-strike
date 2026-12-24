// US state names and codes, and the reading of a state at the end of a search ("band boosters georgia").

export const STATE_NAME: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware",
  DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota",
  MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico",
  NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", PR: "Puerto Rico",
  RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia",
  WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

const BY_NAME = Object.entries(STATE_NAME).map(([code, name]) => ({ code, words: name.toLowerCase() })).sort((a, b) => b.words.length - a.words.length);

/** Codes that are also everyday or school words: "ms" is a middle school, "in" and "or" are words. Read as a state only in capitals or after a comma. */
const ALSO_WORDS = new Set(["AL", "DE", "HI", "ID", "IN", "LA", "MA", "ME", "MS", "OH", "OK", "OR", "PA", "CO"]);

/**
 * The state at the end of a search, and the words before it: "band boosters georgia" is "band boosters" in GA.
 * Null when the search ends some other way or names only a state, since then the words are the name itself.
 */
export function trailingState(raw: string): { rest: string; state: string } | null {
  const q = raw.trim().replace(/\s+/g, " ");
  const low = q.toLowerCase();
  const cut = (n: number, state: string) => {
    const rest = q.slice(0, q.length - n).replace(/[\s,]+$/, "").replace(/\s+in$/i, "");
    return /[\p{L}\p{N}]/u.test(rest) ? { rest, state } : null;
  };
  for (const s of BY_NAME) if (low.endsWith(` ${s.words}`) || low.endsWith(`,${s.words}`)) return cut(s.words.length, s.code);
  const m = /([\s,]+)([A-Za-z]{2})$/.exec(q);
  const code = m?.[2].toUpperCase();
  if (!m || !code || !(code in STATE_NAME)) return null;
  // In a search typed all in capitals, capitals say nothing, so an everyday word still needs its comma.
  const inCapitals = m[2] === code && q !== q.toUpperCase();
  if (ALSO_WORDS.has(code) && !inCapitals && !m[1].includes(",")) return null;
  return cut(2, code);
}
