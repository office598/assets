import { Check, PawPrint } from "lucide-react";
import type { Partner } from "@/config/partner";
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
