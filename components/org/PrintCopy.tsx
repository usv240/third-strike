"use client";

import { useState } from "react";
import { createPortal } from "react-dom";

const WORDS = {
  en: {
    label: "Print the carbon copy",
    busy: "Preparing the copy",
    scan: "Scan to check this paper. The page shows the same facts, signed with the site's AWS KMS key, and your phone checks the signature, so anyone can see the date was not changed.",
    code: "Signed copy",
  },
  es: {
    label: "Imprimir la copia",
    busy: "Preparando la copia",
    scan: "Escanee para comprobar esta hoja. La página muestra los mismos datos, firmados con la clave de AWS KMS del sitio, y su teléfono comprueba la firma, así que cualquiera puede ver que la fecha no se cambió.",
    code: "Copia firmada",
  },
};

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

/**
 * Prints the card. First it asks for the signed copy (stored once per IRS file, so a repeat is quick) and puts its QR code
 * on the paper, so whoever holds the sheet can scan it and check the facts. If signing is slow or resting, it prints anyway.
 */
export function PrintCopy({ ein, lang = "en" }: { ein: string; lang?: "en" | "es" }) {
  const w = WORDS[lang];
  const [busy, setBusy] = useState(false);
  const [signed, setSigned] = useState<{ qr: string; digest: string } | null>(null);

  async function print() {
    if (!signed) {
      setBusy(true);
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 5000);
      try {
        const r = await fetch("/api/app/sign", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ein }), signal: stop.signal });
        const d = await r.json();
        if (r.ok && d.qr) setSigned({ qr: d.qr, digest: d.digest });
      } catch {
        // The paper still holds the card, the steps and the calendar code.
      } finally {
        clearTimeout(timer);
        setBusy(false);
      }
      await nextFrame();
    }
    window.print();
  }

  // Set only after a click, so the first render on the server and in the browser match.
  const slot = signed ? document.getElementById("print-verify") : null;
  return (
    <>
      <button type="button" className="btn btn-secondary" onClick={print} disabled={busy} aria-busy={busy}>
        {busy ? w.busy : w.label}
      </button>
      {slot && signed
        ? createPortal(
            <div className="print-verify-row">
              <div className="print-qr-code" dangerouslySetInnerHTML={{ __html: signed.qr }} />
              <p>
                {w.scan}
                <span className="block t-small tnum mt-1">{w.code} {signed.digest.slice(0, 12)}</span>
              </p>
            </div>,
            slot,
          )
        : null}
    </>
  );
}
