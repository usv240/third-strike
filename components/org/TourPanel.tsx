import Link from "next/link";
import { INFO, type InfoId } from "@/content/info";

// The 60-second tour (?tour=1): what each part of the card means, then three things to try next. No overlay.
const PARTS: InfoId[] = ["card.paper", "card.status", "card.missing", "card.file-by", "card.days-left", "card.as-of", "timeline.overview"];

export function TourPanel() {
  return (
    <section aria-labelledby="tour-h" className="tour no-print">
      <h2 id="tour-h" className="tour-h">The 60-second tour</h2>
      <p className="mt-2">This made-up group shows a full result. Here is how to read its card.</p>
      <dl className="tour-parts">
        {PARTS.map((id) => {
          const e = INFO[id] as { title: string; what: string };
          return (
            <div key={id}>
              <dt>{e.title}</dt>
              <dd>{e.what}</dd>
            </div>
          );
        })}
      </dl>
      <p className="font-black mt-6">Then try</p>
      <ul className="tour-next">
        <li><a href="#second-opinion">The second opinion, where AI argues both sides and code checks every point</a></li>
        <li><Link href="/bring-your-list">Checking a whole list at once</Link></li>
        <li><a href="#tl-h">The year strip, which shows the form on record for each year</a></li>
      </ul>
    </section>
  );
}
