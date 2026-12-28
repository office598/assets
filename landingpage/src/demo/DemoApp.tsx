"use client";

import { useEffect, useState } from "react";
import { partner } from "@/config/partner";
import { vollesProfil } from "./auswertung";
import { Abo, Shop } from "./bildschirme/Angebot";
import { Coach } from "./bildschirme/Coach";
import { ErsterErfolg, Profilschritt, Willkommen } from "./bildschirme/Einstieg";
import { Fortschritt } from "./bildschirme/Fortschritt";
import { Heute } from "./bildschirme/Heute";
import { Einstellungen, Mehr } from "./bildschirme/Mehr";
import { Uebung } from "./bildschirme/Uebung";
import { uebungen } from "./inhalte/uebungen";
import { Rahmen } from "./Rahmen";
import { gehe, useRoute } from "./route";
import { DemoSpeicher, useDemo } from "./speicher";
import type { Zustand } from "./typen";
import { aktuellerPartner } from "./umgebung";
import { Navigation, type Reiter } from "./ui/leisten";

/** Bildschirme mit unterer Navigationsleiste und der Reiter, der dabei leuchtet. */
const hauptbildschirme: Record<string, Reiter> = {
  heute: "heute",
  coach: "coach",
  fortschritt: "fortschritt",
  shop: "shop",
  mehr: "mehr",
  abo: "mehr",
  einstellungen: "mehr",
};

const istProfilschritt = (route: string) => /^profil-[1-5]$/.test(route);
const uebungAus = (route: string) =>
  route.startsWith("uebung-") ? route.slice("uebung-".length) : null;

/**
 * Welcher Bildschirm wirklich gezeigt wird. Ohne Hundeprofil führt jeder Weg
 * zum Willkommen, ohne erste Übung zur Gratis-Übung.
 */
function wirksameRoute(route: string, zustand: Zustand): string {
  if (!vollesProfil(zustand)) return istProfilschritt(route) ? route : "willkommen";
  if (istProfilschritt(route)) return route;
  if (!zustand.ersterErfolg) return "erfolg";
  if (route in hauptbildschirme) return route;
  const uebung = uebungAus(route);
  if (uebung && uebungen[uebung]) return route;
  return "heute";
}

function Bildschirm({ route }: { route: string }) {
  if (istProfilschritt(route)) return <Profilschritt schritt={Number(route.slice(-1))} />;
  const uebung = uebungAus(route);
  if (uebung) return <Uebung id={uebung} />;
  switch (route) {
    case "willkommen":
      return <Willkommen />;
    case "erfolg":
      return <ErsterErfolg />;
    case "coach":
      return <Coach />;
    case "fortschritt":
      return <Fortschritt />;
    case "shop":
      return <Shop />;
    case "abo":
      return <Abo />;
    case "mehr":
      return <Mehr />;
    case "einstellungen":
      return <Einstellungen />;
    default:
      return <Heute />;
  }
}

function Bildschirme() {
  const { zustand } = useDemo();
  const gewuenscht = useRoute();
  const route = wirksameRoute(gewuenscht, zustand);

  // Adresse nachziehen, wenn ein anderer Bildschirm gezeigt wird als gewünscht.
  useEffect(() => {
    if (gewuenscht !== "" && gewuenscht !== route) gehe(route, { ersetzen: true });
  }, [gewuenscht, route]);

  // Jeder Bildschirm beginnt oben.
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [route]);

  const reiter = uebungAus(route) ? "heute" : hauptbildschirme[route];

  return (
    <>
      <div key={route} className="flex flex-1 animate-einblenden flex-col">
        <Bildschirm route={route} />
      </div>
      {reiter && <Navigation aktiv={reiter} />}
    </>
  );
}

/** Die Kunden-App der Demo, für `/app` und für die Artefakt-Fassung. */
export default function DemoApp() {
  const [{ id, unbekannt }] = useState(aktuellerPartner);

  return (
    <Rahmen
      partnerId={id}
      unbekannt={unbekannt}
      titel={partner[id].name}
      installierbar
    >
      <DemoSpeicher partnerId={id}>
        <Bildschirme />
      </DemoSpeicher>
    </Rahmen>
  );
}
