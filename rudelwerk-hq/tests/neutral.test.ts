import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { wurzel } from "../kern/pfade.ts";
import { listePakete, pruefeBranche } from "../kern/pakete.ts";

function dateien(ordner: string): string[] {
  return fs.readdirSync(ordner, { withFileTypes: true }).flatMap((eintrag) => {
    const pfad = path.join(ordner, eintrag.name);
    return eintrag.isDirectory() ? dateien(pfad) : [pfad];
  });
}

test("Der Kern weiß nichts von einer bestimmten Branche", () => {
  // Wörter aus allen Branchenpaketen dürfen im Code nicht vorkommen.
  const verboten = /hund|rudel|welpe|trainer/i;
  const treffer: string[] = [];
  for (const ordner of ["kern", "werkzeuge", "dashboard", "agents"]) {
    for (const datei of dateien(path.join(wurzel, ordner))) {
      const text = fs.readFileSync(datei, "utf8");
      const zeilen = text.split("\n");
      zeilen.forEach((zeile, i) => {
        if (verboten.test(zeile)) treffer.push(`${path.relative(wurzel, datei)}:${i + 1}: ${zeile.trim()}`);
      });
    }
  }
  assert.deepEqual(treffer, []);
});

test("Die mitgelieferten Pakete und die Schablone sind in Ordnung", () => {
  const pakete = listePakete();
  assert.ok(pakete.length >= 1);
  for (const paket of pakete) assert.equal(paket.fehler, null, `${paket.id}: ${paket.fehler}`);

  const schablone = JSON.parse(fs.readFileSync(path.join(wurzel, "branchen", "vorlage", "branche.json"), "utf8"));
  // Die Schablone hat alle Felder, aber noch keinen Namen.
  assert.throws(() => pruefeBranche("vorlage", schablone), /markenname/);
  assert.equal(pruefeBranche("vorlage", { ...schablone, markenname: "Neu" }).markenname, "Neu");
  for (const feld of ["farben", "zielgruppe", "laender", "suchbegriffe", "prioritaet_regeln", "absender_adresse", "termin_link"]) {
    assert.ok(feld in schablone, `Feld ${feld} fehlt in der Schablone`);
  }
  assert.ok(fs.existsSync(path.join(wurzel, "branchen", "vorlage", "vertriebs-paket.md")));
});

test("Sechs Agenten mit je einer Auftragsdatei", () => {
  const erwartet = ["geschaeftsfuehrung", "marketing", "nachfassen", "posteingang", "recherche", "vertrieb"];
  const vorhanden = fs.readdirSync(path.join(wurzel, "agents")).sort();
  assert.deepEqual(vorhanden, erwartet);
  for (const name of erwartet) {
    assert.ok(fs.existsSync(path.join(wurzel, "agents", name, "AUFTRAG.md")));
  }
});
