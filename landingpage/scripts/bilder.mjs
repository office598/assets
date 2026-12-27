// Erzeugt aus den Fotos in `bilder-original/` kleine, schnelle Web-Bilder
// (AVIF + WebP in mehreren Breiten) in `public/bilder/`.
//
// Aufruf:  npm run bilder
//
// Foto austauschen: neue Datei unter demselben Namen in `bilder-original/`
// ablegen (z. B. `wald.jpg`) und den Befehl erneut ausführen.

import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const wurzel = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const quellOrdner = path.join(wurzel, "bilder-original");
const zielOrdner = path.join(wurzel, "public", "bilder");
const manifestDatei = path.join(wurzel, "src", "content", "bilder.json");

// verhaeltnis: Breite zu Höhe des fertigen Bildes (wird mittig zugeschnitten).
// ausschnitt:  optionaler Vor-Zuschnitt in Anteilen des Originals (0 bis 1).
const bilder = [
  {
    name: "hero-wald",
    quelle: "wald.jpg",
    verhaeltnis: [1, 1],
    breiten: [480, 720, 960],
  },
  {
    name: "avatar-milo",
    quelle: "wald.jpg",
    ausschnitt: { x: 0.33, y: 0.2, b: 0.24, h: 0.32 },
    verhaeltnis: [1, 1],
    breiten: [96, 192],
  },
  {
    name: "gruppe",
    quelle: "gruppe.jpg",
    verhaeltnis: [3, 2],
    breiten: [480, 800, 1200],
  },
  {
    name: "welpe",
    quelle: "welpe.jpg",
    verhaeltnis: [4, 5],
    breiten: [480, 800, 1000],
  },
  {
    name: "leine",
    quelle: "leine.jpg",
    verhaeltnis: [3, 2],
    breiten: [480, 800, 1200],
  },
];

await mkdir(zielOrdner, { recursive: true });
const manifest = {};

for (const bild of bilder) {
  const quelle = path.join(quellOrdner, bild.quelle);
  const meta = await sharp(quelle).metadata();

  let ausschnitt;
  if (bild.ausschnitt) {
    ausschnitt = {
      left: Math.round(bild.ausschnitt.x * meta.width),
      top: Math.round(bild.ausschnitt.y * meta.height),
      width: Math.round(bild.ausschnitt.b * meta.width),
      height: Math.round(bild.ausschnitt.h * meta.height),
    };
  }

  const [vb, vh] = bild.verhaeltnis;
  for (const breite of bild.breiten) {
    const hoehe = Math.round((breite * vh) / vb);
    const basis = () => {
      const s = sharp(quelle).rotate();
      if (ausschnitt) s.extract(ausschnitt);
      return s.resize(breite, hoehe, { fit: "cover", position: "centre" });
    };
    await basis()
      .avif({ quality: 52, effort: 6 })
      .toFile(path.join(zielOrdner, `${bild.name}-${breite}.avif`));
    await basis()
      .webp({ quality: 74, effort: 5 })
      .toFile(path.join(zielOrdner, `${bild.name}-${breite}.webp`));
  }

  const groesste = Math.max(...bild.breiten);
  manifest[bild.name] = {
    breiten: bild.breiten,
    breite: groesste,
    hoehe: Math.round((groesste * vh) / vb),
  };
  console.log(`✓ ${bild.name} (${bild.breiten.join(", ")} px)`);
}

await mkdir(path.dirname(manifestDatei), { recursive: true });
await writeFile(manifestDatei, JSON.stringify(manifest, null, 2) + "\n");
console.log(`Fertig. Maße stehen in ${path.relative(wurzel, manifestDatei)}.`);
