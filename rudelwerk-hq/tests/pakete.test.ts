import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, test } from "node:test";
import { datenbank, datenbankDatei, schliesseAlle } from "../kern/datenbank.ts";
import { legeLeadAn, leseLeads } from "../kern/leads.ts";
import { aktivesPaket, ladePaket, listePakete, paketHinweise, waehlePaket } from "../kern/pakete.ts";
import { beispielBranche, fehlerCode, testUmgebung } from "./hilfe.ts";

const { branchen, daten } = testUmgebung(["alpha", "beta"]);
after(schliesseAlle);

test("Die Schablone ist kein Paket; ohne Einstellung gilt das erste gültige", () => {
  assert.deepEqual(listePakete().map((paket) => paket.id), ["alpha", "beta"]);
  assert.equal(aktivesPaket(), "alpha");
  assert.throws(() => ladePaket("vorlage"), fehlerCode("paket_unbekannt"));
  assert.throws(() => ladePaket("../geheim"), fehlerCode("paket_unbekannt"));
});

test("Umschalten wird gespeichert; HQ_PAKET gilt für einzelne Aufrufe", () => {
  waehlePaket("beta");
  assert.equal(aktivesPaket(), "beta");
  assert.equal(JSON.parse(fs.readFileSync(path.join(daten, "einstellungen.json"), "utf8")).aktives_paket, "beta");
  process.env.HQ_PAKET = "alpha";
  assert.equal(aktivesPaket(), "alpha");
  process.env.HQ_PAKET = "gibtsnicht";
  assert.throws(() => aktivesPaket(), fehlerCode("paket_unbekannt"));
  delete process.env.HQ_PAKET;
  assert.throws(() => waehlePaket("gibtsnicht"), fehlerCode("paket_unbekannt"));
  assert.equal(aktivesPaket(), "beta");
});

test("Die Daten jedes Pakets bleiben getrennt", () => {
  const quelle = "https://firma.example/impressum";
  legeLeadAn(datenbank("alpha"), { name: "Nur in Alpha", quelle_url: quelle }, { agent: "dashboard" });
  legeLeadAn(datenbank("beta"), { name: "Nur in Beta", quelle_url: quelle }, { agent: "dashboard" });
  assert.deepEqual(leseLeads(datenbank("alpha")).map((lead) => lead.name), ["Nur in Alpha"]);
  assert.deepEqual(leseLeads(datenbank("beta")).map((lead) => lead.name), ["Nur in Beta"]);
  assert.notEqual(datenbankDatei("alpha"), datenbankDatei("beta"));
  assert.ok(fs.existsSync(datenbankDatei("alpha")) && fs.existsSync(datenbankDatei("beta")));
});

test("Ein neues Paket ist nur ein neuer Ordner", () => {
  fs.cpSync(path.join(branchen, "vorlage"), path.join(branchen, "gamma"), { recursive: true });
  // Die kopierte Schablone ist noch leer: Das Paket erscheint, ist aber nicht wählbar.
  const leer = listePakete().find((paket) => paket.id === "gamma")!;
  assert.equal(leer.gueltig, false);
  assert.match(leer.fehler ?? "", /markenname/);

  fs.writeFileSync(path.join(branchen, "gamma", "branche.json"), beispielBranche("Marke Gamma"));
  const gamma = listePakete().find((paket) => paket.id === "gamma")!;
  assert.equal(gamma.gueltig, true);
  assert.equal(waehlePaket("gamma").markenname, "Marke Gamma");
  assert.equal(leseLeads(datenbank()).length, 0);
});

test("Fehlerhafte Pakete werden gemeldet, nicht still übergangen", () => {
  fs.mkdirSync(path.join(branchen, "kaputt"));
  fs.writeFileSync(path.join(branchen, "kaputt", "branche.json"), "{ kein json");
  fs.mkdirSync(path.join(branchen, "farbe"));
  fs.writeFileSync(
    path.join(branchen, "farbe", "branche.json"),
    JSON.stringify({ markenname: "Farbe", farben: { primaer: "rot; } body { display:none" } }),
  );
  const pakete = listePakete();
  assert.match(pakete.find((paket) => paket.id === "kaputt")!.fehler ?? "", /kein gültiges JSON/);
  assert.match(pakete.find((paket) => paket.id === "farbe")!.fehler ?? "", /#rrggbb/);
  assert.throws(() => waehlePaket("kaputt"), fehlerCode("paket_fehlerhaft"));
});

test("Hinweise nennen, was im Paket noch fehlt", () => {
  const hinweise = paketHinweise(ladePaket("alpha"));
  assert.ok(hinweise.some((hinweis) => hinweis.includes("Vertriebs-Paket")));
  assert.ok(hinweise.some((hinweis) => hinweis.includes("Absender-Adresse")));
  assert.ok(hinweise.some((hinweis) => hinweis.includes("Termin-Link")));
  fs.writeFileSync(path.join(branchen, "alpha", "vertriebs-paket.md"), "# Leitfaden\n");
  assert.ok(!paketHinweise(ladePaket("alpha")).some((hinweis) => hinweis.includes("Vertriebs-Paket")));
});
