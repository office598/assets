/**
 * Liest CSV-Text in Zeilen und Felder. Versteht Anführungszeichen mit
 * verdoppelten Anführungszeichen darin, Zeilenumbrüche in Feldern, Windows-
 * und Unix-Zeilenenden und erkennt selbst, ob Komma, Strichpunkt oder
 * Tabulator trennt (Excel auf Deutsch speichert mit Strichpunkt).
 */
export function leseCsv(eingabe: string): string[][] {
  const text = eingabe.replace(/^\uFEFF/, "");
  const trenner = erkenneTrenner(text);
  const zeilen: string[][] = [];
  let zeile: string[] = [];
  let feld = "";
  let inAnfuehrung = false;
  let feldBegonnen = false;

  for (let i = 0; i < text.length; i++) {
    const zeichen = text[i];
    if (inAnfuehrung) {
      if (zeichen === '"') {
        if (text[i + 1] === '"') {
          feld += '"';
          i++;
        } else {
          inAnfuehrung = false;
        }
      } else {
        feld += zeichen;
      }
      continue;
    }
    if (zeichen === '"' && !feldBegonnen) {
      inAnfuehrung = true;
      feldBegonnen = true;
    } else if (zeichen === trenner) {
      zeile.push(feld);
      feld = "";
      feldBegonnen = false;
    } else if (zeichen === "\n" || zeichen === "\r") {
      if (zeichen === "\r" && text[i + 1] === "\n") i++;
      zeile.push(feld);
      zeilen.push(zeile);
      zeile = [];
      feld = "";
      feldBegonnen = false;
    } else {
      feld += zeichen;
      if (zeichen !== " ") feldBegonnen = true;
    }
  }
  if (feld !== "" || zeile.length > 0) {
    zeile.push(feld);
    zeilen.push(zeile);
  }
  return zeilen
    .map((felder) => felder.map((inhalt) => inhalt.trim()))
    .filter((felder) => felder.some((inhalt) => inhalt !== ""));
}

/** Zählt in der ersten Zeile, welches Trennzeichen außerhalb von Anführungszeichen am häufigsten ist. */
function erkenneTrenner(text: string): string {
  const anzahl: Record<string, number> = { ",": 0, ";": 0, "\t": 0 };
  let inAnfuehrung = false;
  for (const zeichen of text) {
    if (zeichen === '"') inAnfuehrung = !inAnfuehrung;
    else if (!inAnfuehrung && (zeichen === "\n" || zeichen === "\r")) break;
    else if (!inAnfuehrung && zeichen in anzahl) anzahl[zeichen]++;
  }
  if (anzahl[";"] > anzahl[","] && anzahl[";"] >= anzahl["\t"]) return ";";
  if (anzahl["\t"] > anzahl[","]) return "\t";
  return ",";
}
