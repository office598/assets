import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { wurzel } from "../kern/pfade.ts";
import { testUmgebung } from "./hilfe.ts";

const { ordner } = testUmgebung(["beispiel", "zweite"]);

/** Ruft ein Werkzeug so auf, wie es ein Agent tun würde. */
function hq(argumente: string[], eingabe?: string): { code: number; json: any; roh: string } {
  const lauf = spawnSync(process.execPath, ["--disable-warning=ExperimentalWarning", path.join(wurzel, "werkzeuge", "hq.ts"), ...argumente], {
    encoding: "utf8",
    env: process.env,
    input: eingabe ?? "",
  });
  let json: any = null;
  try {
    json = JSON.parse(lauf.stdout);
  } catch {
    json = null;
  }
  return { code: lauf.status ?? -1, json, roh: lauf.stdout + lauf.stderr };
}

const QUELLE = "https://firma.example/impressum";

test("Hilfe nennt alle Befehle; einen Befehl zum Senden gibt es nicht", () => {
  const hilfe = hq(["hilfe"]);
  assert.equal(hilfe.code, 0);
  for (const befehl of ["lead-anlegen", "status-setzen", "entwurf-speichern", "freigabe-anfordern", "protokoll-schreiben", "sperrliste-pruefen"]) {
    assert.ok(hilfe.roh.includes(befehl), `${befehl} fehlt in der Hilfe`);
  }
  for (const befehl of ["senden", "send", "mail-senden", "freigeben"]) {
    const versuch = hq([befehl, "--agent", "vertrieb"]);
    assert.equal(versuch.code, 1);
    assert.equal(versuch.json.ok, false);
  }
});

