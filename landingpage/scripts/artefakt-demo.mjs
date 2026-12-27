// Baut die App-Demo und die Trainer-Ansicht als zwei eigenständige Seiten für
// Claude-Artefakte: Links, die sich am Handy öffnen und weiterleiten lassen.
//
// Aufruf:  npm run artefakt:demo                    (Standard-Hundeschule)
//          npm run artefakt:demo -- beispielwiese   (andere Hundeschule)
//
// Ergebnis: artefakt-demo/app/ und artefakt-demo/trainer/
//
// Was anders ist als unter /app und /trainer auf der Website:
//  - kein Next.js, nur die Demo selbst (src/demo) in einer Datei app.js
//  - die Hundeschule steht fest, statt aus `?partner=…` zu kommen
//  - Stylesheet und Schrift eingebettet, Fotos mit relativem Pfad
//  - keine Installation als Web-App, kein Link zwischen App und Trainer-Ansicht

import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { stylesheetMitSchrift } from "./artefakt-css.mjs";

const hier = path.dirname(fileURLToPath(import.meta.url));
const wurzel = path.join(hier, "..");
const quelle = path.join(wurzel, "out");
const ziel = path.join(wurzel, "artefakt-demo");

const gemeinsam = {
  bundle: true,
  write: false,
  absWorkingDir: wurzel,
  tsconfig: path.join(wurzel, "tsconfig.json"),
  jsx: "automatic",
  target: "es2020",
  define: { "process.env.NODE_ENV": '"production"' },
  // "use client" gilt nur für Next.js und ist hier ohne Bedeutung.
  logOverride: { "module-level-directive": "silent" },
};

// Die Partner-Liste aus src/config/partner.ts lesen.
const gebuendelt = await build({
  ...gemeinsam,
  entryPoints: ["src/config/partner.ts"],
  format: "esm",
});
const { partner, standardPartner } = await import(
  `data:text/javascript;base64,${Buffer.from(gebuendelt.outputFiles[0].contents).toString("base64")}`
);

const partnerId = process.argv[2] ?? standardPartner;
const schule = partner[partnerId];
if (!schule) {
  throw new Error(
    `Den Partner „${partnerId}“ gibt es nicht. Vorhanden: ${Object.keys(partner).join(", ")}`,
  );
}

const seite = await readFile(path.join(quelle, "app", "index.html"), "utf8");
const htmlKlasse = seite.match(/<html[^>]*class="([^"]*)"/)?.[1] ?? "";
const bodyKlasse = seite.match(/<body[^>]*class="([^"]*)"/)?.[1] ?? "";
const css = await stylesheetMitSchrift(quelle, seite);

const ansichten = [
  {
    ordner: "app",
    komponente: "@/demo/DemoApp",
    titel: `App-Demo – ${schule.name}`,
    suche: [
      `Klickbarer Prototyp einer Trainings-App für Hundebesitzer, gezeigt am erfundenen Beispiel „${schule.name}“.`,
      "Man legt in fünf Schritten ein Hundeprofil an, hakt Übungen im Tagesplan ab, fragt einen Coach mit fest hinterlegten Antworten und sieht Fortschritt, Shop, Abo-Stufen und Erinnerungen.",
      "Handy-Ansicht mit unterer Navigationsleiste, ruhig, mit großen Knöpfen in der Farbe der Hundeschule. App-Demo, Mockup, alle Angaben sind Beispieldaten.",
    ].join(" "),
  },
  {
    ordner: "trainer",
    komponente: "@/demo/TrainerAnsicht",
    titel: `Trainer-Ansicht – ${schule.name} (Demo)`,
    suche: [
      `Übersicht für eine Hundeschule, gezeigt am erfundenen Beispiel „${schule.name}“ und nur mit Beispieldaten.`,
      "Man liest Kennzahlen und Listen: aktive Kunden, wer diese Woche geübt hat, wer abzuspringen droht, häufigste Fragen an den KI-Coach und Einnahmen des Monats. Der Knopf zum Hochladen eines Videos ist ohne Funktion.",
      "Ruhige Seite in Sand und Weiß mit der Farbe der Hundeschule. Dashboard, Trainer-Ansicht, Demo.",
    ].join(" "),
  },
];

const fuerHtml = (text) =>
  text.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

await rm(ziel, { recursive: true, force: true });

for (const ansicht of ansichten) {
  if (ansicht.suche.length >= 600) {
    throw new Error(`Suchtext für ${ansicht.ordner} ist zu lang (${ansicht.suche.length} Zeichen).`);
  }

  // Start der Seite. `claude.hot` gibt es nur im Artefakt: Es rettet den Stand
  // der Demo, wenn eine neue Fassung die Seite bei offenen Betrachtern neu lädt.
  const einstieg = `
    import { createElement } from "react";
    import { createRoot } from "react-dom/client";
    import Ansicht from "${ansicht.komponente}";

    const hot = window.claude?.hot;
    function start(gemerkt) {
      globalThis.__DEMO__ = {
        basis: "",
        partner: ${JSON.stringify(partnerId)},
        ohneQuerlinks: true,
        gemerkt,
        merke: (zustand) => hot?.snapshot?.(zustand),
      };
      createRoot(document.getElementById("app")).render(createElement(Ansicht));
    }
    hot?.ready ? hot.ready(start) : start(hot?.data ?? {});
  `;

  const ergebnis = await build({
    ...gemeinsam,
    stdin: { contents: einstieg, resolveDir: wurzel, loader: "tsx", sourcefile: "einstieg.tsx" },
    format: "iife",
    minify: true,
    legalComments: "none",
  });
  const js = ergebnis.outputFiles[0].text;

  const html = `<!DOCTYPE html>
<html lang="de" class="${htmlKlasse}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${fuerHtml(ansicht.titel)}</title>
<meta name="claude:search" content="${fuerHtml(ansicht.suche)}">
<meta name="theme-color" content="#fbf9f5">
<style>${css}</style>
</head>
<body class="${bodyKlasse}">
<div id="app" class="flex min-h-dvh flex-1 flex-col bg-sand-200"></div>
<script src="app.js"></script>
</body>
</html>
`;

  const ordner = path.join(ziel, ansicht.ordner);
  await mkdir(ordner, { recursive: true });
  await writeFile(path.join(ordner, "index.html"), html);
  await writeFile(path.join(ordner, "app.js"), js);

  // Nur die Fotos und das Logo mitgeben, die diese Ansicht wirklich zeigt.
  const dateien = new Set(js.match(/bilder\/[\w-]+\.webp/g) ?? []);
  if (schule.logo) dateien.add(schule.logo);
  for (const datei of dateien) {
    await mkdir(path.dirname(path.join(ordner, datei)), { recursive: true });
    await cp(path.join(wurzel, "public", datei), path.join(ordner, datei));
  }

  console.log(
    `✓ artefakt-demo/${ansicht.ordner}/  index.html ${Math.round(html.length / 1024)} KB, app.js ${Math.round(js.length / 1024)} KB, ${dateien.size} Bilddateien  ·  Titel: ${ansicht.titel}`,
  );
}
