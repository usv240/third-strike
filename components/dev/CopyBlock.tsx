"use client";

import { useState } from "react";

/** A code block with a copy button. Real code, so it keeps its monospace face. */
export function CopyBlock({ code, label }: { code: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="copy-block" data-ui data-reveal>
      <div className="copy-head">
        {label ? <span className="font-medium">{label}</span> : <span />}
        <button
          type="button"
          className="link-btn"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
              setTimeout(() => setCopied(false), 1600);
            } catch {}
          }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="console-pre"><code>{code}</code></pre>
    </div>
  );
}
