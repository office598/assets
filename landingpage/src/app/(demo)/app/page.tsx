import type { Metadata } from "next";
import { DemoLader } from "@/components/DemoLader";
import { partner, standardPartner } from "@/config/partner";

const schule = partner[standardPartner];
const beschreibung = `Dein Trainingsplan von ${schule.name}`;

// Angaben für die Standard-Hundeschule. Steht in der Adresse ein anderer
// Partner (?partner=…), setzt die App den Titel im Browser selbst. Manifest und
// App-Symbol zum Installieren kommen aus src/demo/Rahmen.tsx.
export const metadata: Metadata = {
  title: { absolute: schule.name },
  description: beschreibung,
  openGraph: { title: schule.name, description: beschreibung, type: "website", locale: "de_AT" },
};

export default function AppSeite() {
  return <DemoLader ansicht="app" />;
}
