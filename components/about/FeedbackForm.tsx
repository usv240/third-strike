"use client";

import { useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { useBrowser } from "@/lib/use-browser";
import { useEarlyText } from "@/lib/use-early-text";

const KINDS = [
  { id: "already_filed", label: "The group already filed" },
  { id: "different_name", label: "The group uses a different name" },
  { id: "closed", label: "The group has closed" },
  { id: "wrong_date", label: "The date looks wrong" },
  { id: "other", label: "Something else" },
] as const;

export function FeedbackForm() {
  // A link from a group page carries ?ein=, and "Report a wrong date" adds &kind=wrong_date.
  const search = useBrowser(() => window.location.search, "");
  const params = new URLSearchParams(search);
  const fromLink = params.get("ein") ?? "";
  const [typedEin, setEin] = useState<string | null>(null);
  const ein = typedEin ?? (fromLink === "sample" ? "sample" : fromLink.replace(/^(\d{2})(\d{7})$/, "$1-$2"));
  const [pickedKind, setKind] = useState<(typeof KINDS)[number]["id"] | null>(null);
  const linkedKind = KINDS.find((k) => k.id === params.get("kind"))?.id;
  const kind = pickedKind ?? linkedKind ?? "already_filed";
  const [message, setMessage] = useState("");
  useEarlyText("fb-ein", setEin);
  useEarlyText("fb-msg", setMessage);
  const [state, setState] = useState<{ ok: boolean; text: string } | null>(null);
  const [sending, setSending] = useState(false);


  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSending(true);
    setState(null);
    try {
      const r = await fetch("/api/app/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ein: ein.trim(), kind, message }),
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
              <span>{k.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="field-col">
        <textarea id="fb-msg" className="console-input" rows={3} maxLength={280} value={message} onChange={(e) => setMessage(e.target.value)} placeholder={kind === "wrong_date" ? "For example: our tax year ends in June, so the date should be in November." : "For example: filed the e-Postcard for 2025 in March."} />
        <label htmlFor="fb-msg" className="console-label first">A short note, if it helps<InfoButton id="feedback.note" /></label>
        <p className="t-small mt-2 tnum">{280 - message.length} characters left. Please leave out names and contact details.</p>
      </div>
      <div>
        <button type="submit" className="btn btn-primary" disabled={sending}>{sending ? "Sending" : "Send"}</button>
      </div>
      {state && <p className={state.ok ? "fb-ok" : "list-error"} role="status">{state.text}</p>}
    </form>
  );
}
