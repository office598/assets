// Gemeinsamer Baustein der Artefakt-Fassungen: holt das Stylesheet einer
// gebauten Seite aus `out/` und bettet die Schrift direkt darin ein.
//
// Die Schrift steht als data:-Adresse im Stylesheet. Als eigene Datei würde sie
// im abgeschotteten Rahmen eines Artefakts an der Herkunftsprüfung (CORS)
// scheitern.

import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * @param {string} quelle  Ordner des statischen Exports (`out/`)
 * @param {string} html    HTML der gebauten Seite, aus der die Stylesheets stammen
 */
export async function stylesheetMitSchrift(quelle, html) {
  let css = "";
  for (const [, href] of html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) {
    const datei = path.join(quelle, href);
    const text = await readFile(datei, "utf8");
    const schriften = new Map();
    for (const [, adresse] of text.matchAll(/url\(([^)]+\.woff2)\)/g)) {
      const schrift = path.resolve(path.dirname(datei), adresse);
      schriften.set(adresse, (await readFile(schrift)).toString("base64"));
    }
    css += text.replace(
      /url\(([^)]+\.woff2)\)/g,
      (_, adresse) => `url(data:font/woff2;base64,${schriften.get(adresse)})`,
    );
  }
  if (!css) throw new Error("Kein Stylesheet in der gebauten Seite gefunden.");
  return css;
}
