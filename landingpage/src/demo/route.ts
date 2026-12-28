import { useSyncExternalStore } from "react";

/**
 * Die App ist eine einzige Seite. Welcher Bildschirm zu sehen ist, steht hinter
 * dem # in der Adresse (z. B. /app#coach). So funktioniert die Zurück-Taste des
 * Handys, und `?partner=…` bleibt beim Wechseln erhalten.
 */

const ausAdresse = () => {
  try {
    return window.location.hash.slice(1);
  } catch {
    return "";
  }
};

let route = typeof window === "undefined" ? "" : ausAdresse();
/** Der Bildschirm, von dem aus zuletzt mit `gehe` weitergeschaltet wurde. */
let herkunft: string | null = null;
const lauscher = new Set<() => void>();

function setze(neu: string) {
  if (neu === route) return;
  route = neu;
  lauscher.forEach((melde) => melde());
}

if (typeof window !== "undefined") {
  window.addEventListener("hashchange", () => {
    const neu = ausAdresse();
    if (neu === route) return; // Echo eines eigenen Wechsels
    herkunft = null; // Zurück- oder Vor-Taste des Browsers
    setze(neu);
  });
}

function abonniere(melde: () => void) {
  lauscher.add(melde);
  return () => {
    lauscher.delete(melde);
  };
}

/** Der Name des aktuellen Bildschirms, z. B. "heute" oder "uebung-blickkontakt". */
export function useRoute(): string {
  return useSyncExternalStore(
    abonniere,
    () => route,
    () => "",
  );
}

/**
 * Wechselt den Bildschirm. Mit `ersetzen` entsteht kein neuer Eintrag im
 * Verlauf, die Zurück-Taste überspringt den alten Bildschirm also.
 */
export function gehe(ziel: string, { ersetzen = false } = {}) {
  if (ziel === route) return;
  herkunft = ersetzen ? null : route;
  setze(ziel);
  try {
    if (ersetzen) window.location.replace(`#${ziel}`);
    else window.location.hash = ziel;
  } catch {
    // Lässt sich die Adresse nicht ändern, gilt der Wechsel trotzdem.
  }
}

/**
 * Der Zurück-Pfeil in der App. Kam man gerade von `ziel`, geht es im Verlauf
 * einen Schritt zurück. Sonst ersetzt `ziel` den aktuellen Bildschirm.
 */
export function hoch(ziel: string) {
  if (herkunft === ziel) {
    herkunft = null;
    try {
      window.history.back();
      return;
    } catch {
      // weiter unten ersetzen
    }
  }
  gehe(ziel, { ersetzen: true });
}
