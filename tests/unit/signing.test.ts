import { createHash, createPublicKey, generateKeyPairSync, sign } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { derToRaw } from "@/components/verify/VerifyInBrowser";
import { KEY_FINGERPRINT } from "@/lib/key-fingerprint";

// /verify checks a KMS signature in the browser. KMS returns ECDSA signatures DER-encoded and WebCrypto takes r and s
// side by side, so the conversion has to be exact for every signature, including the ones whose r or s is short.
describe("signed card check in the browser", () => {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const spki = publicKey.export({ format: "der", type: "spki" });

  it("verifies 200 DER signatures with WebCrypto after the conversion, and refuses a changed line", async () => {
    const key = await crypto.subtle.importKey("spki", new Uint8Array(spki), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    let short = 0;
    for (let i = 0; i < 200; i++) {
      const text = `third-strike-card v1\nein: 12-34567${String(i).padStart(2, "0")}\nfile by: 2027-05-17`;
      const der = new Uint8Array(sign("sha256", Buffer.from(text), { key: privateKey, dsaEncoding: "der" }));
      if (der.length < 72) short++;
      const raw = derToRaw(der);
      expect(raw.length).toBe(64);
      const bytes = new TextEncoder().encode(text);
      expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, raw, bytes)).toBe(true);
      const changed = new TextEncoder().encode(text.replace("2027-05-17", "2027-06-17"));
      expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, raw, changed)).toBe(false);
    }
    // With 200 signatures, some r or s values have a leading zero byte, so the short path was exercised.
    expect(short).toBeGreaterThan(0);
  });
});

describe("the published signing key", () => {
  it("has the fingerprint the browser check expects", () => {
    const der = createPublicKey(readFileSync("public-key/third-strike-signing.pem", "utf8")).export({ format: "der", type: "spki" });
    expect(createHash("sha256").update(der).digest("hex")).toBe(KEY_FINGERPRINT);
  });
});
