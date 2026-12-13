import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";

/** The static stack line on every page (04 section 1). */
export function BuiltWith({ extra }: { extra?: string }) {
  return (
    <p className="built-with wrap">
      Built with AWS Amplify, Amplify managed Postgres, Amazon Bedrock and Amazon S3. Made with the AWS Agent Toolkit.{" "}
      <Link href="/stack">See how it works</Link>
      {extra ? <span className="block mt-1">On this page: {extra}.</span> : null}
      <InfoButton id="stack.line" />
    </p>
  );
}
