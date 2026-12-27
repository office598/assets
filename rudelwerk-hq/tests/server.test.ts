import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { erstelleServer } from "../dashboard/server.ts";
import { datenbank, schliesseAlle } from "../kern/datenbank.ts";
import { fordereFreigabeAn } from "../kern/freigaben.ts";
import { legeLeadAn, leseLead, setzeStatus } from "../kern/leads.ts";
import { leseNachricht, speichereEntwurf } from "../kern/nachrichten.ts";
import { testUmgebung } from "./hilfe.ts";

testUmgebung(["beispiel", "zweite"]);

const offen = erstelleServer();
const geschuetzt = erstelleServer({ passwort: "sehr-geheim" });
let basis = "";
let basisGeschuetzt = "";

before(async () => {
  await new Promise<void>((fertig) => offen.listen(0, "127.0.0.1", fertig));
  await new Promise<void>((fertig) => geschuetzt.listen(0, "127.0.0.1", fertig));
  basis = `http://127.0.0.1:${(offen.address() as AddressInfo).port}`;
  basisGeschuetzt = `http://127.0.0.1:${(geschuetzt.address() as AddressInfo).port}`;
});
after(() => {
  offen.close();
  geschuetzt.close();
  schliesseAlle();
});

async function rufe(pfad: string, methode = "GET", inhalt?: unknown, kopf: Record<string, string> = {}) {
  const antwort = await fetch(basis + pfad, {
    method: methode,
    headers: { ...(inhalt === undefined ? {} : { "Content-Type": "application/json" }), ...kopf },
    body: inhalt === undefined ? undefined : JSON.stringify(inhalt),
    redirect: "manual",
  });
  const text = await antwort.text();
  let json: any = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  return { status: antwort.status, json, text, kopf: antwort.headers };
}

const QUELLE = "https://firma.example/impressum";

