import type { Alter, Liebt, Problem, Profil, Temperament } from "../typen";

/**
 * Beispielübungen der Demo. In der echten App kommen sie aus dem Material der
 * Hundeschule. Alle Übungen arbeiten mit Belohnung, nie mit Strafe.
 *
 * In den Texten steht `{name}` für den Hundenamen, `{names}` für den Genitiv und
 * `{belohnung}` für das, was der Hund laut Profil am meisten liebt.
 */
export type Uebung = {
  /** Steht in der Adresse (#uebung-…): nur Kleinbuchstaben, Ziffern, Bindestriche. */
  id: string;
  titel: string;
  minuten: number;
  ort: "draussen" | "drinnen";
  /** Foto aus `public/bilder/`, aus dem die Video-Platzhalter entstehen. */
  bild: "leine" | "hero-wald" | "gruppe" | "welpe";
  ziel: string;
  /** Erstes Video: was man braucht, wo man übt, wie man sich hinstellt. */
  vorbereitung: { brauchst: string; ort: string; position: string };
  /** Zweites Video: die eigentliche Übung in drei bis vier Schritten. */
  schritte: string[];
  /** Drittes Video, wenn es eines gibt: wie es schwieriger wird. */
  steigern?: string[];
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
    vorbereitung: {
      brauchst: "Leine, gut sitzendes Geschirr und {belohnung}.",
      ort: "Draußen auf einem ruhigen Weg, am Anfang ohne andere Hunde und Menschen.",
      position: "Stell dich neben {name}. Die Leine hängt locker durch.",
    },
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
    vorbereitung: {
      brauchst: "Leine, gut sitzendes Geschirr und {belohnung}.",
      ort: "Draußen auf einer freien Fläche mit Platz in alle Richtungen.",
      position: "{name} steht neben dir, ihr schaut in dieselbe Richtung.",
    },
    schritte: [
      "Geh in ruhigem Tempo los.",
      "Bevor die Leine straff wird, sprich {name} freundlich an und dreh ab.",
      "Folgt {name} dir, belohne an deiner Seite.",
      "Wechsle fünfmal die Richtung, dann macht ihr Pause.",
    ],
    steigern: [
      "Wechsle die Richtung öfter und in engeren Bögen.",
      "Übe dort, wo etwas mehr los ist.",
      "Wird die Leine oft straff, geh zurück auf die ruhige Fläche.",
    ],
  },
  {
    id: "leine-flur",
    titel: "Leinenführung im Flur",
    minuten: 5,
    ort: "drinnen",
    bild: "leine",
    ziel: "Lockere Leine ohne Ablenkung üben.",
    vorbereitung: {
      brauchst: "Leine, Geschirr und {belohnung}.",
      ort: "Drinnen im Flur, ohne Besuch und ohne Spielzeug am Boden.",
      position: "Leg {name} die Leine an. Ihr steht nebeneinander am Ende des Flurs.",
    },
    schritte: [
      "Geh mit {name} drei Schritte.",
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
    vorbereitung: {
      brauchst: "Leine und {belohnung}.",
      ort: "Draußen an einem ruhigen Ort, andere Menschen nur in der Ferne.",
      position: "Bleib stehen, halte die Leine locker und sag noch nichts.",
    },
    schritte: [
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
    vorbereitung: {
      brauchst: "Leine, Geschirr und ein wenig Zeit.",
      ort: "Draußen am Wegrand oder auf einer Wiese, wo es viel zu schnüffeln gibt.",
      position: "{name} geht neben dir, die Leine hängt locker.",
    },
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
    vorbereitung: {
      brauchst: "Nur deine Hand und {belohnung}.",
      ort: "Drinnen in einem ruhigen Raum, in dem {name} sich wohlfühlt.",
      position: "Geh in die Hocke, mit etwas Abstand zu {name}.",
    },
    schritte: [
      "Halte {name} die flache Hand auf Nasenhöhe hin.",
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
    vorbereitung: {
      brauchst: "Etwas, das {name} gern sucht: Futterstücke oder ein Spielzeug.",
      ort: "Drinnen im Wohnzimmer. Räum weg, was umfallen kann.",
      position: "{name} wartet neben dir oder bei einer zweiten Person.",
    },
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
    vorbereitung: {
      brauchst: "Eine weiche Decke und {belohnung}.",
      ort: "Drinnen an einem ruhigen Platz, nicht im Durchgang.",
      position: "Leg die Decke hin und stell dich einen Schritt daneben.",
    },
    schritte: [
      "Belohne jeden Schritt auf die Decke.",
      "Legt {name} sich hin, belohne ruhig direkt auf der Decke.",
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
    vorbereitung: {
      brauchst: "Was {name} am meisten liebt: {belohnung}.",
      ort: "Drinnen in einem ruhigen Raum, ohne andere Menschen und Tiere.",
      position: "Stell dich zwei Meter von {name} entfernt hin, leicht seitlich.",
    },
    schritte: [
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
    vorbereitung: {
      brauchst: "Geschirr, Schleppleine und {belohnung}.",
      ort: "Draußen auf einer übersichtlichen Wiese, ohne andere Hunde in der Nähe.",
      position: "Leg {name} Geschirr und Schleppleine an. Das Ende behältst du in der Hand.",
    },
    schritte: [
      "Warte auf einen Moment ohne Ablenkung und ruf einmal.",
      "Geh ein paar Schritte rückwärts. Das macht dich interessant.",
      "Belohne großzügig. Danach darf {name} wieder los.",
    ],
    steigern: [
      "Ruf aus etwas größerer Entfernung.",
      "Such eine Wiese mit etwas mehr Ablenkung.",
      "Kommt {name} zweimal nicht, mach es wieder leichter.",
    ],
  },
  {
    id: "rueckruf-pingpong",
    titel: "Rückruf-Pingpong zu zweit",
    minuten: 8,
    ort: "draussen",
    bild: "gruppe",
    ziel: "Viele gelungene Rückrufe in kurzer Zeit.",
    vorbereitung: {
      brauchst: "Eine zweite Person und genug Belohnung für beide.",
      ort: "Draußen auf einer eingezäunten Fläche, ohne andere Hunde.",
      position: "Stellt euch zehn Meter auseinander. {name} ist in der Mitte.",
    },
    schritte: [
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
    vorbereitung: {
      brauchst: "Ein gutes Versteck und {belohnung}.",
      ort: "Drinnen, mit offenen Türen zwischen den Zimmern.",
      position: "Versteck dich hinter einer Tür, wenn {name} gerade nicht hinsieht.",
    },
    schritte: [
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
    vorbereitung: {
      brauchst: "Leine, gut sitzendes Geschirr und {belohnung}.",
      ort: "Draußen, wo ihr andere Hunde nur aus großer Entfernung seht.",
      position: "Stell dich neben {name}. Hinter euch ist Platz zum Ausweichen.",
    },
    schritte: [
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
    vorbereitung: {
      brauchst: "Leine, gut sitzendes Geschirr und {belohnung}.",
      ort: "Draußen auf einem breiten Weg mit Platz zum Ausweichen.",
      position: "Führe {name} auf der Seite, die vom anderen Hund abgewandt ist.",
    },
    schritte: [
      "Siehst du einen Hund, wechsle früh die Straßenseite oder geh einen Bogen.",
      "Belohne jeden ruhigen Schritt.",
      "Lobe ausgiebig, wenn ihr vorbei seid.",
    ],
    steigern: [
      "Klappt der große Bogen, mach ihn beim nächsten Mal etwas kleiner.",
      "Bleib immer so weit weg, dass {name} ruhig bleiben kann.",
      "War es zu eng, nimm wieder mehr Abstand.",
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
    vorbereitung: {
      brauchst: "Etwas zum Kauen oder Schlecken.",
      ort: "Drinnen in einem Zimmer mit Tür, in dem {name} gern liegt.",
      position: "{name} liegt entspannt am Platz, du stehst nahe der Tür.",
    },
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
    vorbereitung: {
      brauchst: "Schlüssel, Jacke und einen Platz zum Sitzen.",
      ort: "Drinnen, dort wo du dich sonst zum Gehen fertig machst.",
      position: "{name} liegt am gewohnten Platz. Du bist ruhig und sagst nichts.",
    },
    schritte: [
      "Nimm Schlüssel und Jacke, ohne zu gehen.",
      "Setz dich wieder hin.",
      "Wiederhole das, bis {name} gelassen liegen bleibt.",
      "Belohne die Ruhe beiläufig.",
    ],
    steigern: [
      "Zieh die Jacke ganz an und setz dich wieder.",
      "Geh bis zur Tür und dreh dort um.",
      "Wird {name} unruhig, mach es wieder leichter.",
    ],
  },
  {
    id: "schnueffelrunde",
    titel: "Ruhige Schnüffelrunde",
    minuten: 15,
    ort: "draussen",
    bild: "hero-wald",
    ziel: "Ein ausgeglichener Hund bleibt leichter allein.",
    vorbereitung: {
      brauchst: "Leine, Geschirr und ein paar Futterstücke.",
      ort: "Draußen an einem ruhigen Ort, zum Beispiel am Waldrand.",
      position: "Lass die Leine lang und bleib einen Schritt hinter {name}.",
    },
    schritte: [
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
    vorbereitung: {
      brauchst: "Halte {belohnung} bereit.",
      ort: "Drinnen an der Wohnungstür, ohne Besuch.",
      position: "Geh kurz hinaus. {name} wartet drinnen.",
    },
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
    vorbereitung: {
      brauchst: "Leine, {belohnung} und eine bekannte Person, die euch hilft.",
      ort: "Draußen an einem ruhigen Ort, ohne andere Hunde.",
      position: "Bleib mit {name} stehen. Die Person wartet ein paar Meter entfernt.",
    },
    schritte: [
      "Die Person kommt nur näher, solange {names} Pfoten am Boden bleiben.",
      "Bleiben die Pfoten unten, begrüßt sie {name} ruhig.",
      "Drei kurze Begrüßungen, dann macht ihr Pause.",
    ],
    steigern: [
      "Übe mit jemandem, den {name} weniger gut kennt.",
      "Die Person darf etwas fröhlicher grüßen.",
      "Springt {name} hoch, geht die Person wortlos einen Schritt zurück.",
    ],
  },
];

/** Ein Punkt, den das Video erklärt. */
export type Schritt = { titel?: string; text: string };
export type Video = { titel: string; schritte: Schritt[] };

const nurText = (texte: string[]): Schritt[] => texte.map((text) => ({ text }));

/** Die zwei bis drei Videos einer Übung, in der Reihenfolge zum Ansehen. */
export function videos(uebung: Uebung): Video[] {
  const { brauchst, ort, position } = uebung.vorbereitung;
  return [
    {
      titel: "Vorbereitung",
      schritte: [
        { titel: "Das brauchst du", text: brauchst },
        { titel: "Der richtige Ort", text: ort },
        { titel: "Deine Position", text: position },
      ],
    },
    { titel: "Übung", schritte: nurText(uebung.schritte) },
    ...(uebung.steigern
      ? [{ titel: "Steigern", schritte: nurText(uebung.steigern) }]
      : []),
  ];
}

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
