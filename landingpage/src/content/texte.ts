import { site } from "@/config/site";

/**
 * Alle Texte der Startseite an einer Stelle.
 * Der Markenname kommt immer aus `src/config/site.ts`, nie direkt hier hinein.
 */

export const cta = {
  label: "Kennenlerngespräch buchen",
  labelKurz: "Gespräch buchen",
  hinweis: `${site.callMinutes}\u00a0Minuten, kostenlos und unverbindlich.`,
};

export const meta = {
  titel: `${site.name} – Die eigene Trainings-App für Hundetrainer und Hundeschulen`,
  beschreibung: `${site.name} macht aus deinem Wissen eine Trainings-App mit persönlichem Plan für jeden Hund. Belohnungsbasiert, tierschutzkonform und ohne Kosten für dich.`,
};

export const hero = {
  dachzeile: "Für Hundetrainer und Hundeschulen",
  titel: "Deine Kunden trainieren auch zwischen den Stunden.",
  titelZusatz: "Mit deiner eigenen App.",
  unterzeile: `${site.name} macht aus deinem Wissen eine Trainings-App mit persönlichem Plan für jeden Hund. Du lieferst die Methode, wir die Technik. Keine Kosten, du verdienst an jedem Abo mit.`,
  grundsatz: "Gebaut für belohnungsbasiertes, tierschutzkonformes Training.",
  fotoAlt: "Ein Hund liegt entspannt auf einem bemoosten Baumstumpf im Wald",
};

export const problem = {
  titel: "Das Problem",
  karten: [
    "Du erklärst die Übung, der Kunde nickt, und eine Woche später fängt ihr wieder bei null an.",
    "Online-Kurse werden gekauft und nach drei Wochen nicht mehr geöffnet.",
    "Und deine Zeit reicht nicht für jede Frage um 22 Uhr.",
  ],
};

export const loesung = {
  titel: "Die Lösung in drei Schritten",
  schritte: [
    "Du lädst Videos hoch oder sprichst deine Methode ein.",
    `${site.name} macht daraus Übungen, Varianten und Tagespläne. Du gibst frei.`,
    "Deine Kunden trainieren täglich nach deinem Plan, mit deinem Logo, und du siehst, wer dranbleibt.",
  ],
};

/** `stark` wird hervorgehoben, `rest` läuft im selben Satz weiter. */
export const kunden = {
  titel: "Was deine Kunden bekommen",
  punkte: [
    {
      stark: "Plan für genau ihren Hund:",
      rest: "futterfaul oder verfressen, triebig oder gemütlich",
    },
    {
      stark: "KI-Coach,",
      rest: "der rund um die Uhr nach deiner Methode antwortet",
    },
    {
      stark: "Tagesplan zum Abhaken,",
      rest: "Schlechtwetter-Modus mit Übungen für drinnen",
    },
    {
      stark: "Vom Welpen bis zum Senior,",
      rest: "Video-Feedback, Live-Fragestunde mit dir",
    },
  ],
  mockupHinweis: `Beispiel: So sieht die App im Branding der erfundenen ${site.exampleSchool.fullName} aus.`,
  mockups: {
    tagesplan: "Tagesplan",
    coach: "KI-Coach",
    fortschritt: "Fortschritt",
  },
};

export const trainer = {
  titel: "Was du bekommst",
  punkte: [
    {
      stark: "Neue monatliche Einnahmen",
      rest: "aus deinen bestehenden Kunden und Followern",
    },
    {
      stark: "Deine Produkte aus deinem Shop,",
      rest: "in der App passend zur Lektion empfohlen",
    },
    {
      stark: "Übersicht:",
      rest: "wer übt, wer abspringt, welche Fragen am häufigsten kommen",
    },
    {
      stark: "Volle Kontrolle:",
      rest: "Nichts geht ohne deine Freigabe online",
    },
  ],
  fotoAlt: "Vier Hunde sitzen aufmerksam nebeneinander auf einem Baumstamm",
};

export const wege = {
  titel: "Zwei Wege",
  karten: [
    {
      titel: "Eigene App",
      fuer: "Für Trainer mit Community",
      text: "Eigene App unter deinem Namen, direkt von deiner Website aufs Handy installierbar.",
    },
    {
      titel: "Dein Bereich",
      fuer: "Für Hundeschulen",
      text: `Dein Logo und dein Wissen in der ${site.name}-App, in einem Tag eingerichtet.`,
    },
  ],
  preis: "0 € für dich.",
  preisZusatz: "Du verdienst an jedem Kundenabo mit.",
};

export const oesterreich = {
  dachzeile: "Speziell für Österreich",
  titel: "Sachkundenachweis",
  text: `Du hältst Sachkundekurse? Mit ${site.name} bleiben deine Kursteilnehmer danach bei dir, vom ersten Tag mit dem Welpen bis zur Pflicht-Praxisstunde.`,
  fotoAlt: "Ein junger Welpe sitzt im Gras und schaut aufmerksam nach oben",
};

export const faq = {
  titel: "Häufige Fragen",
  fragen: [
    {
      frage: "Was kostet mich das?",
      antwort: "Nichts. Wir teilen die Abo-Einnahmen.",
    },
    {
      frage: "Wie viel Arbeit habe ich?",
      antwort: "Einmal dein Material liefern, danach nur freigeben.",
    },
    {
      frage: "Ersetzt die App mein Training vor Ort?",
      antwort:
        "Nein. Sie sorgt dafür, dass zwischen den Stunden geübt wird, und bucht neue Stunden bei dir.",
    },
    {
      frage: "Was ist mit Tierschutz und Methode?",
      antwort:
        "Die KI antwortet nur aus deinem Wissen und verweist bei Aggression oder Krankheit an dich oder den Tierarzt.",
    },
  ],
};

export const abschluss = {
  titel: `Lass uns ${site.callMinutes}\u00a0Minuten sprechen.`,
  text: `Kostenlos und unverbindlich. Danach weißt du, ob ${site.name} zu dir und deiner Methode passt.`,
  fotoAlt: "Ein Hund läuft an lockerer Leine neben seiner Halterin",
};

export const buchung = {
  titel: "Kennenlerngespräch buchen",
  einleitung: `${site.callMinutes}\u00a0Minuten, kostenlos und unverbindlich. Wir melden uns mit Terminvorschlägen bei dir.`,
  felder: {
    name: "Name",
    hundeschule: "Hundeschule",
    web: "Website oder Instagram",
    webPlatzhalter: "z. B. musterpfote.at oder @musterpfote",
    kunden: "Ungefähre Kundenzahl",
    kundenOptionen: ["unter 20", "20 bis 50", "50 bis 150", "über 150"],
    kundenLeer: "Bitte wählen",
    nachricht: "Nachricht",
    nachrichtPlatzhalter: "Was möchtest du vorab loswerden?",
    optional: "optional",
  },
  absenden: "Gespräch anfragen",
  datenschutz: "Deine Angaben nutzen wir nur, um das Gespräch vorzubereiten.",
  erfolgTitel: "Danke, deine Anfrage ist angekommen.",
  erfolgText: "Wir melden uns in Kürze mit Terminvorschlägen bei dir.",
  schliessen: "Schließen",
  /** Nur in der Artefakt-Fassung sichtbar (`npm run artefakt`). */
  vorschauHinweis:
    "Hinweis: Das ist eine Vorschau der Seite. Es wurde noch nichts gesendet.",
};

export const fusszeile = {
  impressum: "Impressum",
  datenschutz: "Datenschutz",
  platzhalter: "[Firmendaten folgen]",
  zurueck: "Zur Startseite",
};
