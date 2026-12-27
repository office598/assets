/** Die Stationen eines Leads, in der Reihenfolge der Spalten im Dashboard. */
export const LEAD_STATUS = [
  "Neu",
  "Freigegeben",
  "Entwurf bereit",
  "Angeschrieben",
  "Antwort",
  "Interessiert",
  "Gespräch",
  "Partner",
  "Absage",
] as const;
export type LeadStatus = (typeof LEAD_STATUS)[number];

export const PRIORITAETEN = ["A", "B", "C"] as const;
export type Prioritaet = (typeof PRIORITAETEN)[number];

export const NACHRICHT_ARTEN = ["Erstnachricht", "Antwort", "Erinnerung"] as const;
export type NachrichtArt = (typeof NACHRICHT_ARTEN)[number];

export const NACHRICHT_STATUS = ["Entwurf", "freigegeben", "gesendet", "verworfen"] as const;
export type NachrichtStatus = (typeof NACHRICHT_STATUS)[number];

export const FREIGABE_STATUS = ["offen", "freigegeben", "verworfen"] as const;
export type FreigabeStatus = (typeof FREIGABE_STATUS)[number];

/** Die sechs Abteilungen. Nur diese Namen dürfen die Werkzeuge benutzen. */
export const AGENTEN = [
  "recherche",
  "vertrieb",
  "posteingang",
  "nachfassen",
  "geschaeftsfuehrung",
  "marketing",
] as const;
export type Agent = (typeof AGENTEN)[number];

/** Wer etwas getan hat: ein Agent, der Mensch im Dashboard oder der Import. */
export type Akteur = Agent | "dashboard" | "import";

export function istAgent(name: string): name is Agent {
  return (AGENTEN as readonly string[]).includes(name);
}

/** Grenzen gegen Ausreißer. Sie gelten für alles, was Agenten anlegen. */
export const GRENZEN = {
  leadsProTag: 20,
  entwuerfeProTag: 10,
} as const;

export interface Lead {
  id: number;
  name: string;
  marke: string;
  land: string;
  kanal_reichweite: string;
  online_angebot: string;
  website: string;
  email: string;
  kontakt_hinweis: string;
  quelle_url: string;
  prioritaet: Prioritaet;
  status: LeadStatus;
  notiz: string;
  herkunft: string;
  angeschrieben_am: string | null;
  antwort_am: string | null;
  gespraech_am: string | null;
  erstellt: string;
  geaendert: string;
}

export interface Nachricht {
  id: number;
  lead_id: number;
  art: NachrichtArt;
  betreff: string;
  entwurfstext: string;
  gmail_draft_id: string;
  status: NachrichtStatus;
  agent: string;
  erstellt: string;
  geaendert: string;
}

export interface Freigabe {
  id: number;
  was: string;
  agent: string;
  status: FreigabeStatus;
  lead_id: number | null;
  message_id: number | null;
  erstellt: string;
  entschieden: string | null;
}

export interface Protokolleintrag {
  id: number;
  agent: string;
  aktion: string;
  details: string;
  lead_id: number | null;
  zeit: string;
}

/** Variante A: eigene App unter eigenem Namen. Variante B: eigener Bereich in der gemeinsamen App. */
export const PARTNER_VARIANTEN = ["A", "B"] as const;
export type PartnerVariante = (typeof PARTNER_VARIANTEN)[number];

export const PARTNER_STATUS = ["in Vorbereitung", "aktiv", "pausiert", "beendet"] as const;
export type PartnerStatus = (typeof PARTNER_STATUS)[number];

export const VERKAUF_EREIGNISSE = ["Kauf", "Verlängerung", "Kündigung", "Erstattung"] as const;
export type VerkaufEreignis = (typeof VERKAUF_EREIGNISSE)[number];

/** Ein Partner, der eine eigene Version verkauft. Die Branche ist das Paket, in dessen Datenbank er steht. */
export interface Partner {
  id: number;
  branche: string;
  name: string;
  variante: PartnerVariante;
  lead_id: number | null;
  start: string;
  anteil_partner_prozent: number;
  status: PartnerStatus;
  notiz: string;
  erstellt: string;
  geaendert: string;
}

/**
 * Eine Zeile aus dem Zahlungsverkehr. Geldbeträge stehen in Cent und gelten
 * für die ganze Zeile (bei „anzahl“ größer 1 also für alle zusammen).
 */
export interface Verkauf {
  id: number;
  branche: string;
  partner_id: number;
  stufe: string;
  zahlungsanbieter: string;
  ereignis: VerkaufEreignis;
  anzahl: number;
  brutto_cent: number;
  gebuehr_cent: number;
  netto_cent: number;
  anteil_partner_cent: number;
  unser_anteil_cent: number;
  datum: string;
  externe_id: string | null;
  herkunft: string;
  notiz: string;
  erstellt: string;
}

export interface Sperreintrag {
  id: number;
  eintrag: string;
  art: "email" | "domain";
  grund: string;
  datum: string;
}

/**
 * Fehler mit einer kurzen Kennung. Die Werkzeuge geben Kennung und Meldung
 * als JSON aus, damit ein Agent versteht, warum etwas abgelehnt wurde.
 */
export class HqFehler extends Error {
  code: string;
  zusatz: Record<string, unknown>;

  constructor(code: string, meldung: string, zusatz: Record<string, unknown> = {}) {
    super(meldung);
    this.name = "HqFehler";
    this.code = code;
    this.zusatz = zusatz;
  }
}
