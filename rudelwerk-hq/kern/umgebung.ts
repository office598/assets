import fs from "node:fs";
import path from "node:path";
import { wurzel } from "./pfade.ts";

/**
 * Liest Einstellungen aus der Datei .env im Projektordner, falls es sie gibt.
 * Was beim Aufruf schon gesetzt ist, hat Vorrang.
 */
export function ladeUmgebung(): void {
  const datei = path.join(wurzel, ".env");
  if (!fs.existsSync(datei)) return;
  try {
    process.loadEnvFile(datei);
  } catch (fehler) {
    console.error(`Die Datei .env konnte nicht gelesen werden: ${(fehler as Error).message}`);
  }
}
