"use client";

import { useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { CopyText } from "@/components/org/CopyText";
import type { Handover } from "@/lib/ai/handover";

/** "A note for the next treasurer": the AI writes it from the fact sheet, and code checks every sentence. */
export function HandoverNote({ ein, page }: { ein: number; page: string }) {
  const [note, setNote] = useState<Handover | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);

  async function write() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/app/handover", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ein }) });
      const d = await r.json();
      if (r.ok) setNote(d.note);
      else setError(d.error);
    } catch {
      setError("The connection dropped. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const standing = note?.lines.filter((l) => !l.struck) ?? [];
  const struck = note?.lines.filter((l) => l.struck) ?? [];
  const text = note ? [...standing.map((l) => l.text), `The group's page, with every step: ${page}`].join("\n\n") : "";
  const cited = new Set(standing.flatMap((l) => l.cites));

  return (
    <section aria-labelledby="ho-h" className="mt-16 no-print">
      <h2 id="ho-h" className="text-2xl font-black tracking-tight">
        A note for the next treasurer
        <InfoButton id="handover.note" />
      </h2>
      <p className="mt-4 measure">
        The IRS writes to the address on file, often a past treasurer&apos;s. A short note in plain words carries the date to whoever
        takes over. AI writes it from the IRS facts, and code checks every sentence before you see it.
      </p>
      {!note ? (
        <>
          <button type="button" className="btn btn-secondary mt-6" onClick={write} disabled={busy}>
            {busy ? "Writing and checking" : "Write the handover note"}
          </button>
          {error ? <p className="list-error mt-3" role="alert">{error}</p> : null}
        </>
      ) : (
        <div className="handover mt-6" aria-live="polite">
          <div className="handover-note">
            {standing.map((l, i) => (
              <p key={i} className={lit && l.cites.includes(lit) ? "lit" : undefined}>
                {l.text}{" "}
                <span className="cites">
                  {l.cites.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className="cite"
                      onMouseEnter={() => setLit(c)}
                      onMouseLeave={() => setLit(null)}
                      onFocus={() => setLit(c)}
                      onBlur={() => setLit(null)}
                      aria-label={`Cites fact ${c}`}
                    >
                      {c}
                    </button>
                  ))}
                </span>
              </p>
            ))}
            <p className="handover-link">The group&apos;s page, with every step: {page}</p>
            <div className="mt-6">
              <CopyText text={text} label="Copy the note" big />
            </div>
          </div>
          <div className="handover-side">
            <p className="font-medium">
              {note.by === "ai"
                ? `${standing.length} of ${note.lines.length} sentences passed the code checks.`
                : "Too few of the AI's sentences passed, so code wrote this note from the facts' own sentences."}
            </p>
            {struck.length ? (
              <ul className="handover-struck mt-3">
                {struck.map((l, i) => (
                  <li key={i}>
                    <span className="struck-text">{l.text}</span> <span className="strike-why">{l.struck}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            <h3 className="font-black mt-6">The facts it could use</h3>
            <ol className="facts mt-3">
              {note.facts.map((f) => (
                <li key={f.id} className={lit === f.id ? "lit" : cited.has(f.id) ? undefined : "unused"}>
                  <span className="fid tnum">{f.id}</span>
                  <span>{f.text}</span>
                </li>
              ))}
            </ol>
            <p className="t-small mt-4">
              Written by {note.model ?? "code"}
              {note.cost_usd ? `, cost $${note.cost_usd.toFixed(4)}` : ""}. The next visitor reads this same note at no cost.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
