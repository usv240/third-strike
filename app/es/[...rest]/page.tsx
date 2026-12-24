import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = { title: "Página no encontrada" };

/**
 * Every address under /es that no other page answers. An address with no page at all goes to the English
 * app/not-found.tsx; this page takes it first, so app/es/not-found.tsx answers in Spanish, still with status 404.
 */
export default function EsUnknown() {
  notFound();
}
