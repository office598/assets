import { api } from "./api.ts";
import type { Uebersicht } from "./typen.ts";

/** Was die Oberfläche gerade weiß und anzeigt. */
export const zustand = {
  daten: null as Uebersicht | null,
  suche: "",
  prioritaet: "" as "" | "A" | "B" | "C",
  /** Wahr, solange der Server nicht antwortet. */
  getrennt: false,
};

type Hoerer = () => void;
const hoerer = new Set<Hoerer>();

/** Meldet eine Funktion an, die nach jeder Änderung der Daten neu zeichnet. */
export function beiAenderung(funktion: Hoerer): void {
  hoerer.add(funktion);
}

function benachrichtige(): void {
  for (const funktion of hoerer) funktion();
}

/** Übernimmt eine frische Übersicht vom Server. */
export function uebernimm(daten: Uebersicht): void {
  zustand.daten = daten;
  zustand.getrennt = false;
  benachrichtige();
}

/** Holt die Übersicht neu. */
export async function lade(): Promise<void> {
  uebernimm(await api.uebersicht());
}

/** Wie lade(), aber ohne Fehlermeldung: für das stille Auffrischen im Hintergrund. */
export async function frischeAuf(): Promise<void> {
  try {
    await lade();
  } catch {
    if (!zustand.getrennt) {
      zustand.getrennt = true;
      benachrichtige();
    }
  }
}
