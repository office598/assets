/**
 * Die Hundeschulen, für die es eine Demo der App gibt.
 *
 * Neue Demo anlegen:
 *  1. Einen Block unten kopieren und einen eigenen Schlüssel vergeben
 *     (nur Kleinbuchstaben, Ziffern und Bindestriche), z. B. `waldpfote`.
 *  2. Name, Kurzname, Vorname, Farbe und, wenn vorhanden, Logo eintragen.
 *  3. Aufrufen: /app?partner=waldpfote und /trainer?partner=waldpfote
 *
 * App-Symbol und Angaben zum Installieren entstehen daraus automatisch.
 */
export type Partner = {
  /** Voller Name, z. B. "Hundeschule Musterpfote". */
  name: string;
  /** Kurzname für enge Stellen und unter dem App-Symbol, z. B. "Musterpfote". */
  kurzname: string;
  /** Vorname der Trainerin oder des Trainers. Kommt in den Texten der App vor. */
  trainer: string;
  /** Markenfarbe als sechsstelliger Hex-Wert, z. B. "#ae5b35". */
  farbe: string;
  /**
   * Logo-Datei im Ordner `public/`, z. B. "logos/musterpfote.svg" (SVG oder PNG,
   * am besten quadratisch). Leer lassen = Platzhalter-Logo in der Markenfarbe.
   */
  logo: string;
};

export const partner = {
  musterpfote: {
    name: "Hundeschule Musterpfote",
    kurzname: "Musterpfote",
    trainer: "Jana",
    farbe: "#ae5b35",
    logo: "",
  },

  // Zweite Beispiel-Demo: anderer Name, eigenes Logo, andere Farbe.
  beispielwiese: {
    name: "Hundeschule Beispielwiese",
    kurzname: "Beispielwiese",
    trainer: "Tom",
    farbe: "#2f6f8f",
    logo: "logos/beispielwiese.svg",
  },
} satisfies Record<string, Partner>;

export type PartnerId = keyof typeof partner;

/** Diese Demo erscheint, wenn in der Adresse kein `?partner=…` steht. */
export const standardPartner: PartnerId = "musterpfote";

export const partnerIds = Object.keys(partner) as PartnerId[];

export function istPartnerId(wert: string | null | undefined): wert is PartnerId {
  return !!wert && Object.prototype.hasOwnProperty.call(partner, wert);
}

// Tippfehler fallen sofort beim Start oder Bauen auf, nicht erst am Handy.
for (const [id, p] of Object.entries(partner) as [string, Partner][]) {
  if (!/^[a-z0-9-]+$/.test(id)) {
    throw new Error(
      `partner.ts: Der Schlüssel "${id}" darf nur Kleinbuchstaben, Ziffern und Bindestriche enthalten.`,
    );
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(p.farbe)) {
    throw new Error(
      `partner.ts: Die Farbe von "${id}" muss ein sechsstelliger Hex-Wert sein, z. B. "#ae5b35". Eingetragen ist "${p.farbe}".`,
    );
  }
  if (!p.name.trim() || !p.kurzname.trim() || !p.trainer.trim()) {
    throw new Error(
      `partner.ts: Bei "${id}" fehlt Name, Kurzname oder Vorname.`,
    );
  }
  if (p.logo && (p.logo.startsWith("/") || !/\.(svg|png)$/i.test(p.logo))) {
    throw new Error(
      `partner.ts: Das Logo von "${id}" muss eine SVG- oder PNG-Datei im Ordner public/ sein, ohne Schrägstrich am Anfang, z. B. "logos/${id}.svg".`,
    );
  }
}