test("Startseite, Aussehen, Icon und Installations-Angaben", async () => {
  const start = await rufe("/");
  assert.equal(start.status, 200);
  assert.match(start.text, /<title>Marke beispiel HQ<\/title>/);
  assert.match(start.kopf.get("content-security-policy") ?? "", /default-src 'self'/);
  assert.equal(start.kopf.get("x-frame-options"), "DENY");

  const farben = await rufe("/paket.css");
  assert.match(farben.text, /--primaer:#2a4d3a/);

  const skript = await rufe("/app/haupt.ts");
  assert.equal(skript.status, 200);
  assert.match(skript.kopf.get("content-type") ?? "", /javascript/);
  assert.ok(!/:\s*HTMLElement;/.test(skript.text), "Typangaben werden beim Ausliefern entfernt");

  const manifest = await rufe("/manifest.webmanifest");
  assert.equal(manifest.json.name, "Marke beispiel HQ");
  assert.equal(manifest.json.display, "standalone");
  assert.equal(manifest.json.icons.length, 3);

  for (const icon of ["/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png"]) {
    const antwort = await fetch(basis + icon);
    const bild = Buffer.from(await antwort.arrayBuffer());
    assert.equal(antwort.headers.get("content-type"), "image/png");
    assert.equal(bild.subarray(1, 4).toString("ascii"), "PNG");
  }

  assert.equal((await rufe("/app/../server.ts")).status, 404);
  assert.equal((await rufe("/app/%2e%2e/server.ts")).status, 404);
  assert.equal((await rufe("/gibtsnicht")).status, 404);
});

test("Übersicht, Lead ändern, verschieben, sperren", async () => {
  const db = datenbank();
  const lead = legeLeadAn(db, { name: "Firma Eins", email: "info@eins.example", quelle_url: QUELLE }, { agent: "dashboard" });

  const uebersicht = await rufe("/api/uebersicht");
  assert.equal(uebersicht.json.paket.id, "beispiel");
  assert.equal(uebersicht.json.leads.length, 1);
  assert.equal(uebersicht.json.status.length, 9);
  assert.equal(uebersicht.json.agenten.length, 6);
  assert.equal(uebersicht.json.anmeldung, false);

  const verschoben = await rufe(`/api/leads/${lead.id}`, "PATCH", { status: "Freigegeben", notiz: "ruft zurück", prioritaet: "A" });
  assert.equal(verschoben.status, 200);
  assert.equal(verschoben.json.lead.status, "Freigegeben");
  assert.equal(verschoben.json.lead.notiz, "ruft zurück");
  assert.equal(verschoben.json.lead.prioritaet, "A");
  assert.ok(verschoben.json.protokoll.some((zeile: any) => zeile.agent === "dashboard" && zeile.aktion === "Status geändert"));

  assert.equal((await rufe(`/api/leads/${lead.id}`, "PATCH", { status: "Unsinn" })).status, 400);
  assert.equal(leseLead(db, lead.id).status, "Freigegeben");
  assert.equal((await rufe("/api/leads/9999")).status, 404);
  assert.equal((await rufe("/api/leads/abc")).status, 404);
  assert.equal((await rufe("/api/unbekannt")).status, 404);

  const gesperrt = await rufe(`/api/leads/${lead.id}/sperren`, "POST", {});
  assert.equal(gesperrt.json.lead.status, "Absage");
  const liste = await rufe("/api/sperrliste");
  assert.equal(liste.json.sperrliste[0].eintrag, "info@eins.example");
  const entfernt = await rufe(`/api/sperrliste/${liste.json.sperrliste[0].id}`, "DELETE");
  assert.equal(entfernt.json.sperrliste.length, 0);
  assert.equal((await rufe("/api/sperrliste", "POST", { eintrag: "kein eintrag" })).status, 400);
});

test("Freigeben im Dashboard verschickt nichts; „gesendet“ setzt den Lead auf Angeschrieben", async () => {
  const db = datenbank();
  const lead = legeLeadAn(db, { name: "Firma Zwei", email: "info@zwei.example", quelle_url: QUELLE }, { agent: "dashboard" });
  setzeStatus(db, lead.id, "Freigegeben", { agent: "dashboard" });
  const entwurf = speichereEntwurf(db, { leadId: lead.id, art: "Erstnachricht", betreff: "Frage", text: "Hallo" }, { agent: "vertrieb" });
  const freigabe = fordereFreigabeAn(db, { was: "Erstnachricht an Firma Zwei", nachrichtId: entwurf.id }, { agent: "vertrieb" });

  const offene = await rufe("/api/uebersicht");
  assert.equal(offene.json.freigaben.length, 1);
  assert.equal(offene.json.freigaben[0].nachricht_text, "Hallo");

  assert.equal((await rufe(`/api/freigaben/${freigabe.id}`, "POST", { entscheidung: "vielleicht" })).status, 400);
  assert.equal((await rufe(`/api/freigaben/${freigabe.id}`, "POST", { entscheidung: "freigegeben" })).status, 200);
  assert.equal(leseNachricht(db, entwurf.id).status, "freigegeben");
  assert.equal(leseLead(db, lead.id).status, "Freigegeben");
  assert.equal((await rufe(`/api/freigaben/${freigabe.id}`, "POST", { entscheidung: "verworfen" })).status, 400);

  assert.equal((await rufe(`/api/nachrichten/${entwurf.id}`, "POST", { status: "Entwurf" })).status, 400);
  const gesendet = await rufe(`/api/nachrichten/${entwurf.id}`, "POST", { status: "gesendet" });
  assert.equal(gesendet.json.lead.status, "Angeschrieben");
  assert.equal(gesendet.json.nachrichten[0].status, "gesendet");

  const protokoll = await rufe("/api/protokoll?agent=vertrieb");
  assert.ok(protokoll.json.protokoll.length >= 2);
  assert.ok(protokoll.json.protokoll.every((zeile: any) => zeile.agent === "vertrieb"));
});

test("Import und Paketwechsel", async () => {
  const ergebnis = await rufe("/api/import", "POST", { csv: "Name,Kontaktweg\nImport Eins,eins@import.example (Impressum)\nImport Zwei,nicht gefunden\n" });
  assert.equal(ergebnis.json.ergebnis.angelegt, 2);
  assert.equal(ergebnis.json.ergebnis.mit_email, 1);
  assert.equal((await rufe("/api/import", "POST", { csv: "" })).status, 400);

  const gewechselt = await rufe("/api/paket", "POST", { id: "zweite" });
  assert.equal(gewechselt.json.paket.id, "zweite");
  assert.equal(gewechselt.json.leads.length, 0, "das andere Paket hat eigene Daten");
  assert.equal((await rufe("/api/paket", "POST", { id: "gibtsnicht" })).status, 400);
  assert.equal((await rufe("/api/paket", "POST", { id: "beispiel" })).json.leads.length, 4);
});

test("Schutz: fremde Seiten und fremde Rechnernamen kommen nicht durch", async () => {
  const fremd = await rufe("/api/paket", "POST", { id: "zweite" }, { Origin: "https://boese.example" });
  assert.equal(fremd.status, 403);
  assert.equal(fremd.json.code, "fremde_seite");
  const quer = await rufe("/api/paket", "POST", { id: "zweite" }, { "Sec-Fetch-Site": "cross-site" });
  assert.equal(quer.status, 403);
  assert.equal((await rufe("/api/uebersicht")).json.paket.id, "beispiel");
});

test("Mit Passwort: ohne Anmeldung nichts, mit Anmeldung alles", async () => {
  const hole = (pfad: string, optionen: RequestInit = {}) => fetch(basisGeschuetzt + pfad, { redirect: "manual", ...optionen });

  const start = await hole("/");
  assert.equal(start.status, 303);
  assert.equal(start.headers.get("location"), "/anmelden");
  assert.equal((await hole("/api/uebersicht")).status, 401);
  assert.equal((await hole("/app/haupt.ts")).status, 303);
  assert.equal((await hole("/stil.css")).status, 200, "die Anmeldeseite braucht ihr Aussehen");
  assert.equal((await hole("/anmelden")).status, 200);

  const anmelden = (passwort: string) =>
    hole("/anmelden", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ passwort }) });
  const falsch = await anmelden("falsch");
  assert.equal(falsch.status, 401);
  assert.equal(falsch.headers.get("set-cookie"), null);

  const richtig = await anmelden("sehr-geheim");
  assert.equal(richtig.status, 303);
  const cookie = (richtig.headers.get("set-cookie") ?? "").split(";")[0];
  assert.match(cookie, /^hq_sitzung=\d+\.[\w-]+$/);
  assert.match(richtig.headers.get("set-cookie") ?? "", /HttpOnly; SameSite=Strict/);

  const mit = await hole("/api/uebersicht", { headers: { Cookie: cookie } });
  assert.equal(mit.status, 200);
  assert.equal((await mit.json()).anmeldung, true);
  assert.equal((await hole("/", { headers: { Cookie: cookie } })).status, 200);

  // Ein verändertes oder abgelaufenes Cookie gilt nicht.
  assert.equal((await hole("/api/uebersicht", { headers: { Cookie: cookie.slice(0, -2) + "xx" } })).status, 401);
  assert.equal((await hole("/api/uebersicht", { headers: { Cookie: "hq_sitzung=1.abc" } })).status, 401);

  // Nach zehn Fehlversuchen ist für eine Weile Schluss.
  for (let i = 0; i < 9; i++) await anmelden("falsch");
  assert.equal((await anmelden("sehr-geheim")).status, 429);
});

