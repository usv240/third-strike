import { NextResponse } from "next/server";
import { methodNotAllowed, preflight } from "@/lib/api";
import { signingPublicKey, signingReady } from "@/lib/sign";
import { observed } from "@/lib/telemetry";

export const OPTIONS = preflight;

// The public half of the key that signs result cards and the weekly IRS watch report. Open to everyone, with no key,
// so anyone can check a signature without this site: ECDSA P-256 with SHA-256, the signature DER-encoded.
async function handleGET() {
  if (!signingReady()) return NextResponse.json({ error: { code: "not_ready", message: "The signing key is not set up here." } }, { status: 503 });
  try {
    const { der, keyId } = await signingPublicKey();
    const b64 = der.toString("base64");
    const pem = `-----BEGIN PUBLIC KEY-----\n${b64.match(/.{1,64}/g)!.join("\n")}\n-----END PUBLIC KEY-----\n`;
    return NextResponse.json(
      {
        key_id: keyId,
        held_in: "AWS KMS, us-east-1. The private half never leaves KMS.",
        algorithm: "ECDSA_SHA_256",
        curve: "P-256",
        signature_encoding: "DER, base64",
        spki_der_base64: b64,
        pem,
        signs: ["result cards: the SHA-256 of the card's lines, shown on /verify/<digest>", "the weekly IRS watch report, before /status shows it"],
      },
      { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=3600" } },
    );
  } catch (e) {
    console.error("signing_key", (e as Error).name, (e as Error).message);
    return NextResponse.json({ error: { code: "upstream_busy", message: "The key store is busy for a moment." } }, { status: 503 });
  }
}

export const GET = observed("/api/v1/signing-key", handleGET);

// Every other method: a JSON 405 with an Allow header.
const otherMethod = methodNotAllowed("GET");
export { otherMethod as POST, otherMethod as PUT, otherMethod as PATCH, otherMethod as DELETE };
