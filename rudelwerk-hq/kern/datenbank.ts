import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { aktivesPaket, ladePaket } from "./pakete.ts";
import { datenOrdner } from "./pfade.ts";
import {
  FREIGABE_STATUS,
  LEAD_STATUS,
  NACHRICHT_ARTEN,
  NACHRICHT_STATUS,
  PARTNER_STATUS,
  PARTNER_VARIANTEN,
  PRIORITAETEN,
  VERKAUF_EREIGNISSE,
} from "./typen.ts";

export type Datenbank = DatabaseSync;

const werte = (liste: readonly string[]) => liste.map((wert) => `'${wert.replaceAll("'", "''")}'`).join(", ");

/** Version 1 des Schemas. Spätere Änderungen kommen als weitere Schritte dazu. */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  marke TEXT NOT NULL DEFAULT '',
  land TEXT NOT NULL DEFAULT '',
  kanal_reichweite TEXT NOT NULL DEFAULT '',
  online_angebot TEXT NOT NULL DEFAULT '',
  website TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  kontakt_hinweis TEXT NOT NULL DEFAULT '',
  quelle_url TEXT NOT NULL DEFAULT '',
  prioritaet TEXT NOT NULL DEFAULT 'B' CHECK (prioritaet IN (${werte(PRIORITAETEN)})),
  status TEXT NOT NULL DEFAULT 'Neu' CHECK (status IN (${werte(LEAD_STATUS)})),
  notiz TEXT NOT NULL DEFAULT '',
  herkunft TEXT NOT NULL DEFAULT '',
  angeschrieben_am TEXT,
  antwort_am TEXT,
  gespraech_am TEXT,
  erstellt TEXT NOT NULL,
  geaendert TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS leads_status ON leads (status);
CREATE INDEX IF NOT EXISTS leads_email ON leads (email);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  lead_id INTEGER NOT NULL REFERENCES leads (id) ON DELETE CASCADE,
  art TEXT NOT NULL CHECK (art IN (${werte(NACHRICHT_ARTEN)})),
  betreff TEXT NOT NULL DEFAULT '',
  entwurfstext TEXT NOT NULL DEFAULT '',
  gmail_draft_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'Entwurf' CHECK (status IN (${werte(NACHRICHT_STATUS)})),
  agent TEXT NOT NULL DEFAULT '',
  erstellt TEXT NOT NULL,
  geaendert TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_lead ON messages (lead_id);

CREATE TABLE IF NOT EXISTS approvals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  was TEXT NOT NULL,
  agent TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'offen' CHECK (status IN (${werte(FREIGABE_STATUS)})),
  lead_id INTEGER REFERENCES leads (id) ON DELETE CASCADE,
  message_id INTEGER REFERENCES messages (id) ON DELETE CASCADE,
  erstellt TEXT NOT NULL,
  entschieden TEXT
);
CREATE INDEX IF NOT EXISTS approvals_status ON approvals (status);

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  agent TEXT NOT NULL,
  aktion TEXT NOT NULL,
  details TEXT NOT NULL DEFAULT '',
  lead_id INTEGER REFERENCES leads (id) ON DELETE SET NULL,
  zeit TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_log_zeit ON activity_log (zeit);