test("Partner und Verkäufe: eintragen, auswerten, ändern, löschen", async () => {
  // Das Paket „beispiel“ bringt 50 % als Vorgabe mit, „zweite“ nicht.
  const partner = await rufe("/api/partner", "POST", { branche: "beispiel", name: "Partner Web", variante: "A", start: "1.12.2026" });
  assert.equal(partner.status, 200, partner.text);
  assert.equal(partner.json.partner.anteil_partner_prozent, 50);
  assert.equal(partner.json.partner.start, "2026-12-01");
  const id = partner.json.partner.id;
  assert.equal((await rufe("/api/partner", "POST", { branche: "zweite", name: "Fern", variante: "B" })).json.code, "eingabe");
  const fern = await rufe("/api/partner", "POST", { branche: "zweite", name: "Fern", variante: "B", anteil_partner_prozent: "60" });
  assert.equal(fern.status, 200, fern.text);
  assert.equal((await rufe("/api/partner", "POST", { branche: "gibtsnicht", name: "X", variante: "A" })).json.code, "paket_unbekannt");
  assert.equal((await rufe("/api/partner", "POST", { branche: "beispiel", name: "partner web", variante: "A" })).json.code, "doppelt");

  const verkauf = await rufe("/api/verkaeufe", "POST", {
    branche: "beispiel",
    partner_id: String(id),
    stufe: "Basis",
    ereignis: "Kauf",
    anzahl: "3",
    brutto: "21,00",
    gebuehr: "1,20",
    datum: "2026-12-10",
    zahlungsanbieter: "Anbieter",
    externe_id: "web_1",
  });
  assert.equal(verkauf.status, 200, verkauf.text);
  assert.equal(verkauf.json.verkauf.netto_cent, 1980);
  assert.equal(verkauf.json.verkauf.unser_anteil_cent, 990);
  assert.equal(verkauf.json.verkauf.herkunft, "dashboard");
  await rufe("/api/verkaeufe", "POST", { branche: "zweite", partner_id: String(fern.json.partner.id), stufe: "Gold", ereignis: "Kauf", brutto: "100", datum: "2026-11-05" });
  assert.equal((await rufe("/api/verkaeufe", "POST", { branche: "beispiel", partner_id: String(id), stufe: "Basis", ereignis: "Kauf", brutto: "7", externe_id: "web_1" })).json.code, "doppelt");
  assert.equal((await rufe("/api/verkaeufe", "POST", { branche: "beispiel", partner_id: "999", stufe: "Basis", ereignis: "Kauf", brutto: "7" })).status, 404);
  assert.equal((await rufe("/api/verkaeufe", "POST", { branche: "beispiel", partner_id: String(id), stufe: "Basis", ereignis: "Kauf", brutto: "sieben" })).status, 400);

  const dezember = "/api/verkaeufe?heute=2026-12-27&von=2026-12-01&bis=2026-12-31";
  const alle = (await rufe(dezember)).json;
  assert.equal(alle.gesamt.umsatz_cent, 2100);
  assert.equal(alle.gesamt.partner_aktiv, 2);
  assert.equal(alle.gesamt.aktive_abos, 4, "drei im Dezember, eines aus dem November");
  assert.equal(alle.verlauf.length, 12);
  assert.equal(alle.verlauf.at(-2).umsatz_cent, 10000);
  assert.deepEqual(alle.auswahl.branchen.map((eintrag: any) => [eintrag.id, eintrag.umsatzanteil_partner_prozent]), [
    ["beispiel", 50],
    ["zweite", null],
  ]);
  assert.deepEqual(alle.auswahl.branchen[0].stufen, ["Basis", "Club"]);
  assert.ok(alle.auswahl.leads.every((lead: any) => lead.branche && lead.id && lead.name));
  assert.equal(alle.auswahl.aktive_branche, "beispiel");

  assert.equal((await rufe(`${dezember}&branche=zweite`)).json.gesamt.umsatz_cent, 0);
  assert.equal((await rufe("/api/verkaeufe?heute=2026-12-27&branche=zweite")).json.gesamt.umsatz_cent, 10000);
  assert.equal((await rufe(`${dezember}&partner=beispiel:${id}`)).json.gesamt.umsatz_cent, 2100);
  assert.equal((await rufe(`${dezember}&stufe=Gold`)).json.gesamt.umsatz_cent, 0);
  assert.equal((await rufe(`${dezember}&partner=ohne-nummer`)).status, 400);
  assert.equal((await rufe(`${dezember}&branche=gibtsnicht`)).json.code, "paket_unbekannt");
  assert.equal((await rufe("/api/verkaeufe?von=irgendwann")).status, 400);

  const pausiert = await rufe(`/api/partner/beispiel/${id}`, "PATCH", { status: "pausiert" });
  assert.equal(pausiert.json.partner.status, "pausiert");
  assert.equal(pausiert.json.partner.name, "Partner Web");
  assert.equal((await rufe(dezember)).json.gesamt.partner_aktiv, 1);

  assert.equal((await rufe(`/api/partner/beispiel/${id}`, "DELETE")).json.code, "hat_verkaeufe");
  assert.equal((await rufe(`/api/verkaeufe/beispiel/${verkauf.json.verkauf.id}`, "DELETE")).status, 200);
  assert.equal((await rufe(`/api/verkaeufe/beispiel/${verkauf.json.verkauf.id}`, "DELETE")).status, 404);
  assert.equal((await rufe(`/api/partner/beispiel/${id}`, "DELETE")).status, 200);
  assert.equal((await rufe(dezember)).json.gesamt.umsatz_cent, 0);

  // Alles steht im Protokoll der jeweiligen Branche.
  const protokoll = (await rufe("/api/protokoll")).json.protokoll.map((zeile: any) => zeile.aktion);
  for (const aktion of ["Partner angelegt", "Verkauf eingetragen", "Partner geändert", "Verkauf gelöscht", "Partner gelöscht"]) {
    assert.ok(protokoll.includes(aktion), `${aktion} fehlt im Protokoll`);
  }
});

