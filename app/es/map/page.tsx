import type { Metadata } from "next";
import { MapView } from "@/components/map/MapView";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "Estado por estado",
  description: "A cuántos grupos de cada estado les faltan dos formularios anuales del IRS, y el próximo día en que uno de ellos debe presentar.",
  alternates: { languages: { en: "/map", es: "/es/map" } },
};

export default function EsMapPage() {
  return <MapView lang="es" />;
}
