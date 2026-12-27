import { emailAus } from "./adressen.ts";
import { leseCsv } from "./csv.ts";
import type { Datenbank } from "./datenbank.ts";
import { gemeinsam } from "./datenbank.ts";
import { istLeadStatus, legeLeadAn } from "./leads.ts";
import type { LeadEingabe } from "./leads.ts";
import { protokolliere } from "./protokoll.ts";
import { HqFehler, LEAD_STATUS, PRIORITAETEN } from "./typen.ts";

export interface ImportErgebnis {
  gelesen: number;
  angelegt: number;
  mit_email: number;
  doppelt: { zeile: number; name: string }[];
  gesperrt: { zeile: number; name: string }[];
  fehler: { zeile: number; grund: string }[];
  warnungen: string[];
}

type Spalte = keyof LeadEingabe | "kontaktweg";

/** Vereinfacht eine Überschrift: klein, ohne Akzente und Sonderzeichen. */
export function vereinfache(ueberschrift: string): string {
  return ueberschrift
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Ordnet eine Spaltenüberschrift einem Feld zu. Unbekannte Spalten bleiben außen vor. */
function spalteFuer(ueberschrift: string): Spalte | null {
  const text = vereinfache(ueberschrift);
  if (text === "name" || text.startsWith("name ")) return "name";
  if (text.startsWith("marke")) return "marke";
  if (text.startsWith("prio")) return "prioritaet";
  if (text === "status") return "status";
  if (text.startsWith("land") || text.startsWith("laender")) return "land";
  if (text.startsWith("kanal")) return "kanal_reichweite";
  if (text.startsWith("online")) return "online_angebot";
  if (text.startsWith("website") || text.startsWith("webseite") || text === "url") return "website";
  if (text.startsWith("kontakt")) return "kontaktweg";
  if (text === "e mail" || text === "email" || text === "mail" || text.startsWith("e mail ")) return "email";
  if (text.startsWith("quelle")) return "quelle_url";
  if (text.startsWith("notiz") || text.startsWith("bemerkung")) return "notiz";
  return null;
}

/**
 * Trennt den Kontaktweg in E-Mail-Adresse und Zusatz. „info@beispiel.at
 * (laut Impressum)“ ergibt die Adresse und den Hinweis „laut Impressum“;
 * ein Text ohne Adresse bleibt ganz als Hinweis stehen.
 */
export function teileKontaktweg(kontaktweg: string): { email: string; hinweis: string } {
  const text = kontaktweg.trim();
  const email = emailAus(text);
  if (!email) return { email: "", hinweis: text };
  const stelle = text.toLowerCase().indexOf(email);
  let hinweis = (text.slice(0, stelle) + text.slice(stelle + email.length)).trim();
  const klammer = /^\((.*)\)$/s.exec(hinweis);
  if (klammer) hinweis = klammer[1].trim();
  return { email, hinweis };
}

/**
 * Übernimmt eine Kontaktliste aus CSV-Text. Bestehende Leads und Kontakte
 * auf der Sperrliste werden übersprungen, deshalb kann dieselbe Datei
 * gefahrlos noch einmal importiert werden.
 */
export function importiereCsv(db: Datenbank, csvText: string, optionen: { agent?: string } = {}): ImportErgebnis {
  const zeilen = leseCsv(csvText);
  if (zeilen.length === 0) throw new HqFehler("eingabe", "Die Datei ist leer.");

  const kopf = zeilen[0];
  const spalten = kopf.map(spalteFuer);
  if (!spalten.includes("name")) {
    throw new HqFehler(
      "eingabe",
      `In der ersten Zeile fehlt die Spalte „Name“. Gefunden: ${kopf.filter(Boolean).join(", ") || "nichts"}.`,
    );
  }

  const ergebnis: ImportErgebnis = { gelesen: 0, angelegt: 0, mit_email: 0, doppelt: [], gesperrt: [], fehler: [], warnungen: [] };
  const unbekannt = kopf.filter((ueberschrift, i) => ueberschrift && spalten[i] === null);
  if (unbekannt.length) ergebnis.warnungen.push(`Nicht übernommene Spalten: ${unbekannt.join(", ")}.`);

  gemeinsam(db, () => {
    for (let nr = 1; nr < zeilen.length; nr++) {
      const zeileNr = nr + 1;
      const roh: Partial<Record<Spalte, string>> = {};
      spalten.forEach((spalte, i) => {
        if (spalte && zeilen[nr][i]) roh[spalte] = zeilen[nr][i];
      });
      ergebnis.gelesen++;

      const name = roh.name ?? "";
      if (!name) {
        ergebnis.fehler.push({ zeile: zeileNr, grund: "Kein Name." });
        continue;
      }

      const eingabe: LeadEingabe = {
        name,
        marke: roh.marke,
        land: roh.land,
        kanal_reichweite: roh.kanal_reichweite,
        online_angebot: roh.online_angebot,
        website: roh.website,
        quelle_url: roh.quelle_url,
        notiz: roh.notiz,
        email: roh.email,
      };
      if (roh.kontaktweg) {
        const { email, hinweis } = teileKontaktweg(roh.kontaktweg);
        if (email && !eingabe.email) eingabe.email = email;
        eingabe.kontakt_hinweis = hinweis;
      }
      if (eingabe.email) eingabe.email = emailAus(eingabe.email) ?? "";

      const prioritaet = (roh.prioritaet ?? "").toUpperCase();
      if ((PRIORITAETEN as readonly string[]).includes(prioritaet)) eingabe.prioritaet = prioritaet;
      else if (prioritaet) ergebnis.warnungen.push(`Zeile ${zeileNr}: Priorität „${roh.prioritaet}“ unbekannt, B gesetzt.`);

      // „Offen“ aus der bisherigen Liste ist hier die Spalte „Neu“.
      const status = LEAD_STATUS.find((eintrag) => eintrag.toLowerCase() === (roh.status ?? "").toLowerCase());
      if (status && istLeadStatus(status)) eingabe.status = status;
      else if (roh.status && roh.status.toLowerCase() !== "offen") {
        ergebnis.warnungen.push(`Zeile ${zeileNr}: Status „${roh.status}“ unbekannt, „Neu“ gesetzt.`);
      }
      if (eingabe.quelle_url && !/^https?:\/\//i.test(eingabe.quelle_url)) eingabe.quelle_url = "";

      try {
        const lead = legeLeadAn(db, eingabe, { agent: optionen.agent ?? "import", quellePflicht: false });
        ergebnis.angelegt++;
        if (lead.email) ergebnis.mit_email++;
      } catch (fehler) {
        if (!(fehler instanceof HqFehler)) throw fehler;
        if (fehler.code === "doppelt") ergebnis.doppelt.push({ zeile: zeileNr, name });
        else if (fehler.code === "gesperrt") ergebnis.gesperrt.push({ zeile: zeileNr, name });
        else ergebnis.fehler.push({ zeile: zeileNr, grund: fehler.message });
      }
    }

    const teile = [`${ergebnis.gelesen} gelesen`, `${ergebnis.angelegt} angelegt`];
    if (ergebnis.doppelt.length) teile.push(`${ergebnis.doppelt.length} schon vorhanden`);
    if (ergebnis.gesperrt.length) teile.push(`${ergebnis.gesperrt.length} auf der Sperrliste`);
    if (ergebnis.fehler.length) teile.push(`${ergebnis.fehler.length} mit Fehler`);
    protokolliere(db, { agent: optionen.agent ?? "import", aktion: "Kontaktliste importiert", details: teile.join(", ") });
  });

  return ergebnis;
}
