import { NextResponse } from "next/server";
import { createStarterKey, DEMO_KEY, KEYS_PER_VISITOR } from "@/lib/api";
import { countUse } from "@/lib/debate-store";
import { visitorHash } from "@/lib/visitor";
import { observed } from "@/lib/telemetry";

// Same-origin only: the /developers page calls this to hand out a starter key.
async function handlePOST(req: Request) {
  const origin = req.headers.get("origin");
  const host = (u: string) => {
    try {
      return new URL(u).host;
    } catch {
      return null;
    }
  };
  if (origin && host(origin) !== host(req.url) && origin !== process.env.SITE_URL) {
    return NextResponse.json({ error: "Starter keys are made on the Developers page." }, { status: 403 });
  }
  try {
    const use = await countUse(visitorHash(req), "starter_key");
    if (use.mine > KEYS_PER_VISITOR) {
      return NextResponse.json(
        { demo: DEMO_KEY, note: "Using the shared demo key. Get your own tomorrow, or use this one for now." },
        { headers: { "cache-control": "private, no-store" } },
      );
    }
    const k = await createStarterKey();
    return NextResponse.json(k, { headers: { "cache-control": "private, no-store" } });
  } catch {
    return NextResponse.json({ demo: DEMO_KEY, note: "Keys are resting for a moment, so here is the shared demo key." }, { headers: { "cache-control": "private, no-store" } });
  }
}

export const POST = observed("/api/app/keys/starter", handlePOST);
