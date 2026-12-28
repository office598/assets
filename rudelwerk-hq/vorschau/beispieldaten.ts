/**
 * Erfundene Beispieldaten für die Vorschau. Kein Name, keine Adresse und keine
 * Zahl gehört zu echten Personen oder Firmen (.example-Adressen gibt es nicht).
 * Alle Daten richten sich nach dem heutigen Tag, damit „diesen Monat“ stimmt.
 */
import fs from "node:fs";
import { datenbank } from "../kern/datenbank.ts";
import { entscheideFreigabe, fordereFreigabeAn } from "../kern/freigaben.ts";
import { importiereCsv } from "../kern/import.ts";
import { leseLeads, setzeStatus } from "../kern/leads.ts";
import { setzeNachrichtStatus, speichereEntwurf } from "../kern/nachrichten.ts";
import { waehlePaket } from "../kern/pakete.ts";
import { protokolliere } from "../kern/protokoll.ts";
import { sperre } from "../kern/sperrliste.ts";
import type { LeadStatus } from "../kern/typen.ts";
import { importiereVerkaufsCsv } from "../kern/verkaufImport.ts";
import { setzeFarben } from "./verbindung.ts";

// Eine zweite, erfundene Branche: Sie zeigt, dass Verkäufe über alle Branchen zusammenlaufen.
fs.writeFileSync(
  "/hq/branchen/fitness/branche.json",
  JSON.stringify({
    markenname: "Fitness (Beispiel)",
    farben: { primaer: "#23445f", akzent: "#c08a4b", hintergrund: "#f8f9fb" },
    zielgruppe: "Personal Trainer und kleine Studios",
    laender: ["Österreich", "Deutschland"],
    suchbegriffe: ["Personal Trainer Online-Programm"],
    prioritaet_regeln: { A: "hat ein Online-Programm", B: "sichtbar, aber klein", C: "Kette" },
    stufen: ["Start", "Plus"],
    umsatzanteil_partner_prozent: 40,
  }),
);
waehlePaket("hunde");
setzeFarben();

const db = datenbank("hunde");
const mensch = { agent: "dashboard" };

// ---------- Leads ----------

importiereCsv(
  db,
  `Name,Marke / Angebot,Priorität,Status,Land,Kanal & Reichweite,Online-Angebot,Website,Kontaktweg,Notiz
Anna Beispiel,Hundeschule Beispielwiese,A,Offen,AT (Wien),"YouTube ca. 12.000 Abos, Podcast","Online-Kurse im Abo, 3 Stufen",beispielwiese.example,info@beispielwiese.example (laut Impressum),"Hat schon ein Abo-Modell"
Ben Muster,Musterpfote Akademie,A,Offen,DE (Bayern),"Buchautor, Webinare",Video-Portal im Abo,musterpfote.example,team@musterpfote.example (Muster GbR),Belohnungsbasiert
Clara Probe,Probe-Hunde,A,Offen,DE,Instagram ca. 14.000 Follower,unbekannt,über Instagram-Bio,nicht gefunden: nur über Instagram-Nachricht,
David Demo,Demo Dogs Club,A,Offen,DE,Online-Hundeschule,"Club im Monatsabo, Live-Fragestunden",demodogs.example,david@demodogs.example (Inhaber David Demo),Kurssystem passt gut
Eva Entwurf,Hundezeit Entwurf,B,Offen,AT (Graz),Hundeschule,"Online-Kurse, Seminare",hundezeit-entwurf.example,info@hundezeit-entwurf.example,Tierschutzqualifiziert
Felix Platzhalter,Pfotenplatz,B,Offen,AT,Akademie,"Webinare, Prüfungsvorbereitung",pfotenplatz.example,info@pfotenplatz.example,Eher Ausbildungs-Fokus
Greta Gedacht,Gedacht & Gebellt Podcast,B,Offen,DE,"Podcast, ca. 5.000 Hörer/Monat",Training für Menschen mit Hund,gedachtgebellt.example,team@gedachtgebellt.example,
Hanna Erfunden,Erfunden Hundetraining,B,Offen,CH (Zürich),YouTube-Kanal,12-Wochen-Online-Programm,über YouTube-Kanal,nicht gefunden: nur über YouTube-Kanal,
Ida Irgendwo,Irgendwo Hundeschule,B,Offen,AT (Linz),Hundeschule vor Ort,Sachkundekurs online,irgendwo-hunde.example,office@irgendwo-hunde.example,Hält Sachkundekurse
Jonas Jemand,Jemand Dogs,B,Offen,DE,Podcast,Hundeschule,Website prüfen,nicht gefunden: Website unbekannt,
Karl Keiner,Keiner Kynologie,C,Offen,DE,"TV, Tourneen",Online-Kurs über Verlag,keiner.example,info@keiner.example,Zu groß für den Start
Lena Leer,Franchise Leer,C,Offen,CH,Hundeschule,Theoriekurs online,franchise-leer.example,über die Seite prüfen,Franchise-Bindung wahrscheinlich
`,
);

