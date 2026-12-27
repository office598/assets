import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Inhalt einer gültigen branche.json für Tests, ohne Bezug zu einer echten Branche. */
export function beispielBranche(markenname: string, zusatz: Record<string, unknown> = {}): string {
  return JSON.stringify({
    ...zusatz,
    markenname,
    farben: { primaer: "#2a4d3a", akzent: "#b0935f", hintergrund: "#fbf9f5" },
    zielgruppe: "Beispielbetriebe",
    laender: ["Österreich"],
    suchbegriffe: ["Beispiel"],
    prioritaet_regeln: { A: "groß", B: "mittel", C: "klein" },
    absender_adresse: "",
    termin_link: "",
  });
}

/**
 * Legt einen eigenen Ordner mit Branchenpaketen und Daten an und zeigt mit
 * den Umgebungsvariablen darauf. So berührt kein Test die echten Daten.
 */
export function testUmgebung(pakete: string[] = ["beispiel"]): { ordner: string; branchen: string; daten: string } {
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "hq-test-"));
  const branchen = path.join(ordner, "branchen");
  const daten = path.join(ordner, "daten");
  fs.mkdirSync(daten, { recursive: true });
  for (const id of [...pakete, "vorlage"]) {
    fs.mkdirSync(path.join(branchen, id), { recursive: true });
    // Die Pakete „erste“ und „beispiel“ bringen eine Vorgabe für den Umsatzanteil mit, die anderen nicht.
    const zusatz = id === "erste" || id === "beispiel" ? { umsatzanteil_partner_prozent: 50, stufen: ["Basis", "Club"] } : {};
    fs.writeFileSync(path.join(branchen, id, "branche.json"), beispielBranche(id === "vorlage" ? "" : `Marke ${id}`, zusatz));
    fs.writeFileSync(path.join(branchen, id, "vertriebs-paket.md"), "");
  }
  process.env.HQ_BRANCHEN = branchen;
  process.env.HQ_DATEN = daten;
  delete process.env.HQ_PAKET;
  return { ordner, branchen, daten };
}

/** Wartet auf einen Fehler mit einer bestimmten Kennung. */
export function fehlerCode(code: string): (fehler: unknown) => boolean {
  return (fehler) => (fehler as { code?: string }).code === code;
}
