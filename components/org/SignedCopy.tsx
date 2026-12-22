"use client";

import { useState } from "react";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";

/** "Get a signed copy": the card's facts signed with the site's AWS KMS key, with a /verify link anyone can check. */
export function SignedCopy({ ein }: { ein: string }) {
  const [busy, setBusy] = useState(false);
  const [href, setHref] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function sign() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/app/sign", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ein }) });
      const d = await r.json();
      if (r.ok) setHref(d.verify);
      else setError(d.error);
    } catch {
      setError("The connection dropped. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (href) {
    return (
      <span className="signed-copy inline-flex flex-wrap items-center gap-3" role="status">
        <Link className="btn btn-secondary" href={href}>Open the signed copy</Link>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(new URL(href, location.href).toString());
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        >
          <span aria-live="polite">{copied ? "Link copied" : "Copy its link"}</span>
        </button>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center">
      <button type="button" className="btn btn-secondary" onClick={sign} disabled={busy}>{busy ? "Signing" : "Get a signed copy"}</button>
      <InfoButton id="card.signed" />
      {error ? <span className="list-error" role="alert">{error}</span> : null}
    </span>
  );
}
