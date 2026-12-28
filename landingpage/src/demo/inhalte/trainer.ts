/** Frei erfundene Beispielzahlen für die Trainer-Ansicht. */
export const trainerDaten = {
  aktiveKunden: 38,
  geuebtDieseWoche: 27,
  laufendeAbos: 31,
  einnahmenMonat: 412,
  einnahmenVormonat: 381,

  /** Wer diese Woche am fleißigsten geübt hat (Tage von 7). */
  geuebt: [
    { kunde: "Lena", hund: "Milo", tage: 6 },
    { kunde: "Markus", hund: "Bella", tage: 6 },
    { kunde: "Sophie", hund: "Rocky", tage: 5 },
    { kunde: "Tobias", hund: "Luna", tage: 5 },
    { kunde: "Anna", hund: "Balu", tage: 4 },
  ],

  /** Wer abzuspringen droht, mit dem Anlass. */
  abspringer: [
    { kunde: "Stefan", hund: "Bruno", grund: "seit 16 Tagen nicht geübt" },
    { kunde: "Julia", hund: "Nala", grund: "seit 12 Tagen nicht geübt" },
    { kunde: "Paul", hund: "Sam", grund: "seit 10 Tagen nicht geübt" },
    { kunde: "Katrin", hund: "Emma", grund: "Abo gekündigt, läuft in 5 Tagen aus" },
  ],

  /** Häufigste Fragen an den KI-Coach in den letzten 30 Tagen. */
  fragen: [
    { thema: "Leine ziehen", anzahl: 41 },
    { thema: "Rückruf klappt draußen nicht", anzahl: 33 },
    { thema: "Bellen bei Hundebegegnungen", anzahl: 27 },
    { thema: "Alleinbleiben", anzahl: 19 },
    { thema: "Anspringen von Besuch", anzahl: 12 },
  ],

  /** Fragen zu Aggression oder Krankheit, die der Coach weitergeleitet hat. */
  weitergeleitet: 3,
};
