/**
 * Zentrale Einstellungen der Seite.
 * Alles, was du später austauschen willst, steht hier an einer Stelle.
 */
export const site = {
  /**
   * Markenname (Platzhalter). Hier ändern, und er ändert sich überall:
   * Logo, Texte, Seitentitel, Fußzeile.
   */
  name: "Rudelwerk",

  /** Erfundene Beispiel-Hundeschule, die in den Handy-Mockups zu sehen ist. */
  exampleSchool: {
    name: "Musterpfote",
    fullName: "Hundeschule Musterpfote",
    trainer: "Jana",
  },

  /**
   * Buchungslink von Calendly oder Cal.com, z. B.
   * "https://calendly.com/dein-name/kennenlernen" oder
   * "https://cal.com/dein-name/kennenlernen".
   *
   * Leer ("") = alle Knöpfe öffnen das eingebaute Formular.
   * Ausgefüllt = alle Knöpfe öffnen stattdessen diesen Link in einem neuen Tab.
   */
  bookingUrl: "" as string,

  /** Dauer des Kennenlerngesprächs in Minuten (steht in mehreren Texten). */
  callMinutes: 20,
} as const;
