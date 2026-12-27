import { istEmail, istHttpUrl, websiteSchluessel } from "./adressen.ts";
import type { Datenbank } from "./datenbank.ts";
import { jetzt, tagesbeginn } from "./datenbank.ts";
import { protokolliere } from "./protokoll.ts";
import { findeSperre } from "./sperrliste.ts";
import { AGENTEN, GRENZEN, HqFehler, LEAD_STATUS, PRIORITAETEN, istAgent } from "./typen.ts";
import type { Lead, LeadStatus, Prioritaet } from "./typen.ts";

export interface LeadEingabe {
  name: string;
  marke?: string;
  land?: string;
  kanal_reichweite?: string;
  online_angebot?: string;
  website?: string;
  email?: string;
  kontakt_hinweis?: string;
  quelle_url?: string;
  prioritaet?: string;
  status?: string;
  notiz?: string;
}

const TEXTFELDER = [
  "name",
  "marke",
  "land",
  "kanal_reichweite",
  "online_angebot",
  "website",
  "email",
  "kontakt_hinweis",
  "quelle_url",
  "notiz",
] as const;
type Textfeld = (typeof TEXTFELDER)[number];

/** Felder, die im Dashboard geändert werden dürfen. */
export type LeadAenderung = Partial<Record<Textfeld, string>> & { prioritaet?: string };

const sauber = (wert: string | undefined) => (wert ?? "").trim();

export function istLeadStatus(wert: string): wert is LeadStatus {
  return (LEAD_STATUS as readonly string[]).includes(wert);
}

function pruefePrioritaet(wert: string | undefined): Prioritaet {
  const text = sauber(wert).toUpperCase() || "B";
  if (!(PRIORITAETEN as readonly string[]).includes(text)) {
    throw new HqFehler("eingabe", `Die Priorität muss A, B oder C sein, nicht „${wert}“.`);
  }
  return text as Prioritaet;
}

export function leseLead(db: Datenbank, id: number): Lead {
  const lead = db.prepare("SELECT * FROM leads WHERE id = ?").get(id) as unknown as Lead | undefined;
  if (!lead) throw new HqFehler("nicht_gefunden", `Den Lead Nummer ${id} gibt es nicht.`);
  return lead;
}

export interface LeadFilter {
  status?: string;
  prioritaet?: string;
  suche?: string;
  limit?: number;
}

export function leseLeads(db: Datenbank, filter: LeadFilter = {}): Lead[] {
  const bedingungen: string[] = [];
  const werte: (string | number)[] = [];
  if (filter.status) {
    if (!istLeadStatus(filter.status)) throw new HqFehler("eingabe", `Den Status „${filter.status}“ gibt es nicht.`);
    bedingungen.push("status = ?");
    werte.push(filter.status);
  }
  if (filter.prioritaet) {
    bedingungen.push("prioritaet = ?");
    werte.push(pruefePrioritaet(filter.prioritaet));
  }
  if (filter.suche) {
    bedingungen.push("(name LIKE ? OR marke LIKE ? OR email LIKE ? OR website LIKE ?)");
    const muster = `%${filter.suche}%`;
    werte.push(muster, muster, muster, muster);
  }
  const wo = bedingungen.length ? `WHERE ${bedingungen.join(" AND ")}` : "";
  const limit = Math.min(Math.max(filter.limit ?? 5000, 1), 5000);
  return db
    .prepare(`SELECT * FROM leads ${wo} ORDER BY prioritaet, name COLLATE NOCASE LIMIT ?`)
    .all(...werte, limit) as unknown as Lead[];
}

/** Sucht einen Lead mit gleicher E-Mail, gleicher Website oder gleichem Namen. */
export function findeDoppelten(db: Datenbank, eingabe: LeadEingabe, ausser?: number): Lead | null {
  const email = sauber(eingabe.email).toLowerCase();
  if (email) {
    const treffer = db.prepare("SELECT * FROM leads WHERE lower(email) = ?").get(email) as unknown as Lead | undefined;
    if (treffer && treffer.id !== ausser) return treffer;
  }
  const website = websiteSchluessel(sauber(eingabe.website));
  const name = sauber(eingabe.name).toLowerCase();
  const marke = sauber(eingabe.marke).toLowerCase();
  if (!website && !name) return null;
  const alle = db.prepare("SELECT * FROM leads").all() as unknown as Lead[];
  for (const lead of alle) {
    if (lead.id === ausser) continue;
    if (website && websiteSchluessel(lead.website) === website) return lead;
    if (name && lead.name.trim().toLowerCase() === name && lead.marke.trim().toLowerCase() === marke) return lead;
  }
  return null;
}

