import zlib from "node:zlib";

/** Die drei Farben eines Branchenpakets, je als #rrggbb. */
export interface Farben {
  primaer: string;
  akzent: string;
  hintergrund: string;
}

type Rgb = [number, number, number];

interface Form {
  x: number;
  y: number;
  breite: number;
  hoehe: number;
  radius: number;
  farbe: Rgb;
}

function rgb(farbe: string): Rgb {
  return [1, 3, 5].map((stelle) => parseInt(farbe.slice(stelle, stelle + 2), 16)) as Rgb;
}

/** Liegt der Punkt in einem Rechteck mit runden Ecken? */
function innerhalb(form: Form, px: number, py: number): boolean {
  const { x, y, breite, hoehe, radius } = form;
  if (px < x || py < y || px > x + breite || py > y + hoehe) return false;
  const dx = Math.max(x + radius - px, 0, px - (x + breite - radius));
  const dy = Math.max(y + radius - py, 0, py - (y + hoehe - radius));
  return dx * dx + dy * dy <= radius * radius;
}

const zwischenspeicher = new Map<string, Buffer>();

/**
 * Zeichnet das App-Icon in den Farben des aktiven Pakets: drei Spalten wie
 * im Lead-Brett. „voll“ füllt die ganze Fläche (für Android-Masken und iOS),
 * „rund“ hat durchsichtige runde Ecken.
 */
export function zeichneIcon(groesse: number, farben: Farben, art: "rund" | "voll"): Buffer {
  const schluessel = `${groesse}|${art}|${farben.primaer}|${farben.akzent}|${farben.hintergrund}`;
  const bekannt = zwischenspeicher.get(schluessel);
  if (bekannt) return bekannt;

  const g = groesse;
  // Bei „voll“ bleibt das Motiv in der sicheren Mitte, weil Android den Rand abschneidet.
  const rand = art === "voll" ? g * 0.27 : g * 0.22;
  const innen = g - 2 * rand;
  const luecke = innen * 0.11;
  const spalte = (innen - 2 * luecke) / 3;
  const hoehen = [0.62, 1, 0.42];
  const hell = rgb(farben.hintergrund);
  const formen: Form[] = [
    { x: 0, y: 0, breite: g, hoehe: g, radius: art === "voll" ? 0 : g * 0.22, farbe: rgb(farben.primaer) },
    ...hoehen.map((anteil, i) => ({
      x: rand + i * (spalte + luecke),
      y: rand,
      breite: spalte,
      hoehe: innen * anteil,
      radius: spalte * 0.28,
      farbe: i === 1 ? rgb(farben.akzent) : hell,
    })),
  ];

  const stufen = 4;
  const pixel = new Uint8Array(g * g * 4);
  for (let y = 0; y < g; y++) {
    for (let x = 0; x < g; x++) {
      let r = 0;
      let gr = 0;
      let b = 0;
      let deckung = 0;
      for (let sy = 0; sy < stufen; sy++) {
        for (let sx = 0; sx < stufen; sx++) {
          const px = x + (sx + 0.5) / stufen;
          const py = y + (sy + 0.5) / stufen;
          let farbe: Rgb | null = null;
          for (const form of formen) if (innerhalb(form, px, py)) farbe = form.farbe;
          if (farbe) {
            r += farbe[0];
            gr += farbe[1];
            b += farbe[2];
            deckung++;
          }
        }
      }
      const stelle = (y * g + x) * 4;
      if (deckung > 0) {
        pixel[stelle] = Math.round(r / deckung);
        pixel[stelle + 1] = Math.round(gr / deckung);
        pixel[stelle + 2] = Math.round(b / deckung);
        pixel[stelle + 3] = Math.round((deckung / (stufen * stufen)) * 255);
      }
    }
  }
  const bild = png(g, g, pixel);
  zwischenspeicher.set(schluessel, bild);
  return bild;
}

function stueck(art: string, daten: Buffer): Buffer {
  const laenge = Buffer.alloc(4);
  laenge.writeUInt32BE(daten.length);
  const inhalt = Buffer.concat([Buffer.from(art, "ascii"), daten]);
  const pruefsumme = Buffer.alloc(4);
  pruefsumme.writeUInt32BE(zlib.crc32(inhalt) >>> 0);
  return Buffer.concat([laenge, inhalt, pruefsumme]);
}

/** Schreibt Bildpunkte (rot, grün, blau, Deckkraft) als PNG-Datei. */
function png(breite: number, hoehe: number, pixel: Uint8Array): Buffer {
  const kopf = Buffer.alloc(13);
  kopf.writeUInt32BE(breite, 0);
  kopf.writeUInt32BE(hoehe, 4);
  kopf[8] = 8; // Bit pro Kanal
  kopf[9] = 6; // Farbe mit Deckkraft
  const zeilen = Buffer.alloc((breite * 4 + 1) * hoehe);
  for (let y = 0; y < hoehe; y++) {
    const start = y * (breite * 4 + 1);
    zeilen[start] = 0; // kein Filter
    zeilen.set(pixel.subarray(y * breite * 4, (y + 1) * breite * 4), start + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    stueck("IHDR", kopf),
    stueck("IDAT", zlib.deflateSync(zeilen)),
    stueck("IEND", Buffer.alloc(0)),
  ]);
}

/** Schwarz oder Weiß, je nachdem, was auf der Farbe besser lesbar ist. */
export function lesbarAuf(farbe: string): string {
  const [r, g, b] = rgb(farbe).map((wert) => {
    const anteil = wert / 255;
    return anteil <= 0.03928 ? anteil / 12.92 : ((anteil + 0.055) / 1.055) ** 2.4;
  });
  const helligkeit = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return helligkeit > 0.4 ? "#18231d" : "#ffffff";
}
