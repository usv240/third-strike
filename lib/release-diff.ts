// How two environments' loaded data compare. A new build is loaded into the preview site first; the live site reads
// preview's summary and shows the difference on /status until it is reviewed and loaded here too.
// Pure functions, so the page, the review script's twin logic and the unit tests all read the same rule.

export type ReleaseSummary = {
  /** The IRS file date of the loaded release. */
  as_of: string;
  built_at: string;
  /** Groups from the IRS master file, the made-up sample left out. */
  groups: number;
  /** Groups the IRS cancelled that have left its master file. */
  cancelled: number;
  /** Groups by the label a card shows ("2 years missing", "All good"). */
  by_label: Record<string, number>;
  by_state: Record<string, number>;
  /** One value worked out from every row's EIN, status and dates. Two sites with the same value hold the same cards. */
  checksum: string;
};

export type ReleaseDiff = {
  /** Same IRS file date, same counts and the same row checksum. */
  same: boolean;
  sameFiles: boolean;
  groups: number;
  cancelled: number;
  /** Labels whose count changes, largest change first. */
  labels: { label: string; change: number }[];
  statesChanged: number;
  /** The fewest groups that can have changed label: the larger of all gains and all losses, once groups that are
   *  new to the build (or have left it) are set aside. */
  movedAtLeast: number;
};

const changes = (next: Record<string, number>, live: Record<string, number>) =>
  [...new Set([...Object.keys(next), ...Object.keys(live)])]
    .map((k) => ({ key: k, change: (next[k] ?? 0) - (live[k] ?? 0) }))
    .filter((c) => c.change !== 0);

/** `next` is the build waiting (preview); `live` is what visitors see now. */
export function releaseDiff(next: ReleaseSummary, live: ReleaseSummary): ReleaseDiff {
  const labels = changes(next.by_label, live.by_label)
    .map((c) => ({ label: c.key, change: c.change }))
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change) || a.label.localeCompare(b.label));
  const gains = labels.filter((l) => l.change > 0).reduce((a, l) => a + l.change, 0);
  const losses = -labels.filter((l) => l.change < 0).reduce((a, l) => a + l.change, 0);
  const groups = next.groups - live.groups;
  const cancelled = next.cancelled - live.cancelled;
  const statesChanged = changes(next.by_state, live.by_state).length;
  const sameFiles = next.as_of === live.as_of;
  return {
    same: sameFiles && groups === 0 && cancelled === 0 && labels.length === 0 && statesChanged === 0 && next.checksum === live.checksum,
    sameFiles,
    groups,
    cancelled,
    labels,
    statesChanged,
    movedAtLeast: Math.max(gains - Math.max(groups, 0), losses - Math.max(-groups, 0), 0),
  };
}

const signed = (n: number) => `${n > 0 ? "+" : "-"}${Math.abs(n).toLocaleString("en-US")}`;

/** The difference in one plain sentence, for /status. */
export function diffLine(d: ReleaseDiff): string {
  const parts: string[] = [];
  if (d.groups) parts.push(`${signed(d.groups)} groups`);
  if (d.cancelled) parts.push(`${signed(d.cancelled)} cancelled groups`);
  for (const l of d.labels.slice(0, 4)) parts.push(`${l.label} ${signed(l.change)}`);
  if (d.statesChanged) parts.push(`${d.statesChanged.toLocaleString("en-US")} ${d.statesChanged === 1 ? "state's count changes" : "states' counts change"}`);
  if (!parts.length) return "The counts match and some groups' dates differ.";
  return `${parts.join("; ")}.`;
}

/** The checks a build passes before it is offered for review. Each returns the plain reason it is held. */
export function reviewGates(next: ReleaseSummary, live: ReleaseSummary): { name: string; ok: boolean; detail: string }[] {
  const pct = live.groups ? Math.abs(next.groups - live.groups) / live.groups : 0;
  const lost = Object.keys(live.by_state).filter((s) => !(s in next.by_state));
  const worst = Object.keys(live.by_label)
    .map((k) => ({ k, drop: live.by_label[k] ? (live.by_label[k] - (next.by_label[k] ?? 0)) / live.by_label[k] : 0 }))
    .sort((a, b) => b.drop - a.drop)[0];
  return [
    { name: "Files are no older", ok: next.as_of >= live.as_of, detail: `build ${next.as_of}, live ${live.as_of}` },
    { name: "Total within 5%", ok: pct <= 0.05, detail: `${(pct * 100).toFixed(2)}% from ${live.groups.toLocaleString("en-US")}` },
    { name: "Every loaded state is there", ok: lost.length === 0, detail: lost.length ? `absent: ${lost.join(", ")}` : `${Object.keys(next.by_state).length} states and territories` },
    { name: "No label loses more than a fifth", ok: !worst || worst.drop <= 0.2, detail: worst ? `largest drop: ${worst.k}, ${(Math.max(0, worst.drop) * 100).toFixed(1)}%` : "no labels yet" },
  ];
}
