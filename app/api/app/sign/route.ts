import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { countUse } from "@/lib/debate-store";
import { SAMPLE_EIN } from "@/lib/format";
import { getOrg } from "@/lib/org";
import { signCard, signingReady } from "@/lib/sign";
import { visitorHash } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// "Get a signed copy": the card's facts, signed with the site's AWS KMS key, so a treasurer can show the board or the
// school a card anyone can check at /verify. Each card is signed once per IRS file; a repeat returns the stored one.
const PER_VISITOR_PER_DAY = 40;
const SITE_PER_DAY = 3000;

async function handlePOST(req: Request) {
  let body: { ein?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Send a group's EIN." }, { status: 400 });
  }
  const ein = body.ein === "sample" ? SAMPLE_EIN : Number(body.ein);
  if (!Number.isInteger(ein) || ein < 1 || ein > 999_999_999) return NextResponse.json({ error: "Send a group's EIN." }, { status: 400 });
  if (!signingReady()) return NextResponse.json({ error: "Signed copies open shortly. The printed carbon copy holds the same facts." }, { status: 503 });
  try {
    const org = await getOrg(ein);
    if (!org) return NextResponse.json({ error: "That EIN is not among the groups loaded." }, { status: 404 });
    const use = await countUse(visitorHash(req), "sign");
    if (use.mine > PER_VISITOR_PER_DAY || use.site > SITE_PER_DAY) {
      return NextResponse.json({ error: "Signed copies are resting for today. The printed carbon copy holds the same facts." }, { status: 429 });
    }
    const { card, fresh } = await signCard(org);
    console.log(JSON.stringify({ ev: "sign_card", ein, fresh, digest: card.digest.slice(0, 12) }));
    // The printed copy carries this code, so anyone holding the paper can scan it and check the signature.
    const site = (process.env.SITE_URL ?? new URL(req.url).origin).replace(/\/$/, "");
    const qr = await QRCode.toString(`${site}/verify/${card.digest}`, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).catch(() => null);
    return NextResponse.json({ digest: card.digest, verify: `/verify/${card.digest}`, signed_at: card.signed_at, fresh, qr }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    console.error("sign_card", (e as Error).name, (e as Error).message);
    return NextResponse.json({ error: "Signing is resting for a moment. Please try again in a minute." }, { status: 503 });
  }
}

export const POST = observed("/api/app/sign", handlePOST);
