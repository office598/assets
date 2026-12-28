/**
 * Leitet aus der einen Markenfarbe einer Hundeschule alle Töne ab, die die App
 * braucht, und achtet dabei auf lesbare Kontraste.
 */

type Rgb = [number, number, number];

const WEISS: Rgb = [255, 255, 255];
const SCHWARZ: Rgb = [0, 0, 0];
/** Dunkle Textfarbe der Seite (`--color-ink`). */
const TINTE: Rgb = [24, 35, 29];

export function hexZuRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbZuHex([r, g, b]: Rgb): string {
  return `#${[r, g, b].map((w) => Math.round(w).toString(16).padStart(2, "0")).join("")}`;
}

function mische(a: Rgb, b: Rgb, anteilB: number): Rgb {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * anteilB) as Rgb;
}

function leuchtdichte(farbe: Rgb): number {
  const [r, g, b] = farbe.map((w) => {
    const s = w / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrastverhältnis nach WCAG, von 1 (gleich) bis 21 (Schwarz auf Weiß). */
export function kontrast(a: Rgb, b: Rgb): number {
  const [hell, dunkel] = [leuchtdichte(a), leuchtdichte(b)].sort((x, y) => y - x);
  return (hell + 0.05) / (dunkel + 0.05);
}

export type Markenfarben = {
  /** Die Farbe der Hundeschule, für Knöpfe und Flächen. */
  marke: string;
  /** Etwas dunkler, für gedrückte Knöpfe. */
  dunkel: string;
  /** Die Markenfarbe als Textfarbe, bei hellen Farben abgedunkelt. */
  text: string;
  /** Schrift auf der Markenfarbe: Weiß oder Dunkel, je nachdem was lesbar ist. */
  aufMarke: string;
};

export function markenfarben(hex: string): Markenfarben {
  const marke = hexZuRgb(hex);

  const aufMarke =
    kontrast(WEISS, marke) >= 4.5 || kontrast(WEISS, marke) >= kontrast(TINTE, marke)
      ? WEISS
      : TINTE;

  // Als Schrift muss die Farbe auch auf ihrer eigenen hellen Tönung lesbar sein.
  const toenung = mische(marke, WEISS, 0.84);
  let text = marke;
  for (let schritt = 0; schritt < 24 && kontrast(text, toenung) < 4.6; schritt++) {
    text = mische(text, TINTE, 0.08);
  }

  return {
    marke: rgbZuHex(marke),
    dunkel: rgbZuHex(mische(marke, SCHWARZ, 0.16)),
    text: rgbZuHex(text),
    aufMarke: rgbZuHex(aufMarke),
  };
}
