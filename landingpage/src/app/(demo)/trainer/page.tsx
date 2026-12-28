import type { Metadata } from "next";
import { DemoLader } from "@/components/DemoLader";
import { partner, standardPartner } from "@/config/partner";

const schule = partner[standardPartner];
const titel = `Trainer-Ansicht – ${schule.name}`;

export const metadata: Metadata = {
  title: { absolute: titel },
  description: "Übersicht für die Hundeschule, mit Beispieldaten.",
  openGraph: { title: titel, type: "website", locale: "de_AT" },
};

export default function TrainerSeite() {
  return <DemoLader ansicht="trainer" />;
}
