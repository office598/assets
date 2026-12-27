// Baut aus dem statischen Export (`out/`) eine eigenständige Fassung der Seite
// für ein Claude-Artefakt und legt sie in `artefakt/` ab.
//
// Aufruf:  npm run artefakt   (baut vorher die Seite neu)
//
// Was anders ist als auf der echten Seite:
//  - kein Next.js im Browser, nur ein kleines Skript für das Buchungsfenster
//  - Stylesheet und Schrift eingebettet, Fotos mit relativem Pfad und nur als WebP
//  - Impressum und Datenschutz sind Ansichten derselben Seite (#impressum, #datenschutz)
//  - das Erfolgsfenster sagt dazu, dass nichts gesendet wurde

import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const hier = path.dirname(fileURLToPath(import.meta.url));
const wurzel = path.join(hier, "..");
const quelle = path.join(wurzel, "out");
const ziel = path.join(wurzel, "artefakt");

const lies = async (datei) =>
  (await readFile(path.join(quelle, datei), "utf8")).replace(
    /<script\b[^>]*>[\s\S]*?<\/script>/g,
    "",
  );

/** Schneidet das eine Element mit diesem Namen aus dem HTML heraus. */
function element(html, tag) {
  const start = html.indexOf(`<${tag}`);
  const ende = html.lastIndexOf(`</${tag}>`);
  if (start < 0 || ende < 0) throw new Error(`<${tag}> nicht gefunden`);
  return html.slice(start, ende + tag.length + 3);
}

const inhalt = (html, muster) => {
  const treffer = html.match(muster);
  if (!treffer) throw new Error(`Nicht gefunden: ${muster}`);
  return treffer[1];
};

const start = await lies("index.html");
const impressum = await lies("impressum/index.html");
const datenschutz = await lies("datenschutz/index.html");

const htmlKlasse = inhalt(start, /<html[^>]*class="([^"]*)"/);
const bodyKlasse = inhalt(start, /<body[^>]*class="([^"]*)"/);
const titel = inhalt(start, /<title>([^<]*)<\/title>/);
const beschreibung = inhalt(start, /<meta name="description" content="([^"]*)"/);
const name = inhalt(start, /<meta name="application-name" content="([^"]*)"/);
const themenfarbe = inhalt(start, /<meta name="theme-color" content="([^"]*)"/);
const sprunglink = inhalt(start, /(<a href="#inhalt"[\s\S]*?<\/a>)/);

// Die drei Seiten werden zu drei Ansichten. Nur eine ist sichtbar.
const ansicht = (html, kennung, versteckt) =>
  element(html, "main").replace(
    /^<main id="inhalt"/,
    `<main data-ansicht="${kennung}"${versteckt ? " hidden" : ""}`,
  );

let rumpf = [
  sprunglink,
  element(start, "header"),
  '<div id="inhalt" class="flex flex-1 flex-col">',
  ansicht(start, "start", false),
  ansicht(impressum, "impressum", true),
  ansicht(datenschutz, "datenschutz", true),
  "</div>",
  element(start, "footer"),
  element(start, "dialog"),
].join("\n");

rumpf = rumpf
  // Unterseiten und Startseite als Ansichten derselben Seite
  .replaceAll('href="/impressum/"', 'href="#impressum"')
  .replaceAll('href="/datenschutz/"', 'href="#datenschutz"')
  .replaceAll('href="/"', 'href="#start"')
  // Fotos: relative Pfade, nur WebP (AVIF lässt sich nicht nach außen teilen)
  .replace(/<source[^>]*type="image\/avif"[^>]*>/g, "")
  .replaceAll("/bilder/", "bilder/");

if (/(href|src|srcset)="\/(?!\/)/i.test(rumpf)) {
  throw new Error("Im HTML steht noch ein Pfad, der mit / beginnt.");
}

// Stylesheet samt Schrift einbetten. Die Schrift steht als data:-Adresse direkt
// im Stylesheet: Als eigene Datei würde sie im abgeschotteten Rahmen eines
// Artefakts an der Herkunftsprüfung (CORS) scheitern.
await rm(ziel, { recursive: true, force: true });

let css = "";
const schriften = new Map();
for (const [, href] of start.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)) {
  const datei = path.join(quelle, href);
  const text = await readFile(datei, "utf8");
  for (const [, adresse] of text.matchAll(/url\(([^)]+\.woff2)\)/g)) {
    const schrift = path.resolve(path.dirname(datei), adresse);
    schriften.set(adresse, (await readFile(schrift)).toString("base64"));
  }
  css += text.replace(
    /url\(([^)]+\.woff2)\)/g,
    (_, adresse) => `url(data:font/woff2;base64,${schriften.get(adresse)})`,
  );
}

