"use client";

import { Menu } from "@base-ui/react/menu";
import { useState, useSyncExternalStore } from "react";
import type { ShareMessage } from "@/lib/share";

const noop = () => () => {};
// On a phone the button opens the phone's own share sheet (Messages, WhatsApp, Mail); elsewhere a short menu.
const phoneShare = () => typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;

/** The words on the button and in its menu. `tail` joins the message to the group's page. */
export type SendWords = { button: string; copied: string; sms: string; email: string; copy: string; tail: string };

const EN: SendWords = {
  button: "Send to the treasurer",
  copied: "Message copied",
  sms: "Text message",
  email: "Email",
  copy: "Copy the message",
  tail: "The steps and the IRS sources:",
};

/**
 * "Send to the treasurer": the card's status and date, filled in, for whoever files. The Spanish page passes its own
 * words (lib/es-labels.ts) and a message written from the Spanish card.
 */
export function SendToTreasurer({ share, words: w = EN }: { share: ShareMessage; words?: SendWords }) {
  const native = useSyncExternalStore(noop, phoneShare, () => false);
  const [copied, setCopied] = useState(false);
  const full = `${share.text} ${w.tail} ${share.url}`;

  if (native) {
    return (
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => navigator.share({ title: share.subject, text: share.text, url: share.url }).catch(() => {})}
      >
        {w.button}
      </button>
    );
  }
  return (
    <Menu.Root>
      <Menu.Trigger className="btn btn-secondary">
        <span aria-live="polite">{copied ? w.copied : w.button}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="start" collisionPadding={16}>
          <Menu.Popup className="share-pop">
            <p className="share-preview">{full}</p>
            <Menu.LinkItem className="share-item" href={share.sms}>{w.sms}</Menu.LinkItem>
            <Menu.LinkItem className="share-item" href={share.mailto}>{w.email}</Menu.LinkItem>
            <Menu.Item
              className="share-item"
              onClick={async () => {
                await navigator.clipboard.writeText(full);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              {w.copy}
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
