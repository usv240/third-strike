import Link from "next/link";
import type { ShellLink } from "./lang";

/**
 * One link of the header or the footer. A Spanish label that leads to a page written only in English carries
 * hreflang="en", and the small mark "(en inglés)" when one is given.
 */
export function ShellAnchor({ item, mark, english = item.english }: { item: ShellLink; mark?: string; english?: boolean }) {
  const hrefLang = english ? "en" : undefined;
  const body = (
    <>
      {item.label}
      {item.english && mark ? <> <span className="en-mark">{mark}</span></> : null}
    </>
  );
  // A link that may leave the site stays a plain anchor.
  if (item.external) return <a href={item.href} hrefLang={hrefLang}>{body}</a>;
  return <Link href={item.href} hrefLang={hrefLang}>{body}</Link>;
}
