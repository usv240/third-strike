"use client";

import { useId, useState } from "react";
import { factNo } from "@/components/landing/FactSheet";
import { checkLine } from "@/lib/ai/checks";
import type { Fact } from "@/lib/facts";
import type { NoteLine, Plant, PlantId } from "@/lib/fool-note";

type Choice = PlantId | "own" | null;

/** The note with one line planted: replaced in place, or added at the end. */
function plantIn(note: NoteLine[], line: NoteLine, at: number | null): { lines: NoteLine[]; index: number } {
  if (at === null) return { lines: [...note, line], index: note.length };
  return { lines: note.map((l, i) => (i === at ? line : l)), index: at };
}

const REPO = "https://github.com/usv240/third-strike/blob/main/lib/ai/checks.ts";

/**
 * "Try to fool the note": a fixed sample handover note, a choice of one mistake to plant, and the result of checkLine,
 * the function the server runs on every sentence the AI writes, run here in the visitor's browser. Nothing is sent.
 */
export function FoolTheNote({ facts, note, plants }: { facts: Fact[]; note: NoteLine[]; plants: Plant[] }) {
  const [pick, setPick] = useState<Choice>(null);
  const [own, setOwn] = useState(note[0].text);
  const [ownCite, setOwnCite] = useState(note[0].cites[0]);
  const ids = useId();
  const plant = plants.find((p) => p.id === pick) ?? null;
  const planted = pick === "own" ? plantIn(note, { text: own, cites: ownCite ? [ownCite] : [] }, null) : plant ? plantIn(note, plant.line, plant.at) : null;
  const lines = planted?.lines ?? note;
  const results = lines.map((l) => checkLine(l.text, l.cites, facts));
  const at = planted?.index ?? -1;
  const fault = at >= 0 ? results[at] : null;
  const cited = at >= 0 ? lines[at].cites.map((c) => facts.find((f) => f.id === c)).filter((f): f is Fact => !!f) : [];
  const standing = results.filter((r) => !r).length;

  return (
    <div className="fool">
      <div className="handover-note">
        {lines.map((l, i) => (
          <p key={`${i}-${l.text}`} className={i === at ? `planted${results[i] ? " struck" : ""}` : undefined}>
            {l.text}{" "}
            <span className="cites">
              {l.cites.map((c) => <span key={c} className="cite">Fact {factNo(c)}</span>)}
            </span>
          </p>
        ))}
        <noscript>
          <p className="t-small mt-4">With JavaScript off, here is each mistake and the check that crosses it out:</p>
          <ul className="handover-struck mt-3">
            {plants.map((p) => (
              <li key={p.id}>
                <span className="struck-text">{p.line.text}</span> <span className="strike-why">{checkLine(p.line.text, p.line.cites, facts)}</span>
              </li>
            ))}
          </ul>
        </noscript>
      </div>
      <div className="grid gap-4">
        <p className="font-black" id={`${ids}-plants`}>Plant one mistake</p>
        <div className="fool-plants" role="group" aria-labelledby={`${ids}-plants`}>
          {plants.map((p) => (
            <button key={p.id} type="button" aria-pressed={pick === p.id} onClick={() => setPick(pick === p.id ? null : p.id)}>
              {p.label}
            </button>
          ))}
          <button type="button" aria-pressed={pick === "own"} onClick={() => setPick(pick === "own" ? null : "own")}>
            Write your own sentence
          </button>
        </div>
        {pick === "own" ? (
          <div className="fool-own">
            <label htmlFor={`${ids}-own`} className="font-medium">Your sentence, added to the note</label>
            <textarea id={`${ids}-own`} value={own} maxLength={400} onChange={(e) => setOwn(e.target.value)} />
            <label htmlFor={`${ids}-cite`} className="font-medium">The fact it cites</label>
            <select id={`${ids}-cite`} value={ownCite} onChange={(e) => setOwnCite(e.target.value)}>
              {facts.map((f) => <option key={f.id} value={f.id}>Fact {factNo(f.id)}: {f.text.length > 70 ? `${f.text.slice(0, 70)}...` : f.text}</option>)}
            </select>
          </div>
        ) : null}
        <div aria-live="polite">
          <div className="fool-result" data-run={pick ? "" : undefined} key={`${pick}-${fault ?? "ok"}`}>
            {at < 0 ? (
              <>
                <p className="stamp held">Stands</p>
                <p>{standing} of {lines.length} sentences pass the checks. Pick a mistake to plant.</p>
              </>
            ) : fault ? (
              <>
                <p className="stamp">Crossed out</p>
                <p><strong>The check says:</strong> {fault}.</p>
                {cited.map((f) => (
                  <p key={f.id} className="fact-quote">Fact {factNo(f.id)}, the fact it cites: {f.text}</p>
                ))}
                <p className="t-small">On a group page this sentence would be shown crossed out, with this reason beside it.</p>
              </>
            ) : (
              <>
                <p className="stamp held">Stands</p>
                <p>
                  This sentence passes. The checks catch a number the cited facts do not hold, a missing cite, a late fine, a request
                  for the older years, the words nonprofit status, and filing before the form opens. They do not judge a promise
                  with no number in it. That is why the date comes from the rule, never from the note.
                </p>
              </>
            )}
          </div>
        </div>
        <p className="t-small muted">
          Checked in your browser by <a href={REPO}>lib/ai/checks.ts</a>, the same function the server runs on every sentence the
          AI writes. Nothing is sent and no AI is called.
        </p>
      </div>
    </div>
  );
}
