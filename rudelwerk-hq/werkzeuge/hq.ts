#!/usr/bin/env node
/**
 * Die Werkzeuge, über die Agenten lesen und schreiben. Agenten greifen nie
 * direkt auf die Datenbank zu, sondern nur über diese Befehle – so gelten die
 * Regeln (Quelle, Sperrliste, Grenzen, Freigabe durch einen Menschen) immer.
 * Einen Befehl zum Senden gibt es absichtlich nicht.
 */
import fs from "node:fs";
import { parseArgs } from "node:util";
import { datenbank, datenbankDatei, gemeinsam, schliesseAlle } from "../kern/datenbank.ts";
import { fordereFreigabeAn, leseFreigaben } from "../kern/freigaben.ts";
import { importiereCsv } from "../kern/import.ts";
import { berechneKennzahlen } from "../kern/kennzahlen.ts";
import { legeLeadAn, leseLead, leseLeads, setzeStatus } from "../kern/leads.ts";
import { aendereEntwurf, leseNachrichten, speichereEntwurf } from "../kern/nachrichten.ts";
import { aktivesPaket, ladePaket, listePakete, paketHinweise, vertriebsPaket, waehlePaket } from "../kern/pakete.ts";
import { leseProtokoll, protokolliere } from "../kern/protokoll.ts";
import { findeSperre, sperre } from "../kern/sperrliste.ts";
import { AGENTEN, HqFehler, LEAD_STATUS, istAgent } from "../kern/typen.ts";
import { ladeUmgebung } from "../kern/umgebung.ts";
import { lesePartnerListe, werteVerkaeufeAus } from "../kern/verkauf.ts";
import { importiereVerkaufsCsv } from "../kern/verkaufImport.ts";

type Optionen = Record<string, string | undefined>;

interface Befehl {
  /** Eine Zeile für die Hilfe. */
  hilfe: string;
  /** Erlaubte Optionen (alle mit Wert). */
  optionen: string[];
  /** Schreibende Befehle verlangen --agent. */
  schreibt?: boolean;
  lauf: (optionen: Optionen, rest: string[]) => unknown;
}

function pflicht(optionen: Optionen, name: string): string {
  const wert = optionen[name];
  if (wert === undefined || wert.trim() === "") throw new HqFehler("eingabe", `Die Angabe --${name} fehlt.`);
  return wert;
}

function nummer(wert: string | undefined, name: string): number {
  const zahl = Number(wert);
  if (!wert || !Number.isInteger(zahl) || zahl <= 0) {
    throw new HqFehler("eingabe", `--${name} muss die Nummer eines Eintrags sein.`);
  }
  return zahl;
}

function agent(optionen: Optionen): string {
  const name = pflicht(optionen, "agent");
  if (!istAgent(name)) {
    throw new HqFehler("eingabe", `Den Agenten „${name}“ gibt es nicht. Erlaubt: ${AGENTEN.join(", ")}.`);
  }
  return name;
}

/**
 * Text aus --text, aus einer Datei (--text-datei) oder, mit „--text -“, aus
 * der Standardeingabe. Die Standardeingabe wird nur auf diesen Wunsch gelesen,
 * damit kein Aufruf hängen bleibt, der gar keinen Text übergeben will.
 */
function entwurfstext(optionen: Optionen): string | undefined {
  if (optionen.text === "-") return fs.readFileSync(0, "utf8");
  if (optionen.text !== undefined) return optionen.text;
  if (optionen["text-datei"]) return fs.readFileSync(optionen["text-datei"], "utf8");
  return undefined;
}