test("Partner und Verkäufe aus CSV, Vorlagen, Schutz", async () => {
  const partner = await rufe("/api/verkaeufe/import", "POST", { csv: "Name;Variante;Umsatzanteil Partner in Prozent\nCSV Eins;A;\nCSV Zwei;B;40\n" });
  assert.equal(partner.status, 200, partner.text);
  assert.deepEqual([partner.json.ergebnis.art, partner.json.ergebnis.angelegt], ["partner", 2]);
  const verkaeufe = await rufe("/api/verkaeufe/import", "POST", {
    csv: "Partner,Stufe,Ereignis,Anzahl,Betrag brutto,Datum,Externe ID\nCSV Zwei,Basis,Kauf,2,14,2026-12-02,csv_1\nCSV Zwei,Basis,Kauf,2,14,2026-12-02,csv_1\n",
  });
  assert.deepEqual([verkaeufe.json.ergebnis.art, verkaeufe.json.ergebnis.angelegt, verkaeufe.json.ergebnis.doppelt.length], ["verkaeufe", 1, 1]);
  const zahlen = (await rufe("/api/verkaeufe?heute=2026-12-27&von=2026-12-01&bis=2026-12-31&branche=beispiel")).json;
  assert.equal(zahlen.gesamt.umsatz_cent, 1400);
  assert.equal(zahlen.gesamt.unser_anteil_cent, 840, "60 % für uns bei 40 % Partneranteil");
  assert.equal((await rufe("/api/verkaeufe/import", "POST", { csv: "Name,Ort\nA,B\n" })).status, 400);

  const vorlage = await rufe("/api/vorlagen/partner.csv");
  assert.equal(vorlage.status, 200);
  assert.match(vorlage.kopf.get("content-disposition") ?? "", /attachment; filename="partner.csv"/);
  assert.match(vorlage.text, /Name;Branche;Variante;Lead;Start;Umsatzanteil Partner in Prozent;Status;Notiz/);
  // Die eigene Vorlage lässt sich wieder einlesen.
  const zurueck = await rufe("/api/verkaeufe/import", "POST", { csv: `${vorlage.text}Aus Vorlage;;A;;;50;;\n` });
  assert.equal(zurueck.json.ergebnis.angelegt, 1, zurueck.text);
  const verkaufsVorlage = await rufe("/api/vorlagen/verkaeufe.csv");
  const eingelesen = await rufe("/api/verkaeufe/import", "POST", { csv: `${verkaufsVorlage.text}Aus Vorlage;;Basis;Anbieter;Kauf;1;7,00;0,40;;;;03.12.2026;vorlage_1;\n` });
  assert.deepEqual([eingelesen.json.ergebnis.art, eingelesen.json.ergebnis.angelegt], ["verkaeufe", 1], eingelesen.text);
  assert.equal((await rufe("/api/vorlagen/geheim.csv")).status, 404);

  const fremd = await rufe("/api/verkaeufe", "POST", { branche: "beispiel", partner_id: "1", stufe: "Basis", ereignis: "Kauf", brutto: "7" }, { Origin: "https://boese.example" });
  assert.equal(fremd.status, 403);
  for (const pfad of ["/api/verkaeufe", "/api/vorlagen/partner.csv"]) {
    assert.equal((await fetch(basisGeschuetzt + pfad, { redirect: "manual" })).status, 401, pfad);
  }
});
