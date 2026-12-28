// Was der Server sonst noch einbindet. In der Vorschau gibt es weder Anmeldung noch
// Dateiauslieferung, darum genügt fast überall ein Platzhalter.
export const fileURLToPath = (adresse) => new URL(adresse).pathname;
export const stripTypeScriptTypes = (code) => code;
const unbenutzt = () => {
  throw new Error("In der Vorschau nicht vorhanden.");
};
export default {
  createHash: unbenutzt,
  createHmac: unbenutzt,
  randomBytes: () => new Uint8Array(32),
  timingSafeEqual: unbenutzt,
  deflateSync: unbenutzt,
};
