import { istPartnerId, standardPartner, type PartnerId } from "@/config/partner";

/**
 * Wo die Demo gerade läuft. Auf der Website gilt die Voreinstellung. Die
 * Artefakt-Fassung (`npm run artefakt`) setzt `__DEMO__`, bevor die App startet.
 */
type Einstellung = {
  /** Steht vor Dateipfaden: "/" auf der Website, "" im Artefakt. */
  basis?: string;
  /** Im Artefakt gibt es keine Adresse mit `?partner=…`. */
  partner?: string;
  /** Im Artefakt sind App und Trainer-Ansicht zwei getrennte Seiten ohne Link. */
  ohneQuerlinks?: boolean;
  /** Zustand, den das Artefakt über ein Neuladen gerettet hat. */
  gemerkt?: unknown;
  /** Meldet dem Artefakt-Rahmen, wie der Zustand zu retten ist. */
  merke?: (zustand: () => unknown) => void;
};

const einstellung = (): Einstellung =>
  (globalThis as { __DEMO__?: Einstellung }).__DEMO__ ?? {};

/** Pfad zu einer Datei aus `public/`, z. B. `datei("bilder/leine-800.webp")`. */
export function datei(pfad: string): string {
  return (einstellung().basis ?? "/") + pfad;
}

export const querlinks = (): boolean => !einstellung().ohneQuerlinks;

/** Auf der Website gibt es Adressen, App-Symbol und Installation. Im Artefakt nicht. */
export const aufWebsite = (): boolean => einstellung().basis === undefined;

export const gemerkterZustand = (): unknown => einstellung().gemerkt;

export const merkeZustand = (zustand: () => unknown): void =>
  einstellung().merke?.(zustand);

/** Der Wert hinter `?partner=` in der Adresse, oder leer. */
function gewuenschterPartner(): string | null {
  const fest = einstellung().partner;
  if (fest) return fest;
  try {
    return new URLSearchParams(window.location.search).get("partner");
  } catch {
    return null;
  }
}

/**
 * Welche Hundeschule gezeigt wird. `unbekannt` ist gesetzt, wenn in der Adresse
 * ein Partner steht, den es in `src/config/partner.ts` nicht gibt.
 */
export function aktuellerPartner(): { id: PartnerId; unbekannt: string | null } {
  const wunsch = gewuenschterPartner()?.trim().toLowerCase() ?? "";
  if (istPartnerId(wunsch)) return { id: wunsch, unbekannt: null };
  return { id: standardPartner, unbekannt: wunsch || null };
}

/** Adresse der Kunden-App bzw. der Trainer-Ansicht für dieselbe Hundeschule. */
export function adresse(ziel: "app" | "trainer", id: PartnerId): string {
  return `/${ziel}/?partner=${id}`;
}
