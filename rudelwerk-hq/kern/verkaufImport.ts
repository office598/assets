import { leseCsv } from "./csv.ts";
import type { Datenbank } from "./datenbank.ts";
import { datenbank } from "./datenbank.ts";
import { vereinfache } from "./import.ts";
import { listePakete } from "./pakete.ts";
import { protokolliere } from "./protokoll.ts";
import { HqFehler } from "./typen.ts";
import { legePartnerAn, lesePartnerListe, trageVerkaufEin } from "./verkauf.ts";
import type { PartnerEingabe, VerkaufEingabe } from "./verkauf.ts";

export interface VerkaufImportErgebnis {
  /** Was die Datei enthielt: eine Partnerliste oder Verkaufszeilen. */
  art: "partner" | "verkaeufe";
  gelesen: number;
  angelegt: number;
  doppelt: { zeile: number; name: string }[];
  fehler: { zeile: number; grund: string }[];
  warnungen: string[];
}

type PartnerSpalte = keyof PartnerEingabe | "branche" | "lead";
type VerkaufSpalte = keyof VerkaufEingabe | "branche" | "partner";

function partnerSpalte(ueberschrift: string): PartnerSpalte | null {
  const text = vereinfache(ueberschrift);
  if (text === "name" || text === "partner" || text.startsWith("name ")) return "name";
  if (text.startsWith("branche")) return "branche";
  if (text.startsWith("variante")) return "variante";
  if (text.includes("lead")) return "lead";
  if (text.startsWith("start")) return "start";
  if (text.startsWith("umsatzanteil") || text.startsWith("anteil")) return "anteil_partner_prozent";
  if (text === "status") return "status";
  if (text.startsWith("notiz") || text.startsWith("bemerkung")) return "notiz";
  return null;
}

function verkaufSpalte(ueberschrift: string): VerkaufSpalte | null {
  const text = vereinfache(ueberschrift);
  if (text === "partner" || text === "name") return "partner";
  if (text.startsWith("branche")) return "branche";
  if (text.startsWith("stufe")) return "stufe";
  if (text.startsWith("zahlungsanbieter") || text.startsWith("anbieter")) return "zahlungsanbieter";
  if (text.startsWith("ereignis")) return "ereignis";
  if (text.startsWith("anzahl")) return "anzahl";
  if (text.startsWith("betrag") || text.startsWith("brutto")) return "brutto";
  if (text.startsWith("zahlungsgebuehr") || text.startsWith("gebuehr")) return "gebuehr";
  if (text.startsWith("netto")) return "netto";
  if (text.startsWith("anteil partner") || text.startsWith("partneranteil")) return "anteil_partner";
  if (text.startsWith("unser anteil")) return "unser_anteil";
  if (text.startsWith("datum")) return "datum";
  if (text.startsWith("externe id") || text === "id extern") return "externe_id";
  if (text.startsWith("notiz") || text.startsWith("bemerkung")) return "notiz";
  return null;
}

/**
 * Liest eine CSV-Datei mit Partnern oder mit Verkäufen und trägt sie ein. Was
 * es ist, verrät die Kopfzeile: Verkäufe haben die Spalte „Ereignis“.
 *
 * Partner: Name, Branche, Variante, Lead, Start, Umsatzanteil Partner, Status.
 * Verkäufe: Partner, Branche, Stufe, Zahlungsanbieter, Ereignis, Anzahl,
 * Betrag brutto, Zahlungsgebühr, Netto, Anteil Partner, Unser Anteil, Datum,
 * Externe ID. Fehlt die Branche, gilt das aktive Paket. Fehlen Netto und die
 * Anteile, werden sie gerechnet.
 */
