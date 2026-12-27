// The demo video. No video is recorded yet, so the address is empty and the home page shows nothing in its place.
// When there is one, paste its full https address here. The page shows a plain link, because the site's content
// security policy (next.config.ts) allows no frames from other sites; an embedded player needs a frame-src entry first.
export const VIDEO = { url: "", label: "Watch the short video" };

/** The link the home page shows, or null when no video is set. Only a full https address counts. */
export function videoLink(v: { url: string; label: string } = VIDEO): { href: string; label: string } | null {
  const url = v.url.trim();
  if (!/^https:\/\/[^\s/]+\.[^\s/]+\//.test(url)) return null;
  return { href: url, label: v.label };
}
