import { InfoButton } from "@/components/info/InfoButton";
import { timeline, type OrgLike } from "@/lib/explain";

export function Timeline({ org }: { org: OrgLike }) {
  const cells = timeline(org);
  if (!cells.length) return null;
  return (
    <section aria-labelledby="tl-h" className="mt-16">
      <h2 id="tl-h" className="text-2xl font-black tracking-tight">
        Year by year
        <InfoButton id="timeline.overview" />
      </h2>
      <ol className="timeline mt-4">
        {cells.map((c, i) => (
          <li key={i}>
            <span className={`cell ${c.kind}`} aria-hidden="true" />
            <p className="y tnum">Tax year {c.year}</p>
            <p className="l"><strong>{c.label}</strong>. {c.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
