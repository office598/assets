import assert from "node:assert/strict";
import { after, test } from "node:test";
import { datenbank, schliesseAlle } from "../kern/datenbank.ts";
import { entscheideFreigabe, fordereFreigabeAn, leseFreigaben } from "../kern/freigaben.ts";
import { berechneKennzahlen } from "../kern/kennzahlen.ts";
import { aendereLead, legeLeadAn, leseLead, setzeStatus } from "../kern/leads.ts";
import { aendereEntwurf, leseNachricht, setzeNachrichtStatus, speichereEntwurf } from "../kern/nachrichten.ts";
import { leseProtokoll } from "../kern/protokoll.ts";
import { entsperre, findeSperre, leseSperrliste, sperre } from "../kern/sperrliste.ts";
import { fehlerCode, testUmgebung } from "./hilfe.ts";

testUmgebung();
after(schliesseAlle);

const QUELLE = "https://firma.example/impressum";
let zaehler = 0;
/** Legt einen Lead als Mensch an (zählt nicht gegen die Tagesgrenze der Agenten). */
function neuerLead(zusatz: Record<string, string> = {}) {
  zaehler++;
  return legeLeadAn(
    datenbank(),
    { name: `Lead ${zaehler}`, email: `kontakt${zaehler}@firma${zaehler}.example`, quelle_url: QUELLE, ...zusatz },
    { agent: "dashboard" },
  );
}

test("Kein Lead ohne Quelle, keine ungültigen Angaben", () => {
  const db = datenbank();
  assert.throws(() => legeLeadAn(db, { name: "Ohne Quelle", email: "a@b.example" }, { agent: "recherche" }), fehlerCode("quelle_fehlt"));
  assert.throws(() => legeLeadAn(db, { name: "Ohne Quelle" }, { agent: "recherche" }), fehlerCode("quelle_fehlt"));
  assert.throws(() => legeLeadAn(db, { name: "X", quelle_url: "impressum" }, { agent: "recherche" }), fehlerCode("eingabe"));
  assert.throws(() => legeLeadAn(db, { name: "X", email: "keine-adresse", quelle_url: QUELLE }, { agent: "recherche" }), fehlerCode("eingabe"));
  assert.throws(() => legeLeadAn(db, { name: " ", quelle_url: QUELLE }, { agent: "recherche" }), fehlerCode("eingabe"));
  assert.throws(() => legeLeadAn(db, { name: "X", prioritaet: "D", quelle_url: QUELLE }, { agent: "recherche" }), fehlerCode("eingabe"));
  assert.throws(
    () => legeLeadAn(db, { name: "X", status: "Partner", quelle_url: QUELLE }, { agent: "recherche" }),
    fehlerCode("nur_mensch"),
  );
});

test("Doppelte werden erkannt: E-Mail, Website, Name mit Marke", () => {
  const db = datenbank();
  legeLeadAn(db, { name: "Doppel Eins", marke: "Marke", email: "eins@doppel.example", website: "https://www.doppel.example/", quelle_url: QUELLE }, { agent: "dashboard" });
  assert.throws(() => legeLeadAn(db, { name: "Anders", email: "EINS@doppel.example", quelle_url: QUELLE }, { agent: "recherche" }), fehlerCode("doppelt"));
  assert.throws(() => legeLeadAn(db, { name: "Anders", website: "doppel.example", quelle_url: QUELLE }, { agent: "recherche" }), fehlerCode("doppelt"));
  assert.throws(() => legeLeadAn(db, { name: "doppel eins", marke: "MARKE", quelle_url: QUELLE }, { agent: "recherche" }), fehlerCode("doppelt"));
  // Gleiche Domain, andere Unterseite ist ein anderer Lead.
  const anderer = legeLeadAn(db, { name: "Doppel Zwei", website: "doppel.example/standort", quelle_url: QUELLE }, { agent: "dashboard" });
  assert.ok(anderer.id > 0);
});

