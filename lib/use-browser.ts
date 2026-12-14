"use client";

import { useSyncExternalStore } from "react";

// Reads a value that only exists in the browser (storage, the URL, today's date) without a hydration mismatch:
// the server and the first client render use the fallback, then React re-reads after hydration.
// It re-reads whenever the site's own "ts:prefs" event or a storage event fires.

function subscribe(onChange: () => void) {
  window.addEventListener("ts:prefs", onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener("ts:prefs", onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useBrowser<T extends string | number | boolean | null>(read: () => T, fallback: T): T {
  return useSyncExternalStore(subscribe, read, () => fallback);
}

/** Tells the rest of the page that a stored preference changed. */
export function announcePrefs() {
  window.dispatchEvent(new Event("ts:prefs"));
}
