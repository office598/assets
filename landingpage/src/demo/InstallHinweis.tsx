import { useState } from "react";
import { Share, X } from "lucide-react";
import { partner, type PartnerId } from "@/config/partner";
import { laeuftAlsApp, useInstallation } from "./installation";
import { Knopf } from "./ui/basis";
import { aufWebsite } from "./umgebung";

type Geraet = "iphone" | "android" | "sonst";

function geraet(): Geraet {
  try {
    const kennung = navigator.userAgent;
    // Das iPad gibt sich als Mac aus, hat aber einen Touch-Bildschirm.
    if (/iPhone|iPad|iPod/.test(kennung)) return "iphone";
    if (/Macintosh/.test(kennung) && navigator.maxTouchPoints > 1) return "iphone";
    if (/Android/.test(kennung)) return "android";
  } catch {
    // Ohne Angaben zum Gerät gibt es keinen Hinweis.
  }
  return "sonst";
}

function schonGeschlossen(schluessel: string): boolean {
  try {
    return localStorage.getItem(schluessel) === "zu";
  } catch {
    return false;
  }
}

/**
 * Hinweis „App installieren“ beim ersten Öffnen im Browser. Die App kommt nicht
 * in den App Store, sondern wird direkt von der Website installiert: unter
 * Android mit einem Knopf, am iPhone über „Teilen“. Wer den Hinweis schließt
 * oder die App installiert hat, sieht ihn nicht wieder. Die Anleitung bleibt
 * unter „Mehr“ erreichbar.
 */
export function InstallHinweis({ partnerId }: { partnerId: PartnerId }) {
  const schule = partner[partnerId];
  const schluessel = `demo-app:installhinweis:${partnerId}`;
  const { bereit, installiere } = useInstallation();
  const [art] = useState(geraet);
  const [alsApp] = useState(laeuftAlsApp);
  const [zu, setZu] = useState(() => schonGeschlossen(schluessel));

  if (!aufWebsite() || alsApp || zu) return null;
  // Am Rechner gibt es den Hinweis nur, wenn der Browser installieren kann.
  if (art === "sonst" && !bereit) return null;

  const schliesse = () => {
    setZu(true);
    try {
      localStorage.setItem(schluessel, "zu");
    } catch {
      // Privater Modus: Der Hinweis kommt beim nächsten Öffnen wieder.
    }
  };

  return (
    <aside
      aria-label="App installieren"
      className="flex animate-einblenden items-start gap-3 border-b border-sand-200 bg-white py-3 pl-4 pr-1.5"
    >
      <img
        src={`/partner/${partnerId}/apple-touch-icon.png`}
        alt=""
        width={44}
        height={44}
        className="mt-0.5 size-11 shrink-0 rounded-[26%] shadow-sm ring-1 ring-sand-200"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold leading-snug">App installieren</p>
        {bereit ? (
          <>
            <p className="text-[0.875rem] leading-snug text-ink-soft">
              Legt {schule.kurzname} mit eigenem Symbol auf deinen Startbildschirm.
            </p>
            <Knopf
              gross={false}
              className="mt-2.5"
              onClick={() => {
                installiere();
                schliesse();
              }}
            >
              Installieren
            </Knopf>
          </>
        ) : art === "iphone" ? (
          <p className="text-[0.875rem] leading-snug text-ink-soft">
            Tippe auf Teilen{" "}
            <Share className="inline size-4 -translate-y-px text-marke-text" aria-hidden />, dann
            auf „Zum Home-Bildschirm“.
          </p>
        ) : (
          <p className="text-[0.875rem] leading-snug text-ink-soft">
            Tippe im Browser-Menü auf „App installieren“ oder „Zum Startbildschirm
            hinzufügen“.
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={schliesse}
        aria-label="Hinweis schließen"
        className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-sand-100"
      >
        <X className="size-5" aria-hidden />
      </button>
    </aside>
  );
}