const befehle: Record<string, Befehl> = {
  // ---------- Lesen ----------
  paket: {
    hilfe: "Das aktive Branchenpaket: Zielgruppe, Suchbegriffe, Regeln, Pfad zum Vertriebs-Paket.",
    optionen: [],
    lauf: () => {
      const id = aktivesPaket();
      const paket = ladePaket(id);
      return { paket, vertriebs_paket: vertriebsPaket(id), hinweise: paketHinweise(paket), datenbank: datenbankDatei(id) };
    },
  },
  leads: {
    hilfe: "Leads auflisten. Filter: --status, --prioritaet, --suche, --limit.",
    optionen: ["status", "prioritaet", "suche", "limit"],
    lauf: (o) => {
      const leads = leseLeads(datenbank(), {
        status: o.status,
        prioritaet: o.prioritaet,
        suche: o.suche,
        limit: o.limit ? nummer(o.limit, "limit") : undefined,
      });
      return { anzahl: leads.length, leads };
    },
  },
  lead: {
    hilfe: "Ein Lead mit allen Nachrichten, Freigaben und Protokoll: --id N.",
    optionen: ["id"],
    lauf: (o) => {
      const db = datenbank();
      const id = nummer(o.id, "id");
      return {
        lead: leseLead(db, id),
        nachrichten: leseNachrichten(db, id),
        freigaben: leseFreigaben(db, { leadId: id }),
        protokoll: leseProtokoll(db, { leadId: id, limit: 50 }),
      };
    },
  },
  partner: {
    hilfe: "Die Partner aller Branchen, mit --branche <name> nur die einer Branche.",
    optionen: ["branche"],
    lauf: (o) => {
      const branchen = o.branche ? [ladePaket(o.branche).id] : listePakete().filter((paket) => paket.gueltig).map((paket) => paket.id);
      const partner = branchen.flatMap((branche) => lesePartnerListe(branche));
      return { anzahl: partner.length, partner };
    },
  },
  verkaeufe: {
    hilfe: "Verkaufszahlen über alle Branchen. Filter: --branche, --stufe, --von und --bis (Datum), --partner N (mit --branche).",
    optionen: ["branche", "stufe", "von", "bis", "partner"],
    lauf: (o) => {
      if (o.partner && !o.branche) throw new HqFehler("eingabe", "--partner braucht auch --branche.");
      const auswertung = werteVerkaeufeAus({
        branche: o.branche,
        stufe: o.stufe,
        von: o.von,
        bis: o.bis,
        partner_id: o.partner ? nummer(o.partner, "partner") : undefined,
      });
      const { auswahl: _auswahl, partner: _partner, ...zahlen } = auswertung;
      return zahlen;
    },
  },
  "sperrliste-pruefen": {
    hilfe: "Prüfen, ob ein Kontakt gesperrt ist: --email, --website oder --lead N.",
    optionen: ["email", "website", "lead"],
    lauf: (o) => {
      const db = datenbank();
      let email = o.email;
      let website = o.website;
      if (o.lead) {
        const lead = leseLead(db, nummer(o.lead, "lead"));
        email = lead.email;
        website = lead.website;
      }
      if (!email && !website && !o.lead) throw new HqFehler("eingabe", "Gib --email, --website oder --lead an.");
      const treffer = findeSperre(db, { email, website });
      return treffer
        ? { gesperrt: true, eintrag: treffer.eintrag, grund: treffer.grund, seit: treffer.datum }
        : { gesperrt: false };
    },
  },
  kennzahlen: {
    hilfe: "Kennzahlen des aktiven Pakets.",
    optionen: [],
    lauf: () => ({ kennzahlen: berechneKennzahlen(datenbank()) }),
  },

  // ---------- Schreiben ----------
  "lead-anlegen": {
    hilfe:
      "Neuen Lead anlegen: --name, --quelle (Pflicht), dazu --marke --land --kanal --angebot --website --email --kontakt-hinweis --prioritaet --notiz.",
    optionen: ["name", "marke", "land", "kanal", "angebot", "website", "email", "kontakt-hinweis", "quelle", "prioritaet", "notiz"],
    schreibt: true,
    lauf: (o) => {
      const db = datenbank();
      const lead = gemeinsam(db, () =>
        legeLeadAn(
          db,
          {
            name: pflicht(o, "name"),
            marke: o.marke,
            land: o.land,
            kanal_reichweite: o.kanal,
            online_angebot: o.angebot,
            website: o.website,
            email: o.email,
            kontakt_hinweis: o["kontakt-hinweis"],
            quelle_url: o.quelle,
            prioritaet: o.prioritaet,
            notiz: o.notiz,
          },
          { agent: agent(o) },
        ),
      );
      return { lead };
    },
  },
  "status-setzen": {
    hilfe: `Status eines Leads setzen: --id N --status "…" [--grund …]. Status: ${LEAD_STATUS.join(", ")}.`,
    optionen: ["id", "status", "grund"],
    schreibt: true,
    lauf: (o) => {
      const db = datenbank();
      const lead = gemeinsam(db, () =>
        setzeStatus(db, nummer(o.id, "id"), pflicht(o, "status"), { agent: agent(o), grund: o.grund }),
      );
      return { lead };
    },
  },
  "entwurf-speichern": {
    hilfe:
      "Entwurf speichern: --lead N --art Erstnachricht|Antwort|Erinnerung --betreff … und Text über --text …, --text-datei pfad oder --text - (Standardeingabe); optional --gmail-draft-id. Bestehenden Entwurf ändern: --nachricht N.",
    optionen: ["lead", "nachricht", "art", "betreff", "text", "text-datei", "gmail-draft-id"],
    schreibt: true,
    lauf: (o) => {
      const db = datenbank();
      const text = entwurfstext(o);
      if (o.nachricht) {
        const nachricht = gemeinsam(db, () =>
          aendereEntwurf(
            db,
            nummer(o.nachricht, "nachricht"),
            { betreff: o.betreff, text, gmailDraftId: o["gmail-draft-id"] },
            { agent: agent(o) },
          ),
        );
        return { nachricht };
      }
      if (text === undefined) throw new HqFehler("eingabe", "Der Text fehlt (--text, --text-datei oder --text - für die Standardeingabe).");
      const nachricht = gemeinsam(db, () =>
        speichereEntwurf(
          db,
          {
            leadId: nummer(o.lead, "lead"),
            art: pflicht(o, "art"),
            betreff: o.betreff,
            text,
            gmailDraftId: o["gmail-draft-id"],
          },
          { agent: agent(o) },
        ),
      );
      return { nachricht };
    },
  },
  "freigabe-anfordern": {
    hilfe: 'Etwas in die Freigabe-Warteschlange legen: --was "…" [--lead N] [--nachricht N].',
    optionen: ["was", "lead", "nachricht"],
    schreibt: true,
    lauf: (o) => {
      const db = datenbank();
      const freigabe = gemeinsam(db, () =>
        fordereFreigabeAn(
          db,
          {
            was: pflicht(o, "was"),
            leadId: o.lead ? nummer(o.lead, "lead") : null,
            nachrichtId: o.nachricht ? nummer(o.nachricht, "nachricht") : null,
          },
          { agent: agent(o) },
        ),
      );
      return { freigabe };
    },
  },
  "protokoll-schreiben": {
    hilfe: 'Ins Protokoll schreiben, was getan wurde und warum: --aktion "…" [--details "…"] [--lead N].',
    optionen: ["aktion", "details", "lead"],
    schreibt: true,
    lauf: (o) => {
      const db = datenbank();
      const leadId = o.lead ? nummer(o.lead, "lead") : null;
      if (leadId !== null) leseLead(db, leadId);
      const eintrag = protokolliere(db, { agent: agent(o), aktion: pflicht(o, "aktion"), details: o.details, leadId });
      return { eintrag };
    },
  },
  "sperrliste-hinzufuegen": {
    hilfe: 'Kontakt sperren: --eintrag E-Mail-oder-Domain --grund "…".',
    optionen: ["eintrag", "grund"],
    schreibt: true,
    lauf: (o) => {
      const db = datenbank();
      const eintrag = gemeinsam(db, () => sperre(db, { eintrag: pflicht(o, "eintrag"), grund: o.grund, agent: agent(o) }));
      return { eintrag };
    },
  },

  // ---------- Verwaltung ----------
  import: {
    hilfe: "Kontaktliste importieren: import <datei.csv>.",
    optionen: [],
    lauf: (_o, rest) => {
      const datei = rest[0];
      if (!datei) throw new HqFehler("eingabe", "Gib die CSV-Datei an: import <datei.csv>.");
      if (!fs.existsSync(datei)) throw new HqFehler("eingabe", `Die Datei ${datei} gibt es nicht.`);
      const paket = aktivesPaket();
      const ergebnis = importiereCsv(datenbank(paket), fs.readFileSync(datei, "utf8"));
      return { paket, ...ergebnis };
    },
  },
  "verkauf-import": {
    hilfe: "Partner oder Verkäufe aus einer CSV-Datei eintragen (nur für dich, nicht für Agenten): verkauf-import <datei.csv>.",
    optionen: [],
    lauf: (_o, rest) => {
      const datei = rest[0];
      if (!datei) throw new HqFehler("eingabe", "Gib die CSV-Datei an: verkauf-import <datei.csv>.");
      if (!fs.existsSync(datei)) throw new HqFehler("eingabe", `Die Datei ${datei} gibt es nicht.`);
      return { ...importiereVerkaufsCsv(fs.readFileSync(datei, "utf8"), aktivesPaket()) };
    },
  },
  pakete: {
    hilfe: "Alle Branchenpakete und welches aktiv ist.",
    optionen: [],
    lauf: () => ({ aktiv: aktivesPaket(), pakete: listePakete() }),
  },
  "paket-waehlen": {
    hilfe: "Aktives Branchenpaket umschalten: paket-waehlen <name>.",
    optionen: [],
    lauf: (_o, rest) => {
      if (!rest[0]) throw new HqFehler("eingabe", "Gib den Namen des Pakets an: paket-waehlen <name>.");
      delete process.env.HQ_PAKET;
      const paket = waehlePaket(rest[0]);
      return { aktiv: paket.id, markenname: paket.markenname };
    },
  },
};

