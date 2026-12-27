import type { Alter, Liebt, Problem, Profil, Temperament } from "../typen";

/**
 * Beispielübungen der Demo. In der echten App kommen sie aus dem Material der
 * Hundeschule. Alle Übungen arbeiten mit Belohnung, nie mit Strafe.
 *
 * In den Texten steht `{name}` für den Hundenamen und `{names}` für den Genitiv.
 */
export type Uebung = {
  /** Steht in der Adresse (#uebung-…): nur Kleinbuchstaben, Ziffern, Bindestriche. */
  id: string;
  titel: string;
  minuten: number;
  ort: "draussen" | "drinnen";
  /** Foto aus `public/bilder/`, aus dem die Clip-Platzhalter der Schritte entstehen. */
  bild: "leine" | "hero-wald" | "gruppe" | "welpe";
  ziel: string;
  /** Drei bis vier kurze Schritte. Jeder bekommt eine Karte mit eigenem Clip. */
  schritte: string[];
};

const liste: Uebung[] = [
  // Leine ziehen
  {
    id: "leine-stehenbleiben",
    titel: "Lockere Leine: stehen bleiben und belohnen",
    minuten: 5,
    ort: "draussen",
    bild: "leine",
    ziel: "{name} merkt: An straffer Leine geht es nicht weiter, an lockerer schon.",
    schritte: [
      "Geh los. Sobald die Leine straff wird, bleib ruhig stehen.",
      "Warte, bis {name} sich zu dir umdreht oder die Leine locker wird.",
      "Lobe sofort und belohne nah an deinem Bein.",
      "Geh weiter und wiederhole das auf zwanzig Metern.",
    ],
  },
  {
    id: "leine-richtungswechsel",
    titel: "Leine: Richtungswechsel",
    minuten: 10,
    ort: "draussen",
    bild: "leine",
    ziel: "{name} achtet darauf, wohin du gehst.",
    schritte: [
      "Geh in ruhigem Tempo los.",
      "Bevor die Leine straff wird, sprich {name} freundlich an und dreh ab.",
      "Folgt {name} dir, belohne an deiner Seite.",
      "Wechsle fünfmal die Richtung, dann macht ihr Pause.",
    ],
  },
  {
    id: "leine-flur",
    titel: "Leinenführung im Flur",
    minuten: 5,
    ort: "drinnen",
    bild: "leine",
    ziel: "Lockere Leine ohne Ablenkung üben.",
    schritte: [
      "Leg {name} die Leine an und geh im Flur drei Schritte.",
      "Bleibt die Leine locker, belohne an deinem Bein.",
      "Dreh um und wiederhole das.",
      "Steigere langsam auf zehn Schritte.",
    ],
  },

  // Für mehrere Themen
  {
    id: "blickkontakt",
    titel: "Blickkontakt unterwegs",
    minuten: 5,
    ort: "draussen",
    bild: "welpe",
    ziel: "{name} schaut von sich aus zu dir, auch wenn draußen viel los ist.",
    schritte: [
      "Bleib an einem ruhigen Ort stehen.",
      "Warte, bis {name} dich von sich aus ansieht.",
      "Sag in diesem Moment „Fein“ und belohne.",
      "Zehn Wiederholungen, dann geht ihr weiter.",
    ],
  },
  {
    id: "schnueffelpause",
    titel: "Schnüffelpause auf Signal",
    minuten: 5,
    ort: "draussen",
    bild: "hero-wald",
    ziel: "Schnüffeln wird zur Belohnung, die du vergibst.",
    schritte: [
      "Geh ein paar Schritte an lockerer Leine.",
      "Sag „Geh schnüffeln“ und geh mit {name} zu einer interessanten Stelle.",
      "Lass {name} in Ruhe schnüffeln.",
      "Ruf freundlich weiter und belohne das Mitkommen.",
    ],
  },
  {
    id: "handtarget",
    titel: "Handtarget üben",
    minuten: 5,
    ort: "drinnen",
    bild: "welpe",
    ziel: "{name} berührt mit der Nase deine Hand. Damit kannst du später lenken.",
    schritte: [
      "Halte {name} die flache Hand hin.",
      "Berührt die Nase deine Hand, sag „Fein“ und belohne.",
      "Wechsle die Hand und die Höhe.",
      "Fünf bis acht Wiederholungen reichen.",
    ],
  },
  {
    id: "futtersuche",
    titel: "Suchspiel im Wohnzimmer",
    minuten: 8,
    ort: "drinnen",
    bild: "hero-wald",
    ziel: "Nasenarbeit lastet aus und macht ruhig.",
    schritte: [
      "Zeig {name}, was es zu finden gibt.",
      "Verstecke es leicht auffindbar im Raum.",
      "Schick {name} mit „Such“ los.",
      "Lobe ruhig bei jedem Fund.",
    ],
  },
  {
    id: "deckentraining",
    titel: "Ruhe auf der Decke",
    minuten: 8,
    ort: "drinnen",
    bild: "hero-wald",
    ziel: "Die Decke wird {names} Ort zum Entspannen.",
    schritte: [
      "Leg die Decke an einen ruhigen Platz.",
      "Belohne jeden Schritt auf die Decke.",
      "Legt {name} sich hin, gib die Belohnung zwischen die Vorderpfoten.",
      "Beende die Übung, solange {name} noch ruhig ist.",
    ],
  },

  // Rückruf
  {
    id: "rueckruf-start",
    titel: "Rückruf: ein Signal, das sich lohnt",
    minuten: 5,
    ort: "drinnen",
    bild: "welpe",
    ziel: "{name} verknüpft dein Rückrufsignal mit der besten Belohnung.",
    schritte: [
      "Stell dich zwei Meter von {name} entfernt hin.",
      "Ruf einmal freundlich dein Signal, zum Beispiel „Hier“.",
      "Kommt {name}, feiere mit der besten Belohnung.",
      "Fünf Wiederholungen, dann ist Schluss.",
    ],
  },
  {
    id: "rueckruf-schleppleine",
    titel: "Rückruf an der Schleppleine",
    minuten: 10,
    ort: "draussen",
    bild: "leine",
    ziel: "Der Rückruf klappt auch draußen, und nichts kann schiefgehen.",
    schritte: [
      "Leg {name} Geschirr und Schleppleine an.",
      "Warte auf einen Moment ohne Ablenkung und ruf einmal.",
      "Geh ein paar Schritte rückwärts. Das macht dich interessant.",
      "Belohne großzügig. Danach darf {name} wieder los.",
    ],
  },
  {
    id: "rueckruf-pingpong",
    titel: "Rückruf-Pingpong zu zweit",
    minuten: 8,
    ort: "draussen",
    bild: "gruppe",
    ziel: "Viele gelungene Rückrufe in kurzer Zeit.",
    schritte: [
      "Stellt euch zu zweit zehn Meter auseinander.",
      "Abwechselnd ruft einer {name} und belohnt.",
      "Wer gerade nicht ruft, bleibt still.",
      "Sechs Durchgänge, dann macht ihr Pause.",
    ],
  },
  {
    id: "rueckruf-versteck",
    titel: "Rückruf aus dem Versteck",
    minuten: 5,
    ort: "drinnen",
    bild: "welpe",
    ziel: "Kommen wird zum Spiel.",
    schritte: [
      "Versteck dich hinter einer Tür.",
      "Ruf {name} einmal.",
      "Findet {name} dich, freu dich und belohne.",
      "Wähle beim nächsten Mal ein anderes Zimmer.",
    ],
  },

  // Hundebegegnungen
  {
    id: "begegnung-abstand",
    titel: "Hundebegegnung: Abstand halten und belohnen",
    minuten: 5,
    ort: "draussen",
    bild: "gruppe",
    ziel: "{name} sieht andere Hunde und bleibt dabei ansprechbar.",
    schritte: [
      "Such einen Platz, an dem ihr andere Hunde aus großer Entfernung seht.",
      "Schaut {name} zum anderen Hund, sag „Fein“ und belohne.",
      "Wird {name} unruhig, vergrößere den Abstand.",
      "Nach drei ruhigen Blicken geht ihr weiter.",
    ],
  },
  {
    id: "begegnung-bogen",
    titel: "Im Bogen ausweichen",
    minuten: 10,
    ort: "draussen",
    bild: "leine",
    ziel: "Ihr kommt entspannt an anderen Hunden vorbei.",
    schritte: [
      "Siehst du einen Hund, wechsle früh die Straßenseite oder geh einen Bogen.",
      "Führe {name} auf der Seite, die vom anderen Hund abgewandt ist.",
      "Belohne jeden ruhigen Schritt.",
      "Lobe ausgiebig, wenn ihr vorbei seid.",
    ],
  },

  // Alleinbleiben
  {
    id: "allein-tuer",
    titel: "Alleinbleiben: fünf Sekunden hinter der Tür",
    minuten: 5,
    ort: "drinnen",
    bild: "hero-wald",
    ziel: "{name} lernt: Du gehst und kommst gleich wieder.",
    schritte: [
      "Gib {name} etwas zu kauen oder zu schlecken.",
      "Geh ruhig aus dem Zimmer und schließ die Tür für fünf Sekunden.",
      "Komm zurück, bevor {name} unruhig wird, und begrüße ruhig.",
      "Wiederhole das dreimal und verlängere nur um wenige Sekunden.",
    ],
  },
  {
    id: "allein-schluessel",
    titel: "Schlüssel und Jacke werden langweilig",
    minuten: 5,
    ort: "drinnen",
    bild: "hero-wald",
    ziel: "Die Zeichen fürs Weggehen verlieren ihre Aufregung.",
    schritte: [
      "Nimm Schlüssel und Jacke, ohne zu gehen.",
      "Setz dich wieder hin.",
      "Wiederhole das, bis {name} gelassen liegen bleibt.",
      "Belohne die Ruhe beiläufig.",
    ],
  },
  {
    id: "schnueffelrunde",
    titel: "Ruhige Schnüffelrunde",
    minuten: 15,
    ort: "draussen",
    bild: "hero-wald",
    ziel: "Ein ausgeglichener Hund bleibt leichter allein.",
    schritte: [
      "Geh an einen ruhigen Ort.",
      "Lass {name} das Tempo bestimmen.",
      "Streue ein paar Futterstücke ins Gras.",
      "Geht danach entspannt nach Hause.",
    ],
  },

  // Anspringen
  {
    id: "anspringen-vier-pfoten",
    titel: "Anspringen: vier Pfoten am Boden",
    minuten: 5,
    ort: "drinnen",
    bild: "welpe",
    ziel: "{name} lernt, dass sich ruhiges Begrüßen lohnt.",
    schritte: [
      "Komm zur Tür herein und bleib ruhig.",
      "Sind alle vier Pfoten am Boden, lobe sofort und belohne tief am Boden.",
      "Springt {name} hoch, dreh dich kurz wortlos weg.",
      "Wiederhole das fünfmal.",
    ],
  },
  {
    id: "anspringen-begruessung",
    titel: "Begrüßen mit Helfer",
    minuten: 8,
    ort: "draussen",
    bild: "gruppe",
    ziel: "Ruhig bleiben, auch wenn jemand Bekanntes kommt.",
    schritte: [
      "Bitte eine bekannte Person um Hilfe.",
      "Sie kommt nur näher, solange {names} Pfoten am Boden bleiben.",
      "Bleiben die Pfoten unten, begrüßt sie {name} ruhig.",
      "Drei kurze Begrüßungen, dann macht ihr Pause.",
    ],
  },
];

