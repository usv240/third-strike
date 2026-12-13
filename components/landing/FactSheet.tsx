import type { Fact } from "@/lib/facts";

export function FactSheet({ facts }: { facts: Fact[] }) {
  return (
    <ol className="facts" aria-label="Fact sheet">
      {facts.map((f) => (
        <li key={f.id} id={`fact-${f.id}`}>
          <span className="fid tnum">{f.id}</span>
          <span>{f.text}</span>
        </li>
      ))}
    </ol>
  );
}
