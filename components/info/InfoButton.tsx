"use client";

import { Popover } from "@base-ui/react/popover";
import { INFO, type InfoId } from "@/content/info";

/**
 * The "i" button. Hover (300 ms) or tap opens a short explanation; Escape closes it.
 * When "Explain this page" is on, the same text also shows inline under the control.
 */
export function InfoButton({ id, label, className }: { id: InfoId; label?: string; className?: string }) {
  const entry: { title: string; what: string; why?: string; learnMore?: { href: string; label: string } } = INFO[id];
  // Spanish entries ("es.") speak Spanish to screen readers too, even though the popup renders outside the page's lang="es".
  const es = id.startsWith("es.");
  return (
    // The word joiner (U+2060), with nowrap on this span, keeps the button on the line of the word before it.
    <span className="info-wrap">
      <span aria-hidden="true">{"\u2060"}</span>
      <Popover.Root>
        <Popover.Trigger
          openOnHover
          delay={300}
          closeDelay={120}
          className={`info-btn no-print ${className ?? ""}`}
          aria-label={`${es ? "Acerca de" : "About"}: ${entry.title}`}
          data-info={id}
        >
          <span className="info-dot" aria-hidden="true">i</span>
          {label ? <span>{label}</span> : null}
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner sideOffset={8} collisionPadding={16}>
            <Popover.Popup className="info-pop" lang={es ? "es" : undefined}>
              <Popover.Title render={<h3 />}>{entry.title}</Popover.Title>
              <Popover.Description>{entry.what}</Popover.Description>
              {entry.why ? <p className="why">{entry.why}</p> : null}
              {entry.learnMore ? <a href={entry.learnMore.href}>{entry.learnMore.label}</a> : null}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </span>
  );
}

/** Inline copy shown when Explain mode is on. Server-safe. */
export function InfoInline({ id }: { id: InfoId }) {
  const entry: { what: string } = INFO[id];
  return <span className="info-inline" data-info-inline={id}>{entry.what}</span>;
}
