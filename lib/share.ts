import { cardCopy, type OrgLike } from "./explain";
import { formatEin, longDate } from "./format";

export type ShareMessage = { subject: string; text: string; url: string; sms: string; mailto: string };

/**
 * The message "Send to the treasurer" fills in: the card's own words and date, short enough for a text message,
 * with the group's page for the steps and the IRS sources. Built on the server from the same card copy.
 */
export function shareMessage(o: OrgLike & { ein: number; city: string | null; state: string | null; next_due: string | null }, url: string, now: Date = new Date()): ShareMessage {
  const c = cardCopy(o, now);
  const place = [o.city, o.state].filter(Boolean).join(", ");
  const line = /[.!?]$/.test(c.statusLine) ? c.statusLine : `${c.statusLine}.`;
  const when = c.dateLabel && c.date ? ` ${c.dateLabel} ${longDate(c.date)}.` : "";
  const body = `${o.display_name} (${place ? `${place}, ` : ""}EIN ${formatEin(o.ein)}): ${line}${when}`;
  const text = `${body} The steps and the IRS sources: ${url}`;
  const subject = `${o.display_name}: ${c.statusLine.replace(/\.$/, "")}`;
  return {
    subject,
    // The native share sheet gets the link separately, so apps that add it themselves do not show it twice.
    text: body,
    url,
    sms: `sms:?&body=${encodeURIComponent(text)}`,
    mailto: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`,
  };
}
