import type { Datenbank } from "./datenbank.ts";
import { jetzt, tagesbeginn } from "./datenbank.ts";
import { leseLead, setzeStatus } from "./leads.ts";
import { protokolliere } from "./protokoll.ts";
import { findeSperre } from "./sperrliste.ts";
import { AGENTEN, GRENZEN, HqFehler, NACHRICHT_ARTEN, istAgent } from "./typen.ts";
import type { Nachricht, NachrichtArt, NachrichtStatus } from "./typen.ts";

export interface EntwurfEingabe {
  leadId: number;
  art: string;
  betreff?: string;
  text: string;
  gmailDraftId?: string;
}

const sauber = (wert: string | undefined) => (wert ?? "").trim();

export function leseNachricht(db: Datenbank, id: number): Nachricht {
  const nachricht = db.prepare("SELECT * FROM messages WHERE id = ?").get(id) as unknown as Nachricht | undefined;
  if (!nachricht) throw new HqFehler("nicht_gefunden", `Die Nachricht Nummer ${id} gibt es nicht.`);
  return nachricht;
}

export function leseNachrichten(db: Datenbank, leadId: number): Nachricht[] {
  return db.prepare("SELECT * FROM messages WHERE lead_id = ? ORDER BY id").all(leadId) as unknown as Nachricht[];
}

/** Wie viele Entwürfe Agenten heute schon gespeichert haben. */
export function zaehleEntwuerfeHeute(db: Datenbank): number {
  const platzhalter = AGENTEN.map(() => "?").join(", ");
  const zeile = db
    .prepare(`SELECT count(*) AS anzahl FROM messages WHERE erstellt >= ? AND agent IN (${platzhalter})`)
    .get(tagesbeginn(), ...AGENTEN) as unknown as { anzahl: number };
  return zeile.anzahl;
}

/**
 * Speichert den Entwurf einer Nachricht. Gesendet wird hier nichts, und es
 * gibt auch kein Werkzeug dafür. Regeln:
 * - kein Entwurf für Kontakte auf der Sperrliste,
 * - Erstnachricht nur für Leads, die ein Mensch freigegeben hat, und nur eine,
 * - genau eine Erinnerung, nur nach dem Anschreiben und nur ohne Antwort,
 * - Antwortentwurf nur, wenn der Lead geantwortet hat,
 * - höchstens 10 Entwürfe von Agenten pro Tag.
 */
export function speichereEntwurf(db: Datenbank, eingabe: EntwurfEingabe, optionen: { agent: string }): Nachricht {
  const lead = leseLead(db, eingabe.leadId);
  const art = sauber(eingabe.art) as NachrichtArt;
  if (!(NACHRICHT_ARTEN as readonly string[]).includes(art)) {
    throw new HqFehler("eingabe", `Die Art muss ${NACHRICHT_ARTEN.join(", ")} sein, nicht „${eingabe.art}“.`);
  }
  const text = eingabe.text.trim();
  if (!text) throw new HqFehler("eingabe", "Der Entwurf hat keinen Text.");

  const sperre = findeSperre(db, { email: lead.email, website: lead.website });
  if (sperre) {
    throw new HqFehler("gesperrt", `${lead.name} steht auf der Sperrliste (${sperre.eintrag}). Es wird kein Entwurf gespeichert.`);
  }

  const bisher = leseNachrichten(db, lead.id).filter((nachricht) => nachricht.status !== "verworfen");
  if (art === "Erstnachricht") {
    if (lead.status !== "Freigegeben" && lead.status !== "Entwurf bereit") {
      throw new HqFehler(
        "nicht_freigegeben",
        `${lead.name} ist im Status „${lead.status}“. Eine Erstnachricht gibt es nur für Leads, die im Dashboard freigegeben wurden.`,
      );
    }
    if (bisher.some((nachricht) => nachricht.art === "Erstnachricht")) {
      throw new HqFehler("schon_vorhanden", `Für ${lead.name} gibt es schon eine Erstnachricht.`);
    }
  }
  if (art === "Erinnerung") {
    if (!lead.angeschrieben_am) {
      throw new HqFehler("nicht_angeschrieben", `${lead.name} wurde noch nicht angeschrieben. Eine Erinnerung kommt erst danach.`);
    }
    if (lead.antwort_am) {
      throw new HqFehler("schon_geantwortet", `${lead.name} hat schon geantwortet. Dann gibt es keine Erinnerung.`);
    }
    if (bisher.some((nachricht) => nachricht.art === "Erinnerung")) {
      throw new HqFehler("schon_vorhanden", `Für ${lead.name} gibt es schon eine Erinnerung. Mehr als eine gibt es nie.`);
    }
  }
  if (art === "Antwort" && !lead.antwort_am) {
    throw new HqFehler("keine_antwort", `${lead.name} hat noch nicht geantwortet. Ein Antwortentwurf kommt erst danach.`);
  }

  if (istAgent(optionen.agent)) {
    const heute = zaehleEntwuerfeHeute(db);
    if (heute >= GRENZEN.entwuerfeProTag) {
      throw new HqFehler("grenze", `Heute wurden schon ${heute} Entwürfe gespeichert. Die Grenze ist ${GRENZEN.entwuerfeProTag} pro Tag.`);
    }
  }

  const zeit = jetzt();
  const ergebnis = db
    .prepare(
      `INSERT INTO messages (lead_id, art, betreff, entwurfstext, gmail_draft_id, status, agent, erstellt, geaendert)
       VALUES (?, ?, ?, ?, ?, 'Entwurf', ?, ?, ?)`,
    )
    .run(lead.id, art, sauber(eingabe.betreff), text, sauber(eingabe.gmailDraftId), optionen.agent, zeit, zeit);
  const id = Number(ergebnis.lastInsertRowid);
  protokolliere(db, { agent: optionen.agent, aktion: "Entwurf gespeichert", details: art, leadId: lead.id });
  return leseNachricht(db, id);
}

