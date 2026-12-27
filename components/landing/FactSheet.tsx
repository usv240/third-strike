import type { Fact } from "@/lib/facts";

/** A fact's number as a reader sees it: "5" for the id "F5" the checks use. */
export const factNo = (id: string) => id.replace(/^F/, "");

export function FactSheet({ facts }: { facts: Fact[] }) {
  return (
    <ol className="facts" aria-label="Fact sheet">
      {facts.map((f) => (
        <li key={f.id} id={`fact-${f.id}`}>
          <span className="fid tnum">{factNo(f.id)}</span>
          <span>{f.text}</span>
        </li>
      ))}
    </ol>
  );
}
