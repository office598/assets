import fs from "node:fs";
import path from "node:path";
import { branchenOrdner, datenOrdner } from "./pfade.ts";
import { HqFehler } from "./typen.ts";

/** Inhalt einer branche.json, ergänzt um den Ordnernamen als Kennung. */
export interface Branche {
  id: string;
  markenname: string;
  farben: { primaer: string; akzent: string; hintergrund: string };
  zielgruppe: string;
  laender: string[];
  suchbegriffe: string[];
  prioritaet_regeln: { A: string; B: string; C: string };
  absender_adresse: string;
  termin_link: string;
  /** Freiwillig: die Abo-Stufen der Branche, als Vorschläge beim Eintragen von Verkäufen. */
  stufen: string[];
  /** Freiwillig: der übliche Umsatzanteil eines Partners in Prozent, als Vorgabe beim Anlegen. */
  umsatzanteil_partner_prozent: number | null;
}

export interface PaketEintrag {
  id: string;
  gueltig: boolean;
  markenname: string;
  fehler: string | null;
}

/** Die leere Schablone ist kein wählbares Paket. */
export const VORLAGE = "vorlage";

const KENNUNG = /^[a-z0-9][a-z0-9-]{0,40}$/;
const FARBE = /^#[0-9a-f]{6}$/i;

function text(wert: unknown, feld: string, pflicht = false): string {
  if (wert === undefined || wert === null) wert = "";
  if (typeof wert !== "string") throw new Error(`„${feld}“ muss ein Text sein.`);
  if (pflicht && !wert.trim()) throw new Error(`„${feld}“ fehlt.`);
  return wert.trim();
}

function liste(wert: unknown, feld: string): string[] {
  if (wert === undefined || wert === null) return [];
  if (!Array.isArray(wert) || wert.some((eintrag) => typeof eintrag !== "string")) {
    throw new Error(`„${feld}“ muss eine Liste von Texten sein.`);
  }
  return (wert as string[]).map((eintrag) => eintrag.trim()).filter(Boolean);
}

function farbe(wert: unknown, feld: string, ersatz: string): string {
  if (wert === undefined || wert === null || wert === "") return ersatz;
  if (typeof wert !== "string" || !FARBE.test(wert)) {
    throw new Error(`„${feld}“ muss eine Farbe in der Form #rrggbb sein.`);
  }
  return wert.toLowerCase();
}

function prozent(wert: unknown, feld: string): number | null {
  if (wert === undefined || wert === null || wert === "") return null;
  if (typeof wert !== "number" || !Number.isFinite(wert) || wert < 0 || wert > 100) {
    throw new Error(`„${feld}“ muss eine Zahl zwischen 0 und 100 sein.`);
  }
  return wert;
}

function objekt(wert: unknown): Record<string, unknown> {
  return wert && typeof wert === "object" && !Array.isArray(wert) ? (wert as Record<string, unknown>) : {};
}

/** Prüft den Inhalt einer branche.json und füllt fehlende Angaben auf. */
export function pruefeBranche(id: string, roh: unknown): Branche {
  if (!roh || typeof roh !== "object" || Array.isArray(roh)) {
    throw new Error("branche.json muss ein Objekt in geschweiften Klammern sein.");
  }
  const daten = roh as Record<string, unknown>;
  const farben = objekt(daten.farben);
  const regeln = objekt(daten.prioritaet_regeln);
  return {
    id,
    markenname: text(daten.markenname, "markenname", true),
    farben: {
      primaer: farbe(farben.primaer, "farben.primaer", "#2a4d3a"),
      akzent: farbe(farben.akzent, "farben.akzent", "#b0935f"),
      hintergrund: farbe(farben.hintergrund, "farben.hintergrund", "#fbf9f5"),
    },
    zielgruppe: text(daten.zielgruppe, "zielgruppe"),
    laender: liste(daten.laender, "laender"),
    suchbegriffe: liste(daten.suchbegriffe, "suchbegriffe"),
    prioritaet_regeln: {
      A: text(regeln.A, "prioritaet_regeln.A"),
      B: text(regeln.B, "prioritaet_regeln.B"),
      C: text(regeln.C, "prioritaet_regeln.C"),
    },
    absender_adresse: text(daten.absender_adresse, "absender_adresse"),
    termin_link: text(daten.termin_link, "termin_link"),
    stufen: liste(daten.stufen, "stufen"),
    umsatzanteil_partner_prozent: prozent(daten.umsatzanteil_partner_prozent, "umsatzanteil_partner_prozent"),
  };
}

export function paketOrdner(id: string): string {
  if (!KENNUNG.test(id)) throw new HqFehler("paket_unbekannt", `„${id}“ ist kein gültiger Paketname.`);
  return path.join(branchenOrdner(), id);
}

