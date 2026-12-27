import { useEffect, useState } from "react";
import { partner, type PartnerId } from "@/config/partner";
import { markenfarben } from "./farben";
import { InstallHinweis } from "./InstallHinweis";
import { aufWebsite } from "./umgebung";

type Props = {
  partnerId: PartnerId;
  /** In der Adresse stand ein Partner, den es nicht gibt. */
  unbekannt: string | null;
  /** Titel im Browser-Tab. */
  titel: string;
  /** Die Kunden-App ist handybreit, die Trainer-Ansicht darf breiter werden. */
  breit?: boolean;
  /** App-Symbol und Angaben zum Installieren auf diese Hundeschule umstellen. */
  installierbar?: boolean;
  children: React.ReactNode;
};

/**
 * Äußerer Rahmen der Demo: setzt die Markenfarbe der Hundeschule und hält die
 * App am Desktop in Handybreite.
 */
export function Rahmen({
  partnerId,
  unbekannt,
  titel,
  breit = false,
  installierbar = false,
  children,
}: Props) {
  const schule = partner[partnerId];
  const farben = markenfarben(schule.farbe);
  const [hinweisZu, setHinweisZu] = useState(false);

  // Titel im Browser-Tab. Die Seite bringt den Titel der Standard-Hundeschule
  // mit und setzt ihn beim Laden noch einmal, deshalb wird er hier gehalten.
  useEffect(() => {
    if (!aufWebsite()) return;
    const setze = () => {
      if (document.title !== titel) document.title = titel;
    };
    setze();
    const waechter = new MutationObserver(setze);
    waechter.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => waechter.disconnect();
  }, [titel]);

  return (
    <div
      data-demo
      className="flex min-h-dvh flex-1 flex-col text-ink"
      style={
        {
          "--marke": farben.marke,
          "--marke-dunkel": farben.dunkel,
          "--marke-text": farben.text,
          "--auf-marke": farben.aufMarke,
        } as React.CSSProperties
      }
    >
      {installierbar && aufWebsite() && (
        // Angaben zum Installieren als Web-App. React setzt diese Zeilen in
        // den Seitenkopf. Symbol und Manifest gehören zur Hundeschule aus der
        // Adresse und entstehen beim Bauen aus src/config/partner.ts.
        <>
          <link rel="manifest" href={`/partner/${partnerId}/manifest.webmanifest`} />
          <link rel="apple-touch-icon" href={`/partner/${partnerId}/apple-touch-icon.png`} />
          <meta name="mobile-web-app-capable" content="yes" />
          <meta name="apple-mobile-web-app-capable" content="yes" />
          <meta name="apple-mobile-web-app-title" content={schule.kurzname} />
          <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        </>
      )}
      <div
        className={`relative mx-auto flex min-h-dvh w-full flex-col bg-sand-50 ${
          breit ? "max-w-5xl" : "max-w-[30rem] shadow-[0_0_70px_-24px_rgba(15,29,22,0.35)]"
        }`}
      >
        {unbekannt && !hinweisZu && (
          <div
            role="alert"
            className="flex items-start gap-3 bg-ink px-4 py-3 text-[0.875rem] leading-snug text-white"
          >
            <p className="flex-1">
              Den Partner „{unbekannt}“ gibt es in <code>src/config/partner.ts</code>{" "}
              nicht. Zu sehen ist {schule.name}.
            </p>
            <button
              type="button"
              onClick={() => setHinweisZu(true)}
              className="shrink-0 rounded-full px-2 py-0.5 font-semibold underline underline-offset-2"
            >
              Schließen
            </button>
          </div>
        )}
        {installierbar && <InstallHinweis partnerId={partnerId} />}
        {children}
      </div>
    </div>
  );
}
