"use client";

import { useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { useEarlyText } from "@/lib/use-early-text";

const WHEN: Record<string, string> = { opens: "the day the form opens", d30: "30 days before the last day", d7: "7 days before", d1: "the day before" };
const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "long", day: "numeric", year: "numeric" });

/** "Email me before the date": Amazon SNS holds the address, EventBridge Scheduler sends each reminder. */
/** `sub`: shown as a part of "Take it with you", under that heading, in place of a section of its own. */
export function EmailReminder({ ein, sub = false }: { ein: string; sub?: boolean }) {
  const H = sub ? "h3" : "h2";
  const [email, setEmail] = useState("");
  useEarlyText("remind-email", setEmail);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ kind: string; day: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/app/remind", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ein, email }) });
      const d = await r.json();
      if (r.ok) { setDone(d.dates); setNote(d.note ?? null); setEmail(""); } else setError(d.error);
    } catch {
      setError("The connection dropped. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="remind-h" className={`remind no-print ${sub ? "mt-8" : "mt-16"}`}>
      <H id="remind-h" className={sub ? "font-black text-lg" : "text-2xl font-black tracking-tight"}>
        Email me before the date
        <InfoButton id="remind.email" />
      </H>
      {done ? (
        <div role="status" className="mt-3">
          <p className="font-medium">Almost there: open the email from Third Strike and choose Confirm subscription.</p>
          <p className="mt-3">Then reminders arrive at 9 a.m. Eastern on:</p>
          <ul className="remind-dates">
            {done.map((d) => (
              <li key={d.kind}>
                <strong>{day(d.day)}</strong>, {WHEN[d.kind]}
              </li>
            ))}
          </ul>
          {note ? <p className="mt-3">{note}</p> : null}
          <p className="mt-3">Each one has a link that stops them. When the next IRS file shows the form on record, these dates are set aside, the next year&apos;s are set, and one short note says so.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="remind-form mt-3" data-ui>
          <label htmlFor="remind-email" className="console-label">Email address</label>
          <div className="remind-row">
            <input id="remind-email" className="console-input" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="treasurer@example.org" />
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Setting up" : "Send me reminders"}</button>
          </div>
          <p className="t-small mt-2">The address goes to Amazon SNS, which asks you to confirm. Third Strike&apos;s database never stores it.</p>
          {error ? <p className="list-error mt-2" role="alert">{error}</p> : null}
        </form>
      )}
    </section>
  );
}
