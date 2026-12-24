import type { Metadata } from "next";
import Link from "next/link";
import { SearchBox } from "@/components/search/SearchBox";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { formatEin, slugFor } from "@/lib/format";
import { STATE_NAME, trailingState } from "@/lib/states";
import { VISIBLE, searchOrgs, statusClass, type SearchHit } from "@/lib/org";

export const metadata: Metadata = { title: "Search results", robots: { index: false, follow: true } };

/**
 * The search box answers as you type when the browser runs scripts. This page is where its form goes
 * when it does not: the same search, run on the server, as a plain list of links.
 */
export default async function ResultsPage({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const raw = (await searchParams).q;
  const q = (Array.isArray(raw) ? raw[0] : raw ?? "").trim().slice(0, 120);
  let hits: SearchHit[] = [];
  let broad = false;
  const typed = trailingState(q);
  const first = typed ? STATE_NAME[typed.state] : null;
  if (q) {
    try {
      hits = await searchOrgs(q, 20);
    } catch {
      // A term that covers too many groups runs past the time limit; the page says how to narrow it.
      broad = true;
    }
  }
  return (
    <>
      <section className="wrap py-16 lg:py-24">
        <h1 className="t-head max-w-[18ch]">{q ? `Groups matching ${q}` : "Check a group"}</h1>
        {q && hits.length > 0 ? (
          <>
            <p className="t-lead mt-6 measure">
              {hits.length === 1 ? "One group comes close." : `${hits.length} groups come close.`} Pick yours by its city and state.{first && hits.some((h) => h.state === typed?.state) ? ` Groups in ${first} come first.` : ""}
            </p>
            <ul className="result-links mt-8">
              {hits.map((h) => (
                <li key={h.ein}>
                  <Link href={`/org/${slugFor(h.ein)}`}>{h.display_name}</Link>
                  <span className="t-small muted block tnum">
                    {[h.city, h.state].filter(Boolean).join(", ")}, EIN {formatEin(h.ein)}
                  </span>
                  <span className={`tag ${statusClass(h.status)}`}>{VISIBLE[h.status] ?? "All good"}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="t-lead mt-6 measure">
            {!q
              ? "Type the name on the group's bank account, its school, or its EIN."
              : broad
                ? "That search covers too many groups. Add a word, such as the school or the city."
                : "No match among the groups loaded. Try the EIN, or fewer words such as the school's name."}
          </p>
        )}
        <p className="mt-10 measure">Search again by the group&apos;s name, its school, its city or its EIN:</p>
        <div className="mt-6"><SearchBox /></div>
        <p className="t-small mt-8">
          <Link href="/check#any-state">Work out a date for a group in any state from two answers</Link>
        </p>
      </section>
      <BuiltWith extra="Postgres full-text and trigram search on Amplify" />
    </>
  );
}