export function importiereVerkaufsCsv(text: string, standardBranche: string): VerkaufImportErgebnis {
  const zeilen = leseCsv(text);
  if (zeilen.length === 0) throw new HqFehler("eingabe", "Die Datei ist leer.");
  const kopf = zeilen[0].map((feld) => vereinfache(feld));
  const art: VerkaufImportErgebnis["art"] | null = kopf.some((feld) => feld.startsWith("ereignis"))
    ? "verkaeufe"
    : kopf.some((feld) => feld.startsWith("variante") || feld.startsWith("umsatzanteil"))
      ? "partner"
      : null;
  if (!art) {
    throw new HqFehler(
      "eingabe",
      "Die Datei ist weder eine Partnerliste noch eine Verkaufsliste. Eine Partnerliste braucht die Spalte „Variante“, eine Verkaufsliste die Spalte „Ereignis“.",
    );
  }

  const pakete = listePakete().filter((paket) => paket.gueltig);
  const brancheAus = (angabe: string): string => {
    const gesucht = angabe.trim().toLowerCase();
    if (!gesucht) return standardBranche;
    const treffer = pakete.find((paket) => paket.id === gesucht || paket.markenname.toLowerCase() === gesucht);
    if (!treffer) {
      throw new HqFehler("eingabe", `Die Branche „${angabe.trim()}“ gibt es nicht. Vorhanden: ${pakete.map((paket) => paket.id).join(", ")}.`);
    }
    return treffer.id;
  };

  const ergebnis: VerkaufImportErgebnis = { art, gelesen: 0, angelegt: 0, doppelt: [], fehler: [], warnungen: [] };
  const spalten = zeilen[0].map((feld) => (art === "partner" ? partnerSpalte(feld) : verkaufSpalte(feld)));
  const unbekannt = zeilen[0].filter((feld, i) => feld.trim() && !spalten[i]);
  if (unbekannt.length) ergebnis.warnungen.push(`Nicht übernommene Spalten: ${unbekannt.join(", ")}.`);

  // Alles oder nichts je Datenbank: geöffnet beim ersten Zugriff, am Ende gemeinsam festgeschrieben.
  const beteiligt = new Map<string, { db: Datenbank; angelegt: number }>();
  const oeffne = (branche: string) => {
    let eintrag = beteiligt.get(branche);
    if (!eintrag) {
      eintrag = { db: datenbank(branche), angelegt: 0 };
      eintrag.db.exec("BEGIN IMMEDIATE");
      beteiligt.set(branche, eintrag);
    }
    return eintrag;
  };

  try {
    zeilen.slice(1).forEach((felder, i) => {
      const nummer = i + 2;
      if (felder.every((feld) => !feld.trim())) return;
      ergebnis.gelesen++;
      const wert: Record<string, string> = {};
      spalten.forEach((spalte, k) => {
        if (spalte && felder[k] !== undefined && !(spalte in wert)) wert[spalte] = felder[k].trim();
      });
      const name = art === "partner" ? (wert.name ?? "") : (wert.partner ?? "");
      try {
        const branche = brancheAus(wert.branche ?? "");
        const ziel = oeffne(branche);
        if (art === "partner") {
          let leadId: number | null = null;
          if (wert.lead) {
            const lead = ziel.db.prepare("SELECT id FROM leads WHERE name = ? COLLATE NOCASE").get(wert.lead) as { id: number } | undefined;
            if (lead) leadId = lead.id;
            else ergebnis.warnungen.push(`Zeile ${nummer}: Den Lead „${wert.lead}“ gibt es nicht, der Partner wurde ohne Verknüpfung angelegt.`);
          }
          legePartnerAn(
            branche,
            {
              name: wert.name,
              variante: wert.variante,
              lead_id: leadId,
              start: wert.start,
              anteil_partner_prozent: wert.anteil_partner_prozent,
              status: wert.status,
              notiz: wert.notiz,
            },
            { agent: "import", herkunft: "import" },
          );
        } else {
          if (!name) throw new HqFehler("eingabe", "Der Partner fehlt.");
          const partner = lesePartnerListe(branche).find((eintrag) => eintrag.name.toLowerCase() === name.toLowerCase());
          if (!partner) {
            throw new HqFehler("nicht_gefunden", `Den Partner „${name}“ gibt es in der Branche „${branche}“ nicht. Lege ihn zuerst an.`);
          }
          trageVerkaufEin(branche, { ...wert, partner_id: partner.id }, { agent: "import", herkunft: "import" });
        }
        ziel.angelegt++;
        ergebnis.angelegt++;
      } catch (fehler) {
        if (!(fehler instanceof HqFehler)) throw fehler;
        if (fehler.code === "doppelt") ergebnis.doppelt.push({ zeile: nummer, name: name || `Zeile ${nummer}` });
        else ergebnis.fehler.push({ zeile: nummer, grund: fehler.message });
      }
    });

    for (const [, eintrag] of beteiligt) {
      if (eintrag.angelegt > 0) {
        protokolliere(eintrag.db, {
          agent: "import",
          aktion: art === "partner" ? "Partner importiert" : "Verkäufe importiert",
          details: `${eintrag.angelegt} ${eintrag.angelegt === 1 ? "Zeile" : "Zeilen"} aus einer CSV-Datei`,
        });
      }
      eintrag.db.exec("COMMIT");
    }
  } catch (fehler) {
    for (const [, eintrag] of beteiligt) {
      try {
        eintrag.db.exec("ROLLBACK");
      } catch {
        // schon beendet
      }
    }
    throw fehler;
  }
  return ergebnis;
}