/** Ändert einen Entwurf, solange er noch nicht freigegeben oder verworfen ist. */
export function aendereEntwurf(
  db: Datenbank,
  id: number,
  aenderung: { betreff?: string; text?: string; gmailDraftId?: string },
  optionen: { agent: string },
): Nachricht {
  const nachricht = leseNachricht(db, id);
  if (nachricht.status !== "Entwurf") {
    throw new HqFehler("nicht_aenderbar", `Diese Nachricht ist schon „${nachricht.status}“ und kann nicht mehr geändert werden.`);
  }
  const betreff = aenderung.betreff === undefined ? nachricht.betreff : aenderung.betreff.trim();
  const text = aenderung.text === undefined ? nachricht.entwurfstext : aenderung.text.trim();
  const draft = aenderung.gmailDraftId === undefined ? nachricht.gmail_draft_id : aenderung.gmailDraftId.trim();
  if (!text) throw new HqFehler("eingabe", "Der Entwurf hat keinen Text.");
  db.prepare("UPDATE messages SET betreff = ?, entwurfstext = ?, gmail_draft_id = ?, geaendert = ? WHERE id = ?").run(
    betreff,
    text,
    draft,
    jetzt(),
    id,
  );
  protokolliere(db, { agent: optionen.agent, aktion: "Entwurf geändert", details: nachricht.art, leadId: nachricht.lead_id });
  return leseNachricht(db, id);
}

/**
 * Setzt den Status einer Nachricht. Freigeben, verwerfen und als gesendet
 * markieren darf nur ein Mensch im Dashboard; Agenten bleiben beim Entwurf.
 */
export function setzeNachrichtStatus(
  db: Datenbank,
  id: number,
  status: NachrichtStatus,
  optionen: { agent: string },
): Nachricht {
  if (istAgent(optionen.agent)) {
    throw new HqFehler("nur_mensch", "Freigeben, Verwerfen und „gesendet“ darf nur ein Mensch im Dashboard setzen.");
  }
  const nachricht = leseNachricht(db, id);
  if (nachricht.status === status) return nachricht;
  if (status === "gesendet" && nachricht.status !== "freigegeben") {
    throw new HqFehler("nicht_freigegeben", "Nur eine freigegebene Nachricht kann als gesendet markiert werden.");
  }
  if (nachricht.status === "gesendet") {
    throw new HqFehler("nicht_aenderbar", "Diese Nachricht ist schon gesendet.");
  }
  db.prepare("UPDATE messages SET status = ?, geaendert = ? WHERE id = ?").run(status, jetzt(), id);
  const aktion: Record<NachrichtStatus, string> = {
    Entwurf: "Nachricht zurück auf Entwurf",
    freigegeben: "Nachricht freigegeben",
    gesendet: "Nachricht als gesendet markiert",
    verworfen: "Nachricht verworfen",
  };
  protokolliere(db, { agent: optionen.agent, aktion: aktion[status], details: nachricht.art, leadId: nachricht.lead_id });

  if (status === "gesendet" && nachricht.art === "Erstnachricht") {
    const lead = leseLead(db, nachricht.lead_id);
    if (lead.status === "Neu" || lead.status === "Freigegeben" || lead.status === "Entwurf bereit") {
      setzeStatus(db, lead.id, "Angeschrieben", { agent: optionen.agent, grund: "Erstnachricht gesendet" });
    }
  }
  return leseNachricht(db, id);
}
