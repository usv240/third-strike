"use client";

import { useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { SignedCopy } from "./SignedCopy";

export function OrgActions({ icsHref, reportHref, ein }: { icsHref: string | null; reportHref: string; ein: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap gap-3 mt-8 no-print">
      {icsHref ? (
        <span className="inline-flex items-center">
          <a className="btn btn-primary" href={icsHref}>Add to calendar</a>
          <InfoButton id="remind.ics" />
        </span>
      ) : null}
      <span className="inline-flex items-center">
        <button type="button" className="btn btn-secondary" onClick={() => window.print()}>Print the carbon copy</button>
        <InfoButton id="print.copy" />
      </span>
      <span className="inline-flex items-center">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(location.href);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        >
          <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
        </button>
        <InfoButton id="card.copy-link" />
      </span>
      <SignedCopy ein={ein} />
      <p className="report-line">
        <a href={reportHref}>Report a wrong date</a>
        <InfoButton id="feedback.wrong-date" />
      </p>
    </div>
  );
}
