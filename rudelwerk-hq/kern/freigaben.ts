import type { Datenbank } from "./datenbank.ts";
import { jetzt } from "./datenbank.ts";
import { leseLead } from "./leads.ts";
import { leseNachricht, setzeNachrichtStatus } from "./nachrichten.ts";
import { protokolliere } from "./protokoll.ts";
import { HqFehler, istAgent } from "./typen.ts";
import type { Freigabe } from "./typen.ts";

export interface FreigabeEingabe {
  was: string;
  leadId?: number | null;
  nachrichtId?: number | null;
}

/** Eine Freigabe mit dem, worauf sie sich bezieht. */
export type FreigabeMitBezug = Freigabe & {
  lead_name: string | null;
  lead_email: string | null;
  nachricht_art: string | null;
  nachricht_betreff: string | null;
  nachricht_text: string | null;
  gmail_draft_id: string | null;
};

export function leseFreigabe(db: Datenbank, id: number): Freigabe {
  const freigabe = db.prepare("SELECT * FROM approvals WHERE id = ?").get(id) as unknown as Freigabe | undefined;
  if (!freigabe) throw new HqFehler("nicht_gefunden", `Die Freigabe Nummer ${id} gibt es nicht.`);
  return freigabe;
}

/** Legt etwas in die Freigabe-Warteschlange. Entscheiden kann nur ein Mensch. */
export function fordereFreigabeAn(db: Datenbank, eingabe: FreigabeEingabe, optionen: { agent: string }): Freigabe {
  const was = eingabe.was.trim();
  if (!was) throw new HqFehler("eingabe", "Beschreibe in einem Satz, was freigegeben werden soll.");

  let leadId = eingabe.leadId ?? null;
  const nachrichtId = eingabe.nachrichtId ?? null;
  if (nachrichtId !== null) {
    const nachricht = leseNachricht(db, nachrichtId);
    if (nachricht.status !== "Entwurf") {
      throw new HqFehler("nicht_aenderbar", `Diese Nachricht ist schon „${nachricht.status}“.`);
    }
    if (leadId !== null && leadId !== nachricht.lead_id) {
      throw new HqFehler("eingabe", "Die Nachricht gehört zu einem anderen Lead.");
    }
    leadId = nachricht.lead_id;
    const offen = db
      .prepare("SELECT id FROM approvals WHERE message_id = ? AND status = 'offen'")
      .get(nachrichtId) as unknown as { id: number } | undefined;
    if (offen) return leseFreigabe(db, offen.id);
  }
  if (leadId !== null) leseLead(db, leadId);

  const zeit = jetzt();
  const ergebnis = db
    .prepare("INSERT INTO approvals (was, agent, status, lead_id, message_id, erstellt) VALUES (?, ?, 'offen', ?, ?, ?)")
    .run(was, optionen.agent, leadId, nachrichtId, zeit);
  protokolliere(db, { agent: optionen.agent, aktion: "Freigabe angefordert", details: was, leadId });
  return leseFreigabe(db, Number(ergebnis.lastInsertRowid));
}

/**
 * Entscheidet eine offene Freigabe. Gehört eine Nachricht dazu, wird sie
 * freigegeben oder verworfen. Verschickt wird dadurch nichts.
 */
export function entscheideFreigabe(
  db: Datenbank,
  id: number,
  entscheidung: "freigegeben" | "verworfen",
  optionen: { agent: string },
): Freigabe {
  if (istAgent(optionen.agent)) {
    throw new HqFehler("nur_mensch", "Über Freigaben entscheidet nur ein Mensch im Dashboard.");
  }
  if (entscheidung !== "freigegeben" && entscheidung !== "verworfen") {
    throw new HqFehler("eingabe", "Die Entscheidung muss „freigegeben“ oder „verworfen“ sein.");
  }
  const freigabe = leseFreigabe(db, id);
  if (freigabe.status !== "offen") {
    throw new HqFehler("schon_entschieden", `Diese Freigabe ist schon ${freigabe.status}.`);
  }
  db.prepare("UPDATE approvals SET status = ?, entschieden = ? WHERE id = ?").run(entscheidung, jetzt(), id);
  protokolliere(db, {
    agent: optionen.agent,
    aktion: entscheidung === "freigegeben" ? "Freigegeben" : "Verworfen",
    details: freigabe.was,
    leadId: freigabe.lead_id,
  });
  if (freigabe.message_id !== null) {
    const nachricht = leseNachricht(db, freigabe.message_id);
    if (nachricht.status === "Entwurf") {
      setzeNachrichtStatus(db, nachricht.id, entscheidung, optionen);
    }
  }
  return leseFreigabe(db, id);
}

/** Freigaben mit Lead und Nachricht, die ältesten offenen zuerst. */
export function leseFreigaben(db: Datenbank, filter: { status?: string; leadId?: number; limit?: number } = {}): FreigabeMitBezug[] {
  const bedingungen: string[] = [];
  const werte: (string | number)[] = [];
  if (filter.status) {
    bedingungen.push("a.status = ?");
    werte.push(filter.status);
  }
  if (filter.leadId) {
    bedingungen.push("a.lead_id = ?");
    werte.push(filter.leadId);
  }
  const wo = bedingungen.length ? `WHERE ${bedingungen.join(" AND ")}` : "";
  const limit = Math.min(Math.max(filter.limit ?? 500, 1), 1000);
  return db
    .prepare(
      `SELECT a.*, l.name AS lead_name, l.email AS lead_email, m.art AS nachricht_art, m.betreff AS nachricht_betreff,
              m.entwurfstext AS nachricht_text, m.gmail_draft_id AS gmail_draft_id
       FROM approvals a
       LEFT JOIN leads l ON l.id = a.lead_id
       LEFT JOIN messages m ON m.id = a.message_id
       ${wo} ORDER BY a.status = 'offen' DESC, a.id LIMIT ?`,
    )
    .all(...werte, limit) as unknown as FreigabeMitBezug[];
}