test("Sperrliste: E-Mail, Domain und Unterdomain", () => {
  const db = datenbank();
  sperre(db, { eintrag: "Nein@Sperre.example", grund: "bitte nicht mehr", agent: "posteingang" });
  sperre(db, { eintrag: "https://www.gesperrt.example/kontakt", grund: "Absage", agent: "dashboard" });
  sperre(db, { eintrag: "gesperrt.example", agent: "dashboard" });
  assert.equal(leseSperrliste(db).length, 2, "derselbe Eintrag wird nicht doppelt gespeichert");

  assert.equal(findeSperre(db, { email: "nein@sperre.example" })?.eintrag, "nein@sperre.example");
  assert.equal(findeSperre(db, { email: "anders@sperre.example" }), null);
  assert.equal(findeSperre(db, { email: "info@gesperrt.example" })?.eintrag, "gesperrt.example");
  assert.equal(findeSperre(db, { email: "info@kurse.gesperrt.example" })?.eintrag, "gesperrt.example");
  assert.equal(findeSperre(db, { website: "www.gesperrt.example/ueber-uns" })?.eintrag, "gesperrt.example");
  assert.equal(findeSperre(db, { website: "nichtgesperrt.example" }), null);
  assert.throws(() => sperre(db, { eintrag: "kein eintrag", agent: "dashboard" }), fehlerCode("eingabe"));

  assert.throws(
    () => legeLeadAn(db, { name: "Gesperrt", email: "info@gesperrt.example", quelle_url: QUELLE }, { agent: "recherche" }),
    fehlerCode("gesperrt"),
  );
  assert.throws(
    () => legeLeadAn(db, { name: "Gesperrt", website: "gesperrt.example", quelle_url: QUELLE }, { agent: "recherche" }),
    fehlerCode("gesperrt"),
  );

  const eintrag = leseSperrliste(db).find((zeile) => zeile.eintrag === "nein@sperre.example")!;
  entsperre(db, eintrag.id, "dashboard");
  assert.equal(findeSperre(db, { email: "nein@sperre.example" }), null);
});

test("Nur ein Mensch gibt frei", () => {
  const db = datenbank();
  const lead = neuerLead();
  assert.throws(() => setzeStatus(db, lead.id, "Freigegeben", { agent: "vertrieb" }), fehlerCode("nur_mensch"));
  assert.throws(() => setzeStatus(db, lead.id, "Erledigt", { agent: "dashboard" }), fehlerCode("eingabe"));
  assert.throws(() => setzeStatus(db, 99999, "Neu", { agent: "dashboard" }), fehlerCode("nicht_gefunden"));
  assert.equal(setzeStatus(db, lead.id, "Freigegeben", { agent: "dashboard" }).status, "Freigegeben");
});

test("Erstnachricht nur für freigegebene Leads und nur eine", () => {
  const db = datenbank();
  const lead = neuerLead();
  const eingabe = { leadId: lead.id, art: "Erstnachricht", betreff: "Kurze Frage", text: "Hallo" };
  assert.throws(() => speichereEntwurf(db, eingabe, { agent: "vertrieb" }), fehlerCode("nicht_freigegeben"));

  setzeStatus(db, lead.id, "Freigegeben", { agent: "dashboard" });
  assert.throws(() => speichereEntwurf(db, { ...eingabe, text: "  " }, { agent: "vertrieb" }), fehlerCode("eingabe"));
  assert.throws(() => speichereEntwurf(db, { ...eingabe, art: "Rundmail" }, { agent: "vertrieb" }), fehlerCode("eingabe"));
  const entwurf = speichereEntwurf(db, eingabe, { agent: "vertrieb" });
  assert.equal(entwurf.status, "Entwurf");
  assert.throws(() => speichereEntwurf(db, eingabe, { agent: "vertrieb" }), fehlerCode("schon_vorhanden"));

  const geaendert = aendereEntwurf(db, entwurf.id, { gmailDraftId: "r-123" }, { agent: "vertrieb" });
  assert.equal(geaendert.gmail_draft_id, "r-123");
  assert.equal(geaendert.entwurfstext, "Hallo");

  // Agenten dürfen weder freigeben noch als gesendet markieren.
  assert.throws(() => setzeNachrichtStatus(db, entwurf.id, "freigegeben", { agent: "vertrieb" }), fehlerCode("nur_mensch"));
  assert.throws(() => setzeNachrichtStatus(db, entwurf.id, "gesendet", { agent: "dashboard" }), fehlerCode("nicht_freigegeben"));
});

