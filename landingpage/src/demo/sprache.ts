import type { Partner } from "@/config/partner";
import type { Liebt, Profil } from "./typen";

/** "Milo" wird "Milos", "Max" wird "Max’". */
export function genitiv(name: string): string {
  return /[sßxz]$/i.test(name) ? `${name}’` : `${name}s`;
}

const belohnung: Record<Liebt, string> = {
  futter: "kleine Futterstücke",
  spielzeug: "ein Lieblingsspielzeug",
  lob: "viel ruhiges Lob",
};

/**
 * Setzt Hundename, Belohnung, Trainer und Hundeschule in einen Text ein:
 * `{name}`, `{names}` (Genitiv), `{belohnung}`, `{trainer}`, `{schule}`.
 */
export function fuelle(
  text: string,
  profil: Partial<Profil>,
  schule?: Partner,
): string {
  const name = profil.name?.trim() || "dein Hund";
  return text
    .replaceAll("{names}", profil.name?.trim() ? genitiv(name) : "deines Hundes")
    .replaceAll("{name}", name)
    .replaceAll("{belohnung}", profil.liebt ? belohnung[profil.liebt] : "eine Belohnung")
    .replaceAll("{trainer}", schule?.trainer ?? "")
    .replaceAll("{schule}", schule?.name ?? "");
}

/** 7.99 wird "7,99 €", 59 wird "59 €". */
export function euro(betrag: number): string {
  const zahl = Number.isInteger(betrag)
    ? String(betrag)
    : betrag.toFixed(2).replace(".", ",");
  return `${zahl}\u00a0€`;
}

const zweistellig = (n: number) => String(n).padStart(2, "0");

/** Kalendertag in Ortszeit als "2026-03-14". */
export function isoTag(datum = new Date()): string {
  return `${datum.getFullYear()}-${zweistellig(datum.getMonth() + 1)}-${zweistellig(datum.getDate())}`;
}

function alsDatum(tag: string): Date {
  const [jahr, monat, t] = tag.split("-").map(Number);
  return new Date(jahr, monat - 1, t, 12);
}

export function tagVersetzt(tag: string, tage: number): string {
  const datum = alsDatum(tag);
  datum.setDate(datum.getDate() + tage);
  return isoTag(datum);
}

/** Montag der Woche, in der der Tag liegt. */
export function wochenbeginn(tag: string): string {
  const wochentag = (alsDatum(tag).getDay() + 6) % 7;
  return tagVersetzt(tag, -wochentag);
}

/** "14. März" */
export function datumKurz(tag: string): string {
  return new Intl.DateTimeFormat("de-AT", { day: "numeric", month: "long" }).format(
    alsDatum(tag),
  );
}

/** "Sa., 14. März" */
export function datumMitWochentag(tag: string): string {
  return new Intl.DateTimeFormat("de-AT", {
    weekday: "short",
    day: "numeric",
    month: "long",
  }).format(alsDatum(tag));
}

/** Der nächste Samstag, frühestens in `abTagen` Tagen. */
export function naechsterSamstag(tag: string, abTagen: number): string {
  let kandidat = tagVersetzt(tag, abTagen);
  while (alsDatum(kandidat).getDay() !== 6) kandidat = tagVersetzt(kandidat, 1);
  return kandidat;
}

export function gruss(stunde: number): string {
  if (stunde < 11) return "Guten Morgen";
  if (stunde < 18) return "Hallo";
  return "Guten Abend";
}
