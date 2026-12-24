import type { Metadata } from "next";
import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";
import { BuiltWith } from "@/components/shell/BuiltWith";
import { VerifyInBrowser } from "@/components/verify/VerifyInBrowser";
import { KEY_FINGERPRINT } from "@/lib/key-fingerprint";
import { longDate, longDateTime, slugFor } from "@/lib/format";
import { getOrg } from "@/lib/org";
import { cardPayload, getCard } from "@/lib/sign";

export async function generateMetadata({ params }: { params: Promise<{ digest: string }> }): Promise<Metadata> {
  const { digest } = await params;
  const card = /^[0-9a-f]{64}$/.test(digest) ? await getCard(digest).catch(() => null) : null;
  return { title: card ? "A signed copy" : "No signed copy at this address", robots: { index: false } };
}

const REPO_KEY = "https://github.com/usv240/third-strike/blob/main/public-key/third-strike-signing.pem";
const line = (payload: string, k: string) => payload.match(new RegExp(`^${k}: (.+)$`, "m"))?.[1];

export default async function VerifyPage({ params }: { params: Promise<{ digest: string }> }) {
  const { digest } = await params;
  const card = /^[0-9a-f]{64}$/.test(digest) ? await getCard(digest).catch(() => null) : null;
  // A code with no signed copy behind it gets a plain answer about the paper in hand, never the general "page moved" screen.
  if (!card) {
    return (
      <>
        <header className="wrap read-head">
          <h1 className="t-head read-title">No signed copy has this code</h1>
          <div className="t-lead measure mt-6">
            <p>
              Third Strike holds a signed copy for every code it has printed, and this code matches none of them. Treat the
              paper as unchecked until the code is read again.
            </p>
          </div>
        </header>
        <div className="wrap verify-wrap">
          <ol className="steps mt-3 measure">
            <li>Scan the square code on the paper again, or type the address under it letter by letter. The code is 64 characters long, the digits 0 to 9 and the letters a to f.</li>
            <li>
              For today&apos;s facts, <Link href="/check">look the group up by name or EIN</Link>. Its page shows the date to file by and can
              make a new signed copy.
            </li>
            <li>A signed copy that checks out says &quot;Genuine&quot; here, with the lines that were signed and the day they were signed.</li>
          </ol>
          <p className="measure mt-6">
            <Link href="/org/sample">See a signed copy made from the sample group</Link>
          </p>
          <BuiltWith extra="signed copies, kept by their SHA-256 code and signed with a key held in AWS KMS" />
        </div>
      </>
    );
  }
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
            signature itself, against a public key whose fingerprint is also kept in the{" "}
            <a href={REPO_KEY}>public repository</a>, so the copy can be checked away from this site.
            <InfoButton id="card.signed" />
          </p>
        </div>
      </header>
      <div className="wrap verify-wrap">
        <VerifyInBrowser payload={card.payload} signature={card.signature} digest={card.digest} />
        <p className="t-lead measure mt-6">
          In short: {line(card.payload, "name")}, EIN {line(card.payload, "ein")}, {line(card.payload, "standing")}
          {line(card.payload, "file by") && line(card.payload, "file by") !== "none" ? `, file by ${longDate(line(card.payload, "file by")!)}` : ""}.
        </p>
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
            Save the public key to <code>key.pem</code>, from the <a href={REPO_KEY}>public repository</a> or the{" "}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- a JSON endpoint, opened as a document */}
            <code>pem</code> field of <a href="/api/v1/signing-key">/api/v1/signing-key</a>, and the signature below to{" "}
            <code>sig.b64</code>. Both copies of the key have the fingerprint below.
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
          <dt>Key fingerprint, SHA-256 of the public key</dt>
          <dd><code>{KEY_FINGERPRINT}</code></dd>
        </dl>
        <BuiltWith extra="this check, run by your browser with WebCrypto against a key held in AWS KMS" />
      </div>
    </>
  );
}
