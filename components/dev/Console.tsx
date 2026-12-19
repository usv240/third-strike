"use client";

import { useMemo, useState } from "react";
import { InfoButton } from "@/components/info/InfoButton";
import { announcePrefs, useBrowser } from "@/lib/use-browser";

type Param = { name: string; label: string; value: string; where: "path" | "query" };
type Endpoint = { id: string; method: "GET" | "POST"; path: string; label: string; params: Param[]; body?: string };

const ENDPOINTS: Endpoint[] = [
  { id: "org", method: "GET", path: "/api/v1/orgs/{ein}", label: "One group", params: [{ name: "ein", label: "EIN", value: "sample", where: "path" }] },
  { id: "timeline", method: "GET", path: "/api/v1/orgs/{ein}/timeline", label: "Its years", params: [{ name: "ein", label: "EIN", value: "sample", where: "path" }] },
  {
    id: "search", method: "GET", path: "/api/v1/search", label: "Search",
    params: [{ name: "q", label: "Name", value: "little league warner", where: "query" }, { name: "limit", label: "Limit", value: "3", where: "query" }],
  },
  {
    id: "batch", method: "POST", path: "/api/v1/batch", label: "A list", params: [],
    body: JSON.stringify({ items: [{ ein: "sample" }, { name: "Warner Robins American Little League", city: "Warner Robins" }] }, null, 2),
  },
  { id: "stats", method: "GET", path: "/api/v1/stats", label: "Counts", params: [] },
  { id: "release", method: "GET", path: "/api/v1/releases/latest", label: "Data date", params: [] },
  { id: "rules", method: "GET", path: "/api/v1/rules", label: "Rules", params: [] },
];

type Result = { status: number; ms: number; remaining: string | null; headers: [string, string][]; body: string };

function buildUrl(ep: Endpoint, values: Record<string, string>, origin: string): string {
  let path = ep.path;
  const q = new URLSearchParams();
  for (const p of ep.params) {
    const v = values[p.name] ?? p.value;
    if (p.where === "path") path = path.replace(`{${p.name}}`, encodeURIComponent(v));
    else if (v) q.set(p.name, v);
  }
  const qs = q.toString();
  return `${origin}${path}${qs ? `?${qs}` : ""}`;
}

function snippets(ep: Endpoint, url: string, key: string, body: string) {
  const k = key || "YOUR_KEY";
  const post = ep.method === "POST";
  const oneLine = post ? JSON.stringify(JSON.parse(body || "{}")) : "";
  return {
    curl: post
      ? `curl -X POST "${url}" \\\n  -H "Authorization: Bearer ${k}" \\\n  -H "Content-Type: application/json" \\\n  -d '${oneLine}'`
      : `curl "${url}" \\\n  -H "Authorization: Bearer ${k}"`,
    JavaScript: post
      ? `const res = await fetch("${url}", {\n  method: "POST",\n  headers: { Authorization: "Bearer ${k}", "Content-Type": "application/json" },\n  body: JSON.stringify(${oneLine}),\n});\nconsole.log(await res.json());`
      : `const res = await fetch("${url}", {\n  headers: { Authorization: "Bearer ${k}" },\n});\nconsole.log(await res.json());`,
    Python: post
      ? `import requests\n\nr = requests.post(\n    "${url}",\n    headers={"Authorization": "Bearer ${k}"},\n    json=${oneLine.replace(/null/g, "None")},\n)\nprint(r.json())`
      : `import requests\n\nr = requests.get(\n    "${url}",\n    headers={"Authorization": "Bearer ${k}"},\n)\nprint(r.json())`,
  };
}

