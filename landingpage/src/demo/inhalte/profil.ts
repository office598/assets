import type { Alter, Liebt, Problem, Temperament } from "../typen";

/** Fragen und Antworten des Hundeprofils. `{name}` ist der Hundename. */

type Option<W extends string> = { wert: W; titel: string; hinweis?: string };

export const fragen = {
  name: {
    frage: "Wie heißt dein Hund?",
    platzhalter: "z. B. Milo",
  },
  alter: {
    frage: "Wie alt ist {name}?",
    optionen: [
      { wert: "welpe", titel: "Welpe", hinweis: "bis etwa 5 Monate" },
      { wert: "junghund", titel: "Junghund", hinweis: "bis etwa 2 Jahre" },
      { wert: "erwachsen", titel: "Erwachsen", hinweis: "ab etwa 2 Jahren" },
      { wert: "senior", titel: "Senior", hinweis: "ab etwa 8 Jahren" },
    ] satisfies Option<Alter>[],
  },
  liebt: {
    frage: "Was liebt {name} am meisten?",
    optionen: [
      { wert: "futter", titel: "Futter" },
      { wert: "spielzeug", titel: "Spielzeug" },
      { wert: "lob", titel: "Lob" },
    ] satisfies Option<Liebt>[],
  },
  temperament: {
    frage: "Wie ist {names} Temperament?",
    optionen: [
      { wert: "triebig", titel: "Triebig und schnell" },
      { wert: "ausgeglichen", titel: "Ausgeglichen" },
      { wert: "gemuetlich", titel: "Gemütlich" },
    ] satisfies Option<Temperament>[],
  },
  problem: {
    frage: "Was ist euer größtes Problem?",
    optionen: [
      { wert: "leine", titel: "Leine ziehen" },
      { wert: "rueckruf", titel: "Rückruf" },
      { wert: "begegnungen", titel: "Hundebegegnungen" },
      { wert: "alleinbleiben", titel: "Alleinbleiben" },
      { wert: "anspringen", titel: "Anspringen" },
    ] satisfies Option<Problem>[],
  },
};

/** Kurze Bezeichnungen für Etiketten und Sätze. */
export const namen = {
  alter: {
    welpe: "Welpe",
    junghund: "Junghund",
    erwachsen: "erwachsen",
    senior: "Senior",
  } satisfies Record<Alter, string>,
  liebt: {
    futter: "liebt Futter",
    spielzeug: "liebt Spielzeug",
    lob: "liebt Lob",
  } satisfies Record<Liebt, string>,
  temperament: {
    triebig: "triebig",
    ausgeglichen: "ausgeglichen",
    gemuetlich: "gemütlich",
  } satisfies Record<Temperament, string>,
  problem: {
    leine: "Leine ziehen",
    rueckruf: "Rückruf",
    begegnungen: "Hundebegegnungen",
    alleinbleiben: "Alleinbleiben",
    anspringen: "Anspringen",
  } satisfies Record<Problem, string>,
};

/** Der Lebensphasen-Pfad auf dem Fortschritts-Bildschirm. */
export const lebensphasen: { wert: Alter; titel: string; text: string }[] = [
  { wert: "welpe", titel: "Welpe", text: "Bindung, Stubenreinheit, erste Signale" },
  { wert: "junghund", titel: "Junghund", text: "Pubertät: Geduld haben, Rückruf festigen" },
  { wert: "erwachsen", titel: "Erwachsen", text: "Alltag festigen, neue Aufgaben" },
  { wert: "senior", titel: "Senior", text: "Gelenkschonend üben, viel Kopfarbeit" },
];