CREATE TABLE IF NOT EXISTS blocklist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  eintrag TEXT NOT NULL UNIQUE,
  art TEXT NOT NULL CHECK (art IN ('email', 'domain')),
  grund TEXT NOT NULL DEFAULT '',
  datum TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS partners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  branche TEXT NOT NULL,
  variante TEXT NOT NULL CHECK (variante IN (${werte(PARTNER_VARIANTEN)})),
  lead_id INTEGER REFERENCES leads (id) ON DELETE SET NULL,
  start TEXT NOT NULL DEFAULT '',
  anteil_partner_prozent REAL NOT NULL CHECK (anteil_partner_prozent BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'aktiv' CHECK (status IN (${werte(PARTNER_STATUS)})),
  notiz TEXT NOT NULL DEFAULT '',
  erstellt TEXT NOT NULL,
  geaendert TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS partners_name ON partners (name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS sales (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  partner_id INTEGER NOT NULL REFERENCES partners (id) ON DELETE RESTRICT,
  branche TEXT NOT NULL,
  stufe TEXT NOT NULL,
  zahlungsanbieter TEXT NOT NULL DEFAULT '',
  ereignis TEXT NOT NULL CHECK (ereignis IN (${werte(VERKAUF_EREIGNISSE)})),
  anzahl INTEGER NOT NULL DEFAULT 1 CHECK (anzahl > 0),
  brutto_cent INTEGER NOT NULL DEFAULT 0,
  gebuehr_cent INTEGER NOT NULL DEFAULT 0,
  netto_cent INTEGER NOT NULL DEFAULT 0,
  anteil_partner_cent INTEGER NOT NULL DEFAULT 0,
  unser_anteil_cent INTEGER NOT NULL DEFAULT 0,
  datum TEXT NOT NULL,
  externe_id TEXT,
  herkunft TEXT NOT NULL DEFAULT '',
  notiz TEXT NOT NULL DEFAULT '',
  erstellt TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sales_datum ON sales (datum);
CREATE INDEX IF NOT EXISTS sales_partner ON sales (partner_id);
CREATE UNIQUE INDEX IF NOT EXISTS sales_externe_id ON sales (externe_id) WHERE externe_id IS NOT NULL;
`;

const offen = new Map<string, DatabaseSync>();

/** Pfad der Datenbank eines Pakets. Jede Branche hat ihre eigene Datei. */
export function datenbankDatei(paketId: string): string {
  return path.join(datenOrdner(), `${paketId}.sqlite`);
}

/**
 * Öffnet die Datenbank eines Pakets (ohne Angabe: des aktiven) und legt die
 * Tabellen an, falls sie fehlen.
 */
export function datenbank(paketId: string = aktivesPaket()): DatabaseSync {
  ladePaket(paketId);
  const datei = datenbankDatei(paketId);
  const bekannt = offen.get(datei);
  if (bekannt) return bekannt;

  fs.mkdirSync(path.dirname(datei), { recursive: true });
  const db = new DatabaseSync(datei);
  // Dashboard und Werkzeuge greifen gleichzeitig zu: Mitschreibprotokoll und
  // Wartezeit statt sofortigem Fehler.
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  offen.set(datei, db);
  return db;
}

/** Schließt alle offenen Datenbanken (für Tests und beim Beenden). */
export function schliesseAlle(): void {
  for (const db of offen.values()) {
    try {
      db.close();
    } catch {
      // schon geschlossen
    }
  }
  offen.clear();
}

/** Führt mehrere Schritte gemeinsam aus: alles oder nichts. */
export function gemeinsam<T>(db: DatabaseSync, schritte: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const ergebnis = schritte();
    db.exec("COMMIT");
    return ergebnis;
  } catch (fehler) {
    db.exec("ROLLBACK");
    throw fehler;
  }
}

/** Zeitstempel in Weltzeit, wie er in allen Tabellen steht. */
export function jetzt(): string {
  return new Date().toISOString();
}

/** Beginn des heutigen Tages (Ortszeit des Rechners) als Zeitstempel. */
export function tagesbeginn(datum: Date = new Date()): string {
  return new Date(datum.getFullYear(), datum.getMonth(), datum.getDate()).toISOString();
}

/** Beginn der laufenden Woche: Montag, 0 Uhr Ortszeit. */
export function wochenbeginn(datum: Date = new Date()): string {
  const tageSeitMontag = (datum.getDay() + 6) % 7;
  return new Date(datum.getFullYear(), datum.getMonth(), datum.getDate() - tageSeitMontag).toISOString();
}
