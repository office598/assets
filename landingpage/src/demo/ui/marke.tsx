import { useState } from "react";
import { Check, PawPrint, Play } from "lucide-react";
import type { Partner } from "@/config/partner";
import type { Uebung } from "../inhalte/uebungen";
import { datei } from "../umgebung";

/**
 * Logo der Hundeschule. Ohne Logo-Datei erscheint ein Platzhalter: eine Pfote
 * auf der Markenfarbe.
 */
export function PartnerLogo({
  schule,
  className = "size-10",
}: {
  schule: Partner;
  className?: string;
}) {
  if (schule.logo) {
    return (
      <img
        src={datei(schule.logo)}
        alt=""
        className={`shrink-0 rounded-[26%] object-cover ${className}`}
      />
    );
  }
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-[26%] bg-marke text-auf-marke ${className}`}
    >
      <PawPrint className="size-[58%]" strokeWidth={2.4} aria-hidden />
    </span>
  );
}

const bildDatei: Record<Uebung["bild"], string> = {
  leine: "bilder/leine-800.webp",
  gruppe: "bilder/gruppe-800.webp",
  welpe: "bilder/welpe-800.webp",
  "hero-wald": "bilder/hero-wald-720.webp",
};

/** Platzhalter für das Übungsvideo der Hundeschule. Es wird nichts abgespielt. */
export function VideoPlatzhalter({
  bild,
  trainer,
}: {
  bild: Uebung["bild"];
  trainer: string;
}) {
  const [angetippt, setAngetippt] = useState(false);

  return (
    <button
      type="button"
      onClick={() => setAngetippt((wert) => !wert)}
      aria-label={`Video von ${trainer} abspielen (Platzhalter)`}
      className="relative block aspect-video w-full overflow-hidden rounded-2xl bg-ink text-left"
    >
      <img
        src={datei(bildDatei[bild])}
        alt=""
        loading="lazy"
        decoding="async"
        className={`absolute inset-0 size-full object-cover ${bild === "welpe" ? "object-[50%_30%]" : ""}`}
      />
      {angetippt ? (
        <span className="absolute inset-0 grid place-items-center bg-ink/80 p-6 text-center text-white">
          <span>
            <span className="block text-lg font-semibold">Platzhalter</span>
            <span className="mt-1 block text-[0.9375rem] text-white/85">
              Hier läuft später das Video von {trainer}.
            </span>
          </span>
        </span>
      ) : (
        <>
          <span className="absolute inset-0 bg-linear-to-t from-ink/75 via-ink/5 to-ink/15" />
          <span className="absolute left-1/2 top-1/2 grid size-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-marke-text shadow-lg">
            <Play className="size-7 translate-x-0.5 fill-current" aria-hidden />
          </span>
          <span className="absolute inset-x-3.5 bottom-3 flex items-center justify-between text-[0.8125rem] font-semibold text-white">
            <span>Video von {trainer}</span>
            <span className="rounded-full bg-ink/60 px-2 py-0.5">1:20</span>
          </span>
        </>
      )}
    </button>
  );
}

// Konfetti: sechzehn Teilchen, die vom Haken aus nach außen fliegen.
const konfettiFarben = [
  "var(--marke)",
  "var(--color-sand-400)",
  "var(--color-forest-400)",
  "var(--marke-text)",
];

const konfetti = Array.from({ length: 16 }, (_, i) => {
  const winkel = (i / 16) * Math.PI * 2 + (i % 2 ? 0.22 : -0.12);
  const weite = 74 + (i % 4) * 20;
  return {
    x: Math.round(Math.cos(winkel) * weite),
    y: Math.round(Math.sin(winkel) * weite - 18),
    drehung: (i % 2 ? 1 : -1) * (140 + i * 18),
    farbe: konfettiFarben[i % konfettiFarben.length],
    verzoegerung: (i % 5) * 45,
  };
});

/** Kleine Feier: ein Haken ploppt auf, Konfetti fliegt. */
export function Feier() {
  return (
    <div className="relative mx-auto grid size-28 place-items-center" aria-hidden>
      {konfetti.map((teil, i) => (
        <span
          key={i}
          className="absolute left-1/2 top-1/2 -ml-1 -mt-1.5 h-3 w-2 animate-konfetti rounded-[3px]"
          style={
            {
              "--kx": `${teil.x}px`,
              "--ky": `${teil.y}px`,
              "--kr": `${teil.drehung}deg`,
              background: teil.farbe,
              animationDelay: `${teil.verzoegerung}ms`,
            } as React.CSSProperties
          }
        />
      ))}
      <span className="grid size-20 animate-aufploppen place-items-center rounded-full bg-marke text-auf-marke shadow-lg">
        <Check className="size-10" strokeWidth={3} />
      </span>
    </div>
  );
}
