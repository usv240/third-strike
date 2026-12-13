"use client";

import { useEffect, useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";

const KINDS = [
  { id: "already_filed", label: "The group already filed" },
  { id: "different_name", label: "The group uses a different name" },
  { id: "closed", label: "The group has closed" },
  { id: "opt_out", label: "Leave the group out of nearby lists" },
  { id: "other", label: "Something else" },
] as const;

export function FeedbackForm() {
  const [ein, setEin] = useState("");
  const [kind, setKind] = useState<(typeof KINDS)[number]["id"]>("already_filed");
  const [message, setMessage] = useState("");
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const e = p.get("ein");
    if (e) setEin(e === "sample" ? "sample" : e.replace(/^(\d{2})(\d{7})$/, "$1-$2"));
    if (p.get("kind") === "opt_out") setKind("opt_out");
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setState(null);
    try {
      const r = await fetch("/api/app/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ein: ein.trim(), kind, message: kind === "opt_out" ? undefined : message }),
      });
      const d = await r.json();
      setState({ ok: r.ok, text: d.message ?? d.error });
      if (r.ok) setMessage("");
    } catch {
      setState({ ok: false, text: "The connection dropped. Please try again." });
    } finally {
      setSending(false);
    }
  }

  return (
    <form className="feedback-form" onSubmit={submit} data-ui>
      <div>
        <label htmlFor="fb-ein" className="console-label">The group&apos;s EIN</label>
        <input id="fb-ein" className="console-input" value={ein} onChange={(e) => setEin(e.target.value)} placeholder="12-3456789" inputMode="numeric" required maxLength={20} />
      </div>
      <fieldset>
        <legend className="console-label">What should we know?</legend>
        <div className="fb-kinds">
          {KINDS.map((k) => (
            <label key={k.id} className="fb-kind">
              <input type="radio" name="kind" value={k.id} checked={kind === k.id} onChange={() => setKind(k.id)} />
              <span>{k.label}{k.id === "opt_out" && <InfoButton id="about.opt-out" />}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {kind !== "opt_out" && (
        <div>
          <label htmlFor="fb-msg" className="console-label">A short note, if it helps<InfoButton id="feedback.note" /></label>
          <textarea id="fb-msg" className="console-input" rows={3} maxLength={280} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="For example: filed the e-Postcard for 2025 in March." />
          <p className="t-small mt-2 tnum">{280 - message.length} characters left. Please leave out names and contact details.</p>
        </div>
      )}
      <div>
        <button type="submit" className="btn btn-primary" disabled={sending}>{sending ? "Sending" : kind === "opt_out" ? "Leave out of nearby lists" : "Send"}</button>
      </div>
      {state && <p className={state.ok ? "fb-ok" : "list-error"} role="status">{state.text}</p>}
    </form>
  );
}
