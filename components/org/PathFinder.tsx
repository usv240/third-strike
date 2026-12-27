"use client";

import { useId, useState, type ReactNode } from "react";
import { REAPPLY_FEE } from "@/content/fees";
import { longDate } from "@/lib/format";
import { findPath, SOURCES, type Answers, type Facts, type Question, type Route } from "@/lib/reinstatement";

function YesNo({ q, value, onChange }: { q: Question; value: boolean | null; onChange: (v: boolean) => void }) {
  const id = useId();
  return (
    <div>
      <p id={id} className="font-bold">{q.text}</p>
      <p className="t-small muted mt-1">{q.help}</p>
      <div className="seg-control mt-3" role="group" aria-labelledby={id}>
        <button type="button" className={value === true ? "on" : ""} aria-pressed={value === true} onClick={() => onChange(true)}>Yes</button>
        <button type="button" className={value === false ? "on" : ""} aria-pressed={value === false} onClick={() => onChange(false)}>No</button>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[11rem_minmax(0,1fr)] sm:gap-5">
      <dt className="t-small muted">{label}</dt>
      <dd className="m-0">{children}</dd>
    </div>
  );
}

function Path({ r, facts }: { r: Route; facts: Facts }) {
  return (
    <div className="bg-paper-2 p-4 sm:p-5 max-w-[760px]" data-ui>
      <h3 className="text-xl font-black tracking-tight">{r.name}</h3>
      <p className="t-small muted mt-1">Revenue Procedure 2014-11, section <span className="tnum">{r.section}</span></p>
      <dl className="mt-5 grid gap-4">
        <Row label="What it does">
          {r.backdated ? (
            <>Restores the status back to the day it ended{facts.revokedOn ? <>, <span className="tnum">{longDate(facts.revokedOn)}</span></> : null}, as if it never stopped.</>
          ) : (
            <>Restores the status from the day the application is post-marked. The time between the day it ended and that day stays without it.</>
          )}
        </Row>
        <Row label="Send it by">
          {r.sendBy ? <strong className="tnum">{longDate(r.sendBy)}</strong> : "No last day"}
        </Row>
        <Row label="Form and fee">
          <ul className="grid gap-1 list-none p-0 m-0">
            {r.forms.map((f) => (
              <li key={f.form}>
                <strong>{f.form}</strong>
                {f.fee !== null ? <>, <span className="tnum">${f.fee}</span></> : <>. {REAPPLY_FEE.rp} sets its fee</>}
                {f.who ? `, ${f.who}` : null}
              </li>
            ))}
          </ul>
          <p className="t-small muted mt-1">Paid on Pay.gov when the application is filed.</p>
        </Row>
        <Row label="Box on the form">
          {r.forms.map((f, i) => <span key={f.form}>{i ? " " : ""}{f.form}: {f.box}.</span>)}
        </Row>
        <Row label="Goes with it">
          <ul className="grid gap-2 list-none p-0 m-0">
            {r.sendWith.map((s) => <li key={s}>{s}</li>)}
          </ul>
        </Row>
        <Row label="How long the IRS takes">
          <p>The IRS page dated <span className="tnum">{longDate(SOURCES.timing.reviewed)}</span> says, for every application on the form:</p>
          <ul className="grid gap-1 list-none p-0 m-0 mt-1">
            {r.forms.map((f) => <li key={f.form} className="tnum">&ldquo;{f.timing}&rdquo;</li>)}
          </ul>
        </Row>
      </dl>
    </div>
  );
}

/** Two questions the IRS record cannot answer, and the path they lead to. Works on this device; nothing is sent. */
export function PathFinder({ facts }: { facts: Facts }) {
  const [a, setA] = useState<Answers>({ small: null, reason: null });
  const found = findPath(facts, a);
  const fresh = found.other;
  return (
    <div className="mt-6 grid gap-6">
      {found.questions.map((q) => (
        <YesNo key={`${q.id}:${q.text}`} q={q} value={a[q.id]} onChange={(v) => setA((was) => ({ ...was, [q.id]: v }))} />
      ))}
      <div role="status" aria-live="polite" className="grid gap-4">
        {found.route ? (
          <>
            <p className="measure">{found.why.join(" ")}</p>
            <Path r={found.route} facts={facts} />
            {fresh ? (
              <p className="measure t-small">
                Also open: {fresh.name.toLowerCase()}, section <span className="tnum">{fresh.section}</span>. It asks for no written reason and has no last
                day, and it restores the status from the post-mark day and not back to the day it ended.
              </p>
            ) : null}
          </>
        ) : (
          <p className="measure t-small muted">
            {found.why.join(" ")} {found.questions.length > 1 ? "One more answer picks the path." : "An answer above picks the path."}
          </p>
        )}
      </div>
    </div>
  );
}