test("Freigabe-Warteschlange: anfordern, entscheiden, als gesendet markieren", () => {
  const db = datenbank();
  const lead = neuerLead();
  setzeStatus(db, lead.id, "Freigegeben", { agent: "dashboard" });
  const entwurf = speichereEntwurf(db, { leadId: lead.id, art: "Erstnachricht", betreff: "Frage", text: "Hallo" }, { agent: "vertrieb" });
  setzeStatus(db, lead.id, "Entwurf bereit", { agent: "vertrieb" });

  const freigabe = fordereFreigabeAn(db, { was: "Erstnachricht prüfen", nachrichtId: entwurf.id }, { agent: "vertrieb" });
  assert.equal(freigabe.status, "offen");
  assert.equal(freigabe.lead_id, lead.id);
  const nochmal = fordereFreigabeAn(db, { was: "Erstnachricht prüfen", nachrichtId: entwurf.id }, { agent: "vertrieb" });
  assert.equal(nochmal.id, freigabe.id, "keine zweite offene Freigabe für dieselbe Nachricht");
  assert.throws(() => fordereFreigabeAn(db, { was: " " }, { agent: "vertrieb" }), fehlerCode("eingabe"));

  const offen = leseFreigaben(db, { status: "offen" });
  assert.equal(offen.length, 1);
  assert.equal(offen[0].lead_name, lead.name);
  assert.equal(offen[0].nachricht_text, "Hallo");

  assert.throws(() => entscheideFreigabe(db, freigabe.id, "freigegeben", { agent: "vertrieb" }), fehlerCode("nur_mensch"));
  entscheideFreigabe(db, freigabe.id, "freigegeben", { agent: "dashboard" });
  assert.equal(leseNachricht(db, entwurf.id).status, "freigegeben");
  assert.equal(leseLead(db, lead.id).status, "Entwurf bereit", "Freigeben verschickt nichts und ändert den Lead nicht");
  assert.throws(() => entscheideFreigabe(db, freigabe.id, "verworfen", { agent: "dashboard" }), fehlerCode("schon_entschieden"));
  assert.throws(() => aendereEntwurf(db, entwurf.id, { text: "anders" }, { agent: "vertrieb" }), fehlerCode("nicht_aenderbar"));

  setzeNachrichtStatus(db, entwurf.id, "gesendet", { agent: "dashboard" });
  const danach = leseLead(db, lead.id);
  assert.equal(danach.status, "Angeschrieben");
  assert.ok(danach.angeschrieben_am);

  // Verwerfen einer Freigabe verwirft auch den Entwurf; danach darf ein neuer kommen.
  const zweiter = neuerLead();
  setzeStatus(db, zweiter.id, "Freigegeben", { agent: "dashboard" });
  const schlecht = speichereEntwurf(db, { leadId: zweiter.id, art: "Erstnachricht", text: "Unpassend" }, { agent: "vertrieb" });
  const anfrage = fordereFreigabeAn(db, { was: "Erstnachricht prüfen", nachrichtId: schlecht.id }, { agent: "vertrieb" });
  entscheideFreigabe(db, anfrage.id, "verworfen", { agent: "dashboard" });
  assert.equal(leseNachricht(db, schlecht.id).status, "verworfen");
  assert.equal(speichereEntwurf(db, { leadId: zweiter.id, art: "Erstnachricht", text: "Besser" }, { agent: "vertrieb" }).status, "Entwurf");
});

test("Genau eine Erinnerung, nur nach dem Anschreiben und ohne Antwort", () => {
  const db = datenbank();
  const lead = neuerLead();
  const erinnerung = { leadId: lead.id, art: "Erinnerung", text: "Kurze Erinnerung" };
  assert.throws(() => speichereEntwurf(db, erinnerung, { agent: "nachfassen" }), fehlerCode("nicht_angeschrieben"));
  assert.throws(() => speichereEntwurf(db, { ...erinnerung, art: "Antwort" }, { agent: "posteingang" }), fehlerCode("keine_antwort"));

  setzeStatus(db, lead.id, "Angeschrieben", { agent: "dashboard" });
  speichereEntwurf(db, erinnerung, { agent: "nachfassen" });
  assert.throws(() => speichereEntwurf(db, erinnerung, { agent: "nachfassen" }), fehlerCode("schon_vorhanden"));

  const zweiter = neuerLead();
  setzeStatus(db, zweiter.id, "Angeschrieben", { agent: "dashboard" });
  setzeStatus(db, zweiter.id, "Antwort", { agent: "posteingang" });
  assert.throws(() => speichereEntwurf(db, { ...erinnerung, leadId: zweiter.id }, { agent: "nachfassen" }), fehlerCode("schon_geantwortet"));
  assert.equal(speichereEntwurf(db, { leadId: zweiter.id, art: "Antwort", text: "Danke" }, { agent: "posteingang" }).art, "Antwort");
});

test("Kein Entwurf für Kontakte auf der Sperrliste", () => {
  const db = datenbank();
  const lead = neuerLead();
  setzeStatus(db, lead.id, "Freigegeben", { agent: "dashboard" });
  sperre(db, { eintrag: lead.email, grund: "will keinen Kontakt", agent: "posteingang" });
  assert.throws(() => speichereEntwurf(db, { leadId: lead.id, art: "Erstnachricht", text: "Hallo" }, { agent: "vertrieb" }), fehlerCode("gesperrt"));
});

