import { tagVersetzt, wochenbeginn } from "./sprache";
import type { Profil, Zustand } from "./typen";

/** So viele Tage und Übungen bringt der Beispielverlauf mit (Schalter in den Einstellungen). */
const BEISPIEL_TAGE = 11;
const BEISPIEL_UEBUNGEN = 23;

export function vollesProfil(zustand: Zustand): Profil | null {
  const { name, alter, liebt, temperament, problem } = zustand.profil;
  if (!name?.trim() || !alter || !liebt || !temperament || !problem) return null;
  return { name: name.trim(), alter, liebt, temperament, problem };
}

/** Nummer der ersten Profilfrage ohne Antwort (1 bis 5), oder 6 wenn alle da sind. */
export function ersteOffeneFrage(zustand: Zustand): number {
  const { name, alter, liebt, temperament, problem } = zustand.profil;
  const antworten = [name?.trim(), alter, liebt, temperament, problem];
  const offen = antworten.findIndex((antwort) => !antwort);
  return offen === -1 ? 6 : offen + 1;
}

export function heuteErledigt(zustand: Zustand, tag: string) {
  return zustand.erledigt.filter((eintrag) => eintrag.tag === tag);
}

/** Alle Tage, an denen geübt wurde, als "2026-03-14". */
export function geuebteTage(zustand: Zustand, tag: string): Set<string> {
  const tage = new Set(zustand.erledigt.map((eintrag) => eintrag.tag));
  if (zustand.beispielverlauf) {
    for (let i = 1; i <= BEISPIEL_TAGE; i++) tage.add(tagVersetzt(tag, -i));
  }
  return tage;
}

/** Tage in Folge. Der heutige Tag zählt mit, sobald heute geübt wurde. */
export function serie(zustand: Zustand, tag: string): number {
  const tage = geuebteTage(zustand, tag);
  let zaehler = 0;
  let pruef = tage.has(tag) ? tag : tagVersetzt(tag, -1);
  while (tage.has(pruef)) {
    zaehler++;
    pruef = tagVersetzt(pruef, -1);
  }
  return zaehler;
}

export function anzahlErledigt(zustand: Zustand): number {
  return zustand.erledigt.length + (zustand.beispielverlauf ? BEISPIEL_UEBUNGEN : 0);
}

/** Montag bis Sonntag der laufenden Woche. */
export function wocheMitStand(zustand: Zustand, tag: string) {
  const geuebt = geuebteTage(zustand, tag);
  const montag = wochenbeginn(tag);
  return ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((kurz, i) => {
    const datum = tagVersetzt(montag, i);
    return { kurz, geuebt: geuebt.has(datum), heute: datum === tag };
  });
}
