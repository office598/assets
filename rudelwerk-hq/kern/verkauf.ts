/**
 * Partner und Verkäufe. Jede Branche führt sie in ihrer eigenen Datenbank;
 * die Auswertung legt alle Branchen nebeneinander. Eine neue Branche ist ein
 * neues Paket und braucht hier keine Änderung.
 *
 * Eingetragen wird von Hand im Dashboard oder per CSV, später durch den
 * Zahlungsanbieter. Agenten schreiben hier nicht.
 */
import { datenbank, jetzt } from "./datenbank.ts";
import { ladePaket, listePakete } from "./pakete.ts";
import { protokolliere } from "./protokoll.ts";
import { HqFehler, PARTNER_STATUS, PARTNER_VARIANTEN, VERKAUF_EREIGNISSE, istAgent } from "./typen.ts";
import type { Partner, PartnerStatus, PartnerVariante, Verkauf, VerkaufEreignis } from "./typen.ts";

interface Wer {
  agent: string;
  /** Woher die Zeile stammt: dashboard, import, später der Zahlungsanbieter. */
  herkunft?: string;
}

function nurMensch(agent: string): void {
  if (istAgent(agent)) {
    throw new HqFehler("nur_mensch", "Partner und Verkäufe trägt ein Mensch ein, kein Agent.");
  }
}

// ---------- Eingaben lesen ----------

/** Heutiges Datum in der Ortszeit des Rechners, als JJJJ-MM-TT. */
export function ortsdatum(datum: Date = new Date()): string {
  const zwei = (zahl: number) => String(zahl).padStart(2, "0");
  return `${datum.getFullYear()}-${zwei(datum.getMonth() + 1)}-${zwei(datum.getDate())}`;
}

/**
 * Liest ein Datum: 2026-12-27, 27.12.2026, 27.12.26 oder einen Zeitstempel.
 * Ohne Angabe gilt der Ersatzwert.
 */
export function datumAus(wert: unknown, feld = "Datum", ersatz?: string): string {
  const text = String(wert ?? "").trim();
  if (!text) {
    if (ersatz !== undefined) return ersatz;
    throw new HqFehler("eingabe", `${feld} fehlt.`);
  }
  let jahr: number, monat: number, tag: number;
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:[T ].*)?$/.exec(text);
  const deutsch = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(text);
  if (iso) {
    [jahr, monat, tag] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  } else if (deutsch) {
    [tag, monat, jahr] = [Number(deutsch[1]), Number(deutsch[2]), Number(deutsch[3])];
    if (jahr < 100) jahr += 2000;
  } else {
    throw new HqFehler("eingabe", `${feld} „${text}“ nicht verstanden. Erwartet: 27.12.2026 oder 2026-12-27.`);
  }
  const probe = new Date(Date.UTC(jahr, monat - 1, tag));
  if (probe.getUTCFullYear() !== jahr || probe.getUTCMonth() !== monat - 1 || probe.getUTCDate() !== tag) {
    throw new HqFehler("eingabe", `${feld} „${text}“ gibt es nicht.`);
  }
  return `${jahr}-${String(monat).padStart(2, "0")}-${String(tag).padStart(2, "0")}`;
}

/**
 * Liest einen Geldbetrag in Euro und gibt Cent zurück. Versteht 7, 7,5, 7.50,
 * 1.234,56 und 1,234.56, auch mit Euro-Zeichen. Negative Beträge gibt es
 * nicht: Ob etwas dazukommt oder abgeht, sagt das Ereignis.
 */
