/** Leitet die Anfragen der Oberfläche an den Server-Code in dieser Seite um. */
import { lesbarAuf } from "../dashboard/icon.ts";
import { erstelleServer } from "../dashboard/server.ts";
import { aktivesPaket, ladePaket } from "../kern/pakete.ts";

const server = erstelleServer() as unknown as { rufe(adresse: string, optionen?: RequestInit): Promise<Response> };
const netz = window.fetch.bind(window);

/** Farben des aktiven Pakets, sonst liefert sie der Server als paket.css. */
export function setzeFarben(): void {
  const { farben } = ladePaket(aktivesPaket());
  document.getElementById("paketfarben")!.textContent =
    `:root{--primaer:${farben.primaer};--akzent:${farben.akzent};--hintergrund:${farben.hintergrund};--auf-primaer:${lesbarAuf(farben.primaer)}}`;
}

window.fetch = async (adresse, optionen) => {
  if (typeof adresse !== "string" || !adresse.startsWith("/api/")) return netz(adresse, optionen);
  const antwort = await server.rufe(adresse, optionen);
  if (adresse === "/api/paket") setzeFarben();
  return antwort;
};

// Nach dem Umschalten den Bereich „Mehr“ neu zeichnen: kurz weg und wieder hin.
window.addEventListener("paket-gewechselt", () => {
  window.addEventListener("hashchange", () => window.location.replace("#mehr"), { once: true });
  window.location.replace("#leads");
});