function hilfe(): string {
  const zeilen = [
    "Werkzeuge für die Agenten. Aufruf: ./hq <befehl> [angaben]",
    "",
    "Schreibende Befehle brauchen --agent <name> (" + AGENTEN.join(", ") + ").",
    "--paket <name> wählt für einen einzelnen Aufruf ein anderes Branchenpaket.",
    "Die Ausgabe ist immer JSON mit \"ok\": true oder \"ok\": false samt Meldung.",
    "",
  ];
  for (const [name, befehl] of Object.entries(befehle)) {
    zeilen.push(`  ${name}${befehl.schreibt ? " *" : ""}`);
    zeilen.push(`      ${befehl.hilfe}`);
  }
  zeilen.push("", "* schreibt in die Datenbank und verlangt --agent.");
  return zeilen.join("\n");
}

function ausgabe(inhalt: unknown): void {
  process.stdout.write(JSON.stringify(inhalt, null, 2) + "\n");
}

function haupt(): number {
  ladeUmgebung();
  const [name, ...argumente] = process.argv.slice(2);
  if (!name || name === "hilfe" || name === "--hilfe" || name === "--help" || name === "-h") {
    process.stdout.write(hilfe() + "\n");
    return 0;
  }
  const befehl = befehle[name];
  try {
    if (!befehl) throw new HqFehler("eingabe", `Den Befehl „${name}“ gibt es nicht. „./hq hilfe“ zeigt alle Befehle.`);

    const erlaubt = [...befehl.optionen, "paket", ...(befehl.schreibt ? ["agent"] : [])];
    let gelesen: ReturnType<typeof parseArgs>;
    try {
      gelesen = parseArgs({
        args: argumente,
        options: Object.fromEntries(erlaubt.map((option) => [option, { type: "string" as const }])),
        allowPositionals: true,
        strict: true,
      });
    } catch (fehler) {
      throw new HqFehler("eingabe", `Angabe nicht verstanden: ${(fehler as Error).message} Erlaubt: ${erlaubt.map((o) => `--${o}`).join(" ")}.`);
    }
    const optionen = gelesen.values as Optionen;
    if (optionen.paket) process.env.HQ_PAKET = optionen.paket;
    if (befehl.schreibt) agent(optionen);

    const ergebnis = befehl.lauf(optionen, gelesen.positionals);
    ausgabe({ ok: true, ...(ergebnis as object) });
    return 0;
  } catch (fehler) {
    if (fehler instanceof HqFehler) {
      ausgabe({ ok: false, code: fehler.code, meldung: fehler.message, ...fehler.zusatz });
      return 1;
    }
    ausgabe({ ok: false, code: "unerwartet", meldung: (fehler as Error).message });
    return 2;
  } finally {
    schliesseAlle();
  }
}

process.exitCode = haupt();