export function euroZuCent(wert: unknown, feld = "Betrag"): number {
  if (typeof wert === "number") {
    if (!Number.isFinite(wert) || wert < 0) throw new HqFehler("eingabe", `${feld} muss eine Zahl ab 0 sein.`);
    return Math.round(wert * 100);
  }
  const text = String(wert ?? "")
    .replace(/eur|€|\s|\u00a0/gi, "")
    .trim();
  if (!text) return 0;
  const unklar = () => new HqFehler("eingabe", `${feld} „${String(wert).trim()}“ nicht verstanden. Beispiel: 7,00`);
  if (!/^\d[\d.,]*\d$|^\d$/.test(text)) throw unklar();

  const kommas = text.split(",").length - 1;
  const punkte = text.split(".").length - 1;
  // Welches Zeichen trennt die Cent ab? Stehen beide da, ist es das letzte.
  let dezimal = "";
  if (kommas && punkte) dezimal = text.lastIndexOf(",") > text.lastIndexOf(".") ? "," : ".";
  else if (kommas === 1) {
    const danach = text.length - text.indexOf(",") - 1;
    // „7,123“ kann sieben Euro oder siebentausend heißen: lieber nachfragen als raten.
    if (danach > 2) throw unklar();
    dezimal = ",";
  } else if (punkte === 1 && text.length - text.indexOf(".") - 1 <= 2) dezimal = ".";

  let ganze = text;
  let bruch = "";
  if (dezimal) {
    if (text.indexOf(dezimal) !== text.lastIndexOf(dezimal)) throw unklar();
    ganze = text.slice(0, text.indexOf(dezimal));
    bruch = text.slice(text.indexOf(dezimal) + 1);
    if (!/^\d{1,2}$/.test(bruch)) throw unklar();
  }
  // Was jetzt noch an Zeichen übrig ist, trennt Tausender: immer Dreiergruppen.
  if (/[.,]/.test(ganze) && !/^\d{1,3}(?:\.\d{3})+$|^\d{1,3}(?:,\d{3})+$/.test(ganze)) throw unklar();
  ganze = ganze.replace(/[.,]/g, "");
  return Number(ganze) * 100 + Number(bruch.padEnd(2, "0"));
}

function prozentAus(wert: unknown): number {
  if (typeof wert === "number") return wert;
  const text = String(wert ?? "")
    .replace(/%|\s/g, "")
    .replace(",", ".");
  return text ? Number(text) : Number.NaN;
}

function variante(wert: unknown): PartnerVariante {
  const text = String(wert ?? "")
    .trim()
    .toUpperCase();
  const buchstabe = text.replace(/^VARIANTE\s*/, "").charAt(0);
  if (!(PARTNER_VARIANTEN as readonly string[]).includes(buchstabe)) {
    throw new HqFehler("eingabe", "Die Variante muss A (eigene App) oder B (Bereich in der gemeinsamen App) sein.");
  }
  return buchstabe as PartnerVariante;
}

function partnerStatus(wert: unknown): PartnerStatus {
  const text = String(wert ?? "").trim();
  const treffer = PARTNER_STATUS.find((status) => status.toLowerCase() === text.toLowerCase());
  if (!treffer) throw new HqFehler("eingabe", `Den Status „${text}“ gibt es nicht. Erlaubt: ${PARTNER_STATUS.join(", ")}.`);
  return treffer;
}

function ereignis(wert: unknown): VerkaufEreignis {
  const text = String(wert ?? "")
    .trim()
    .toLowerCase()
    .replace(/ae/g, "ä")
    .replace(/ue/g, "ü");
  const treffer = VERKAUF_EREIGNISSE.find((eintrag) => eintrag.toLowerCase() === text);
  if (!treffer) {
    throw new HqFehler("eingabe", `Das Ereignis „${String(wert ?? "").trim()}“ gibt es nicht. Erlaubt: ${VERKAUF_EREIGNISSE.join(", ")}.`);
  }
  return treffer;
}

// ---------- Partner ----------

export interface PartnerEingabe {
  name?: unknown;
  variante?: unknown;
  lead_id?: unknown;
  start?: unknown;
  anteil_partner_prozent?: unknown;
  status?: unknown;
  notiz?: unknown;
}

export type PartnerZeile = Partner & { lead_name: string | null };

const PARTNER_FELDER =
  "p.id, p.branche, p.name, p.variante, p.lead_id, p.start, p.anteil_partner_prozent, p.status, p.notiz, p.erstellt, p.geaendert";

export function lesePartnerListe(branche: string): PartnerZeile[] {
  return datenbank(branche)
    .prepare(`SELECT ${PARTNER_FELDER}, l.name AS lead_name FROM partners p LEFT JOIN leads l ON l.id = p.lead_id ORDER BY p.name COLLATE NOCASE`)
    .all() as unknown as PartnerZeile[];
}

