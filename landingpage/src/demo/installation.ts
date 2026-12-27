import { useSyncExternalStore } from "react";

/**
 * Installation als Web-App. Chrome und Edge melden mit `beforeinstallprompt`,
 * dass sie die App installieren können. Dann zeigt die App einen eigenen Knopf.
 * Safari am iPhone kennt das nicht, dort geht es über „Teilen“.
 */
type InstallEreignis = Event & { prompt: () => Promise<unknown> };

let angebot: InstallEreignis | null = null;
const lauscher = new Set<() => void>();
const melde = () => lauscher.forEach((l) => l());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (ereignis) => {
    ereignis.preventDefault();
    angebot = ereignis as InstallEreignis;
    melde();
  });
  window.addEventListener("appinstalled", () => {
    angebot = null;
    melde();
  });
}

function abonniere(l: () => void) {
  lauscher.add(l);
  return () => {
    lauscher.delete(l);
  };
}

export function useInstallation() {
  const bereit = useSyncExternalStore(
    abonniere,
    () => angebot !== null,
    () => false,
  );
  return {
    /** Der Browser bietet die Installation an. */
    bereit,
    installiere: () => {
      void angebot?.prompt();
      angebot = null;
      melde();
    },
  };
}

/** Läuft die Seite bereits als installierte App (ohne Browserleiste)? */
export function laeuftAlsApp(): boolean {
  try {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as { standalone?: boolean }).standalone === true
    );
  } catch {
    return false;
  }
}
