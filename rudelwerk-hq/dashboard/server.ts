/**
 * Das Dashboard: ein kleiner Web-Server ohne fremde Bausteine. Er liefert die
 * Oberfläche aus und nimmt die Entscheidungen des Menschen entgegen
 * (verschieben, freigeben, verwerfen). Alles läuft über dieselben Funktionen
 * im Kern wie die Werkzeuge der Agenten.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { stripTypeScriptTypes } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { datenbank, gemeinsam, schliesseAlle } from "../kern/datenbank.ts";
import type { Datenbank } from "../kern/datenbank.ts";
import { entscheideFreigabe, leseFreigaben } from "../kern/freigaben.ts";
import { importiereCsv } from "../kern/import.ts";
import { berechneKennzahlen } from "../kern/kennzahlen.ts";
import { aendereLead, leseLead, leseLeads, setzeStatus } from "../kern/leads.ts";
import type { LeadAenderung } from "../kern/leads.ts";
import { leseNachrichten, setzeNachrichtStatus } from "../kern/nachrichten.ts";
import { aktivesPaket, ladePaket, listePakete, paketHinweise, vertriebsPaket, waehlePaket } from "../kern/pakete.ts";
import type { Branche } from "../kern/pakete.ts";
import { agentenOrdner, datenOrdner, wurzel } from "../kern/pfade.ts";
import { ladeUmgebung } from "../kern/umgebung.ts";
import { leseProtokoll } from "../kern/protokoll.ts";
import { entsperre, leseSperrliste, sperre } from "../kern/sperrliste.ts";
import { AGENTEN, GRENZEN, HqFehler, LEAD_STATUS, NACHRICHT_STATUS, PARTNER_STATUS, VERKAUF_EREIGNISSE } from "../kern/typen.ts";
import type { NachrichtStatus } from "../kern/typen.ts";
import { aenderePartner, legePartnerAn, loeschePartner, loescheVerkauf, trageVerkaufEin, werteVerkaeufeAus } from "../kern/verkauf.ts";
import { importiereVerkaufsCsv } from "../kern/verkaufImport.ts";
import { lesbarAuf, zeichneIcon } from "./icon.ts";

const OEFFENTLICH = path.join(wurzel, "dashboard", "oeffentlich");
/** Im Protokoll steht der Mensch am Dashboard unter diesem Namen. */
const MENSCH = "dashboard";
const SITZUNG_TAGE = 30;

export interface ServerOptionen {
  /** Leer: keine Anmeldung (nur für den eigenen Rechner). */
  passwort?: string;
}

type Anfrage = http.IncomingMessage;
type Antwort = http.ServerResponse;

// ---------- Antworten ----------

const SICHERHEIT: Record<string, string> = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; " +
    "manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
};

function sende(antwort: Antwort, status: number, typ: string, inhalt: string | Buffer, kopf: Record<string, string> = {}): void {
  antwort.writeHead(status, { "Content-Type": typ, "Cache-Control": "no-store", ...SICHERHEIT, ...kopf });
  antwort.end(inhalt);
}

function sendeJson(antwort: Antwort, status: number, inhalt: unknown): void {
  sende(antwort, status, "application/json; charset=utf-8", JSON.stringify(inhalt));
}

function sendeFehler(antwort: Antwort, fehler: unknown): void {
  if (fehler instanceof HqFehler) {
    const status = fehler.code === "nicht_gefunden" ? 404 : fehler.code === "nur_mensch" ? 403 : 400;
    sendeJson(antwort, status, { ok: false, code: fehler.code, meldung: fehler.message });
    return;
  }
  console.error(fehler);
  sendeJson(antwort, 500, { ok: false, code: "unerwartet", meldung: "Das hat nicht geklappt. Im Fenster des Servers steht der Grund." });
}

