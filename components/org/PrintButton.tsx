"use client";

/** Prints the page; the print styles keep the card, the steps and the letter on paper. */
export function PrintButton({ label }: { label: string }) {
  return <button type="button" className="btn btn-secondary" onClick={() => window.print()}>{label}</button>;
}
