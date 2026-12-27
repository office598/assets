export type BookingRequest = {
  name: string;
  hundeschule: string;
  web: string;
  kundenzahl: string;
  nachricht: string;
};

/**
 * PLATZHALTER: Hier wird noch nichts verschickt.
 *
 * Solange das so bleibt, gehen Anfragen verloren. Vor dem Livegang entweder
 *  a) in `src/config/site.ts` einen Calendly- oder Cal.com-Link bei
 *     `bookingUrl` eintragen (dann wird dieses Formular gar nicht mehr gezeigt),
 *  b) oder hier die Daten an einen Formular-Dienst oder eine eigene
 *     Schnittstelle schicken, z. B.:
 *
 *       await fetch("https://…", {
 *         method: "POST",
 *         headers: { "Content-Type": "application/json" },
 *         body: JSON.stringify(request),
 *       });
 */
export async function sendBookingRequest(request: BookingRequest): Promise<void> {
  if (process.env.NODE_ENV !== "production") {
    console.info("[Platzhalter] Anfrage wurde nicht verschickt:", request);
  }
}