test("Lead bearbeiten: Notiz, Priorität, E-Mail mit Prüfung", () => {
  const db = datenbank();
  const lead = neuerLead();
  const anderer = neuerLead();
  const neu = aendereLead(db, lead.id, { notiz: "  ruft zurück ", prioritaet: "a" }, { agent: "dashboard" });
  assert.equal(neu.notiz, "ruft zurück");
  assert.equal(neu.prioritaet, "A");
  assert.throws(() => aendereLead(db, lead.id, { email: anderer.email }, { agent: "dashboard" }), fehlerCode("doppelt"));
  assert.throws(() => aendereLead(db, lead.id, { email: "falsch" }, { agent: "dashboard" }), fehlerCode("eingabe"));
  assert.throws(() => aendereLead(db, lead.id, { name: "" }, { agent: "dashboard" }), fehlerCode("eingabe"));
  assert.throws(() => aendereLead(db, lead.id, { prioritaet: "Z" }, { agent: "dashboard" }), fehlerCode("eingabe"));
  const protokoll = leseProtokoll(db, { leadId: lead.id });
  assert.equal(protokoll[0].aktion, "Lead bearbeitet");
  assert.equal(protokoll[0].details, "Notiz, Priorität");
});

test("Kennzahlen: Antwortquote, Gespräche, Partner", () => {
  const { daten } = testUmgebung(["zahlen"]);
  assert.ok(daten);
  const db = datenbank("zahlen");
  const leads = Array.from({ length: 6 }, (_, i) =>
    legeLeadAn(db, { name: `Zahl ${i}`, quelle_url: QUELLE }, { agent: "dashboard" }),
  );
  // Vier angeschrieben, davon eine Antwort, eine Absage (zählt als Antwort), ein Gespräch, eines wird Partner.
  for (const lead of leads.slice(0, 4)) setzeStatus(db, lead.id, "Angeschrieben", { agent: "dashboard" });
  setzeStatus(db, leads[0].id, "Antwort", { agent: "posteingang" });
  setzeStatus(db, leads[1].id, "Absage", { agent: "posteingang" });
  setzeStatus(db, leads[2].id, "Gespräch", { agent: "dashboard" });
  setzeStatus(db, leads[2].id, "Partner", { agent: "dashboard" });
  // Eine Absage ohne Anschreiben zählt nicht in die Quote.
  setzeStatus(db, leads[5].id, "Absage", { agent: "dashboard" });

  const zahlen = berechneKennzahlen(db);
  assert.equal(zahlen.leads_gesamt, 6);
  assert.equal(zahlen.neue_leads_woche, 6);
  assert.equal(zahlen.angeschrieben, 4);
  assert.equal(zahlen.antworten, 3);
  assert.equal(zahlen.antwortquote, 0.75);
  assert.equal(zahlen.gespraeche, 1);
  assert.equal(zahlen.partner, 1);
  assert.equal(zahlen.nach_status.Neu, 1);
  assert.equal(zahlen.nach_status.Absage, 2);
  assert.equal(zahlen.heute.leads, 0, "von Hand angelegte Leads zählen nicht gegen die Grenze");
});

test("Grenzen: höchstens 20 Leads und 10 Entwürfe von Agenten pro Tag", () => {
  testUmgebung(["grenzen"]);
  const db = datenbank("grenzen");
  for (let i = 0; i < 20; i++) {
    legeLeadAn(db, { name: `Fund ${i}`, quelle_url: QUELLE }, { agent: "recherche" });
  }
  assert.throws(() => legeLeadAn(db, { name: "Fund 21", quelle_url: QUELLE }, { agent: "recherche" }), fehlerCode("grenze"));
  // Ein Mensch und der Import sind davon nicht betroffen.
  assert.ok(legeLeadAn(db, { name: "Von Hand", quelle_url: QUELLE }, { agent: "dashboard" }).id);

  for (let i = 1; i <= 10; i++) {
    setzeStatus(db, i, "Freigegeben", { agent: "dashboard" });
    speichereEntwurf(db, { leadId: i, art: "Erstnachricht", text: "Hallo" }, { agent: "vertrieb" });
  }
  setzeStatus(db, 11, "Freigegeben", { agent: "dashboard" });
  assert.throws(() => speichereEntwurf(db, { leadId: 11, art: "Erstnachricht", text: "Hallo" }, { agent: "vertrieb" }), fehlerCode("grenze"));
  const zahlen = berechneKennzahlen(db);
  assert.deepEqual(zahlen.heute, { leads: 20, leads_grenze: 20, entwuerfe: 10, entwuerfe_grenze: 10 });
});
