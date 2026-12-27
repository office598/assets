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