test("Ein Lead von der Recherche bis zur Freigabe-Warteschlange", () => {
  const ohneAgent = hq(["lead-anlegen", "--name", "Firma Eins", "--quelle", QUELLE]);
  assert.equal(ohneAgent.code, 1);
  assert.match(ohneAgent.json.meldung, /--agent/);

  const fremderAgent = hq(["lead-anlegen", "--name", "Firma Eins", "--quelle", QUELLE, "--agent", "dashboard"]);
  assert.equal(fremderAgent.code, 1, "über die Werkzeuge kann sich niemand als Mensch ausgeben");

  const ohneQuelle = hq(["lead-anlegen", "--name", "Firma Eins", "--email", "info@eins.example", "--agent", "recherche"]);
  assert.equal(ohneQuelle.json.code, "quelle_fehlt");

  const angelegt = hq([
    "lead-anlegen", "--agent", "recherche", "--name", "Firma Eins", "--marke", "Eins Akademie", "--land", "AT",
    "--kanal", "Podcast", "--angebot", "Online-Kurse", "--website", "eins.example", "--email", "Info@Eins.example",
    "--kontakt-hinweis", "laut Impressum", "--quelle", QUELLE, "--prioritaet", "A", "--notiz", "passt gut",
  ]);
  assert.equal(angelegt.code, 0, angelegt.roh);
  const id = String(angelegt.json.lead.id);
  assert.equal(angelegt.json.lead.email, "info@eins.example");
  assert.equal(angelegt.json.lead.status, "Neu");
  assert.equal(angelegt.json.lead.herkunft, "recherche");

  assert.equal(hq(["lead-anlegen", "--agent", "recherche", "--name", "Nochmal", "--email", "info@eins.example", "--quelle", QUELLE]).json.code, "doppelt");

  // Der Agent darf nicht selbst freigeben; ohne Freigabe gibt es keine Erstnachricht.
  assert.equal(hq(["status-setzen", "--agent", "vertrieb", "--id", id, "--status", "Freigegeben"]).json.code, "nur_mensch");
  const zuFrueh = hq(["entwurf-speichern", "--agent", "vertrieb", "--lead", id, "--art", "Erstnachricht", "--text", "Hallo"]);
  assert.equal(zuFrueh.json.code, "nicht_freigegeben");

  // Die Freigabe des Leads kommt vom Menschen im Dashboard – hier direkt über den Kern nachgestellt.
  const freigabeDurchMensch = spawnSync(
    process.execPath,
    [
      "--disable-warning=ExperimentalWarning",
      "--input-type=module",
      "-e",
      `import { datenbank } from ${JSON.stringify(path.join(wurzel, "kern", "datenbank.ts"))};
       import { setzeStatus } from ${JSON.stringify(path.join(wurzel, "kern", "leads.ts"))};
       setzeStatus(datenbank(), ${id}, "Freigegeben", { agent: "dashboard" });`,
    ],
    { encoding: "utf8", env: process.env },
  );
  assert.equal(freigabeDurchMensch.status, 0, freigabeDurchMensch.stderr);

  // Text über die Standardeingabe, wie ihn ein Agent mit mehreren Zeilen übergibt.
  const entwurf = hq(["entwurf-speichern", "--agent", "vertrieb", "--lead", id, "--art", "Erstnachricht", "--betreff", "Kurze Frage", "--text", "-"], "Hallo,\n\nzweite Zeile.\n");
  assert.equal(entwurf.code, 0, entwurf.roh);
  assert.equal(entwurf.json.nachricht.entwurfstext, "Hallo,\n\nzweite Zeile.");
  const nachrichtId = String(entwurf.json.nachricht.id);

  const mitDraft = hq(["entwurf-speichern", "--agent", "vertrieb", "--nachricht", nachrichtId, "--gmail-draft-id", "r-42"]);
  assert.equal(mitDraft.json.nachricht.gmail_draft_id, "r-42");
  assert.equal(mitDraft.json.nachricht.entwurfstext, "Hallo,\n\nzweite Zeile.");

  assert.equal(hq(["status-setzen", "--agent", "vertrieb", "--id", id, "--status", "Entwurf bereit"]).json.lead.status, "Entwurf bereit");
  const freigabe = hq(["freigabe-anfordern", "--agent", "vertrieb", "--was", "Erstnachricht an Firma Eins", "--nachricht", nachrichtId]);
  assert.equal(freigabe.json.freigabe.status, "offen");
  assert.equal(hq(["protokoll-schreiben", "--agent", "vertrieb", "--aktion", "Website gelesen", "--details", "Kurs gefunden", "--lead", id]).code, 0);

  const zeigen = hq(["lead", "--id", id]);
  assert.equal(zeigen.json.nachrichten.length, 1);
  assert.equal(zeigen.json.freigaben.length, 1);
  assert.ok(zeigen.json.protokoll.some((zeile: any) => zeile.aktion === "Website gelesen"));

  const liste = hq(["leads", "--status", "Entwurf bereit"]);
  assert.equal(liste.json.anzahl, 1);
  assert.equal(hq(["leads", "--status", "Unsinn"]).json.code, "eingabe");
  assert.equal(hq(["kennzahlen"]).json.kennzahlen.offene_freigaben, 1);
});

test("Sperrliste prüfen und ergänzen", () => {
  assert.deepEqual(hq(["sperrliste-pruefen", "--email", "frei@frei.example"]).json, { ok: true, gesperrt: false });
  assert.equal(hq(["sperrliste-hinzufuegen", "--agent", "posteingang", "--eintrag", "nein@stopp.example", "--grund", "bitte nicht mehr"]).code, 0);
  const treffer = hq(["sperrliste-pruefen", "--email", "NEIN@stopp.example"]);
  assert.equal(treffer.json.gesperrt, true);
  assert.equal(treffer.json.grund, "bitte nicht mehr");
  assert.equal(hq(["sperrliste-pruefen"]).json.code, "eingabe");
  assert.equal(hq(["sperrliste-pruefen", "--unbekannt", "x"]).json.code, "eingabe");
});