const sicher = (text: string) =>
  text.replace(/[&<>"']/g, (zeichen) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[zeichen]!);

// ---------- Eingaben ----------

async function leseText(anfrage: Anfrage, hoechstens: number): Promise<string> {
  const teile: Buffer[] = [];
  let laenge = 0;
  for await (const teil of anfrage) {
    laenge += (teil as Buffer).length;
    if (laenge > hoechstens) throw new HqFehler("eingabe", "Die Eingabe ist zu groß.");
    teile.push(teil as Buffer);
  }
  return Buffer.concat(teile).toString("utf8");
}

async function leseJson(anfrage: Anfrage, hoechstens = 200_000): Promise<Record<string, unknown>> {
  const text = await leseText(anfrage, hoechstens);
  if (!text.trim()) return {};
  try {
    const inhalt = JSON.parse(text);
    if (inhalt && typeof inhalt === "object" && !Array.isArray(inhalt)) return inhalt;
  } catch {
    // unten gemeldet
  }
  throw new HqFehler("eingabe", "Die Eingabe wurde nicht verstanden.");
}

const text = (wert: unknown): string | undefined => (typeof wert === "string" ? wert : undefined);

function nummer(wert: string): number {
  const zahl = Number(wert);
  if (!Number.isInteger(zahl) || zahl <= 0) throw new HqFehler("nicht_gefunden", "Diesen Eintrag gibt es nicht.");
  return zahl;
}

// ---------- Anmeldung ----------

function geheimnis(): Buffer {
  const datei = path.join(datenOrdner(), "sitzung.key");
  try {
    return fs.readFileSync(datei);
  } catch {
    fs.mkdirSync(datenOrdner(), { recursive: true });
    const neu = crypto.randomBytes(32);
    fs.writeFileSync(datei, neu, { mode: 0o600 });
    return neu;
  }
}

function unterschrift(ablauf: string, passwort: string): string {
  const schluessel = crypto.createHash("sha256").update(geheimnis()).update(passwort).digest();
  return crypto.createHmac("sha256", schluessel).update(ablauf).digest("base64url");
}

function gleich(a: string, b: string): boolean {
  const eins = crypto.createHash("sha256").update(a).digest();
  const zwei = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(eins, zwei);
}

function cookie(anfrage: Anfrage, name: string): string | null {
  for (const teil of (anfrage.headers.cookie ?? "").split(";")) {
    const [schluessel, ...rest] = teil.trim().split("=");
    if (schluessel === name) return rest.join("=");
  }
  return null;
}

function istAngemeldet(anfrage: Anfrage, passwort: string): boolean {
  if (!passwort) return true;
  const wert = cookie(anfrage, "hq_sitzung");
  if (!wert) return false;
  const [ablauf, signatur] = wert.split(".");
  if (!ablauf || !signatur || Number(ablauf) < Date.now()) return false;
  return gleich(signatur, unterschrift(ablauf, passwort));
}

const fehlversuche = new Map<string, { anzahl: number; seit: number }>();

function zuVieleVersuche(adresse: string): boolean {
  const eintrag = fehlversuche.get(adresse);
  if (!eintrag) return false;
  if (Date.now() - eintrag.seit > 10 * 60_000) {
    fehlversuche.delete(adresse);
    return false;
  }
  return eintrag.anzahl >= 10;
}

function merkeFehlversuch(adresse: string): void {
  const eintrag = fehlversuche.get(adresse);
  if (eintrag) eintrag.anzahl++;
  else fehlversuche.set(adresse, { anzahl: 1, seit: Date.now() });
}

function anmeldeSeite(titel: string, meldung = ""): string {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Anmelden – ${sicher(titel)}</title>
<link rel="stylesheet" href="/stil.css">
<link rel="stylesheet" href="/paket.css">
</head>
<body class="anmeldung">
<main>
<form method="post" action="/anmelden" class="karte anmeldung-karte">
<h1>${sicher(titel)}</h1>
<label for="passwort">Passwort</label>
<input id="passwort" name="passwort" type="password" autocomplete="current-password" required autofocus>
${meldung ? `<p class="meldung fehler" role="alert">${sicher(meldung)}</p>` : ""}
<button class="knopf haupt" type="submit">Anmelden</button>
</form>
</main>
</body>
</html>`;
}

// ---------- Paket und Oberfläche ----------

function paketOderNull(): Branche | null {
  try {
    return ladePaket(aktivesPaket());
  } catch {
    return null;
  }
}

const STANDARD_FARBEN = { primaer: "#2a4d3a", akzent: "#b0935f", hintergrund: "#fbf9f5" };

function titelVon(paket: Branche | null): string {
  return paket ? `${paket.markenname} HQ` : "HQ";
}

/** Liest Titel und Platzhalter-Vermerk aus den Auftragsdateien der Agenten. */
function agentenListe(): { name: string; titel: string; platzhalter: boolean }[] {
  return AGENTEN.map((name) => {
    let inhalt = "";
    try {
      inhalt = fs.readFileSync(path.join(agentenOrdner(), name, "AUFTRAG.md"), "utf8");
    } catch {
      inhalt = "";
    }
    const ueberschrift = /^#\s*(?:Agent:\s*)?(.+)$/m.exec(inhalt);
    return {
      name,
      titel: ueberschrift ? ueberschrift[1].trim() : name,
      platzhalter: !inhalt.trim() || /^Platzhalter\./m.test(inhalt),
    };
  });
}

function uebersicht(anmeldung: boolean): unknown {
  const pakete = listePakete();
  const paket = paketOderNull();
  if (!paket) {
    return { ok: true, paket: null, pakete, status: LEAD_STATUS, leads: [], freigaben: [], agenten: agentenListe(), anmeldung };
  }
  const db = datenbank(paket.id);
  return {
    ok: true,
    paket: { ...paket, vertriebs_paket_vorhanden: vertriebsPaket(paket.id).vorhanden, hinweise: paketHinweise(paket) },
    pakete,
    status: LEAD_STATUS,
    leads: leseLeads(db),
    freigaben: leseFreigaben(db, { status: "offen" }),
    kennzahlen: berechneKennzahlen(db),
    grenzen: GRENZEN,
    agenten: agentenListe(),
    anmeldung,
  };
}

/**
 * Verkäufe über alle Branchen. „partner“ kommt als „<branche>:<nummer>“, weil
 * jede Branche ihre Partner selbst zählt.
 */
function verkaufsAnsicht(suche: URLSearchParams): unknown {
  let branche = suche.get("branche") || undefined;
  let partnerId: number | undefined;
  const partner = suche.get("partner");
  if (partner) {
    const trenner = partner.lastIndexOf(":");
    if (trenner < 1) throw new HqFehler("eingabe", "Der Partner wird als „branche:nummer“ angegeben.");
    branche = partner.slice(0, trenner);
    partnerId = nummer(partner.slice(trenner + 1));
  }
  const auswertung = werteVerkaeufeAus({
    branche,
    partner_id: partnerId,
    stufe: suche.get("stufe") || undefined,
    von: suche.get("von") || undefined,
    bis: suche.get("bis") || undefined,
    heute: suche.get("heute") || undefined,
  });
  // Für das Formular „Partner anlegen“: die Leads jeder Branche zum Verknüpfen.
  const leads = auswertung.auswahl.branchen.flatMap((eintrag) =>
    leseLeads(datenbank(eintrag.id)).map((lead) => ({ branche: eintrag.id, id: lead.id, name: lead.name, marke: lead.marke })),
  );
  let aktiv: string | null = null;
  try {
    aktiv = aktivesPaket();
  } catch {
    aktiv = null;
  }
  // Stufen und übliche Umsatzteilung kommen aus dem jeweiligen Paket.
  const branchen = auswertung.auswahl.branchen.map((eintrag) => {
    const paket = ladePaket(eintrag.id);
    return { ...eintrag, stufen: paket.stufen, umsatzanteil_partner_prozent: paket.umsatzanteil_partner_prozent };
  });
  return {
    ok: true,
    ...auswertung,
    auswahl: { ...auswertung.auswahl, branchen, leads, partner_status: PARTNER_STATUS, ereignisse: VERKAUF_EREIGNISSE, aktive_branche: aktiv },
  };
}

function leadAnsicht(db: Datenbank, id: number): unknown {
  return {
    ok: true,
    lead: leseLead(db, id),
    nachrichten: leseNachrichten(db, id),
    freigaben: leseFreigaben(db, { leadId: id }),
    protokoll: leseProtokoll(db, { leadId: id, limit: 100 }),
  };
}

// ---------- Dateien ----------

const DATEITYPEN: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".ts": "text/javascript; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
};

const uebersetzt = new Map<string, { stand: number; inhalt: string }>();

/** Die Oberfläche ist in TypeScript geschrieben; der Server entfernt die Typangaben beim Ausliefern. */
function alsJavaScript(datei: string): string {
  const stand = fs.statSync(datei).mtimeMs;
  const bekannt = uebersetzt.get(datei);
  if (bekannt && bekannt.stand === stand) return bekannt.inhalt;
  const inhalt = stripTypeScriptTypes(fs.readFileSync(datei, "utf8"), { mode: "strip" });
  uebersetzt.set(datei, { stand, inhalt });
  return inhalt;
}

function sendeDatei(antwort: Antwort, pfad: string): boolean {
  const datei = path.join(OEFFENTLICH, path.normalize(pfad));
  if (!datei.startsWith(OEFFENTLICH + path.sep)) return false;
  const typ = DATEITYPEN[path.extname(datei)];
  if (!typ || !fs.existsSync(datei) || !fs.statSync(datei).isFile()) return false;
  sende(antwort, 200, typ, path.extname(datei) === ".ts" ? alsJavaScript(datei) : fs.readFileSync(datei));
  return true;
}

function sendeStartseite(antwort: Antwort): void {
  const paket = paketOderNull();
  const seite = fs
    .readFileSync(path.join(OEFFENTLICH, "index.html"), "utf8")
    .replaceAll("%TITEL%", sicher(titelVon(paket)))
    .replaceAll("%FARBE%", (paket?.farben ?? STANDARD_FARBEN).hintergrund);
  sende(antwort, 200, DATEITYPEN[".html"], seite);
}

const ICONS: Record<string, { groesse: number; art: "rund" | "voll" }> = {
  "/icon-192.png": { groesse: 192, art: "rund" },
  "/icon-512.png": { groesse: 512, art: "rund" },
  "/icon-maskable-512.png": { groesse: 512, art: "voll" },
  "/apple-touch-icon.png": { groesse: 180, art: "voll" },
};

/** Was auch ohne Anmeldung abrufbar ist: Aussehen, Icon und Angaben zum Installieren. */
function sendeOeffentliches(pfad: string, antwort: Antwort): boolean {
  const paket = paketOderNull();
  const farben = paket?.farben ?? STANDARD_FARBEN;
  if (pfad === "/stil.css") return sendeDatei(antwort, "stil.css");
  if (pfad === "/paket.css") {
    sende(
      antwort,
      200,
      DATEITYPEN[".css"],
      `:root{--primaer:${farben.primaer};--akzent:${farben.akzent};--hintergrund:${farben.hintergrund};--auf-primaer:${lesbarAuf(farben.primaer)}}\n`,
    );
    return true;
  }
  if (pfad === "/manifest.webmanifest") {
    const titel = titelVon(paket);
    sende(
      antwort,
      200,
      "application/manifest+json; charset=utf-8",
      JSON.stringify({
        name: titel,
        short_name: titel,
        lang: "de",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: farben.hintergrund,
        theme_color: farben.hintergrund,
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      }),
    );
    return true;
  }
  const icon = ICONS[pfad];
  if (icon) {
    sende(antwort, 200, "image/png", zeichneIcon(icon.groesse, farben, icon.art));
    return true;
  }
  return false;
}

/** Kopfzeilen der CSV-Vorlagen für Partner und Verkäufe. */
const VORLAGEN: Record<string, string[]> = {
  "partner.csv": ["Name", "Branche", "Variante", "Lead", "Start", "Umsatzanteil Partner in Prozent", "Status", "Notiz"],
  "verkaeufe.csv": [
    "Partner",
    "Branche",
    "Stufe",
    "Zahlungsanbieter",
    "Ereignis",
    "Anzahl",
    "Betrag brutto",
    "Zahlungsgebühr",
    "Netto",
    "Anteil Partner",
    "Unser Anteil",
    "Datum",
    "Externe ID",
    "Notiz",
  ],
};

// ---------- Schnittstelle für die Oberfläche ----------

async function bearbeiteApi(
  anfrage: Anfrage,
  antwort: Antwort,
  pfad: string,
  suche: URLSearchParams,
  anmeldung: boolean,
): Promise<void> {
  const methode = anfrage.method ?? "GET";
  const teile = pfad.split("/").filter(Boolean).slice(1); // ohne „api“

  if (methode === "GET" && pfad === "/api/uebersicht") return sendeJson(antwort, 200, uebersicht(anmeldung));

  if (methode === "POST" && pfad === "/api/paket") {
    const eingabe = await leseJson(anfrage);
    // Eine Vorgabe vom Start (HQ_PAKET) soll das Umschalten nicht blockieren.
    delete process.env.HQ_PAKET;
    waehlePaket(text(eingabe.id) ?? "");
    return sendeJson(antwort, 200, uebersicht(anmeldung));
  }

  // Partner und Verkäufe: über alle Branchen, darum vor der Wahl der einen Datenbank.
  if (pfad === "/api/verkaeufe" && methode === "GET") return sendeJson(antwort, 200, verkaufsAnsicht(suche));
  if (pfad === "/api/verkaeufe" && methode === "POST") {
    const eingabe = await leseJson(anfrage);
    const branche = text(eingabe.branche) ?? "";
    const verkauf = gemeinsam(datenbank(branche), () => trageVerkaufEin(branche, eingabe, { agent: MENSCH }));
    return sendeJson(antwort, 200, { ok: true, verkauf });
  }
  if (teile[0] === "vorlagen" && teile.length === 2 && methode === "GET") {
    const kopf = VORLAGEN[teile[1]];
    if (!kopf) throw new HqFehler("nicht_gefunden", "Diese Vorlage gibt es nicht.");
    // Mit Strichpunkt und Kennung am Anfang, damit Excel die Umlaute richtig liest.
    return sende(antwort, 200, "text/csv; charset=utf-8", `\uFEFF${kopf.join(";")}\r\n`, {
      "Content-Disposition": `attachment; filename="${teile[1]}"`,
    });
  }
  if (pfad === "/api/verkaeufe/import" && methode === "POST") {
    const eingabe = await leseJson(anfrage, 5_000_000);
    return sendeJson(antwort, 200, { ok: true, ergebnis: importiereVerkaufsCsv(text(eingabe.csv) ?? "", aktivesPaket()) });
  }
  if (teile[0] === "verkaeufe" && teile.length === 3 && methode === "DELETE") {
    gemeinsam(datenbank(teile[1]), () => loescheVerkauf(teile[1], nummer(teile[2]), { agent: MENSCH }));
    return sendeJson(antwort, 200, { ok: true });
  }
  if (pfad === "/api/partner" && methode === "POST") {
    const eingabe = await leseJson(anfrage);
    const branche = text(eingabe.branche) ?? "";
    const partner = gemeinsam(datenbank(branche), () => legePartnerAn(branche, eingabe, { agent: MENSCH }));
    return sendeJson(antwort, 200, { ok: true, partner });
  }
  if (teile[0] === "partner" && teile.length === 3 && methode === "PATCH") {
    const eingabe = await leseJson(anfrage);
    const partner = gemeinsam(datenbank(teile[1]), () => aenderePartner(teile[1], nummer(teile[2]), eingabe, { agent: MENSCH }));
    return sendeJson(antwort, 200, { ok: true, partner });
  }
  if (teile[0] === "partner" && teile.length === 3 && methode === "DELETE") {
    gemeinsam(datenbank(teile[1]), () => loeschePartner(teile[1], nummer(teile[2]), { agent: MENSCH }));
    return sendeJson(antwort, 200, { ok: true });
  }

  const db = datenbank();

  if (teile[0] === "leads" && teile.length === 2 && methode === "GET") {
    return sendeJson(antwort, 200, leadAnsicht(db, nummer(teile[1])));
  }
  if (teile[0] === "leads" && teile.length === 2 && methode === "PATCH") {
    const id = nummer(teile[1]);
    const eingabe = await leseJson(anfrage);
    gemeinsam(db, () => {
      const { status, grund, ...felder } = eingabe;
      const aenderung: LeadAenderung = {};
      for (const [feld, wert] of Object.entries(felder)) {
        if (typeof wert === "string") (aenderung as Record<string, string>)[feld] = wert;
      }
      aendereLead(db, id, aenderung, { agent: MENSCH });
      if (typeof status === "string") setzeStatus(db, id, status, { agent: MENSCH, grund: text(grund) });
    });
    return sendeJson(antwort, 200, leadAnsicht(db, id));
  }
  if (teile[0] === "leads" && teile.length === 3 && teile[2] === "sperren" && methode === "POST") {
    const id = nummer(teile[1]);
    const eingabe = await leseJson(anfrage);
    gemeinsam(db, () => {
      const lead = leseLead(db, id);
      const eintrag = lead.email || lead.website;
      if (!eintrag) throw new HqFehler("eingabe", "Dieser Lead hat weder E-Mail-Adresse noch Website, die gesperrt werden könnte.");
      sperre(db, { eintrag, grund: text(eingabe.grund) || `Kein Kontakt mehr gewünscht (${lead.name})`, agent: MENSCH });
      setzeStatus(db, id, "Absage", { agent: MENSCH, grund: "auf Sperrliste gesetzt" });
    });
    return sendeJson(antwort, 200, leadAnsicht(db, id));
  }

  if (teile[0] === "freigaben" && teile.length === 2 && methode === "POST") {
    const eingabe = await leseJson(anfrage);
    const entscheidung = text(eingabe.entscheidung);
    if (entscheidung !== "freigegeben" && entscheidung !== "verworfen") {
      throw new HqFehler("eingabe", "Die Entscheidung muss „freigegeben“ oder „verworfen“ sein.");
    }
    const freigabe = gemeinsam(db, () => entscheideFreigabe(db, nummer(teile[1]), entscheidung, { agent: MENSCH }));
    return sendeJson(antwort, 200, { ok: true, freigabe });
  }

  if (teile[0] === "nachrichten" && teile.length === 2 && methode === "POST") {
    const eingabe = await leseJson(anfrage);
    const status = text(eingabe.status) as NachrichtStatus;
    if (!(NACHRICHT_STATUS as readonly string[]).includes(status) || status === "Entwurf") {
      throw new HqFehler("eingabe", "Erlaubt sind „freigegeben“, „verworfen“ und „gesendet“.");
    }
    const nachricht = gemeinsam(db, () => setzeNachrichtStatus(db, nummer(teile[1]), status, { agent: MENSCH }));
    return sendeJson(antwort, 200, leadAnsicht(db, nachricht.lead_id));
  }

  if (pfad === "/api/protokoll" && methode === "GET") {
    const limit = Number(suche.get("limit")) || 200;
    return sendeJson(antwort, 200, { ok: true, protokoll: leseProtokoll(db, { agent: suche.get("agent") || undefined, limit }) });
  }

  if (pfad === "/api/sperrliste" && methode === "GET") {
    return sendeJson(antwort, 200, { ok: true, sperrliste: leseSperrliste(db) });
  }
  if (pfad === "/api/sperrliste" && methode === "POST") {
    const eingabe = await leseJson(anfrage);
    gemeinsam(db, () => sperre(db, { eintrag: text(eingabe.eintrag) ?? "", grund: text(eingabe.grund), agent: MENSCH }));
    return sendeJson(antwort, 200, { ok: true, sperrliste: leseSperrliste(db) });
  }
  if (teile[0] === "sperrliste" && teile.length === 2 && methode === "DELETE") {
    gemeinsam(db, () => entsperre(db, nummer(teile[1]), MENSCH));
    return sendeJson(antwort, 200, { ok: true, sperrliste: leseSperrliste(db) });
  }

  if (pfad === "/api/import" && methode === "POST") {
    const eingabe = await leseJson(anfrage, 5_000_000);
    const ergebnis = importiereCsv(db, text(eingabe.csv) ?? "");
    return sendeJson(antwort, 200, { ok: true, ergebnis });
  }

  throw new HqFehler("nicht_gefunden", "Diese Adresse gibt es nicht.");
}

// ---------- Server ----------

const EIGENER_RECHNER = new Set(["localhost", "127.0.0.1", "[::1]"]);

function rechnername(anfrage: Anfrage): string {
  const angabe = anfrage.headers.host ?? "";
  return angabe.startsWith("[") ? angabe.slice(0, angabe.indexOf("]") + 1) : angabe.split(":")[0];
}

/**
 * Schreibende Anfragen müssen von der eigenen Seite kommen. Das verhindert,
 * dass eine fremde Website im selben Browser unbemerkt etwas ändert.
 */
function vonEigenerSeite(anfrage: Anfrage): boolean {
  const herkunft = anfrage.headers.origin;
  if (herkunft) {
    try {
      return new URL(herkunft).host === anfrage.headers.host;
    } catch {
      return false;
    }
  }
  const seite = anfrage.headers["sec-fetch-site"];
  return !seite || seite === "same-origin" || seite === "none";
}

export function erstelleServer(optionen: ServerOptionen = {}): http.Server {
  const passwort = optionen.passwort ?? "";

  return http.createServer(async (anfrage, antwort) => {
    try {
      const url = new URL(anfrage.url ?? "/", "http://hq");
      const pfad = decodeURIComponent(url.pathname);
      const methode = anfrage.method ?? "GET";

      // Ohne Passwort ist das Dashboard nur für den eigenen Rechner gedacht:
      // Aufrufe unter fremden Namen werden abgewiesen.
      if (!passwort && !EIGENER_RECHNER.has(rechnername(anfrage))) {
        return sende(antwort, 403, "text/plain; charset=utf-8", "Nur vom eigenen Rechner erreichbar.");
      }
      if (methode !== "GET" && methode !== "HEAD" && !vonEigenerSeite(anfrage)) {
        return sendeJson(antwort, 403, { ok: false, code: "fremde_seite", meldung: "Diese Anfrage kam nicht vom Dashboard." });
      }

      if (methode === "GET" && sendeOeffentliches(pfad, antwort)) return;

      if (pfad === "/anmelden") {
        const titel = titelVon(paketOderNull());
        if (!passwort) return sende(antwort, 303, "text/plain", "", { Location: "/" });
        if (methode === "GET") return sende(antwort, 200, DATEITYPEN[".html"], anmeldeSeite(titel));
        if (methode === "POST") {
          const adresse = anfrage.socket.remoteAddress ?? "";
          if (zuVieleVersuche(adresse)) {
            return sende(antwort, 429, DATEITYPEN[".html"], anmeldeSeite(titel, "Zu viele Versuche. Bitte in zehn Minuten noch einmal."));
          }
          const eingabe = new URLSearchParams(await leseText(anfrage, 10_000)).get("passwort") ?? "";
          if (!gleich(eingabe, passwort)) {
            merkeFehlversuch(adresse);
            return sende(antwort, 401, DATEITYPEN[".html"], anmeldeSeite(titel, "Das Passwort stimmt nicht."));
          }
          const ablauf = String(Date.now() + SITZUNG_TAGE * 86_400_000);
          return sende(antwort, 303, "text/plain", "", {
            Location: "/",
            "Set-Cookie": `hq_sitzung=${ablauf}.${unterschrift(ablauf, passwort)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SITZUNG_TAGE * 86_400}`,
          });
        }
      }
      if (pfad === "/abmelden" && methode === "POST") {
        return sende(antwort, 303, "text/plain", "", {
          Location: "/anmelden",
          "Set-Cookie": "hq_sitzung=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0",
        });
      }

      if (!istAngemeldet(anfrage, passwort)) {
        if (pfad.startsWith("/api/")) {
          return sendeJson(antwort, 401, { ok: false, code: "anmeldung", meldung: "Bitte melde dich an." });
        }
        return sende(antwort, 303, "text/plain", "", { Location: "/anmelden" });
      }

      if (pfad.startsWith("/api/")) {
        try {
          return await bearbeiteApi(anfrage, antwort, pfad, url.searchParams, Boolean(passwort));
        } catch (fehler) {
          return sendeFehler(antwort, fehler);
        }
      }
      if (methode !== "GET" && methode !== "HEAD") {
        return sende(antwort, 405, "text/plain; charset=utf-8", "Nicht erlaubt.");
      }
      if (pfad === "/" || pfad === "/index.html") return sendeStartseite(antwort);
      if (pfad.startsWith("/app/") && sendeDatei(antwort, pfad.slice(1))) return;
      return sende(antwort, 404, "text/plain; charset=utf-8", "Nicht gefunden.");
    } catch (fehler) {
      sendeFehler(antwort, fehler);
    }
  });
}

/** Unter diesen Adressen erreichen andere Geräte im selben Netz diesen Rechner. */
function adressenImNetz(): string[] {
  return Object.values(os.networkInterfaces())
    .flatMap((karte) => karte ?? [])
    .filter((eintrag) => eintrag.family === "IPv4" && !eintrag.internal)
    .map((eintrag) => eintrag.address);
}

function starte(): void {
  ladeUmgebung();
  const port = Number(process.env.HQ_PORT) || 4321;
  const host = process.env.HQ_HOST || "127.0.0.1";
  const passwort = process.env.HQ_PASSWORT ?? "";
  const nurEigenerRechner = host === "127.0.0.1" || host === "localhost" || host === "::1";

  if (!nurEigenerRechner && !passwort) {
    console.error(
      "Abgebrochen: Mit HQ_HOST ist das Dashboard auch von anderen Geräten erreichbar.\n" +
        "Trage dazu in der Datei .env ein Passwort ein (HQ_PASSWORT=...). Die Vorlage heißt .env.beispiel.",
    );
    process.exit(1);
  }

  const server = erstelleServer({ passwort });
  server.listen(port, host, () => {
    const paket = paketOderNull();
    console.log(`${titelVon(paket)} läuft: http://localhost:${port}`);
    if (!nurEigenerRechner) {
      for (const adresse of host === "0.0.0.0" ? adressenImNetz() : [host]) {
        console.log(`Am Handy im selben WLAN: http://${adresse}:${port}`);
      }
    }
    console.log(paket ? `Aktives Branchenpaket: ${paket.id}` : "Noch kein gültiges Branchenpaket gefunden (Ordner branchen/).");
    console.log(passwort ? "Anmeldung mit Passwort ist eingeschaltet." : "Ohne Passwort, nur von diesem Rechner erreichbar.");
    console.log("Beenden mit Strg+C.");
  });
  const beende = () => {
    server.close();
    schliesseAlle();
    process.exit(0);
  };
  process.on("SIGINT", beende);
  process.on("SIGTERM", beende);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  starte();
}