export function Console() {
  const origin = useBrowser(() => window.location.origin, "");
  const savedKey = useBrowser(() => sessionStorage.getItem("ts-key") ?? "", "");
  const [typedKey, setKey] = useState<string | null>(null);
  const key = typedKey ?? savedKey;
  const [fresh, setFresh] = useState<{ key: string; expires_at: string } | null>(null);
  const [keyNote, setKeyNote] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [revokeNote, setRevokeNote] = useState<string | null>(null);
  const [epId, setEpId] = useState("org");
  const [values, setValues] = useState<Record<string, string>>({});
  const [body, setBody] = useState(ENDPOINTS.find((e) => e.id === "batch")!.body!);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [showHeaders, setShowHeaders] = useState(false);
  const [tab, setTab] = useState<"curl" | "JavaScript" | "Python">("curl");
  const [copied, setCopied] = useState<string | null>(null);


  const ep = ENDPOINTS.find((e) => e.id === epId)!;
  const url = buildUrl(ep, values, origin);
  const code = useMemo(() => {
    try {
      return snippets(ep, url, key, body);
    } catch {
      return snippets(ep, url, key, "{}");
    }
  }, [ep, url, key, body]);

  async function makeKey() {
    setMaking(true);
    setKeyNote(null);
    setRevokeNote(null);
    try {
      const r = await fetch("/api/app/keys/starter", { method: "POST" });
      const d = await r.json();
      if (d.key) {
        setKey(d.key);
        setFresh({ key: d.key, expires_at: d.expires_at });
        sessionStorage.setItem("ts-key", d.key);
        announcePrefs();
      } else if (d.demo) {
        setKey(d.demo);
        setKeyNote(d.note);
      }
    } catch {
      setKeyNote("Keys are resting for a moment. The shared demo key works for now.");
      setKey("ts_demo_shared");
    } finally {
      setMaking(false);
    }
  }

  async function revoke() {
    setRevoking(true);
    try {
      const r = await fetch("/api/v1/keys/self", { method: "DELETE", headers: { Authorization: `Bearer ${key}` } });
      const d = await r.json().catch(() => null);
      if (r.ok) {
        sessionStorage.removeItem("ts-key");
        setKey("");
        setFresh(null);
        setRevokeNote("The key is revoked. Calls with it now get 401. A new starter key is one press away.");
      } else setRevokeNote(d?.error?.message ?? "That key could not be revoked. Check it and try again.");
    } catch {
      setRevokeNote("The request did not reach the server. Check the connection and try again.");
    } finally {
      setRevoking(false);
    }
  }

  async function send() {
    setSending(true);
    const t0 = performance.now();
    try {
      const init: RequestInit = { method: ep.method, headers: { Authorization: `Bearer ${key || "ts_demo_shared"}` } };
      if (ep.method === "POST") {
        init.headers = { ...init.headers, "Content-Type": "application/json" };
        init.body = body;
      }
      const r = await fetch(url, init);
      const text = await r.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {}
      setResult({
        status: r.status,
        ms: Math.round(performance.now() - t0),
        remaining: r.headers.get("x-ratelimit-remaining"),
        headers: [...r.headers.entries()].filter(([h]) => /^(x-|cache-control|content-type)/.test(h)),
        body: pretty,
      });
    } catch {
      setResult({ status: 0, ms: Math.round(performance.now() - t0), remaining: null, headers: [], body: "The request did not reach the server. Check the connection and try again." });
    } finally {
      setSending(false);
    }
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 1600);
    } catch {}
  }

  return (
    <div className="console" data-ui>
      <div className="console-key field-col">
        <div className="console-key-row">
          <input
            id="ts-key"
            className="console-input"
            value={key}
            onChange={(e) => setKey(e.target.value.trim())}
            placeholder="ts_live_... or leave empty for the shared demo key"
            spellCheck={false}
            autoComplete="off"
          />
          <button type="button" className="btn btn-primary" onClick={makeKey} disabled={making}>
            {making ? "Making a key" : "Get a starter key"}
          </button>
        </div>
        <label htmlFor="ts-key" className="console-label first">
          Key<InfoButton id="console.key" />
        </label>
        {fresh && (
          <p className="console-note" role="status">
            Your key is ready, valid until {new Date(fresh.expires_at).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}. It shows only on this page, so store it somewhere safe.{" "}
            <button type="button" className="link-btn" onClick={() => copy(fresh.key, "key")}>{copied === "key" ? "Copied" : "Copy key"}</button>
          </p>
        )}
        {keyNote && <p className="console-note" role="status">{keyNote}<InfoButton id="dev.demo-key" /></p>}
        {key.startsWith("ts_live_") && (
          <p className="console-note">
            Done with this key, or shared it by mistake?{" "}
            <button type="button" className="link-btn" onClick={revoke} disabled={revoking}>{revoking ? "Revoking" : "Revoke this key"}</button>
          </p>
        )}
        {revokeNote && <p className="console-note" role="status">{revokeNote}</p>}
      </div>

      <div className="console-grid">
        <div className="console-req">
          <p className="console-label" id="ep-label">Endpoint<InfoButton id="console.endpoint" /></p>
          <div className="seg-control console-eps" role="group" aria-labelledby="ep-label">
            {ENDPOINTS.map((e) => (
              <button key={e.id} type="button" className={e.id === epId ? "on" : ""} aria-pressed={e.id === epId} onClick={() => { setEpId(e.id); setResult(null); }}>
                {e.label}
              </button>
            ))}
          </div>
          <p className="console-path"><strong>{ep.method}</strong> {ep.path}</p>
          {ep.params.map((p) => (
            <div key={p.name} className="console-param">
              <label htmlFor={`p-${ep.id}-${p.name}`} className="console-label">{p.label}</label>
              <input
                id={`p-${ep.id}-${p.name}`}
                className="console-input"
                value={values[p.name] ?? p.value}
                onChange={(e) => setValues({ ...values, [p.name]: e.target.value })}
                spellCheck={false}
              />
            </div>
          ))}
          {ep.method === "POST" && (
            <div className="console-param">
              <label htmlFor="p-body" className="console-label">Body (JSON)</label>
              <textarea id="p-body" className="console-input console-body" rows={7} value={body} onChange={(e) => setBody(e.target.value)} spellCheck={false} />
            </div>
          )}
          <button type="button" className="btn btn-primary mt-4" onClick={send} disabled={sending}>
            {sending ? "Sending" : "Send request"}
          </button>
        </div>

        <div className="console-res" aria-live="polite">
          <p className="console-label">Response<InfoButton id="console.response" /></p>
          {result ? (
            <>
              <p className="console-meta tnum">
                <span className={result.status >= 200 && result.status < 300 ? "ok" : "warn"}>{result.status || "No answer"}</span>
                <span>{result.ms} ms</span>
                {result.remaining !== null && <span>{result.remaining} calls left today</span>}
                <button type="button" className="link-btn" onClick={() => setShowHeaders(!showHeaders)} aria-expanded={showHeaders}>
                  {showHeaders ? "Hide headers" : "Headers"}
                </button>
              </p>
              {showHeaders && (
                <pre className="console-pre console-headers"><code>{result.headers.map(([h, v]) => `${h}: ${v}`).join("\n")}</code></pre>
              )}
              <pre className="console-pre" tabIndex={0}><code>{result.body}</code></pre>
            </>
          ) : (
            <p className="console-empty">Press Send request to call the live API. The first call uses the made-up sample group, so it works right away.</p>
          )}
        </div>
      </div>

      <div className="console-code">
        <div className="console-code-head">
          <div className="seg-control" role="group" aria-label="Code language">
            {(["curl", "JavaScript", "Python"] as const).map((t) => (
              <button key={t} type="button" className={t === tab ? "on" : ""} aria-pressed={t === tab} onClick={() => setTab(t)}>{t}</button>
            ))}
          </div>
          <button type="button" className="link-btn" onClick={() => copy(code[tab], "code")}>{copied === "code" ? "Copied" : "Copy code"}</button>
        </div>
        <pre className="console-pre"><code>{code[tab]}</code></pre>
      </div>
    </div>
  );
}