export function lesePartner(branche: string, id: number): PartnerZeile {
  const zeile = datenbank(branche)
    .prepare(`SELECT ${PARTNER_FELDER}, l.name AS lead_name FROM partners p LEFT JOIN leads l ON l.id = p.lead_id WHERE p.id = ?`)
    .get(id) as unknown as PartnerZeile | undefined;
  if (!zeile) throw new HqFehler("nicht_gefunden", `Den Partner ${id} gibt es in der Branche „${branche}“ nicht.`);
  return zeile;
}

function pruefePartner(branche: string, eingabe: PartnerEingabe, bisher?: Partner) {
  const db = datenbank(branche);
  const name = eingabe.name === undefined ? (bisher?.name ?? "") : String(eingabe.name).trim();
  if (!name) throw new HqFehler("eingabe", "Der Name des Partners fehlt.");
  if (name.length > 200) throw new HqFehler("eingabe", "Der Name ist zu lang.");
  const gleich = db.prepare("SELECT id FROM partners WHERE name = ? COLLATE NOCASE").get(name) as { id: number } | undefined;
  if (gleich && gleich.id !== bisher?.id) {
    throw new HqFehler("doppelt", `Einen Partner mit dem Namen „${name}“ gibt es in dieser Branche schon.`);
  }

  // Ohne Angabe gilt bei einem neuen Partner die Vorgabe der Branche, falls sie eine hat.
  const vorgabe = bisher?.anteil_partner_prozent ?? ladePaket(branche).umsatzanteil_partner_prozent;
  const anteilAngabe = eingabe.anteil_partner_prozent;
  const ohneAngabe = anteilAngabe === undefined || anteilAngabe === null || String(anteilAngabe).trim() === "";
  if (ohneAngabe && vorgabe === null) throw new HqFehler("eingabe", "Der Umsatzanteil des Partners in Prozent fehlt.");
  const anteil = ohneAngabe ? (vorgabe as number) : prozentAus(anteilAngabe);
  if (!Number.isFinite(anteil) || anteil < 0 || anteil > 100) {
    throw new HqFehler("eingabe", "Der Umsatzanteil des Partners muss zwischen 0 und 100 Prozent liegen.");
  }

  let leadId = bisher?.lead_id ?? null;
  if (eingabe.lead_id !== undefined) {
    leadId = eingabe.lead_id === null || eingabe.lead_id === "" ? null : Number(eingabe.lead_id);
    if (leadId !== null && !db.prepare("SELECT id FROM leads WHERE id = ?").get(leadId)) {
      throw new HqFehler("nicht_gefunden", `Den Lead ${String(eingabe.lead_id)} gibt es in der Branche „${branche}“ nicht.`);
    }
  }

  return {
    name,
    variante: eingabe.variante === undefined ? (bisher?.variante ?? variante("")) : variante(eingabe.variante),
    lead_id: leadId,
    start: eingabe.start === undefined ? (bisher?.start ?? "") : datumAus(eingabe.start, "Start", ""),
    anteil_partner_prozent: Math.round(anteil * 100) / 100,
    status: eingabe.status === undefined || eingabe.status === "" ? (bisher?.status ?? "aktiv") : partnerStatus(eingabe.status),
    notiz: eingabe.notiz === undefined ? (bisher?.notiz ?? "") : String(eingabe.notiz).trim(),
  };
}

