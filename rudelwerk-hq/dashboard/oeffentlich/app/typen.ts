/** Die Daten, wie sie der Server liefert. */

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
  prioritaet: "A" | "B" | "C";
  status: string;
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
  art: string;
  betreff: string;
  entwurfstext: string;
  gmail_draft_id: string;
  status: "Entwurf" | "freigegeben" | "gesendet" | "verworfen";
  agent: string;
  erstellt: string;
  geaendert: string;
}

export interface Freigabe {
  id: number;
  was: string;
  agent: string;
  status: "offen" | "freigegeben" | "verworfen";
  lead_id: number | null;
  message_id: number | null;
  erstellt: string;
  entschieden: string | null;
  lead_name: string | null;
  lead_email: string | null;
  nachricht_art: string | null;
  nachricht_betreff: string | null;
  nachricht_text: string | null;
  gmail_draft_id: string | null;
}

export interface Protokollzeile {
  id: number;
  agent: string;
  aktion: string;
  details: string;
  lead_id: number | null;
  lead_name: string | null;
  zeit: string;
}

export interface Sperreintrag {
  id: number;
  eintrag: string;
  art: "email" | "domain";
  grund: string;
  datum: string;
}

export interface Kennzahlen {
  leads_gesamt: number;
  neue_leads_woche: number;
  angeschrieben: number;
  antworten: number;
  antwortquote: number | null;
  gespraeche: number;
  partner: number;
  offene_freigaben: number;
  nach_status: Record<string, number>;
  heute: { leads: number; leads_grenze: number; entwuerfe: number; entwuerfe_grenze: number };
}

export interface Paket {
  id: string;
  markenname: string;
  farben: { primaer: string; akzent: string; hintergrund: string };
  zielgruppe: string;
  laender: string[];
  suchbegriffe: string[];
  prioritaet_regeln: { A: string; B: string; C: string };
  absender_adresse: string;
  termin_link: string;
  vertriebs_paket_vorhanden: boolean;
  hinweise: string[];
}

export interface PaketEintrag {
  id: string;
  gueltig: boolean;
  markenname: string;
  fehler: string | null;
}

export interface Uebersicht {
  ok: true;
  paket: Paket | null;
  pakete: PaketEintrag[];
  status: string[];
  leads: Lead[];
  freigaben: Freigabe[];
  kennzahlen: Kennzahlen;
  agenten: { name: string; titel: string; platzhalter: boolean }[];
  /** Wahr, wenn das Dashboard mit Passwort läuft. */
  anmeldung: boolean;
}

export interface LeadAnsicht {
  ok: true;
  lead: Lead;
  nachrichten: Nachricht[];
  freigaben: Freigabe[];
  protokoll: Protokollzeile[];
}

export interface ImportErgebnis {
  gelesen: number;
  angelegt: number;
  mit_email: number;
  doppelt: { zeile: number; name: string }[];
  gesperrt: { zeile: number; name: string }[];
  fehler: { zeile: number; grund: string }[];
  warnungen: string[];
}
