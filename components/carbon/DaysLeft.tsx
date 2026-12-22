"use client";

import { daysUntil } from "@/lib/format";
import { daysLeftEs } from "@/lib/days-left-es";
import { useBrowser } from "@/lib/use-browser";

/** Counted on the visitor's device so a cached page never shows a stale count. */
export function DaysLeft({ date, lang = "en" }: { date: string; lang?: "en" | "es" }) {
  const n = useBrowser(() => daysUntil(date), null);
  if (n === null) return <span className="tnum">&nbsp;</span>;
  if (lang === "es") return <span className="tnum">{daysLeftEs(n)}</span>;
  if (n > 1) return <span className="tnum">{n.toLocaleString("en-US")} days left</span>;
  if (n === 1) return <span>1 day left</span>;
  if (n === 0) return <span>Today is the day</span>;
  return <span>This date has passed. The steps below still apply.</span>;
}
