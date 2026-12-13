"use client";

import { useEffect, useState } from "react";
import { daysUntil } from "@/lib/format";

/** Counted on the visitor's device so a cached page never shows a stale count. */
export function DaysLeft({ date }: { date: string }) {
  const [n, setN] = useState<number | null>(null);
  useEffect(() => setN(daysUntil(date)), [date]);
  if (n === null) return <span className="tnum">&nbsp;</span>;
  if (n > 1) return <span className="tnum">{n.toLocaleString("en-US")} days left</span>;
  if (n === 1) return <span>1 day left</span>;
  if (n === 0) return <span>Today is the day</span>;
  return <span>This date has passed. The steps below still apply.</span>;
}
