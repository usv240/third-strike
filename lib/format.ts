// Shared by server and client code. Dates arrive as "YYYY-MM-DD" strings and are treated as calendar days.

export function parseDay(d: string): Date {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function longDate(d: string | null | undefined): string {
  if (!d) return "";
  return parseDay(d).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });
}

export function shortDate(d: string | null | undefined): string {
  if (!d) return "";
  return parseDay(d).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
}

/** True when a cell holds an EIN and nothing else: nine digits, with or without the dash. */
export function looksLikeEin(v: string | null | undefined): boolean {
  return /^\s*\d{2}-?\d{7}\s*$/.test(v ?? "");
}

export function formatEin(ein: number): string {
  const s = String(ein).padStart(9, "0");
  return `${s.slice(0, 2)}-${s.slice(2)}`;
}

export function addMonthsDay(d: string, months: number): string {
  const t = parseDay(d);
  const y = t.getUTCFullYear();
  const m = t.getUTCMonth() + months;
  const out = new Date(Date.UTC(y, m, 1));
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(t.getUTCDate(), last));
  return out.toISOString().slice(0, 10);
}

/** The data is Georgia's, so "today" is the calendar day in Eastern time on the server, the browser and the API alike. */
export const ZONE = "America/New_York";

export function todayET(now = new Date()): string {
  return now.toLocaleDateString("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
}

/** Calendar days from today (Eastern time) to d. */
export function daysUntil(d: string, now = new Date()): number {
  return Math.round((parseDay(d).getTime() - parseDay(todayET(now)).getTime()) / 86400000);
}

/** A timestamp (ISO or Postgres text) shown as an Eastern-time calendar date. */
export function longDateTime(s: string | null | undefined): string {
  if (!s) return "";
  const t = new Date(s.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00"));
  return Number.isNaN(t.getTime()) ? "" : t.toLocaleDateString("en-US", { timeZone: ZONE, month: "long", day: "numeric", year: "numeric" });
}

export const SAMPLE_EIN = 1234567;
export function slugFor(ein: number): string {
  return ein === SAMPLE_EIN ? "sample" : String(ein).padStart(9, "0");
}

export function nextDay(d: string): string {
  const t = parseDay(d);
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10);
}
