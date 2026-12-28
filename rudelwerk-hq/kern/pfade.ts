import path from "node:path";
import { fileURLToPath } from "node:url";

/** Projektordner (eine Ebene über kern/). */
export const wurzel = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Ordner mit den Branchenpaketen. HQ_BRANCHEN überschreibt ihn (für Tests). */
export function branchenOrdner(): string {
  return process.env.HQ_BRANCHEN ? path.resolve(process.env.HQ_BRANCHEN) : path.join(wurzel, "branchen");
}

/** Ordner mit Datenbanken und Einstellungen. HQ_DATEN überschreibt ihn. */
export function datenOrdner(): string {
  return process.env.HQ_DATEN ? path.resolve(process.env.HQ_DATEN) : path.join(wurzel, "daten");
}

/** Ordner mit den Anweisungen der Agenten. */
export function agentenOrdner(): string {
  return path.join(wurzel, "agents");
}
