import "server-only";
import { createHash, createPublicKey, verify } from "node:crypto";
import { GetPublicKeyCommand, KMSClient, SignCommand } from "@aws-sdk/client-kms";
import { query } from "./db";
import { VISIBLE, type Org } from "./org";

// Signed result cards. The card's facts are written as a few plain lines, hashed with SHA-256, and the hash is signed
// with an ECDSA P-256 key held in AWS KMS (the private half never leaves KMS). /verify/<digest> rebuilds the hash from
// the stored lines and checks the signature in the visitor's browser against the public key at /api/v1/signing-key,
// so nobody has to trust this site's word that a card is genuine. The same key signs the weekly IRS watch report.

const KEY_ID = () => process.env.SIGNING_KEY_ID ?? "";
const kms = new KMSClient({ region: process.env.SIGNING_REGION ?? "us-east-1" });

export const CARD_VERSION = "third-strike-card v1";

export function signingReady(): boolean {
  return Boolean(KEY_ID());
}

const dash = (ein: number) => String(ein).padStart(9, "0").replace(/^(\d\d)/, "$1-");

/** The exact text a card signs. Every line comes from the stored row, never from the caller. */
export function cardPayload(o: Org): string {
  const lines = [
    CARD_VERSION,
    `ein: ${dash(o.ein)}`,
    `name: ${o.display_name}`,
    `place: ${[o.city, o.state].filter(Boolean).join(", ") || "not listed"}`,
    `standing: ${VISIBLE[o.status] ?? o.status}`,
    `years missing: ${o.missing}`,
    `file by: ${o.file_by ?? "none"}`,
    `cancel on: ${o.cancel_on ?? "none"}`,
    `extended last day: ${o.extended_last_day ?? "none"}`,
    `cancelled on: ${o.revoked_on ?? "none"}`,
    `irs file date: ${o.as_of}`,
    `rule: ${o.rule ?? "none"}`,
  ];
  return lines.join("\n");
}

export const digestOf = (payload: string) => createHash("sha256").update(payload, "utf8").digest("hex");

let publicKey: Promise<{ der: Buffer; keyId: string }> | null = null;

/** The public half of the signing key, read once from KMS. */
export function signingPublicKey(): Promise<{ der: Buffer; keyId: string }> {
  publicKey ??= kms.send(new GetPublicKeyCommand({ KeyId: KEY_ID() })).then((r) => ({
    der: Buffer.from(r.PublicKey ?? new Uint8Array()),
    keyId: (r.KeyId ?? "").split("/").pop() ?? "",
  }));
  publicKey.catch(() => (publicKey = null));
  return publicKey;
}

/** Signs a SHA-256 digest in KMS. Returns the DER signature, base64. */
export async function signDigest(hex: string): Promise<{ signature: string; keyId: string }> {
  const r = await kms.send(
    new SignCommand({ KeyId: KEY_ID(), Message: Buffer.from(hex, "hex"), MessageType: "DIGEST", SigningAlgorithm: "ECDSA_SHA_256" }),
  );
  return { signature: Buffer.from(r.Signature ?? new Uint8Array()).toString("base64"), keyId: (r.KeyId ?? "").split("/").pop() ?? "" };
}

/** Checks a DER signature over the given text with the public key, on the server (used for the IRS watch report). */
export async function verifyText(text: string, signatureB64: string): Promise<boolean> {
  const { der } = await signingPublicKey();
  const key = createPublicKey({ key: der, format: "der", type: "spki" });
  return verify("sha256", Buffer.from(text, "utf8"), { key, dsaEncoding: "der" }, Buffer.from(signatureB64, "base64"));
}

export type SignedCard = { digest: string; ein: number; payload: string; signature: string; key_id: string; signed_at: string };

export async function getCard(digest: string): Promise<SignedCard | null> {
  const rows = await query<SignedCard>(
    `select digest, ein, payload, signature, key_id, signed_at::text from public.signed_card where digest = $1`,
    [digest],
  );
  return rows[0] ?? null;
}

/** The card for a group as it stands in the loaded file: an existing signature is reused, so each card is signed once. */
export async function signCard(o: Org): Promise<{ card: SignedCard; fresh: boolean }> {
  const payload = cardPayload(o);
  const digest = digestOf(payload);
  const have = await getCard(digest);
  if (have) return { card: have, fresh: false };
  const { signature, keyId } = await signDigest(digest);
  await query(
    `insert into public.signed_card (digest, ein, payload, signature, key_id) values ($1, $2, $3, $4, $5) on conflict (digest) do nothing`,
    [digest, o.ein, payload, signature, keyId],
  );
  return { card: (await getCard(digest))!, fresh: true };
}
