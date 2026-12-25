import type { ReactNode } from "react";
import { BuiltWith } from "@/components/shell/BuiltWith";

export type TocItem = { id: string; label: string };

/**
 * A reading page: title, lead, a contents rail that sticks on desktop, then the sections. On a phone the contents are
 * one closed line, so the first section, which holds the result, starts on the first screen.
 */
export function ReadLayout({ title, lead, toc, children, extra, aside }: {
  title: ReactNode;
  lead: ReactNode;
  toc: TocItem[];
  children: ReactNode;
  extra?: string;
  aside?: ReactNode;
}) {
  const links = (
    <ol>
      {toc.map((t) => (
        <li key={t.id}><a href={`#${t.id}`}>{t.label}</a></li>
      ))}
    </ol>
  );
  return (
    <>
      <header className="wrap read-head">
        <h1 className="t-head read-title">{title}</h1>
        <div className="t-lead measure mt-6">{lead}</div>
        {aside}
      </header>
      <div className="wrap read-grid">
        <nav className="read-rail" aria-label="On this page">
          <p className="font-black">On this page</p>
          {links}
        </nav>
        <details className="read-jump">
          <summary>On this page</summary>
          <nav aria-label="On this page">{links}</nav>
        </details>
        <div className="read-body">{children}</div>
      </div>
      <BuiltWith extra={extra} />
    </>
  );
}

/** One section of a reading page. Headings stay short so they fit two lines at every width. */
export function ReadSection({ id, title, info, children, wide }: { id: string; title: string; info?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={`read-section${wide ? " wide" : ""}`}>
      <h2 id={`${id}-h`} className="read-h" data-reveal>
        {title}
        {info}
      </h2>
      <div className="read-text">{children}</div>
    </section>
  );
}
