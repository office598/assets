// Baut das Dashboard als eine einzige HTML-Seite: zum Anschauen und Durchklicken
// ohne Server, z. B. am Handy.
//
//   cd rudelwerk-hq/vorschau && npm install && npm run bauen
//   Ergebnis: vorschau/fertig/index.html
//
// Es ist kein Nachbau: In der Seite laufen dieselbe Oberfläche, derselbe Server-Code und derselbe
// Kern wie sonst auch. Nur die Teile, die ein Browser nicht hat (Dateien, SQLite, Web-Server),
// kommen aus dem Ordner ersatz/. Die Daten sind erfunden und leben nur, solange die Seite offen ist.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { zeichneIcon } from "../dashboard/icon.ts";

const hier = path.dirname(fileURLToPath(import.meta.url));
const hq = path.join(hier, "..");
const ziel = path.join(hier, "fertig");
const ersatz = (name) => path.join(hier, "ersatz", name);

const lies = (...teile) => fs.readFile(path.join(hq, ...teile), "utf8");

// Dateien, die der Kern zur Laufzeit liest. Das Vertriebs-Paket ist vertraulich und kommt nie mit.
const dateien = {
  "/hq/branchen/hunde/branche.json": await lies("branchen", "hunde", "branche.json"),
};
for (const name of await fs.readdir(path.join(hq, "agents"))) {
  dateien[`/hq/agents/${name}/AUFTRAG.md`] = await lies("agents", name, "AUFTRAG.md");
}

// Beim Umschalten des Pakets lädt das Dashboard sonst neu; das würde hier alle Daten zurücksetzen.
const ohneNeuladen = {
  name: "ohne-neuladen",
  setup(bau) {
    bau.onLoad({ filter: /app[\\/]ansichten\.ts$/ }, async ({ path: datei }) => {
      const code = await fs.readFile(datei, "utf8");
      const neu = code.replace("window.location.reload();", 'window.dispatchEvent(new Event("paket-gewechselt"));');
      if (neu === code) throw new Error("Die Stelle zum Neuladen in ansichten.ts wurde nicht gefunden.");
      return { contents: neu, loader: "ts" };
    });
  },
};

const gebuendelt = await build({
  entryPoints: [path.join(hier, "start.ts")],
  bundle: true,
  write: false,
  format: "esm",
  target: "es2022",
  charset: "utf8",
  legalComments: "none",
  plugins: [ohneNeuladen],
  // Nur Leerraum entfernen: Der Code bleibt lesbar benannt.
  minifyWhitespace: true,
  alias: {
    "node:fs": ersatz("fs.mjs"),
    "node:path": ersatz("path.mjs"),
    "node:sqlite": ersatz("sqlite.mjs"),
    "node:http": ersatz("http.mjs"),
    "node:url": ersatz("rest.mjs"),
    "node:crypto": ersatz("rest.mjs"),
    "node:module": ersatz("rest.mjs"),
    "node:zlib": ersatz("rest.mjs"),
    "node:os": ersatz("rest.mjs"),
  },
  // sql.js fragt nur unter Node danach; im Browser wird es nie gebraucht.
  external: ["fs", "path", "crypto"],
  define: { "import.meta.url": '"file:///hq/kern/datei.ts"', __DATEIEN__: JSON.stringify(dateien) },
  logOverride: { "empty-import-meta": "silent" },
});

const paket = JSON.parse(dateien["/hq/branchen/hunde/branche.json"]);
const icon = `data:image/png;base64,${zeichneIcon(192, paket.farben, "rund").toString("base64")}`;
const stil = (await lies("dashboard", "oeffentlich", "stil.css")).replace('url("/icon-192.png")', `url("${icon}")`);
const eigenerStil = await fs.readFile(path.join(hier, "vorschau.css"), "utf8");
// Ein „</script>“ im Code würde das Element zu früh beenden.
const skript = gebuendelt.outputFiles[0].text.replaceAll("</script", "<\\/script");

const titel = `${paket.markenname} HQ Vorschau`;
const seite = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<title>${titel}</title>
<meta name="claude:search" content="Vorschau eines Vertriebs-Dashboards auf Deutsch mit erfundenen Beispieldaten: Leads als verschiebbare Karten nach Status (Kanban, CRM), Freigabe-Warteschlange für Nachrichtenentwürfe, Verkäufe mit Kennzahlen und Verlauf pro Monat, Protokoll. Ruhiges Design in Waldgrün und Sand, fürs Handy gemacht. Änderungen gelten nur bis zum Neuladen.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>${stil}</style>
<style id="paketfarben"></style>
<style>${eigenerStil}</style>
</head>
<body>
<a class="sprunglink" href="#inhalt">Zum Inhalt springen</a>
<p class="vorschau-leiste" role="note"><strong>Vorschau</strong> · erfundene Daten · nichts wird gespeichert</p>
<div id="app"><p class="laden">Lädt …</p></div>
<noscript><p class="laden">Das Dashboard braucht JavaScript.</p></noscript>
<script type="module">${skript}</script>
</body>
</html>
`;

await fs.mkdir(ziel, { recursive: true });
await fs.writeFile(path.join(ziel, "index.html"), seite);
console.log(`Fertig: ${path.relative(process.cwd(), path.join(ziel, "index.html"))} (${(Buffer.byteLength(seite) / 1e6).toFixed(1)} MB)`);