export function legePartnerAn(branche: string, eingabe: PartnerEingabe, wer: Wer): PartnerZeile {
  nurMensch(wer.agent);
  ladePaket(branche);
  const db = datenbank(branche);
  const daten = pruefePartner(branche, eingabe);
  const zeit = jetzt();
  const ergebnis = db
    .prepare(
      "INSERT INTO partners (name, branche, variante, lead_id, start, anteil_partner_prozent, status, notiz, erstellt, geaendert) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .run(daten.name, branche, daten.variante, daten.lead_id, daten.start, daten.anteil_partner_prozent, daten.status, daten.notiz, zeit, zeit);
  protokolliere(db, {
    agent: wer.agent,
    aktion: "Partner angelegt",
    details: `${daten.name}, Variante ${daten.variante}, Umsatzanteil ${daten.anteil_partner_prozent} %`,
    leadId: daten.lead_id,
  });
  return lesePartner(branche, Number(ergebnis.lastInsertRowid));
}

export function aenderePartner(branche: string, id: number, aenderung: PartnerEingabe, wer: Wer): PartnerZeile {
  nurMensch(wer.agent);
  const db = datenbank(branche);
  const bisher = lesePartner(branche, id);
  const daten = pruefePartner(branche, aenderung, bisher);
  db.prepare(
    "UPDATE partners SET name = ?, variante = ?, lead_id = ?, start = ?, anteil_partner_prozent = ?, status = ?, notiz = ?, geaendert = ? WHERE id = ?",
  ).run(daten.name, daten.variante, daten.lead_id, daten.start, daten.anteil_partner_prozent, daten.status, daten.notiz, jetzt(), id);
  const geaendert = (Object.keys(daten) as (keyof typeof daten)[]).filter((feld) => daten[feld] !== bisher[feld]);
  if (geaendert.length) {
    protokolliere(db, { agent: wer.agent, aktion: "Partner geändert", details: `${daten.name}: ${geaendert.join(", ")}`, leadId: daten.lead_id });
  }
  return lesePartner(branche, id);
}

/** Löscht einen Partner, solange keine Verkäufe an ihm hängen. */
export function loeschePartner(branche: string, id: number, wer: Wer): void {
  nurMensch(wer.agent);
  const db = datenbank(branche);
  const partner = lesePartner(branche, id);
  const { anzahl } = db.prepare("SELECT COUNT(*) AS anzahl FROM sales WHERE partner_id = ?").get(id) as { anzahl: number };
  if (anzahl > 0) {
    throw new HqFehler("hat_verkaeufe", `Zu „${partner.name}“ gibt es ${anzahl} Verkaufszeilen. Setze den Status auf „beendet“, statt zu löschen.`);
  }
  db.prepare("DELETE FROM partners WHERE id = ?").run(id);
  protokolliere(db, { agent: wer.agent, aktion: "Partner gelöscht", details: partner.name });
}

// ---------- Verkäufe ----------

export interface VerkaufEingabe {
  partner_id?: unknown;
  stufe?: unknown;
  ereignis?: unknown;
  anzahl?: unknown;
  /** Beträge in Euro, für die ganze Zeile. */
  brutto?: unknown;
  gebuehr?: unknown;
  /** Nur angeben, wenn die Werte vom Zahlungsanbieter kommen. Sonst wird gerechnet. */
  netto?: unknown;
  anteil_partner?: unknown;
  unser_anteil?: unknown;
  datum?: unknown;
  zahlungsanbieter?: unknown;
  externe_id?: unknown;
  notiz?: unknown;
}

export type VerkaufZeile = Verkauf & { partner_name: string };

const VERKAUF_FELDER =
  "s.id, s.branche, s.partner_id, s.stufe, s.zahlungsanbieter, s.ereignis, s.anzahl, s.brutto_cent, s.gebuehr_cent, s.netto_cent, s.anteil_partner_cent, s.unser_anteil_cent, s.datum, s.externe_id, s.herkunft, s.notiz, s.erstellt";

export function leseVerkaeufe(branche: string): VerkaufZeile[] {
  return datenbank(branche)
    .prepare(`SELECT ${VERKAUF_FELDER}, p.name AS partner_name FROM sales s JOIN partners p ON p.id = s.partner_id ORDER BY s.datum DESC, s.id DESC`)
    .all() as unknown as VerkaufZeile[];
}

const angegeben = (wert: unknown) => wert !== undefined && wert !== null && String(wert).trim() !== "";

/**
 * Rechnet eine Zeile durch: netto = brutto − Zahlungsgebühr, davon der Anteil
 * des Partners in Prozent, der Rest ist unser Anteil. Eine Kündigung trägt
 * kein Geld.
 */
export function rechneVerkauf(
  eingabe: Pick<VerkaufEingabe, "brutto" | "gebuehr" | "netto" | "anteil_partner" | "unser_anteil">,
  art: VerkaufEreignis,
  anteilPartnerProzent: number,
): Pick<Verkauf, "brutto_cent" | "gebuehr_cent" | "netto_cent" | "anteil_partner_cent" | "unser_anteil_cent"> {
  if (art === "Kündigung") {
    return { brutto_cent: 0, gebuehr_cent: 0, netto_cent: 0, anteil_partner_cent: 0, unser_anteil_cent: 0 };
  }
  const brutto = euroZuCent(eingabe.brutto, "Der Betrag brutto");
  const gebuehr = euroZuCent(eingabe.gebuehr, "Die Zahlungsgebühr");
  if (gebuehr > brutto) throw new HqFehler("eingabe", "Die Zahlungsgebühr kann nicht höher sein als der Betrag.");
  const netto = angegeben(eingabe.netto) ? euroZuCent(eingabe.netto, "Netto") : brutto - gebuehr;
  const anteilPartner = angegeben(eingabe.anteil_partner)
    ? euroZuCent(eingabe.anteil_partner, "Der Anteil des Partners")
    : Math.round((netto * anteilPartnerProzent) / 100);
  const unserAnteil = angegeben(eingabe.unser_anteil) ? euroZuCent(eingabe.unser_anteil, "Unser Anteil") : netto - anteilPartner;
  if (netto > brutto || anteilPartner + unserAnteil > netto) {
    throw new HqFehler("eingabe", "Die Beträge passen nicht zusammen: netto und die beiden Anteile dürfen den Betrag brutto nicht übersteigen.");
  }
  return { brutto_cent: brutto, gebuehr_cent: gebuehr, netto_cent: netto, anteil_partner_cent: anteilPartner, unser_anteil_cent: unserAnteil };
}

export function trageVerkaufEin(branche: string, eingabe: VerkaufEingabe, wer: Wer): VerkaufZeile {
  nurMensch(wer.agent);
  ladePaket(branche);
  const db = datenbank(branche);
  const partner = lesePartner(branche, Number(eingabe.partner_id));
  const art = ereignis(eingabe.ereignis);
  const stufe = String(eingabe.stufe ?? "").trim();
  if (!stufe) throw new HqFehler("eingabe", "Die Stufe fehlt.");
  if (stufe.length > 60) throw new HqFehler("eingabe", "Die Stufe ist zu lang.");
  const anzahl = angegeben(eingabe.anzahl) ? Number(eingabe.anzahl) : 1;
  if (!Number.isInteger(anzahl) || anzahl < 1 || anzahl > 100_000) {
    throw new HqFehler("eingabe", "Die Anzahl muss eine ganze Zahl ab 1 sein.");
  }
  const datum = datumAus(eingabe.datum, "Datum", ortsdatum());
  const externeId = angegeben(eingabe.externe_id) ? String(eingabe.externe_id).trim() : null;
  if (externeId && db.prepare("SELECT id FROM sales WHERE externe_id = ?").get(externeId)) {
    throw new HqFehler("doppelt", `Die Zeile mit der externen ID „${externeId}“ ist schon eingetragen.`);
  }
  const geld = rechneVerkauf(eingabe, art, partner.anteil_partner_prozent);

  const ergebnis = db
    .prepare(
      `INSERT INTO sales (partner_id, branche, stufe, zahlungsanbieter, ereignis, anzahl, brutto_cent, gebuehr_cent, netto_cent,
         anteil_partner_cent, unser_anteil_cent, datum, externe_id, herkunft, notiz, erstellt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      partner.id,
      branche,
      stufe,
      String(eingabe.zahlungsanbieter ?? "").trim(),
      art,
      anzahl,
      geld.brutto_cent,
      geld.gebuehr_cent,
      geld.netto_cent,
      geld.anteil_partner_cent,
      geld.unser_anteil_cent,
      datum,
      externeId,
      wer.herkunft ?? wer.agent,
      String(eingabe.notiz ?? "").trim(),
      jetzt(),
    );
  if (wer.herkunft !== "import") {
    protokolliere(db, {
      agent: wer.agent,
      aktion: "Verkauf eingetragen",
      details: `${partner.name}, ${stufe}: ${anzahl} × ${art}, ${(geld.brutto_cent / 100).toFixed(2)} € brutto`,
    });
  }
  return db
    .prepare(`SELECT ${VERKAUF_FELDER}, p.name AS partner_name FROM sales s JOIN partners p ON p.id = s.partner_id WHERE s.id = ?`)
    .get(Number(ergebnis.lastInsertRowid)) as unknown as VerkaufZeile;
}

export function loescheVerkauf(branche: string, id: number, wer: Wer): void {
  nurMensch(wer.agent);
  const db = datenbank(branche);
  const zeile = db
    .prepare(`SELECT ${VERKAUF_FELDER}, p.name AS partner_name FROM sales s JOIN partners p ON p.id = s.partner_id WHERE s.id = ?`)
    .get(id) as unknown as VerkaufZeile | undefined;
  if (!zeile) throw new HqFehler("nicht_gefunden", `Die Verkaufszeile ${id} gibt es in der Branche „${branche}“ nicht.`);
  db.prepare("DELETE FROM sales WHERE id = ?").run(id);
  protokolliere(db, {
    agent: wer.agent,
    aktion: "Verkauf gelöscht",
    details: `${zeile.partner_name}, ${zeile.stufe}: ${zeile.anzahl} × ${zeile.ereignis} vom ${zeile.datum}`,
  });
}

// ---------- Auswertung über alle Branchen ----------

export interface VerkaufFilter {
  branche?: string;
  /** Nur zusammen mit „branche“: die Nummer des Partners in dieser Branche. */
  partner_id?: number;
  stufe?: string;
  /** Zeitraum, beide Tage eingeschlossen, als JJJJ-MM-TT. */
  von?: string;
  bis?: string;
  /** Der heutige Tag aus Sicht des Betrachters; bestimmt den Verlauf der letzten zwölf Monate. */
  heute?: string;
}

export interface Summen {
  umsatz_cent: number;
  gebuehr_cent: number;
  anteil_partner_cent: number;
  unser_anteil_cent: number;
  kaeufe: number;
  verlaengerungen: number;
  kuendigungen: number;
  erstattungen: number;
}

export interface VerkaufAuswertung {
  gesamt: Summen & { partner_aktiv: number; partner_a: number; partner_b: number; aktive_abos: number };
  nach_branche: { branche: string; markenname: string; partner_aktiv: number; aktive_abos: number; umsatz_cent: number; unser_anteil_cent: number }[];
  nach_partner: {
    branche: string;
    partner_id: number;
    name: string;
    variante: PartnerVariante;
    status: PartnerStatus;
    aktive_abos: number;
    umsatz_cent: number;
    anteil_partner_cent: number;
    unser_anteil_cent: number;
  }[];
  nach_stufe: { stufe: string; aktive_abos: number; umsatz_cent: number; unser_anteil_cent: number }[];
  verlauf: { monat: string; umsatz_cent: number; unser_anteil_cent: number; neue_abos: number; kuendigungen: number }[];
  partner: PartnerZeile[];
  verkaeufe: VerkaufZeile[];
  verkaeufe_gesamt: number;
  auswahl: {
    branchen: { id: string; markenname: string }[];
    partner: { branche: string; id: number; name: string }[];
    stufen: string[];
  };
}

const leereSummen = (): Summen => ({
  umsatz_cent: 0,
  gebuehr_cent: 0,
  anteil_partner_cent: 0,
  unser_anteil_cent: 0,
  kaeufe: 0,
  verlaengerungen: 0,
  kuendigungen: 0,
  erstattungen: 0,
});

/** Zählt eine Zeile in die Summen: Erstattungen ziehen ab, Kündigungen tragen kein Geld. */
function zaehle(summen: Summen, zeile: Verkauf): void {
  const richtung = zeile.ereignis === "Erstattung" ? -1 : 1;
  summen.umsatz_cent += richtung * zeile.brutto_cent;
  summen.anteil_partner_cent += richtung * zeile.anteil_partner_cent;
  summen.unser_anteil_cent += richtung * zeile.unser_anteil_cent;
  summen.gebuehr_cent += zeile.gebuehr_cent;
  if (zeile.ereignis === "Kauf") summen.kaeufe += zeile.anzahl;
  else if (zeile.ereignis === "Verlängerung") summen.verlaengerungen += zeile.anzahl;
  else if (zeile.ereignis === "Kündigung") summen.kuendigungen += zeile.anzahl;
  else summen.erstattungen += zeile.anzahl;
}

/** Die letzten Monate bis zum Monat von „heute“, älteste zuerst, als JJJJ-MM. */
export function letzteMonate(heute: string, anzahl = 12): string[] {
  const jahr = Number(heute.slice(0, 4));
  const monat = Number(heute.slice(5, 7));
  return Array.from({ length: anzahl }, (_, i) => {
    const d = new Date(Date.UTC(jahr, monat - 1 - (anzahl - 1 - i), 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/**
 * Rechnet Partner, Abos und Umsatz über alle Branchen zusammen.
 *
 * Umsatz = Käufe und Verlängerungen minus Erstattungen, jeweils brutto.
 * Aktive Abos = Käufe minus Kündigungen bis zum Ende des Zeitraums.
 * Der Verlauf zeigt immer die letzten zwölf Monate.
 */
export function werteVerkaeufeAus(filter: VerkaufFilter = {}): VerkaufAuswertung {
  const pakete = listePakete().filter((paket) => paket.gueltig);
  if (filter.branche && !pakete.some((paket) => paket.id === filter.branche)) {
    throw new HqFehler("paket_unbekannt", `Die Branche „${filter.branche}“ gibt es nicht.`);
  }
  const von = filter.von ? datumAus(filter.von, "Von") : "";
  const bis = filter.bis ? datumAus(filter.bis, "Bis") : "";
  const heute = filter.heute ? datumAus(filter.heute, "Heute") : ortsdatum();
  const monate = letzteMonate(heute);

  const allePartner: PartnerZeile[] = [];
  const alleVerkaeufe: VerkaufZeile[] = [];
  const stufenFolge: string[] = [];
  for (const paket of pakete) {
    allePartner.push(...lesePartnerListe(paket.id));
    alleVerkaeufe.push(...leseVerkaeufe(paket.id));
    for (const stufe of ladePaket(paket.id).stufen) if (!stufenFolge.includes(stufe)) stufenFolge.push(stufe);
  }
  for (const zeile of alleVerkaeufe) if (!stufenFolge.includes(zeile.stufe)) stufenFolge.push(zeile.stufe);

  const passtPartner = (branche: string, id: number) =>
    (!filter.branche || branche === filter.branche) && (filter.partner_id === undefined || (branche === filter.branche && id === filter.partner_id));
  const partner = allePartner.filter((eintrag) => passtPartner(eintrag.branche, eintrag.id));
  // Ohne Zeitraum: nach Branche, Partner und Stufe gefiltert.
  const zeilen = alleVerkaeufe.filter(
    (zeile) => passtPartner(zeile.branche, zeile.partner_id) && (!filter.stufe || zeile.stufe === filter.stufe),
  );
  const imZeitraum = zeilen.filter((zeile) => (!von || zeile.datum >= von) && (!bis || zeile.datum <= bis));

  // Aktive Abos: je Partner und Stufe Käufe minus Kündigungen, nie unter null.
  const stand = new Map<string, { branche: string; partner_id: number; stufe: string; abos: number }>();
  for (const zeile of zeilen) {
    if (bis && zeile.datum > bis) continue;
    if (zeile.ereignis !== "Kauf" && zeile.ereignis !== "Kündigung") continue;
    const schluessel = `${zeile.branche}\n${zeile.partner_id}\n${zeile.stufe}`;
    const eintrag = stand.get(schluessel) ?? { branche: zeile.branche, partner_id: zeile.partner_id, stufe: zeile.stufe, abos: 0 };
    eintrag.abos += zeile.ereignis === "Kauf" ? zeile.anzahl : -zeile.anzahl;
    stand.set(schluessel, eintrag);
  }
  const abos = [...stand.values()].map((eintrag) => ({ ...eintrag, abos: Math.max(0, eintrag.abos) }));
  const abosWo = (passt: (eintrag: (typeof abos)[number]) => boolean) => abos.filter(passt).reduce((summe, eintrag) => summe + eintrag.abos, 0);

  const summen = leereSummen();
  for (const zeile of imZeitraum) zaehle(summen, zeile);
  const summenWo = (passt: (zeile: VerkaufZeile) => boolean) => {
    const ergebnis = leereSummen();
    for (const zeile of imZeitraum) if (passt(zeile)) zaehle(ergebnis, zeile);
    return ergebnis;
  };

  const aktiv = partner.filter((eintrag) => eintrag.status === "aktiv");

  const nachBranche = pakete
    .filter((paket) => !filter.branche || paket.id === filter.branche)
    .map((paket) => {
      const teil = summenWo((zeile) => zeile.branche === paket.id);
      return {
        branche: paket.id,
        markenname: paket.markenname,
        partner_aktiv: aktiv.filter((eintrag) => eintrag.branche === paket.id).length,
        aktive_abos: abosWo((eintrag) => eintrag.branche === paket.id),
        umsatz_cent: teil.umsatz_cent,
        unser_anteil_cent: teil.unser_anteil_cent,
      };
    });

  const nachPartner = partner.map((eintrag) => {
    const teil = summenWo((zeile) => zeile.branche === eintrag.branche && zeile.partner_id === eintrag.id);
    return {
      branche: eintrag.branche,
      partner_id: eintrag.id,
      name: eintrag.name,
      variante: eintrag.variante,
      status: eintrag.status,
      aktive_abos: abosWo((stand) => stand.branche === eintrag.branche && stand.partner_id === eintrag.id),
      umsatz_cent: teil.umsatz_cent,
      anteil_partner_cent: teil.anteil_partner_cent,
      unser_anteil_cent: teil.unser_anteil_cent,
    };
  });

  const benutzteStufen = new Set([...zeilen.map((zeile) => zeile.stufe)]);
  const nachStufe = stufenFolge
    .filter((stufe) => benutzteStufen.has(stufe))
    .map((stufe) => {
      const teil = summenWo((zeile) => zeile.stufe === stufe);
      return {
        stufe,
        aktive_abos: abosWo((eintrag) => eintrag.stufe === stufe),
        umsatz_cent: teil.umsatz_cent,
        unser_anteil_cent: teil.unser_anteil_cent,
      };
    });

  const verlauf = monate.map((monat) => {
    const teil = leereSummen();
    for (const zeile of zeilen) if (zeile.datum.startsWith(monat)) zaehle(teil, zeile);
    return { monat, umsatz_cent: teil.umsatz_cent, unser_anteil_cent: teil.unser_anteil_cent, neue_abos: teil.kaeufe, kuendigungen: teil.kuendigungen };
  });

  const sortiert = [...imZeitraum].sort((a, b) => (a.datum === b.datum ? b.erstellt.localeCompare(a.erstellt) : b.datum.localeCompare(a.datum)));

  return {
    gesamt: {
      ...summen,
      partner_aktiv: aktiv.length,
      partner_a: aktiv.filter((eintrag) => eintrag.variante === "A").length,
      partner_b: aktiv.filter((eintrag) => eintrag.variante === "B").length,
      aktive_abos: abosWo(() => true),
    },
    nach_branche: nachBranche,
    nach_partner: nachPartner,
    nach_stufe: nachStufe,
    verlauf,
    partner: allePartner,
    verkaeufe: sortiert.slice(0, 100),
    verkaeufe_gesamt: sortiert.length,
    auswahl: {
      branchen: pakete.map((paket) => ({ id: paket.id, markenname: paket.markenname })),
      partner: allePartner.map((eintrag) => ({ branche: eintrag.branche, id: eintrag.id, name: eintrag.name })),
      stufen: stufenFolge,
    },
  };
}
