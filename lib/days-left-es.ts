// Kept apart from lib/explain-es.ts so the countdown, which runs in the browser, loads only these few words.

/** Days left, in Spanish, for the countdown under the date. */
export function daysLeftEs(n: number): string {
  if (n > 1) return `Quedan ${n.toLocaleString("es-US")} días`;
  if (n === 1) return "Queda 1 día";
  if (n === 0) return "Hoy es el día";
  return "Esta fecha ya pasó. Los pasos de abajo siguen sirviendo.";
}
