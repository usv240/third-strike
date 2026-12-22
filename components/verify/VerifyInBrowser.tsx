"use client";

import { useEffect, useState } from "react";
import { KEY_FINGERPRINT } from "@/lib/key-fingerprint";

// Checks a signed card in this browser: it hashes the card's lines itself, checks the KMS signature against the public
// key from /api/v1/signing-key with the browser's own WebCrypto, and compares that key's fingerprint with the copy kept
// in the public repository (public-key/third-strike-signing.pem), so a swapped key on the server would show.


const b64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** KMS returns an ECDSA signature DER-encoded; WebCrypto wants r and s as two 32-byte numbers side by side. */
export function derToRaw(der: Uint8Array): Uint8Array<ArrayBuffer> {
  let i = 2;
  if (der[1] & 0x80) i = 2 + (der[1] & 0x7f);
  const part = () => {
    if (der[i++] !== 0x02) throw new Error("not DER");
    const len = der[i++];
    let v = der.slice(i, i + len);
    i += len;
    while (v.length > 32 && v[0] === 0) v = v.slice(1);
    const out = new Uint8Array(32);
    out.set(v, 32 - v.length);
    return out;
  };
  const r = part();
  const s = part();
  const raw = new Uint8Array(64);
  raw.set(r, 0);
  raw.set(s, 32);
  return raw;
}

type State = { kind: "checking" } | { kind: "good"; fp: string } | { kind: "bad"; why: string } | { kind: "unsupported" };

export function VerifyInBrowser({ payload, signature, digest }: { payload: string; signature: string; digest: string }) {
  const [state, setState] = useState<State>({ kind: "checking" });
  useEffect(() => {
    let live = true;
    (async () => {
      if (!globalThis.crypto?.subtle) {
        setState({ kind: "unsupported" });
        return;
      }
      try {
        const bytes = new TextEncoder().encode(payload);
        const mine = hex(await crypto.subtle.digest("SHA-256", bytes));
        if (mine !== digest) {
          if (live) setState({ kind: "bad", why: "The lines below do not hash to the digest in this page's address." });
          return;
        }
        const k = await (await fetch("/api/v1/signing-key")).json();
        const spki = b64(k.spki_der_base64);
        const fp = hex(await crypto.subtle.digest("SHA-256", spki));
        if (fp !== KEY_FINGERPRINT) {
          if (live) setState({ kind: "bad", why: "The site's public key differs from the copy in the public repository, so this copy cannot be trusted." });
          return;
        }
        const key = await crypto.subtle.importKey("spki", spki, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
        const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, derToRaw(b64(signature)), bytes);
        if (live) setState(ok ? { kind: "good", fp } : { kind: "bad", why: "The signature does not match the site's public key." });
      } catch {
        if (live) setState({ kind: "bad", why: "The check could not finish. Reload the page to run it again." });
      }
    })();
    return () => {
      live = false;
    };
  }, [payload, signature, digest]);

  const tone = state.kind === "good" ? "up" : state.kind === "checking" ? "checking" : "down";
  return (
    <div className={`status-banner ${tone}`} role="status" data-ui data-verify={state.kind}>
      <span className="status-dot" aria-hidden="true" />
      {state.kind === "checking" && "Checking the signature in your browser"}
      {state.kind === "good" && (
        <span>
          Genuine. Your browser checked the signature, and these are exactly the lines that were signed. The key&apos;s
          fingerprint, <code>{state.fp.slice(0, 16)}</code>, matches the copy in the public repository.
        </span>
      )}
      {state.kind === "bad" && state.why}
      {state.kind === "unsupported" && "This browser has no WebCrypto, so the check runs on a newer browser or with the command below."}
    </div>
  );
}
