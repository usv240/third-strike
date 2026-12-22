import Link from "next/link";
import { InfoButton } from "@/components/info/InfoButton";

/** The static stack line on every page (04 section 1). The Spanish page carries it in Spanish. */
export function BuiltWith({ extra, lang = "en" }: { extra?: string; lang?: "en" | "es" }) {
  if (lang === "es") {
    return (
      <p className="built-with wrap" lang="es">
        Hecho con AWS Amplify, Postgres administrado de Amplify y Amazon Bedrock. Creado con AWS Agent Toolkit.{" "}
        <Link href="/stack" hrefLang="en">Vea cómo funciona</Link> (en inglés)
        {extra ? <span className="block mt-1">En esta página: {extra}.</span> : null}
        <InfoButton id="es.stack.line" />
      </p>
    );
  }
  return (
    <p className="built-with wrap">
      Built with AWS Amplify, Amplify managed Postgres and Amazon Bedrock. Made with the AWS Agent Toolkit.{" "}
      <Link href="/stack">See how it works</Link>
      {extra ? <span className="block mt-1">On this page: {extra}.</span> : null}
      <InfoButton id="stack.line" />
    </p>
  );
}
