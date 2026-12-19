"use client";

import { useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import type { Fact } from "@/lib/facts";
import { longDateTime } from "@/lib/format";
import type { Claim, DebateResult } from "@/lib/ai/debate";
import { PER_RUN } from "@/content/cost";

type Shown = DebateResult & { created_at?: string; precomputed?: boolean };

const VERDICT = { file_now: "File now", check_first: "Check this first" } as const;

const dayOf = (s?: string) => longDateTime(s);

function Cites({ ids, onHover }: { ids: string[]; onHover: (id: string | null) => void }) {
  return (
    <span className="cites">
      {ids.map((id) => (
        <button
          key={id}
          type="button"
          className="cite"
          onMouseEnter={() => onHover(id)}
          onMouseLeave={() => onHover(null)}
          onFocus={() => onHover(id)}
          onBlur={() => onHover(null)}
          aria-label={`Cites fact ${id}`}
        >
          {id}
        </button>
      ))}
    </span>
  );
}

function ClaimList({ title, claims, onHover, info }: { title: string; claims: Claim[]; onHover: (id: string | null) => void; info?: boolean }) {
  return (
    <div className="claims">
      <h3 className="font-black text-lg">{title}</h3>
      <ol className="mt-3 grid gap-3">
        {claims.map((c, i) => (
          <li key={i} className={`claim${c.struck ? " struck" : ""}`} style={{ animationDelay: `${120 + i * 90}ms` }}>
            <p className="claim-text">{c.text}</p>
            <p className="mt-2 t-small">
              <Cites ids={c.cites} onHover={onHover} />
              {c.by === "code" ? <span className="muted"> Written by code: no sign of a delay to weigh.</span> : null}
              {c.struck ? (
                <span className="strike-why">
                  {c.struck}
                  {info ? <InfoButton id="debate.strike" /> : null}
                </span>
              ) : null}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** fileWords: the "file" answer in words, timed on the server ("File now", or "File from January 1" before the next form opens). */
export function SecondOpinion({ ein, facts, initial, name, fileWords = "File now" }: { ein: number; facts: Fact[]; initial: Shown | null; name: string; fileWords?: string }) {
  const words = (v: keyof typeof VERDICT) => (v === "file_now" ? fileWords : VERDICT[v]);
  const [d, setD] = useState<Shown | null>(initial);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [runKey, setRunKey] = useState(0);

  async function run(again: boolean) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/app/debate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ein, again }) });
      const j = await r.json();
      if (j.debate) {
        setD(j.debate);
        setRunKey((k) => k + 1);
        if (j.note) setMsg(j.note);
      } else setMsg(j.error ?? "The second opinion is resting for a moment.");
    } catch {
      setMsg("The second opinion is resting for a moment. The rule check above still stands.");
    } finally {
      setBusy(false);
    }
  }

  const shownFacts = d?.facts ?? facts;
  const fileNow = d?.claims.filter((c) => c.side === "file_now") ?? [];
  const check = d?.claims.filter((c) => c.side === "check_first") ?? [];
  const struck = d?.claims.filter((c) => c.struck).length ?? 0;

  return (
    <section id="second-opinion" aria-labelledby="so-h" className="mt-16 scroll-mt-8">
      <h2 id="so-h" className="text-2xl font-black tracking-tight">
        Could this be wrong?
        <InfoButton id="debate.overview" />
      </h2>
      <p className="mt-4 measure">
        IRS files run a few weeks behind. AI on Amazon Bedrock reads the fact sheet for {name}: one voice makes the case to file
        now, one looks for signs the record is out of date, and a referee explains the answer in plain words. Code checks every
        point, and the measured rule has the last word: it gives the same answer on every visit, and a note cannot talk it round.
      </p>

      <div className="so-grid mt-8">
        <div className="fact-panel">
          <h3 className="font-black text-lg">
            Fact sheet
            <InfoButton id="debate.facts" />
          </h3>
          <ol className="facts mt-3">
            {shownFacts.map((f) => (
              <li key={f.id} className={hover === f.id ? "lit" : undefined}>
                <span className="fid tnum">{f.id}</span>
                <span>{f.text}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="min-w-0" aria-live="polite">
          {!d ? (
            <div className="so-start">
              <p>Takes about three seconds and costs Third Strike {PER_RUN}.</p>
              <button type="button" className="btn btn-primary mt-4" onClick={() => run(false)} disabled={busy}>
                {busy ? "Reading the record…" : "Get a second opinion"}
              </button>
            </div>
          ) : (
            <div key={runKey} className="so-result">
              <div className="so-sides">
                <ClaimList title={fileWords} claims={fileNow} onHover={setHover} info />
                <ClaimList title="Could be a mistake" claims={check} onHover={setHover} />
              </div>

              <div className="referee mt-6">
                <h3 className="font-black text-lg">
                  Referee
                  <InfoButton id="debate.referee" />
                </h3>
                <p className="mt-2">
                  <span className={`verdict ${d.verdict}`}>{words(d.verdict)}</span>
                </p>
                {d.check_first ? <p className="mt-3 font-medium">{d.check_first}</p> : null}
                {d.guard_reason ? (
                  <>
                    <p className="mt-3">
                      {d.verdict === "file_now"
                        ? "Filing the yearly form by its date is the safe step. The dates are on the card above."
                        : "Do the one check above, then file by the date on the card."}
                    </p>
                    <div className="guard mt-4 t-small">
                      <p>
                        <strong>The referee said {words(d.referee.raw_verdict)}: </strong>
                        &ldquo;{d.referee.summary}&rdquo;
                      </p>
                      <p className="mt-2">
                        {d.guard_reason}
                        <InfoButton id="debate.guard" />
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="mt-3">{d.referee.summary}</p>
                )}
              </div>

              <p className="t-small muted mt-4">
                Checks that ran: every point cites a fact on the sheet, every number in it appears in the facts it cites, no point
                claims a late fine for the e-Postcard, asks for the older missing years or asks for a form before its year has ended, and each &ldquo;could be a mistake&rdquo; point
                cites a sign of a delay.{" "}
                {struck ? `${struck} point${struck === 1 ? "" : "s"} crossed out.` : "Every point from the two sides passed."}{" "}
                {d.referee.summary_fault
                  ? `The referee's own summary did not pass (${d.referee.summary_fault.charAt(0).toLowerCase()}${d.referee.summary_fault.slice(1)}), so code wrote the summary from the fact sheet.`
                  : "The referee's summary passed the number, year, late-fine, advice and timing checks."}{" "}
                {d.verdict === "check_first" ? "The sentence naming the check is written by code." : ""}
              </p>
              <p className="t-small mt-2">
                The database holds this answer to the measured rule. <a href="/change-the-answer">Try to change it yourself</a>.
              </p>

              <details className="trace mt-4">
                <summary>How this answer was made</summary>
                <ul className="mt-2 grid gap-1 t-small">
                  {d.usage.map((u) => (
                    <li key={u.role} className="tnum">
                      {u.role === "referee" ? "Referee" : u.role === "file_now" ? `${fileWords} side` : "Could be a mistake side"}: {u.model},{" "}
                      {u.input_tokens} tokens in, {u.output_tokens} out, {(u.ms / 1000).toFixed(1)} s
                    </li>
                  ))}
                  {d.referee.summary_fault && d.referee.summary_said ? (
                    <li>
                      The referee&rsquo;s own summary, set aside by the check: &ldquo;{d.referee.summary_said}&rdquo;
                    </li>
                  ) : null}
                  <li className="tnum">
                    Cost about ${d.cost_usd.toFixed(4)}
                    <InfoButton id="debate.cost" />, prompt {d.prompt_version}
                  </li>
                </ul>
              </details>

              <p className="t-small mt-4">
                {d.created_at ? (
                  <>
                    Debated {dayOf(d.created_at)}.
                    <InfoButton id="debate.precomputed" />{" "}
                  </>
                ) : null}
                <button type="button" className="link-btn" onClick={() => run(true)} disabled={busy}>
                  {busy ? "Running…" : "Run again"}
                </button>
                <InfoButton id="debate.run-again" />
              </p>
            </div>
          )}
          {msg ? <p className="mt-3 t-small" role="status">{msg}</p> : null}
        </div>
      </div>
    </section>
  );
}
