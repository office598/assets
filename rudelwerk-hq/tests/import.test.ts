import assert from "node:assert/strict";
import { after, test } from "node:test";
import { datenbank, schliesseAlle } from "../kern/datenbank.ts";
import { importiereCsv, teileKontaktweg } from "../kern/import.ts";
import { leseLeads } from "../kern/leads.ts";
import { leseProtokoll } from "../kern/protokoll.ts";
import { sperre } from "../kern/sperrliste.ts";
import { fehlerCode, testUmgebung } from "./hilfe.ts";

testUmgebung();
after(schliesseAlle);

// Gleicher Aufbau wie die bestehende Kontaktliste, mit erfundenen Einträgen.
const LISTE = `Name,Marke / Angebot,Priorität,Status,Land,Kanal & Reichweite,Online-Angebot,Website,Kontaktweg,Notiz
Anna Beispiel,Beispiel Akademie,A,Offen,AT (Wien),"YouTube, Podcast","Online-Kurse, 3 Stufen",beispiel-akademie.example,info@beispiel-akademie.example (laut Impressum; Kontaktformular),"Hat schon ein Abo, wäre ein Upgrade"
Ben Muster,Muster Kanal,B,Offen,DE,YouTube ca. 9.000 Abos,Mitgliederbereich,videos.example/@muster,"nicht gefunden: Website nicht abrufbar, über Kanal",
Firma Gross,Gross GmbH,C,Offen,DE,TV,Online-Kurs,gross.example,INFO@Gross.example (Gross GmbH),Zu groß für den Start
Firma Gross Filiale,Franchise,C,Offen,CH,Filiale,Theoriekurs,gross.example/filiale,über die Seite der Filiale prüfen,
Cara Gesperrt,Gesperrt KG,B,Offen,AT,Podcast,Kurse,gesperrt.example,kontakt@gesperrt.example,
`;

test("Kontaktweg wird in E-Mail-Adresse und Hinweis getrennt", () => {
  assert.deepEqual(teileKontaktweg("info@beispiel.example (laut Impressum)"), {
    email: "info@beispiel.example",
    hinweis: "laut Impressum",
  });
  assert.deepEqual(teileKontaktweg("nicht gefunden: nur über Kanal"), { email: "", hinweis: "nicht gefunden: nur über Kanal" });
  assert.deepEqual(teileKontaktweg("Hallo@Beispiel.Example"), { email: "hallo@beispiel.example", hinweis: "" });
});

test("Import übernimmt die Liste, beachtet die Sperrliste und ist wiederholbar", () => {
  const db = datenbank();
  sperre(db, { eintrag: "gesperrt.example", grund: "will keinen Kontakt", agent: "dashboard" });

  const erster = importiereCsv(db, LISTE);
  assert.equal(erster.gelesen, 5);
  assert.equal(erster.angelegt, 4);
  assert.equal(erster.mit_email, 2);
  assert.deepEqual(erster.gesperrt.map((eintrag) => eintrag.name), ["Cara Gesperrt"]);
  assert.equal(erster.fehler.length, 0);
  assert.equal(erster.warnungen.length, 0);

  const leads = leseLeads(db);
  assert.equal(leads.length, 4);
  const anna = leads.find((lead) => lead.name === "Anna Beispiel")!;
  assert.equal(anna.email, "info@beispiel-akademie.example");
  assert.equal(anna.kontakt_hinweis, "laut Impressum; Kontaktformular");
  assert.equal(anna.marke, "Beispiel Akademie");
  assert.equal(anna.prioritaet, "A");
  assert.equal(anna.status, "Neu", "„Offen“ aus der Liste wird zur Spalte „Neu“");
  assert.equal(anna.kanal_reichweite, "YouTube, Podcast");
  assert.equal(anna.online_angebot, "Online-Kurse, 3 Stufen");
  assert.equal(anna.notiz, "Hat schon ein Abo, wäre ein Upgrade");
  assert.equal(anna.quelle_url, "");

  const ben = leads.find((lead) => lead.name === "Ben Muster")!;
  assert.equal(ben.email, "");
  assert.equal(ben.kontakt_hinweis, "nicht gefunden: Website nicht abrufbar, über Kanal");

  const gross = leads.find((lead) => lead.name === "Firma Gross")!;
  assert.equal(gross.email, "info@gross.example", "E-Mail-Adressen werden klein geschrieben");

  // Gleiche Domain, andere Unterseite: zwei verschiedene Leads.
  assert.ok(leads.some((lead) => lead.name === "Firma Gross Filiale"));

  const zweiter = importiereCsv(db, LISTE);
  assert.equal(zweiter.angelegt, 0);
  assert.equal(zweiter.doppelt.length, 4);
  assert.equal(leseLeads(db).length, 4);

  const protokoll = leseProtokoll(db, { agent: "import" });
  assert.equal(protokoll.length, 2);
  assert.match(protokoll[1].details, /5 gelesen, 4 angelegt, 1 auf der Sperrliste/);
});

test("Strichpunkt-Datei aus Excel und unbekannte Angaben", () => {
  const db = datenbank();
  const ergebnis = importiereCsv(
    db,
    "Name;Priorität;Status;Farbe\r\nDora Neu;X;Interessiert;blau\r\nEmil Neu;A;Irgendwas;rot\r\n;A;Offen;grün\r\n",
  );
  assert.equal(ergebnis.angelegt, 2);
  assert.equal(ergebnis.fehler.length, 1);
  assert.ok(ergebnis.warnungen.some((warnung) => warnung.includes("Farbe")));
  assert.ok(ergebnis.warnungen.some((warnung) => warnung.includes("Priorität „X“")));
  assert.ok(ergebnis.warnungen.some((warnung) => warnung.includes("Status „Irgendwas“")));
  const dora = leseLeads(db).find((lead) => lead.name === "Dora Neu")!;
  assert.equal(dora.prioritaet, "B");
  assert.equal(dora.status, "Interessiert");
});

test("Datei ohne Spalte Name wird abgelehnt", () => {
  assert.throws(() => importiereCsv(datenbank(), "Vorname,Land\nAnna,AT\n"), fehlerCode("eingabe"));
  assert.throws(() => importiereCsv(datenbank(), "\n\n"), fehlerCode("eingabe"));
});
