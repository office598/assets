import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { fusszeile } from "@/content/texte";

export const metadata: Metadata = { title: fusszeile.impressum };

export default function Impressum() {
  return <LegalPage titel={fusszeile.impressum} />;
}