await mkdir(path.join(ziel, "bilder"), { recursive: true });
const fotos = (await readdir(path.join(quelle, "bilder"))).filter((f) =>
  f.endsWith(".webp"),
);
for (const foto of fotos) {
  await cp(path.join(quelle, "bilder", foto), path.join(ziel, "bilder", foto));
}

const suche = [
  `Deutschsprachige Landingpage von ${name} für Hundetrainer und Hundeschulen: die eigene Trainings-App für ihre Kunden.`,
  "Besucher lesen Problem, Lösung in drei Schritten, Vorteile, zwei Wege und häufige Fragen und öffnen über einen Knopf ein Formular für ein Kennenlerngespräch.",
  "Ruhige Seite in Waldgrün, Sand und Weiß mit Hundefotos und Handy-Mockups einer Beispiel-App. Marketing-Seite, One-Pager, Vorschau.",
].join(" ");

const felderBaustein = (
  await readFile(path.join(hier, "artefakt-felder.html"), "utf8")
).trim();

const skript = `
(function () {
  // Ansichten: Startseite, Impressum und Datenschutz in einer Seite.
  var ansichten = document.querySelectorAll("[data-ansicht]");
  var unterseiten = ["impressum", "datenschutz"];

  function zeigeAnsicht(name, nachOben) {
    var aktiv = unterseiten.indexOf(name) >= 0 ? name : "start";
    ansichten.forEach(function (el) {
      el.hidden = el.dataset.ansicht !== aktiv;
    });
    if (nachOben) window.scrollTo({ top: 0, behavior: "instant" });
  }

  function ausHash() {
    var name = location.hash.slice(1);
    zeigeAnsicht(name, name === "start" || unterseiten.indexOf(name) >= 0);
  }
  addEventListener("hashchange", ausHash);
  ausHash();

  // Buchungsfenster
  var dialog = document.querySelector("dialog[data-buchung]");
  var formular = dialog.querySelector("form");
  var ansichtFormular = dialog.querySelector('[data-buchung-ansicht="formular"]');
  var ansichtErfolg = dialog.querySelector('[data-buchung-ansicht="erfolg"]');

  // In dieser Fassung wird nichts verschickt. Das steht im Erfolgsfenster dabei.
  dialog.querySelectorAll("[data-nur-vorschau]").forEach(function (el) {
    el.hidden = false;
  });

  function zeigeFormular() {
    ansichtErfolg.hidden = true;
    ansichtFormular.hidden = false;
  }

  document.addEventListener("click", function (ereignis) {
    var ziel = ereignis.target;
    if (!(ziel instanceof Element)) return;

    if (ziel.closest("[data-buchung-oeffnen]")) {
      zeigeFormular();
      dialog.showModal();
      return;
    }
    if (ziel.closest("[data-buchung-schliessen]") || ziel === dialog) {
      dialog.close();
      return;
    }

    var link = ziel.closest('a[href^="#"]');
    if (!link) return;
    var name = link.getAttribute("href").slice(1);
    if (name !== "start" && unterseiten.indexOf(name) < 0) return;
    ereignis.preventDefault();
    if (dialog.open) dialog.close();
    zeigeAnsicht(name, true);
    try {
      location.hash = name;
    } catch (fehler) {}
  });

  formular.addEventListener("submit", function (ereignis) {
    ereignis.preventDefault();
    formular.reset();
    // Gemerkte Eingaben mit leeren Feldern überschreiben.
    formular.querySelectorAll("input, select, textarea").forEach(function (feld) {
      feld.dispatchEvent(new Event("input", { bubbles: true }));
    });
    ansichtFormular.hidden = true;
    ansichtErfolg.hidden = false;
  });

  dialog.addEventListener("close", zeigeFormular);
})();
`;

const seite = `<!DOCTYPE html>
<html lang="de" class="${htmlKlasse}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${titel}</title>
<meta name="claude:search" content="${suche}">
<meta name="description" content="${beschreibung}">
<meta name="theme-color" content="${themenfarbe}">
<style>${css}</style>
</head>
<body class="${bodyKlasse}">
${rumpf}
<script>${skript}</script>
${felderBaustein}
</body>
</html>
`;

await writeFile(path.join(ziel, "index.html"), seite);

console.log(
  `✓ artefakt/index.html (${Math.round(seite.length / 1024)} KB, Schrift eingebettet), ${fotos.length} Fotos`,
);
if (suche.length >= 600) {
  throw new Error(`Suchtext ist zu lang (${suche.length} Zeichen, erlaubt unter 600).`);
}
