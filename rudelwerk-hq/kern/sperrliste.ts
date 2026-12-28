import { domainAus, istDomain, istEmail } from "./adressen.ts";
import type { Datenbank } from "./datenbank.ts";
import { jetzt } from "./datenbank.ts";
import { protokolliere } from "./protokoll.ts";
import { HqFehler } from "./typen.ts";
import type { Sperreintrag } from "./typen.ts";

/** Bringt eine Eingabe in die gespeicherte Form: E-Mail-Adresse oder Domain. */
export function normalisiereSperre(eingabe: string): { eintrag: string; art: "email" | "domain" } {
  let text = eingabe.trim().toLowerCase().replace(/^mailto:/, "");
  if (istEmail(text)) return { eintrag: text, art: "email" };
  text = text.replace(/^@/, "");
  const domain = domainAus(text);
  if (domain && istDomain(domain)) return { eintrag: domain, art: "domain" };
  throw new HqFehler("eingabe", `„${eingabe}“ ist weder eine E-Mail-Adresse noch eine Domain.`);
}

/**
 * Prüft, ob eine E-Mail-Adresse oder Website auf der Sperrliste steht. Eine
 * gesperrte Domain sperrt auch alle Adressen und Unterseiten dieser Domain.
 */
export function findeSperre(db: Datenbank, angaben: { email?: string; website?: string }): Sperreintrag | null {
  const kandidaten = new Set<string>();
  const email = angaben.email?.trim().toLowerCase();
  if (email) {
    kandidaten.add(email);
    const domain = domainAus(email);
    if (domain) hinzuMitOberdomains(kandidaten, domain);
  }
  if (angaben.website) {
    const domain = domainAus(angaben.website);
    if (domain) hinzuMitOberdomains(kandidaten, domain);
  }
  if (kandidaten.size === 0) return null;
  const liste = [...kandidaten];
  const platzhalter = liste.map(() => "?").join(", ");
  const treffer = db
    .prepare(`SELECT * FROM blocklist WHERE eintrag IN (${platzhalter}) ORDER BY id LIMIT 1`)
    .get(...liste) as unknown as Sperreintrag | undefined;
  return treffer ?? null;
}

function hinzuMitOberdomains(menge: Set<string>, domain: string): void {
  const teile = domain.split(".");
  // „kurse.beispiel.at“ ist auch gesperrt, wenn „beispiel.at“ gesperrt ist.
  for (let i = 0; i < teile.length - 1; i++) menge.add(teile.slice(i).join("."));
}

/** Setzt eine Adresse oder Domain auf die Sperrliste. */
export function sperre(db: Datenbank, eingabe: { eintrag: string; grund?: string; agent: string }): Sperreintrag {
  const { eintrag, art } = normalisiereSperre(eingabe.eintrag);
  const vorhanden = db.prepare("SELECT * FROM blocklist WHERE eintrag = ?").get(eintrag) as unknown as
    | Sperreintrag
    | undefined;
  if (vorhanden) return vorhanden;
  const datum = jetzt();
  const grund = (eingabe.grund ?? "").trim();
  const ergebnis = db
    .prepare("INSERT INTO blocklist (eintrag, art, grund, datum) VALUES (?, ?, ?, ?)")
    .run(eintrag, art, grund, datum);
  protokolliere(db, {
    agent: eingabe.agent,
    aktion: "Auf Sperrliste gesetzt",
    details: grund ? `${eintrag} – ${grund}` : eintrag,
  });
  return { id: Number(ergebnis.lastInsertRowid), eintrag, art, grund, datum };
}

/** Nimmt einen Eintrag wieder von der Sperrliste. Das darf nur ein Mensch. */
export function entsperre(db: Datenbank, id: number, agent: string): void {
  const eintrag = db.prepare("SELECT * FROM blocklist WHERE id = ?").get(id) as unknown as Sperreintrag | undefined;
  if (!eintrag) throw new HqFehler("nicht_gefunden", "Diesen Eintrag gibt es nicht auf der Sperrliste.");
  db.prepare("DELETE FROM blocklist WHERE id = ?").run(id);
  protokolliere(db, { agent, aktion: "Von Sperrliste genommen", details: eintrag.eintrag });
}

export function leseSperrliste(db: Datenbank): Sperreintrag[] {
  return db.prepare("SELECT * FROM blocklist ORDER BY id DESC").all() as unknown as Sperreintrag[];
}