/** Lädt ein Paket. Wirft einen Fehler mit verständlicher Meldung. */
export function ladePaket(id: string): Branche {
  const datei = path.join(paketOrdner(id), "branche.json");
  if (id === VORLAGE || !fs.existsSync(datei)) {
    throw new HqFehler("paket_unbekannt", `Das Branchenpaket „${id}“ gibt es nicht (gesucht: ${datei}).`);
  }
  let roh: unknown;
  try {
    roh = JSON.parse(fs.readFileSync(datei, "utf8"));
  } catch (fehler) {
    throw new HqFehler("paket_fehlerhaft", `branchen/${id}/branche.json ist kein gültiges JSON: ${(fehler as Error).message}`);
  }
  try {
    return pruefeBranche(id, roh);
  } catch (fehler) {
    throw new HqFehler("paket_fehlerhaft", `branchen/${id}/branche.json: ${(fehler as Error).message}`);
  }
}

/** Alle Ordner unter branchen/ außer der Schablone, auch fehlerhafte. */
export function listePakete(): PaketEintrag[] {
  const ordner = branchenOrdner();
  if (!fs.existsSync(ordner)) return [];
  return fs
    .readdirSync(ordner, { withFileTypes: true })
    .filter((eintrag) => eintrag.isDirectory() && eintrag.name !== VORLAGE && KENNUNG.test(eintrag.name))
    .map((eintrag) => eintrag.name)
    .sort()
    .map((id) => {
      try {
        const paket = ladePaket(id);
        return { id, gueltig: true, markenname: paket.markenname, fehler: null };
      } catch (fehler) {
        return { id, gueltig: false, markenname: id, fehler: (fehler as Error).message };
      }
    });
}

/** Pfad zum Vertriebs-Paket und ob die Datei schon Inhalt hat. */
export function vertriebsPaket(id: string): { pfad: string; vorhanden: boolean } {
  const pfad = path.join(paketOrdner(id), "vertriebs-paket.md");
  let vorhanden = false;
  try {
    vorhanden = fs.readFileSync(pfad, "utf8").trim().length > 0;
  } catch {
    vorhanden = false;
  }
  return { pfad, vorhanden };
}

/** Was im Paket noch fehlt, in Worten für das Dashboard. */
export function paketHinweise(paket: Branche): string[] {
  const hinweise: string[] = [];
  if (!vertriebsPaket(paket.id).vorhanden) {
    hinweise.push(`Das Vertriebs-Paket fehlt noch (branchen/${paket.id}/vertriebs-paket.md).`);
  }
  if (!paket.absender_adresse) hinweise.push("Die Absender-Adresse ist noch nicht eingetragen.");
  if (!paket.termin_link) hinweise.push("Der Termin-Link ist noch nicht eingetragen.");
  if (!paket.zielgruppe) hinweise.push("Die Zielgruppe ist noch nicht beschrieben.");
  if (paket.suchbegriffe.length === 0) hinweise.push("Es sind noch keine Suchbegriffe eingetragen.");
  return hinweise;
}

function einstellungsDatei(): string {
  return path.join(datenOrdner(), "einstellungen.json");
}

function leseEinstellungen(): { aktives_paket?: string } {
  try {
    const roh = JSON.parse(fs.readFileSync(einstellungsDatei(), "utf8"));
    return roh && typeof roh === "object" ? roh : {};
  } catch {
    return {};
  }
}

/**
 * Das aktive Paket: zuerst die Umgebungsvariable HQ_PAKET (für einzelne
 * Aufrufe), dann die gespeicherte Einstellung, sonst das erste gültige Paket.
 */
export function aktivesPaket(): string {
  const gueltige = listePakete().filter((paket) => paket.gueltig).map((paket) => paket.id);
  const wunsch = process.env.HQ_PAKET || leseEinstellungen().aktives_paket;
  if (wunsch && gueltige.includes(wunsch)) return wunsch;
  if (process.env.HQ_PAKET) {
    throw new HqFehler("paket_unbekannt", `Das Branchenpaket „${process.env.HQ_PAKET}“ gibt es nicht oder es ist fehlerhaft.`);
  }
  if (gueltige.length === 0) {
    throw new HqFehler(
      "kein_paket",
      "Es gibt kein gültiges Branchenpaket. Kopiere branchen/vorlage in einen neuen Ordner und fülle branche.json aus.",
    );
  }
  return gueltige[0];
}

/** Speichert, welches Paket aktiv ist. */
export function waehlePaket(id: string): Branche {
  const paket = ladePaket(id);
  fs.mkdirSync(datenOrdner(), { recursive: true });
  const einstellungen = { ...leseEinstellungen(), aktives_paket: id };
  fs.writeFileSync(einstellungsDatei(), JSON.stringify(einstellungen, null, 2) + "\n");
  return paket;
}
