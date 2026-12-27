import type { Alter, Liebt, Problem, Profil, Temperament } from "../typen";

/**
 * Fest hinterlegte Beispielantworten des Coachs. Hier antwortet keine KI.
 * `{name}` und `{names}` werden durch den Hundenamen ersetzt.
 */

export const coachTexte = {
  untertitel: "Antwortet nach der Methode von {trainer}",
  begruessung:
    "Hallo! Ich kenne {names} Profil und den Plan von {schule}. Womit kann ich helfen?",
  vorschlaege: "Vorschläge",
  eingabe: "Frage an den Coach …",
  senden: "Senden",
  hinweis:
    "Bei Aggression, Beißvorfällen oder Krankheit wende dich an deine Trainerin oder den Tierarzt.",
  /** Antwort auf selbst getippte Fragen. */
  demoAntwort:
    "Das ist eine Demo mit fest hinterlegten Antworten. In der echten App antworte ich hier nach der Methode von {schule}. Tippe eine der vorgeschlagenen Fragen an.",
};

const mitBelohnung: Record<Liebt, string> = {
  futter: "mit einem Futterstück",
  spielzeug: "mit einem kurzen Spiel",
  lob: "mit ruhigem Lob und Kraulen",
};

const temperamentSatz: Record<Temperament, string> = {
  triebig: "Weil {name} triebig und schnell ist, helfen kurze Einheiten mit Pausen.",
  ausgeglichen: "{name} ist ausgeglichen. Das macht es euch leichter, dranzubleiben.",
  gemuetlich: "{name} mag es gemütlich. Übe dann, wenn {name} wach und neugierig ist.",
};

const zumProblem: Record<Problem, { frage: string; antwort: (p: Profil) => string }> = {
  leine: {
    frage: "Warum zieht {name} an der Leine?",
    antwort: (p) =>
      `{name} zieht nicht, um dich zu ärgern. Ziehen hat sich bisher gelohnt: Wer zieht, kommt schneller ans Ziel. Dreh das um. Belohne jeden Schritt an lockerer Leine ${mitBelohnung[p.liebt]} und bleib stehen, sobald die Leine straff wird. ${temperamentSatz[p.temperament]}`,
  },
  rueckruf: {
    frage: "{name} kommt nicht, wenn ich rufe. Was tun?",
    antwort: (p) =>
      `Ruf nur, wenn du ziemlich sicher bist, dass {name} kommt. Jeder Rückruf, der klappt, wird groß belohnt, am besten ${mitBelohnung[p.liebt]}. Klappt es nicht, geh hin, statt mehrmals zu rufen. Draußen hilft in den ersten Wochen die Schleppleine am Geschirr. ${temperamentSatz[p.temperament]}`,
  },
  begegnungen: {
    frage: "Wie bleibt {name} bei anderen Hunden ruhig?",
    antwort: (p) =>
      `Abstand ist dein wichtigstes Werkzeug. Bleib so weit weg, dass {name} den anderen Hund ansehen und trotzdem noch auf dich achten kann. Belohne jeden ruhigen Blick ${mitBelohnung[p.liebt]}. Verkleinere den Abstand nur in kleinen Schritten. Springt {name} in die Leine, war es zu nah. Dann nimm wieder mehr Abstand.`,
  },
  alleinbleiben: {
    frage: "Wie lernt {name}, allein zu bleiben?",
    antwort: (p) =>
      `In sehr kleinen Schritten. Starte mit Sekunden, nicht mit Minuten, und komm zurück, bevor {name} unruhig wird. Verabschiede und begrüße {name} ruhig. Etwas zum Kauen oder Schlecken hilft beim Entspannen. ${temperamentSatz[p.temperament]}`,
  },
  anspringen: {
    frage: "Wie gewöhne ich {name} das Anspringen ab?",
    antwort: (p) =>
      `{name} springt hoch, weil es Aufmerksamkeit bringt. Zeig, was sich stattdessen lohnt: Vier Pfoten am Boden werden sofort belohnt, ${mitBelohnung[p.liebt]}. Springt {name} hoch, dreh dich kurz wortlos weg. Bitte auch Besuch, erst zu grüßen, wenn die Pfoten unten sind.`,
  },
};

const pensum: Record<Alter, string> = {
  welpe: "Für einen Welpen wie {name} reichen drei bis fünf Einheiten von zwei bis drei Minuten am Tag.",
  junghund: "Für einen Junghund wie {name} passen drei Einheiten von etwa fünf Minuten am Tag.",
  erwachsen: "Für einen erwachsenen Hund wie {name} passen zwei bis drei Einheiten von fünf bis zehn Minuten am Tag.",
  senior: "Für einen Senior wie {name} passen zwei ruhige Einheiten von etwa fünf Minuten am Tag.",
};

const belohnungsTipp: Record<Liebt, string> = {
  futter:
    "Du hast angegeben, dass {name} Futter am meisten liebt. Nimm kleine, weiche Stücke, die schnell geschluckt sind. Für schwierige Aufgaben darf es etwas Besonderes sein. Zieh die Menge von der Tagesration ab.",
  spielzeug:
    "Du hast angegeben, dass {name} Spielzeug am meisten liebt. Dann ist ein kurzes Zerr- oder Rennspiel die beste Belohnung. Heb ein Spielzeug nur fürs Training auf, so bleibt es spannend. Futter kannst du zusätzlich für ruhige Übungen nutzen.",
  lob:
    "Du hast angegeben, dass {name} Lob am meisten liebt. Lobe mit ruhiger, freundlicher Stimme und kraule {name} dort, wo es gut ankommt. Für schwierige Aufgaben lohnt sich trotzdem etwas Futter oder ein Spiel als Extra.",
};

export type Vorschlag = { id: string; frage: string; antwort: string };

/** Die drei vorgeschlagenen Fragen, passend zum Profil. */
export function vorschlaege(profil: Profil): Vorschlag[] {
  const thema = zumProblem[profil.problem];
  return [
    { id: "thema", frage: thema.frage, antwort: thema.antwort(profil) },
    {
      id: "pensum",
      frage: "Wie oft soll ich mit {name} üben?",
      antwort: `Lieber kurz und oft. ${pensum[profil.alter]} ${temperamentSatz[profil.temperament]} Hör auf, solange es noch Spaß macht.`,
    },
    {
      id: "belohnung",
      frage: "Welche Belohnung passt zu {name}?",
      antwort: belohnungsTipp[profil.liebt],
    },
  ];
}
