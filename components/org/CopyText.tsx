"use client";

import { useState } from "react";

/** A small copy button. The label names what it copies, and the confirmation is read out once. */
export function CopyText({ text, label, big }: { text: string; label: string; big?: boolean }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={big ? "btn btn-secondary" : "copy-chip"}
      aria-label={copied ? undefined : label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {}
      }}
    >
      <span aria-live="polite">{copied ? "Copied" : big ? label : "Copy"}</span>
    </button>
  );
}
