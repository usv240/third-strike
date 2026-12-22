import { InfoButton } from "@/components/info/InfoButton";
import { CopyText } from "@/components/org/CopyText";
import type { LetterEs as Letter } from "@/lib/explain-es";

/** "Carta para quien presenta": a short Spanish letter written by code from the card, ready to copy, text or email. */
export function LetterEs({ letter }: { letter: Letter }) {
  return (
    <section aria-labelledby="carta-h" className="mt-16">
      <h2 id="carta-h" className="text-2xl font-black tracking-tight">
        Carta para quien presenta
        <InfoButton id="es.letter" />
      </h2>
      <p className="mt-4 measure">
        El IRS escribe a la dirección que tiene en el archivo, que a menudo es la de un tesorero anterior. Esta carta lleva la fecha a
        quien presenta ahora. La escribe código a partir de la tarjeta, así que dice solo lo que dicen los archivos del IRS.
      </p>
      <div className="handover-note mt-6">
        {letter.paragraphs.map((p, i) => (
          <p key={i} className={i === letter.paragraphs.length - 2 ? "handover-link" : undefined}>{p}</p>
        ))}
      </div>
      <div className="flex flex-wrap gap-3 mt-6 no-print">
        <CopyText text={letter.text} label="Copiar la carta" done="Carta copiada" big />
        <a className="btn btn-secondary" href={letter.sms}>Mensaje de texto</a>
        <a className="btn btn-secondary" href={letter.mailto}>Correo electrónico</a>
      </div>
    </section>
  );
}
