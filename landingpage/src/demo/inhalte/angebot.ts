import type { AboStufe } from "../typen";

/** Beispielprodukte und Abo-Stufen. `{trainer}`, `{schule}`, `{name}` werden ersetzt. */

export type Produkt = {
  id: "schleppleine" | "schnueffelteppich" | "snacks" | "kurs";
  titel: string;
  text: string;
  preis: number;
};

export const produkte: Produkt[] = [
  {
    id: "schleppleine",
    titel: "Schleppleine, 10 m",
    text: "Leicht und griffig, für das Rückruftraining.",
    preis: 24.9,
  },
  {
    id: "schnueffelteppich",
    titel: "Schnüffelteppich",
    text: "Nasenarbeit für drinnen, waschbar.",
    preis: 34.9,
  },
  {
    id: "snacks",
    titel: "Trainingssnacks, 200 g",
    text: "Klein und weich, als schnelle Belohnung.",
    preis: 6.9,
  },
  {
    id: "kurs",
    titel: "Rückruf-Kurs",
    text: "4 Termine in der Kleingruppe bei {trainer}.",
    preis: 89,
  },
];

/** Rabatt für Abonnenten im Shop, in Prozent. */
export const aboRabatt = 10;

export const shopTexte = {
  titel: "Shop",
  einleitung: "Empfohlen von {schule}, passend zu euren Übungen.",
  rabatt: `${aboRabatt}\u00a0% für Abonnenten`,
  rabattAktiv: `Dein Abo-Preis: ${aboRabatt}\u00a0% günstiger`,
  zumAbo: "Abo ansehen",
  mitAbo: "mit Abo",
  kaufen: "Kaufen",
  weiterTitel: "Weiter zum Shop von {schule}",
  weiterText:
    "Hier geht es später in den Shop von {schule}. In dieser Demo ist kein Shop angebunden.",
};

export const preise = {
  basisMonat: 7.99,
  basisJahr: 59,
  club: 29,
  coaching: 159,
};

/** So viel spart das Jahresabo gegenüber zwölf Monatszahlungen, in Prozent. */
export const jahresErsparnis = Math.round(
  (1 - preise.basisJahr / (preise.basisMonat * 12)) * 100,
);

export type Stufe = {
  id: "gratis" | "basis" | "club" | "coaching";
  titel: string;
  punkte: string[];
};

export const stufen: Stufe[] = [
  {
    id: "gratis",
    titel: "Gratis",
    punkte: ["Hundeprofil und erste Übung", "Gesundheits-Erinnerungen"],
  },
  {
    id: "basis",
    titel: "Basis",
    punkte: [
      "Täglicher Trainingsplan für {name}",
      "KI-Coach rund um die Uhr",
      "Schlechtwetter-Modus",
      `${aboRabatt}\u00a0% im Shop`,
    ],
  },
  {
    id: "club",
    titel: "Club",
    punkte: [
      "Alles aus Basis",
      "Live-Fragestunde mit {trainer}",
      "Video-Feedback zu deinen Übungen",
    ],
  },
  {
    id: "coaching",
    titel: "Coaching",
    punkte: ["Alles aus Club", "1:1-Videocalls mit {trainer}"],
  },
];

export const aboNamen: Record<AboStufe, string> = {
  gratis: "Gratis",
  "basis-monat": "Basis, monatlich",
  "basis-jahr": "Basis, jährlich",
  club: "Club",
  coaching: "Coaching",
};

export const aboTexte = {
  titel: "Abo",
  einleitung: "Wähle, wie viel Begleitung von {schule} du möchtest.",
  proMonat: "pro Monat",
  proJahr: "pro Jahr",
  jahr: "Jährlich",
  monat: "Monatlich",
  empfohlen: "Empfohlen",
  spart: `Du sparst ${jahresErsparnis}\u00a0%`,
  entspricht: "entspricht {betrag} pro Monat",
  aktuell: "Dein Abo",
  waehlen: "Wählen",
  zahlungTitel: "{stufe} wählen",
  zahlungText:
    "Hier startet später die Zahlung. In dieser Demo wird nichts gebucht und nichts abgebucht.",
  freischalten: "In der Demo freischalten",
  abbrechen: "Abbrechen",
};
