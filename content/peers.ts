// Exact counts from third-strike-check/peers_counts.py (Dec 13, 2026). Two missing years, last day inside each test window.
export type PeerKey = "long-old" | "long-new" | "card-old" | "card-new";
export const PEERS: Record<PeerKey, { label: string; tests: { year: string; n: number; filed: number }[] }> = {
  "long-old": { label: "groups that file the 990 or 990-EZ and are over five years old", tests: [{ year: "2024", n: 246, filed: 145 }, { year: "2025", n: 217, filed: 119 }] },
  "long-new": { label: "groups that file the 990 or 990-EZ and were recognised in the last five years", tests: [{ year: "2024", n: 62, filed: 28 }, { year: "2025", n: 60, filed: 27 }] },
  "card-old": { label: "e-Postcard groups over five years old", tests: [{ year: "2024", n: 999, filed: 273 }, { year: "2025", n: 758, filed: 179 }] },
  "card-new": { label: "e-Postcard groups recognised in the last five years", tests: [{ year: "2024", n: 693, filed: 166 }, { year: "2025", n: 593, filed: 161 }] },
};

export function peerKey(filingReq: number | null, rulingYm: number | null, asOf: string): PeerKey {
  const long = filingReq === 1; // filing code 01
  // Same split as peers.py: recognised within five calendar years of the file date.
  const young = rulingYm != null && Number(asOf.slice(0, 4)) - Math.floor(rulingYm / 100) <= 5;
  return `${long ? "long" : "card"}-${young ? "new" : "old"}` as PeerKey;
}
