import type { Metadata } from "next";
import { MapView } from "@/components/map/MapView";

export const revalidate = 3600;

export const metadata: Metadata = {
  title: "State by state",
  description: "How many groups in each state have two yearly IRS forms missing, and the next day one of them has to file by.",
  alternates: { languages: { en: "/map", es: "/es/map" } },
};

export default function MapPage() {
  return <MapView lang="en" />;
}