export const uebungen: Record<string, Uebung> = Object.fromEntries(
  liste.map((u) => [u.id, u]),
);

/** Pro Thema: die Gratis-Übung, der Tagesplan und der Plan für drinnen. */
const plaene: Record<
  Problem,
  { gratis: string; standard: [string, string, string]; drinnen: [string, string, string] }
> = {
  leine: {
    gratis: "leine-stehenbleiben",
    standard: ["leine-richtungswechsel", "blickkontakt", "schnueffelpause"],
    drinnen: ["leine-flur", "handtarget", "futtersuche"],
  },
  rueckruf: {
    gratis: "rueckruf-start",
    standard: ["rueckruf-schleppleine", "blickkontakt", "rueckruf-pingpong"],
    drinnen: ["rueckruf-versteck", "handtarget", "futtersuche"],
  },
  begegnungen: {
    gratis: "begegnung-abstand",
    standard: ["begegnung-bogen", "blickkontakt", "schnueffelpause"],
    drinnen: ["handtarget", "deckentraining", "futtersuche"],
  },
  alleinbleiben: {
    gratis: "allein-tuer",
    standard: ["schnueffelrunde", "allein-schluessel", "blickkontakt"],
    drinnen: ["allein-schluessel", "deckentraining", "futtersuche"],
  },
  anspringen: {
    gratis: "anspringen-vier-pfoten",
    standard: ["anspringen-begruessung", "blickkontakt", "schnueffelpause"],
    drinnen: ["handtarget", "deckentraining", "futtersuche"],
  },
};

