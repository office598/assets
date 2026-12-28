import type { Datenbank } from "./datenbank.ts";
import { jetzt } from "./datenbank.ts";
import type { Protokolleintrag } from "./typen.ts";

export interface ProtokollEingabe {
  agent: string;
  aktion: string;
  details?: string;
  leadId?: number | null;
}

/** Schreibt eine Zeile ins Aktivitätsprotokoll. */
export function protokolliere(db: Datenbank, eingabe: ProtokollEingabe): Protokolleintrag {
  const zeit = jetzt();
  const ergebnis = db
    .prepare("INSERT INTO activity_log (agent, aktion, details, lead_id, zeit) VALUES (?, ?, ?, ?, ?)")
    .run(eingabe.agent, eingabe.aktion, eingabe.details ?? "", eingabe.leadId ?? null, zeit);
  return {
    id: Number(ergebnis.lastInsertRowid),
    agent: eingabe.agent,
    aktion: eingabe.aktion,
    details: eingabe.details ?? "",
    lead_id: eingabe.leadId ?? null,
    zeit,
  };
}

export interface ProtokollFilter {
  agent?: string;
  leadId?: number;
  limit?: number;
}

export type ProtokollZeile = Protokolleintrag & { lead_name: string | null };

/** Die neuesten Einträge zuerst, mit dem Namen des betroffenen Leads. */
export function leseProtokoll(db: Datenbank, filter: ProtokollFilter = {}): ProtokollZeile[] {
  const bedingungen: string[] = [];
  const werte: (string | number)[] = [];
  if (filter.agent) {
    bedingungen.push("a.agent = ?");
    werte.push(filter.agent);
  }
  if (filter.leadId) {
    bedingungen.push("a.lead_id = ?");
    werte.push(filter.leadId);
  }
  const wo = bedingungen.length ? `WHERE ${bedingungen.join(" AND ")}` : "";
  const limit = Math.min(Math.max(filter.limit ?? 200, 1), 1000);
  return db
    .prepare(
      `SELECT a.*, l.name AS lead_name FROM activity_log a LEFT JOIN leads l ON l.id = a.lead_id
       ${wo} ORDER BY a.id DESC LIMIT ?`,
    )
    .all(...werte, limit) as unknown as ProtokollZeile[];
}