export interface AnlegeOptionen {
  /** Wer den Lead anlegt. */
  agent: string;
  /** Der Import einer bestehenden Liste darf Kontaktdaten ohne Quelle haben. */
  quellePflicht?: boolean;
}

/**
 * Legt einen Lead an. Hier stecken die Regeln, an denen kein Agent
 * vorbeikommt: Quelle für Kontaktdaten, Sperrliste, keine Doppelten,
 * höchstens 20 neue Leads von Agenten pro Tag.
 */
export function legeLeadAn(db: Datenbank, eingabe: LeadEingabe, optionen: AnlegeOptionen): Lead {
  const name = sauber(eingabe.name);
  if (!name) throw new HqFehler("eingabe", "Ein Lead braucht einen Namen.");

  const email = sauber(eingabe.email).toLowerCase();
  if (email && !istEmail(email)) throw new HqFehler("eingabe", `„${eingabe.email}“ ist keine E-Mail-Adresse.`);

  const quelle = sauber(eingabe.quelle_url);
  if (quelle && !istHttpUrl(quelle)) {
    throw new HqFehler("eingabe", "Die Quelle muss eine vollständige Web-Adresse sein (mit https://).");
  }
  if (optionen.quellePflicht !== false && !quelle) {
    throw new HqFehler(
      "quelle_fehlt",
      "Ohne Quelle wird kein Lead gespeichert. Gib die Seite an, auf der die Angaben stehen (Impressum oder Kontaktseite).",
    );
  }

  const prioritaet = pruefePrioritaet(eingabe.prioritaet);
  const status = sauber(eingabe.status) || "Neu";
  if (!istLeadStatus(status)) throw new HqFehler("eingabe", `Den Status „${status}“ gibt es nicht.`);
  if (istAgent(optionen.agent) && status !== "Neu") {
    throw new HqFehler("nur_mensch", "Agenten legen Leads immer im Status „Neu“ an.");
  }

  const sperre = findeSperre(db, { email, website: sauber(eingabe.website) });
  if (sperre) {
    throw new HqFehler("gesperrt", `„${sperre.eintrag}“ steht auf der Sperrliste. Dieser Kontakt wird nicht gespeichert.`, {
      sperre: sperre.eintrag,
    });
  }

  const doppelt = findeDoppelten(db, { ...eingabe, email });
  if (doppelt) {
    throw new HqFehler("doppelt", `Diesen Lead gibt es schon: ${doppelt.name} (Nummer ${doppelt.id}).`, {
      lead_id: doppelt.id,
    });
  }

  if (istAgent(optionen.agent)) {
    const heute = zaehleHeuteVonAgenten(db);
    if (heute >= GRENZEN.leadsProTag) {
      throw new HqFehler("grenze", `Heute wurden schon ${heute} neue Leads angelegt. Die Grenze ist ${GRENZEN.leadsProTag} pro Tag.`);
    }
  }

  const zeit = jetzt();
  const ergebnis = db
    .prepare(
      `INSERT INTO leads (name, marke, land, kanal_reichweite, online_angebot, website, email, kontakt_hinweis,
         quelle_url, prioritaet, status, notiz, herkunft, erstellt, geaendert)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      name,
      sauber(eingabe.marke),
      sauber(eingabe.land),
      sauber(eingabe.kanal_reichweite),
      sauber(eingabe.online_angebot),
      sauber(eingabe.website),
      email,
      sauber(eingabe.kontakt_hinweis),
      quelle,
      prioritaet,
      status,
      sauber(eingabe.notiz),
      optionen.agent,
      zeit,
      zeit,
    );
  const id = Number(ergebnis.lastInsertRowid);
  if (optionen.agent !== "import") {
    protokolliere(db, { agent: optionen.agent, aktion: "Lead angelegt", details: quelle ? `Quelle: ${quelle}` : "", leadId: id });
  }
  return leseLead(db, id);
}

/** Wie viele Leads Agenten heute schon angelegt haben. */
export function zaehleHeuteVonAgenten(db: Datenbank): number {
  const platzhalter = AGENTEN.map(() => "?").join(", ");
  const zeile = db
    .prepare(`SELECT count(*) AS anzahl FROM leads WHERE erstellt >= ? AND herkunft IN (${platzhalter})`)
    .get(tagesbeginn(), ...AGENTEN) as unknown as { anzahl: number };
  return zeile.anzahl;
}

/** Status ab dem ein Lead als angeschrieben gilt. */
const NACH_KONTAKT: LeadStatus[] = ["Angeschrieben", "Antwort", "Interessiert", "Gespräch", "Partner"];
/** Status, die eine Antwort voraussetzen. */
const NACH_ANTWORT: LeadStatus[] = ["Antwort", "Interessiert", "Gespräch", "Partner"];

/**
 * Setzt den Status eines Leads und merkt sich, wann er zum ersten Mal
 * angeschrieben wurde, geantwortet hat und im Gespräch war. Daraus rechnet
 * das Dashboard die Antwortquote.
 */
export function setzeStatus(
  db: Datenbank,
  leadId: number,
  status: string,
  optionen: { agent: string; grund?: string },
): Lead {
  if (!istLeadStatus(status)) {
    throw new HqFehler("eingabe", `Den Status „${status}“ gibt es nicht. Erlaubt: ${LEAD_STATUS.join(", ")}.`);
  }
  const lead = leseLead(db, leadId);
  if (istAgent(optionen.agent) && status === "Freigegeben") {
    throw new HqFehler("nur_mensch", "Einen Lead freigeben darf nur ein Mensch im Dashboard.");
  }
  if (lead.status === status) return lead;

  const zeit = jetzt();
  let angeschrieben = lead.angeschrieben_am;
  let antwort = lead.antwort_am;
  let gespraech = lead.gespraech_am;
  if (NACH_KONTAKT.includes(status) && !angeschrieben) angeschrieben = zeit;
  if (NACH_ANTWORT.includes(status) && !antwort) antwort = zeit;
  // Eine Absage nach dem Anschreiben ist auch eine Antwort.
  if (status === "Absage" && angeschrieben && !antwort) antwort = zeit;
  if ((status === "Gespräch" || status === "Partner") && !gespraech) gespraech = zeit;

  db.prepare(
    "UPDATE leads SET status = ?, angeschrieben_am = ?, antwort_am = ?, gespraech_am = ?, geaendert = ? WHERE id = ?",
  ).run(status, angeschrieben, antwort, gespraech, zeit, leadId);
  const grund = sauber(optionen.grund);
  protokolliere(db, {
    agent: optionen.agent,
    aktion: "Status geändert",
    details: `${lead.status} → ${status}${grund ? ` (${grund})` : ""}`,
    leadId,
  });
  return leseLead(db, leadId);
}

/** Ändert Angaben eines Leads (Notiz, Priorität, Kontaktdaten). */
export function aendereLead(db: Datenbank, leadId: number, aenderung: LeadAenderung, optionen: { agent: string }): Lead {
  const lead = leseLead(db, leadId);
  const neu: Record<string, string> = {};

  for (const feld of TEXTFELDER) {
    const wert = aenderung[feld];
    if (typeof wert !== "string") continue;
    const text = feld === "email" ? wert.trim().toLowerCase() : wert.trim();
    if (text !== lead[feld]) neu[feld] = text;
  }
  if (typeof aenderung.prioritaet === "string") {
    const prioritaet = pruefePrioritaet(aenderung.prioritaet);
    if (prioritaet !== lead.prioritaet) neu.prioritaet = prioritaet;
  }
  if (Object.keys(neu).length === 0) return lead;

  if ("name" in neu && !neu.name) throw new HqFehler("eingabe", "Ein Lead braucht einen Namen.");
  if (neu.email && !istEmail(neu.email)) throw new HqFehler("eingabe", `„${neu.email}“ ist keine E-Mail-Adresse.`);
  if (neu.quelle_url && !istHttpUrl(neu.quelle_url)) {
    throw new HqFehler("eingabe", "Die Quelle muss eine vollständige Web-Adresse sein (mit https://).");
  }
  if (neu.email) {
    const sperre = findeSperre(db, { email: neu.email });
    if (sperre) throw new HqFehler("gesperrt", `„${sperre.eintrag}“ steht auf der Sperrliste.`);
    const doppelt = findeDoppelten(db, { name: "", email: neu.email }, leadId);
    if (doppelt) throw new HqFehler("doppelt", `Diese E-Mail-Adresse gehört schon zu ${doppelt.name}.`);
  }

  const felder = Object.keys(neu);
  db.prepare(`UPDATE leads SET ${felder.map((feld) => `${feld} = ?`).join(", ")}, geaendert = ? WHERE id = ?`).run(
    ...felder.map((feld) => neu[feld]),
    jetzt(),
    leadId,
  );
  protokolliere(db, {
    agent: optionen.agent,
    aktion: "Lead bearbeitet",
    details: felder.map((feld) => BEZEICHNUNG[feld] ?? feld).join(", "),
    leadId,
  });
  return leseLead(db, leadId);
}

const BEZEICHNUNG: Record<string, string> = {
  name: "Name",
  marke: "Marke",
  land: "Land",
  kanal_reichweite: "Kanal und Reichweite",
  online_angebot: "Online-Angebot",
  website: "Website",
  email: "E-Mail",
  kontakt_hinweis: "Kontakt-Hinweis",
  quelle_url: "Quelle",
  notiz: "Notiz",
  prioritaet: "Priorität",
};