export function gratisUebung(problem: Problem): Uebung {
  return uebungen[plaene[problem].gratis];
}

export function tagesplan(problem: Problem, schlechtwetter: boolean): Uebung[] {
  const plan = plaene[problem];
  return (schlechtwetter ? plan.drinnen : plan.standard).map((id) => uebungen[id]);
}

// Varianten passend zum Profil

const belohnung: Record<Liebt, { titel: string; text: string }> = {
  futter: {
    titel: "Variante für Futterfans: mit kleinen Futterstücken belohnen",
    text: "Nimm weiche Stücke, die {name} schnell schlucken kann, und belohne zügig hintereinander.",
  },
  spielzeug: {
    titel: "Variante für futterfaule Hunde: mit Spielzeug belohnen",
    text: "Ein kurzes Zerrspiel von wenigen Sekunden ist für {name} mehr wert als jedes Futterstück.",
  },
  lob: {
    titel: "Variante für Hunde, die Lob lieben: mit Stimme und Kraulen belohnen",
    text: "Lobe ruhig und freundlich und kraule {name} dort, wo es gut ankommt.",
  },
};

const zumTemperament: Record<Temperament, string | null> = {
  triebig: "Weil {name} triebig und schnell ist: kurze Einheiten mit Pausen dazwischen.",
  ausgeglichen: null,
  gemuetlich: "Weil {name} es gemütlich mag: lieber zwei kurze Runden als eine lange.",
};

const zumAlter: Record<Alter, string | null> = {
  welpe: "Für Welpen: höchstens zwei bis drei Minuten am Stück.",
  junghund: "Für Junghunde: An schwierigen Tagen einen Schritt zurückgehen ist in Ordnung.",
  erwachsen: null,
  senior: "Für Senioren: auf weichem Boden üben und das Tempo herausnehmen.",
};

export function variante(profil: Profil): { titel: string; text: string; zusatz: string[] } {
  return {
    ...belohnung[profil.liebt],
    zusatz: [zumTemperament[profil.temperament], zumAlter[profil.alter]].filter(
      (zeile): zeile is string => zeile !== null,
    ),
  };
}