const id = (name: string) => leseLeads(db).find((lead) => lead.name === name)!.id;
const setze = (name: string, ...status: LeadStatus[]) => {
  for (const wert of status) setzeStatus(db, id(name), wert, mensch);
};
const erstnachricht = (vorname: string, bezug: string) =>
  `Hallo ${vorname},

ich arbeite an einer Trainings-App für Hundeschulen. Ich habe mir ${bezug} angesehen.

Kurz zur Idee: Deine Kunden bekommen eine App mit deinem Logo und deiner Methode, mit Tagesplan und Coach für zwischen den Stunden.

Hättest du in den nächsten zwei Wochen 20 Minuten für ein Videogespräch?

Viele Grüße`;
const BETREFF = "Kurze Frage zu deinen Online-Kursen";

// Entwurf wartet auf Freigabe
setze("Anna Beispiel", "Freigegeben");
const fuerAnna = speichereEntwurf(
  db,
  { leadId: id("Anna Beispiel"), art: "Erstnachricht", betreff: BETREFF, text: erstnachricht("Anna", "deinen Kurs zur Leinenführigkeit") },
  { agent: "vertrieb" },
);
setzeStatus(db, id("Anna Beispiel"), "Entwurf bereit", { agent: "vertrieb" });
fordereFreigabeAn(db, { was: "Erstnachricht an Anna Beispiel", nachrichtId: fuerAnna.id }, { agent: "vertrieb" });
protokolliere(db, {
  agent: "vertrieb",
  aktion: "Website gelesen",
  details: "Kurs zur Leinenführigkeit als Bezug gewählt",
  leadId: id("Anna Beispiel"),
});

setze("Ben Muster", "Freigegeben");

// Schon angeschrieben
setze("David Demo", "Freigegeben");
const fuerDavid = speichereEntwurf(
  db,
  { leadId: id("David Demo"), art: "Erstnachricht", betreff: BETREFF, text: erstnachricht("David", "deinen Club") },
  { agent: "vertrieb" },
);
const freigabe = fordereFreigabeAn(db, { was: "Erstnachricht an David Demo", nachrichtId: fuerDavid.id }, { agent: "vertrieb" });
entscheideFreigabe(db, freigabe.id, "freigegeben", mensch);
setzeNachrichtStatus(db, fuerDavid.id, "gesendet", mensch);

// Hat geantwortet, die Antwort wartet auf Freigabe
setze("Eva Entwurf", "Angeschrieben");
setzeStatus(db, id("Eva Entwurf"), "Antwort", { agent: "posteingang", grund: "Frage zum Aufwand" });
const fuerEva = speichereEntwurf(
  db,
  {
    leadId: id("Eva Entwurf"),
    art: "Antwort",
    betreff: `Re: ${BETREFF}`,
    text: "Hallo Eva,\n\ndanke für deine Antwort. Zum Aufwand: Du lieferst einmal Material, das du schon hast, und gibst danach nur frei.\n\nPasst dir ein kurzes Gespräch nächste Woche?\n\nViele Grüße",
  },
  { agent: "posteingang" },
);
fordereFreigabeAn(db, { was: "Antwort an Eva Entwurf (Frage zum Aufwand)", nachrichtId: fuerEva.id }, { agent: "posteingang" });

setze("Felix Platzhalter", "Angeschrieben");
setzeStatus(db, id("Felix Platzhalter"), "Interessiert", { agent: "posteingang" });
setze("Greta Gedacht", "Angeschrieben", "Gespräch");
setze("Ida Irgendwo", "Angeschrieben", "Partner");
setze("Jonas Jemand", "Angeschrieben");
setze("Karl Keiner", "Angeschrieben");
setzeStatus(db, id("Karl Keiner"), "Absage", { agent: "posteingang", grund: "kein Interesse" });
sperre(db, { eintrag: "nein@keinkontakt.example", grund: "bitte nicht mehr kontaktieren", agent: "posteingang" });
fordereFreigabeAn(db, { was: "Morgenbericht als Mail-Entwurf" }, { agent: "geschaeftsfuehrung" });

