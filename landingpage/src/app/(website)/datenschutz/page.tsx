import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { fusszeile } from "@/content/texte";

export const metadata: Metadata = { title: fusszeile.datenschutz };

export default function Datenschutz() {
  return <LegalPage titel={fusszeile.datenschutz} />;
}
