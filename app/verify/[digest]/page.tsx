import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { InfoButton } from "@/components/info/InfoButton";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { VerifyInBrowser } from "@/components/verify/VerifyInBrowser";
import { longDate, longDateTime, slugFor } from "@/lib/format";
import { getOrg } from "@/lib/org";
import { cardPayload, getCard } from "@/lib/sign";

export const metadata: Metadata = { title: "A signed copy", robots: { index: false } };

export default async function VerifyPage({ params }: { params: Promise<{ digest: string }> }) {
  const { digest } = await params;
  if (!/^[0-9a-f]{64}$/.test(digest)) notFound();
  const card = await getCard(digest).catch(() => null);
  if (!card) notFound();
  const now = await getOrg(card.ein).catch(() => null);
  const current = now ? cardPayload(now) === card.payload : null;
  const fileDate = card.payload.match(/^irs file date: (.+)$/m)?.[1];
  return (
    <>
      <header className="wrap read-head">
        <h1 className="t-head read-title">A signed copy</h1>
        <div className="t-lead measure mt-6">
          <p>
            Third Strike signed these lines with a key held in AWS KMS on {longDateTime(card.signed_at)}. Your browser checks the
            signature itself, so the copy holds up without taking this site&apos;s word for it.
            <InfoButton id="card.signed" />
          </p>
        </div>
      </header>
      <div className="wrap verify-wrap">
        <VerifyInBrowser payload={card.payload} signature={card.signature} digest={card.digest} />
        <pre className="verify-lines" aria-label="The signed lines">{card.payload}</pre>
        <p className="measure mt-6">
          {current === true
            ? `Still current: the group's page shows the same facts today, from the IRS file of ${longDate(fileDate ?? null)}.`
            : current === false
              ? `A newer IRS file has been loaded since this copy was signed. The group's page has today's facts, and a new signed copy can be made there.`
              : "The group's page has today's facts."}{" "}
          <Link href={`/org/${slugFor(card.ein)}`}>Open the group&apos;s page</Link>
        </p>
        <h2 className="mt-12 font-black text-lg">Check it without this page</h2>
        <ol className="steps mt-3 measure">
          <li>Save the lines above, exactly, to a file named <code>card.txt</code>, with no newline at the end.</li>
          <li>
            Save the <code>pem</code> field from <a href="/api/v1/signing-key">/api/v1/signing-key</a> to <code>key.pem</code>, and the
            signature below to <code>sig.b64</code>.
          </li>
          <li>
            Run <code>base64 -d sig.b64 &gt; sig.der</code>, then <code>openssl dgst -sha256 -verify key.pem -signature sig.der card.txt</code>. It prints{" "}
            <code>Verified OK</code>.
          </li>
        </ol>
        <dl className="verify-meta mt-6" data-ui>
          <dt>SHA-256 of the lines</dt>
          <dd><code>{card.digest}</code></dd>
          <dt>Signature, ECDSA P-256, DER, base64</dt>
          <dd><code>{card.signature}</code></dd>
          <dt>Key</dt>
          <dd><code>{card.key_id}</code></dd>
        </dl>
        <BuiltWith extra="this check, run by your browser with WebCrypto against a key held in AWS KMS" />
      </div>
    </>
  );
}
