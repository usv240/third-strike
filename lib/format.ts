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

/** Calendar days from today (on this device) to d. */
export function daysUntil(d: string, now = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((parseDay(d).getTime() - today) / 86400000);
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
