"use client";

import { InfoButton } from "@/components/info/InfoButton";
import type { ShareMessage } from "@/lib/share";
import { SendToTreasurer } from "./SendToTreasurer";
import { SignedCopy } from "./SignedCopy";

export function OrgActions({ icsHref, reportHref, ein, share }: { icsHref: string | null; reportHref: string; ein: string; share: ShareMessage }) {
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
        <SendToTreasurer share={share} />
        <InfoButton id="card.send" />
      </span>
      <SignedCopy ein={ein} />
      <p className="report-line">
        <a href={reportHref}>Report a wrong date</a>
        <InfoButton id="feedback.wrong-date" />
      </p>
    </div>
  );
}
