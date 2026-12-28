import type { Datenbank } from "./datenbank.ts";
import { wochenbeginn } from "./datenbank.ts";
import { zaehleHeuteVonAgenten } from "./leads.ts";
import { zaehleEntwuerfeHeute } from "./nachrichten.ts";
import { GRENZEN, LEAD_STATUS } from "./typen.ts";

export interface Kennzahlen {
  leads_gesamt: number;
  neue_leads_woche: number;
  angeschrieben: number;
  antworten: number;
  /** Anteil der angeschriebenen Leads, die geantwortet haben (0 bis 1), oder null ohne Anschreiben. */
  antwortquote: number | null;
  gespraeche: number;
  partner: number;
  offene_freigaben: number;
  nach_status: Record<string, number>;
  heute: { leads: number; leads_grenze: number; entwuerfe: number; entwuerfe_grenze: number };
}

const zahl = (db: Datenbank, sql: string, ...werte: string[]): number =>
  (db.prepare(sql).get(...werte) as unknown as { anzahl: number }).anzahl;

export function berechneKennzahlen(db: Datenbank): Kennzahlen {
  const nachStatus: Record<string, number> = {};
  for (const status of LEAD_STATUS) nachStatus[status] = 0;
  const zeilen = db.prepare("SELECT status, count(*) AS anzahl FROM leads GROUP BY status").all() as unknown as {
    status: string;
    anzahl: number;
  }[];
  for (const zeile of zeilen) nachStatus[zeile.status] = zeile.anzahl;

  const angeschrieben = zahl(db, "SELECT count(*) AS anzahl FROM leads WHERE angeschrieben_am IS NOT NULL");
  const antworten = zahl(
    db,
    "SELECT count(*) AS anzahl FROM leads WHERE angeschrieben_am IS NOT NULL AND antwort_am IS NOT NULL",
  );

  return {
    leads_gesamt: zahl(db, "SELECT count(*) AS anzahl FROM leads"),
    neue_leads_woche: zahl(db, "SELECT count(*) AS anzahl FROM leads WHERE erstellt >= ?", wochenbeginn()),
    angeschrieben,
    antworten,
    antwortquote: angeschrieben > 0 ? antworten / angeschrieben : null,
    gespraeche: zahl(db, "SELECT count(*) AS anzahl FROM leads WHERE gespraech_am IS NOT NULL"),
    partner: nachStatus.Partner ?? 0,
    offene_freigaben: zahl(db, "SELECT count(*) AS anzahl FROM approvals WHERE status = 'offen'"),
    nach_status: nachStatus,
    heute: {
      leads: zaehleHeuteVonAgenten(db),
      leads_grenze: GRENZEN.leadsProTag,
      entwuerfe: zaehleEntwuerfeHeute(db),
      entwuerfe_grenze: GRENZEN.entwuerfeProTag,
    },
  };
}