test("Import, Pakete und Paketwechsel", () => {
  const datei = path.join(ordner, "liste.csv");
  fs.writeFileSync(datei, "Name,Kontaktweg\nImport Eins,eins@import.example (laut Impressum)\nImport Zwei,nicht gefunden\n");
  const ergebnis = hq(["import", datei, "--paket", "zweite"]);
  assert.equal(ergebnis.code, 0, ergebnis.roh);
  assert.equal(ergebnis.json.paket, "zweite");
  assert.equal(ergebnis.json.angelegt, 2);
  assert.equal(ergebnis.json.mit_email, 1);
  assert.equal(hq(["import", path.join(ordner, "fehlt.csv")]).json.code, "eingabe");

  // Die importierten Leads liegen nur im Paket „zweite“.
  assert.equal(hq(["leads", "--suche", "Import"]).json.anzahl, 0);
  assert.equal(hq(["leads", "--suche", "Import", "--paket", "zweite"]).json.anzahl, 2);

  const pakete = hq(["pakete"]);
  assert.equal(pakete.json.aktiv, "beispiel");
  assert.deepEqual(pakete.json.pakete.map((paket: any) => paket.id), ["beispiel", "zweite"]);
  assert.equal(hq(["paket-waehlen", "zweite"]).json.aktiv, "zweite");
  assert.equal(hq(["paket"]).json.paket.id, "zweite");
  assert.equal(hq(["paket-waehlen", "gibtsnicht"]).json.code, "paket_unbekannt");
  assert.equal(hq(["leads", "--paket", "gibtsnicht"]).json.code, "paket_unbekannt");
});

test("Partner und Verkäufe: Agenten lesen die Zahlen, schreiben können sie nicht", () => {
  const partnerDatei = path.join(ordner, "partner.csv");
  fs.writeFileSync(partnerDatei, "Name;Branche;Variante;Umsatzanteil Partner in Prozent\nWerkzeug Partner;beispiel;A;50\nFerner Partner;zweite;B;30\n");
  const partner = hq(["verkauf-import", partnerDatei]);
  assert.equal(partner.code, 0, partner.roh);
  assert.deepEqual([partner.json.art, partner.json.angelegt], ["partner", 2]);

  const verkaufDatei = path.join(ordner, "verkaeufe.csv");
  fs.writeFileSync(
    verkaufDatei,
    "Partner;Branche;Stufe;Ereignis;Anzahl;Betrag brutto;Zahlungsgebühr;Datum;Externe ID\n" +
      "Werkzeug Partner;beispiel;Basis;Kauf;5;35,00;2,00;10.12.2026;w_1\n" +
      "Ferner Partner;zweite;Gold;Kauf;1;100,00;4,00;11.12.2026;w_2\n" +
      "Werkzeug Partner;beispiel;Basis;Kündigung;1;;;20.12.2026;w_3\n",
  );
  const verkaeufe = hq(["verkauf-import", verkaufDatei]);
  assert.deepEqual([verkaeufe.json.art, verkaeufe.json.angelegt, verkaeufe.json.fehler.length], ["verkaeufe", 3, 0], verkaeufe.roh);
  assert.equal(hq(["verkauf-import", verkaufDatei]).json.doppelt.length, 3, "dieselbe Datei noch einmal trägt nichts doppelt ein");

  const zahlen = hq(["verkaeufe", "--von", "2026-12-01", "--bis", "2026-12-31"]);
  assert.equal(zahlen.code, 0, zahlen.roh);
  assert.equal(zahlen.json.gesamt.umsatz_cent, 13500);
  assert.equal(zahlen.json.gesamt.aktive_abos, 5);
  assert.equal(zahlen.json.gesamt.kuendigungen, 1);
  assert.equal(zahlen.json.gesamt.unser_anteil_cent, 1650 + 6720);
  assert.equal(zahlen.json.nach_branche.length, 2);
  assert.equal(hq(["verkaeufe", "--branche", "zweite"]).json.gesamt.umsatz_cent, 10000);
  assert.equal(hq(["verkaeufe", "--stufe", "Basis"]).json.gesamt.umsatz_cent, 3500);
  assert.equal(hq(["verkaeufe", "--partner", "1"]).json.code, "eingabe");
  assert.equal(hq(["verkaeufe", "--branche", "gibtsnicht"]).json.code, "paket_unbekannt");

  assert.equal(hq(["partner"]).json.anzahl, 2);
  assert.deepEqual(hq(["partner", "--branche", "zweite"]).json.partner.map((eintrag: any) => eintrag.name), ["Ferner Partner"]);

  // Eintragen ist Sache des Menschen: Für Agenten gibt es dafür keinen Befehl.
  for (const befehl of ["partner-anlegen", "verkauf-eintragen", "verkauf-loeschen", "partner-aendern"]) {
    assert.equal(hq([befehl, "--agent", "geschaeftsfuehrung"]).json.ok, false, befehl);
  }
  assert.equal(hq(["verkauf-import", path.join(ordner, "fehlt.csv")]).json.code, "eingabe");
});