// ---------- Partner und Verkäufe der letzten Monate ----------

interface Beispielpartner {
  name: string;
  branche: string;
  variante: "A" | "B";
  lead: string;
  /** Vor so vielen Monaten gestartet. */
  seit: number;
  status: string;
  anteil: number;
  /** Je Stufe: Monatspreis in Cent, Käufe im ersten Monat, Wachstum pro Monat. */
  stufen: Record<string, [number, number, number]>;
}

const partner: Beispielpartner[] = [
  { name: "Irgendwo Hundeschule", branche: "hunde", variante: "A", lead: "Ida Irgendwo", seit: 9, status: "aktiv", anteil: 45, stufen: { Basis: [900, 6, 1.18], Club: [2500, 1, 1.15] } },
  { name: "Beispiel Welpenclub", branche: "hunde", variante: "A", lead: "", seit: 6, status: "aktiv", anteil: 45, stufen: { Basis: [900, 9, 1.2], Club: [2500, 2, 1.15], Coaching: [12000, 1, 1] } },
  { name: "Platz & Bleib", branche: "hunde", variante: "B", lead: "", seit: 3, status: "aktiv", anteil: 35, stufen: { Basis: [900, 5, 1.3] } },
  { name: "Gedacht & Gebellt", branche: "hunde", variante: "A", lead: "Greta Gedacht", seit: 0, status: "in Vorbereitung", anteil: 45, stufen: {} },
  { name: "Studio Beispielkraft", branche: "fitness", variante: "A", lead: "", seit: 4, status: "aktiv", anteil: 40, stufen: { Start: [900, 7, 1.15], Plus: [1900, 2, 1.15] } },
];

const heute = new Date();
const tagIn = (monateZurueck: number, tag: number) => {
  const datum = new Date(heute.getFullYear(), heute.getMonth() - monateZurueck, tag);
  return `${datum.getFullYear()}-${String(datum.getMonth() + 1).padStart(2, "0")}-${String(tag).padStart(2, "0")}`;
};
const euro = (cent: number) => (cent / 100).toFixed(2).replace(".", ",");

const partnerZeilen = ["Name;Branche;Variante;Lead;Start;Umsatzanteil Partner in Prozent;Status"];
const verkaufZeilen = ["Partner;Branche;Stufe;Zahlungsanbieter;Ereignis;Anzahl;Betrag brutto;Zahlungsgebühr;Datum;Externe ID"];
for (const eintrag of partner) {
  partnerZeilen.push([eintrag.name, eintrag.branche, eintrag.variante, eintrag.lead, tagIn(eintrag.seit, 1), eintrag.anteil, eintrag.status].join(";"));
  for (const [stufe, [preis, erste, wachstum]] of Object.entries(eintrag.stufen)) {
    let aktiv = 0;
    for (let zurueck = eintrag.seit; zurueck >= 0; zurueck--) {
      // Im laufenden Monat fällt alles auf schon vergangene Tage, auch am Monatsersten.
      const am = (tag: number) => tagIn(zurueck, zurueck === 0 ? Math.min(tag, heute.getDate()) : tag);
      const buche = (ereignis: string, anzahl: number, tag: number) => {
        if (anzahl <= 0) return;
        const brutto = ereignis === "Kündigung" ? 0 : anzahl * preis;
        const gebuehr = ereignis === "Kauf" || ereignis === "Verlängerung" ? Math.round(brutto * 0.022) + anzahl * 25 : 0;
        verkaufZeilen.push(
          [eintrag.name, eintrag.branche, stufe, "Stripe", ereignis, anzahl, brutto ? euro(brutto) : "", gebuehr ? euro(gebuehr) : "", am(tag), `bsp_${verkaufZeilen.length}`].join(";"),
        );
      };
      const weg = Math.round(aktiv * 0.08);
      const neu = Math.round(erste * wachstum ** (eintrag.seit - zurueck));
      buche("Verlängerung", aktiv - weg, 3);
      buche("Kündigung", weg, 5);
      buche("Kauf", neu, 12);
      aktiv += neu - weg;
    }
  }
}
importiereVerkaufsCsv(partnerZeilen.join("\n"), "hunde");
importiereVerkaufsCsv(verkaufZeilen.join("\n"), "hunde");
