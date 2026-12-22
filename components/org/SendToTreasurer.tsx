"use client";

import { Menu } from "@base-ui/react/menu";
import { useState, useSyncExternalStore } from "react";
import type { ShareMessage } from "@/lib/share";

const noop = () => () => {};
// On a phone the button opens the phone's own share sheet (Messages, WhatsApp, Mail); elsewhere a short menu.
const phoneShare = () => typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches;

/** "Send to the treasurer": the card's status and date, filled in, for whoever files. */
export function SendToTreasurer({ share }: { share: ShareMessage }) {
  const native = useSyncExternalStore(noop, phoneShare, () => false);
  const [copied, setCopied] = useState(false);
  const full = `${share.text} The steps and the IRS sources: ${share.url}`;

  if (native) {
    return (
      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => navigator.share({ title: share.subject, text: share.text, url: share.url }).catch(() => {})}
      >
        Send to the treasurer
      </button>
    );
  }
  return (
    <Menu.Root>
      <Menu.Trigger className="btn btn-secondary">
        <span aria-live="polite">{copied ? "Message copied" : "Send to the treasurer"}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={6} align="start" collisionPadding={16}>
          <Menu.Popup className="share-pop">
            <p className="share-preview">{full}</p>
            <Menu.LinkItem className="share-item" href={share.sms}>Text message</Menu.LinkItem>
            <Menu.LinkItem className="share-item" href={share.mailto}>Email</Menu.LinkItem>
            <Menu.Item
              className="share-item"
              onClick={async () => {
                await navigator.clipboard.writeText(full);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
            >
              Copy the message
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
