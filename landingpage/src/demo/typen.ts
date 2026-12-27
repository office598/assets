export type Alter = "welpe" | "junghund" | "erwachsen" | "senior";
export type Liebt = "futter" | "spielzeug" | "lob";
export type Temperament = "triebig" | "ausgeglichen" | "gemuetlich";
export type Problem =
  | "leine"
  | "rueckruf"
  | "begegnungen"
  | "alleinbleiben"
  | "anspringen";

/** Die fünf Antworten aus dem Hundeprofil. */
export type Profil = {
  name: string;
  alter: Alter;
  liebt: Liebt;
  temperament: Temperament;
  problem: Problem;
};

export type AboStufe =
  | "gratis"
  | "basis-monat"
  | "basis-jahr"
  | "club"
  | "coaching";

/** Eine abgehakte Übung. `geklappt` ist leer, wenn nur abgehakt wurde. */
export type Erledigt = { id: string; tag: string; geklappt: boolean | null };

export type Nachricht = { von: "ich" | "coach"; text: string };

/** Alles, was sich die Demo im Browser merkt. Es gibt keinen Server. */
export type Zustand = {
  profil: Partial<Profil>;
  ersterErfolg: boolean;
  schlechtwetter: boolean;
  serieAn: boolean;
  /** Tut so, als wäre der Hund schon drei Wochen dabei (für die Vorführung). */
  beispielverlauf: boolean;
  erledigt: Erledigt[];
  abo: AboStufe;
  erinnerungen: { impfung: boolean; entwurmung: boolean; praxisstunde: boolean };
  chat: Nachricht[];
};

export const leererZustand: Zustand = {
  profil: {},
  ersterErfolg: false,
  schlechtwetter: false,
  serieAn: true,
  beispielverlauf: false,
  erledigt: [],
  abo: "gratis",
  erinnerungen: { impfung: true, entwurmung: true, praxisstunde: true },
  chat: [],
};
