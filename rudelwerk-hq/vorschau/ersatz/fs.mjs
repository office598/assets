// Ein Dateisystem im Arbeitsspeicher, so weit der Kern es braucht.
const dateien = new Map(Object.entries(__DATEIEN__));

const fehlt = (pfad) => Object.assign(new Error(`Datei nicht gefunden: ${pfad}`), { code: "ENOENT" });
const istOrdner = (pfad) => [...dateien.keys()].some((name) => name.startsWith(`${pfad}/`));

const fs = {
  existsSync: (pfad) => dateien.has(pfad) || istOrdner(pfad),
  readFileSync(pfad) {
    if (!dateien.has(pfad)) throw fehlt(pfad);
    return dateien.get(pfad);
  },
  writeFileSync(pfad, inhalt) {
    dateien.set(pfad, String(inhalt));
  },
  mkdirSync() {},
  readdirSync(ordner) {
    const namen = new Map();
    for (const pfad of dateien.keys()) {
      if (!pfad.startsWith(`${ordner}/`)) continue;
      const [name, ...rest] = pfad.slice(ordner.length + 1).split("/");
      namen.set(name, rest.length > 0);
    }
    return [...namen].map(([name, ordnerDarin]) => ({ name, isDirectory: () => ordnerDarin }));
  },
  statSync(pfad) {
    if (!dateien.has(pfad)) throw fehlt(pfad);
    return { mtimeMs: 0, isFile: () => true };
  },
};
export default fs;
