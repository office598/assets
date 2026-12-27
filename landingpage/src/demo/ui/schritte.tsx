import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Maximize2, Volume2, VolumeX, X } from "lucide-react";
import type { Uebung } from "../inhalte/uebungen";
import { fuelle } from "../sprache";
import type { Profil } from "../typen";
import { datei } from "../umgebung";
import { Knopf } from "./basis";

/**
 * Schritt-für-Schritt-Ansicht einer Übung: Jeder Schritt ist eine Karte mit
 * eigenem kurzen Clip und dem Text darunter. Man wischt oder tippt auf Weiter.
 *
 * Die Clips sind Platzhalter: ein Ausschnitt aus dem Foto der Übung, der sich
 * langsam bewegt. Es wird kein Video geladen und kein Ton abgespielt.
 */

type Bild = Uebung["bild"];

const bildDatei: Record<Bild, string> = {
  leine: "bilder/leine-800.webp",
  gruppe: "bilder/gruppe-800.webp",
  welpe: "bilder/welpe-800.webp",
  "hero-wald": "bilder/hero-wald-720.webp",
};

/** Worauf der Clip je Schritt blickt, damit die Schritte verschieden aussehen. */
const blickpunkte: Record<Bild, [string, string, string, string]> = {
  leine: ["50% 40%", "56% 42%", "46% 50%", "42% 72%"],
  gruppe: ["52% 50%", "24% 36%", "72% 36%", "42% 52%"],
  welpe: ["55% 32%", "72% 30%", "62% 28%", "50% 20%"],
  "hero-wald": ["42% 42%", "42% 28%", "46% 42%", "38% 34%"],
};

/** Länge des Clips in Sekunden und Bewegung des Ausschnitts (Zoom von, bis). */
const ablauf = [
  { dauer: 8, von: 1, bis: 1.2 },
  { dauer: 12, von: 1.6, bis: 1.35 },
  { dauer: 10, von: 1.25, bis: 1.5 },
  { dauer: 14, von: 1.45, bis: 1.1 },
];

type ClipProps = { bild: Bild; schritt: number; laeuft: boolean };

/** Das bewegte Bild samt Laufzeile. Füllt den umgebenden Kasten. */
function ClipBild({ bild, schritt, laeuft }: ClipProps) {
  const { dauer, von, bis } = ablauf[schritt % ablauf.length];
  const punkt = blickpunkte[bild][schritt % 4];
  const lauf = {
    animationDuration: `${dauer}s`,
    animationPlayState: laeuft ? "running" : "paused",
  };
  return (
    <>
      <img
        src={datei(bildDatei[bild])}
        alt=""
        decoding="async"
        className="absolute inset-0 size-full animate-clip object-cover"
        style={
          {
            ...lauf,
            objectPosition: punkt,
            transformOrigin: punkt,
            transform: `scale(${von})`,
            "--clip-bis": bis,
          } as React.CSSProperties
        }
      />
      <span className="absolute inset-0 bg-linear-to-t from-ink/60 via-transparent to-ink/10" />
      <span className="absolute inset-x-0 bottom-0 h-1 bg-white/30">
        <span
          className="block h-full origin-left animate-clip-laufzeile bg-white"
          style={{ ...lauf, transform: "scaleX(0)" }}
        />
      </span>
    </>
  );
}

/** Der Clip im Vollbild, dort später mit Ton. */
function ClipVollbild({
  offen,
  onSchliessen,
  bild,
  schritt,
  anzahl,
  text,
  trainer,
}: {
  offen: boolean;
  onSchliessen: () => void;
  bild: Bild;
  schritt: number;
  anzahl: number;
  text: string;
  trainer: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const fenster = dialog.current;
    if (!fenster) return;
    if (offen && !fenster.open) fenster.showModal();
    if (!offen && fenster.open) fenster.close();
  }, [offen]);

  return (
    <dialog
      ref={dialog}
      aria-label={`Clip zu Schritt ${schritt + 1}`}
      onClose={onSchliessen}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-ink p-0 text-white backdrop:bg-ink"
    >
      {offen && (
        <div className="mx-auto flex h-full max-w-[30rem] flex-col">
          <div className="flex items-center justify-between gap-3 py-1.5 pl-5 pr-2.5 pt-[max(0.375rem,env(safe-area-inset-top))]">
            <p className="font-semibold">
              Schritt {schritt + 1} von {anzahl}
            </p>
            <button
              type="button"
              onClick={onSchliessen}
              aria-label="Vollbild schließen"
              className="grid size-11 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-white"
            >
              <X className="size-6" aria-hidden />
            </button>
          </div>
          <div className="relative min-h-0 flex-1 overflow-hidden">
            <ClipBild bild={bild} schritt={schritt} laeuft />
          </div>
          <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
            <p className="text-[1.0625rem] leading-relaxed">{text}</p>
            <p className="mt-3 flex items-start gap-2.5 text-[0.9375rem] leading-snug text-white/80">
              <Volume2 className="mt-px size-5 shrink-0" aria-hidden />
              Platzhalter: Hier läuft später der Clip von {trainer} zu diesem
              Schritt, mit Ton.
            </p>
          </div>
        </div>
      )}
    </dialog>
  );
}

const wenigerBewegung = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function Schrittfolge({
  uebung,
  profil,
  trainer,
  children,
}: {
  uebung: Uebung;
  profil: Profil;
  trainer: string;
  /**
   * Was beim letzten Schritt statt „Weiter“ steht. Bekommt den Knopf zum
   * vorherigen Schritt, damit er in derselben Zeile bleiben kann.
   */
  children: (zurueck: React.ReactNode) => React.ReactNode;
}) {
  const bahn = useRef<HTMLOListElement>(null);
  const [aktiv, setAktiv] = useState(0);
  // Kurz nach dem Tippen auf Weiter: Die Karte gleitet noch. So lange zählt die
  // Position der Bahn nicht, und ein Doppeltipp trifft nicht den nächsten Knopf.
  const [gleitet, setGleitet] = useState(false);
  const [vollbild, setVollbild] = useState(false);

  const anzahl = uebung.schritte.length;
  const letzter = aktiv === anzahl - 1;

  useEffect(() => {
    if (!gleitet) return;
    const wecker = setTimeout(() => setGleitet(false), 600);
    return () => clearTimeout(wecker);
  }, [gleitet, aktiv]);

  function geheZu(schritt: number) {
    const element = bahn.current;
    if (!element) return;
    setAktiv(schritt);
    setGleitet(true);
    element.scrollTo({
      left: schritt * element.clientWidth,
      behavior: wenigerBewegung() ? "instant" : "smooth",
    });
  }

  function beimWischen() {
    const element = bahn.current;
    if (!element || gleitet) return;
    const schritt = Math.round(element.scrollLeft / element.clientWidth);
    setAktiv(Math.min(Math.max(schritt, 0), anzahl - 1));
  }

  const zurueck = aktiv > 0 && (
    <Knopf
      art="rand"
      aria-label="Vorheriger Schritt"
      onClick={() => geheZu(aktiv - 1)}
      className="w-14 shrink-0 px-0!"
    >
      <ArrowLeft className="size-[22px]" aria-hidden />
    </Knopf>
  );

  return (
    <section aria-label="Schritt für Schritt">
      <p aria-live="polite" className="text-[0.9375rem] font-semibold">
        Schritt {aktiv + 1} von {anzahl}
      </p>
      <div
        className="mt-2 flex gap-1.5"
        role="progressbar"
        aria-label="Schritte der Übung"
        aria-valuemin={1}
        aria-valuemax={anzahl}
        aria-valuenow={aktiv + 1}
      >
        {uebung.schritte.map((schritt, i) => (
          <span
            key={schritt}
            className={`h-1.5 flex-1 rounded-full transition-colors ${i <= aktiv ? "bg-marke" : "bg-sand-200"}`}
          />
        ))}
      </div>

      <ol
        ref={bahn}
        onScroll={beimWischen}
        onPointerDown={() => setGleitet(false)}
        className="scrollbar-none -mx-5 mt-3.5 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
      >
        {uebung.schritte.map((schritt, i) => (
          <li
            key={schritt}
            aria-hidden={i !== aktiv}
            className="flex w-full shrink-0 snap-center snap-always flex-col px-5"
          >
            <div className="flex-1 overflow-hidden rounded-2xl border border-sand-200 bg-white">
              {/* Die Höhe richtet sich nach dem Bildschirm, damit „Weiter“ auch am
                  kleinen Handy ohne Scrollen zu sehen ist. */}
              <button
                type="button"
                tabIndex={i === aktiv ? 0 : -1}
                onClick={() => setVollbild(true)}
                aria-label={`Clip zu Schritt ${i + 1} im Vollbild mit Ton zeigen (Platzhalter)`}
                className="relative block h-[clamp(8.5rem,100dvh-29.5rem,17rem)] w-full overflow-hidden bg-ink focus-visible:-outline-offset-4 focus-visible:outline-white"
              >
                <ClipBild bild={uebung.bild} schritt={i} laeuft={i === aktiv && !vollbild} />
                <span className="absolute inset-x-3.5 bottom-3.5 flex items-center justify-between text-[0.8125rem] font-semibold text-white">
                  <span className="flex items-center gap-1.5">
                    <VolumeX className="size-4" aria-hidden />
                    Clip von {trainer}
                  </span>
                  <Maximize2 className="size-4" aria-hidden />
                </span>
              </button>
              <div className="flex gap-3.5 p-4">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-marke-100 text-[0.9375rem] font-bold text-marke-text">
                  {i + 1}
                </span>
                <p className="pt-0.5 text-[1.0625rem] leading-relaxed">
                  {fuelle(schritt, profil)}
                </p>
              </div>
            </div>
          </li>
        ))}
      </ol>

      <div className={`mt-4 ${gleitet && letzter ? "pointer-events-none" : ""}`}>
        {letzter ? (
          children(zurueck)
        ) : (
          <div className="flex gap-3">
            {zurueck}
            <Knopf className="flex-1" onClick={() => geheZu(aktiv + 1)}>
              Weiter
            </Knopf>
          </div>
        )}
      </div>

      <ClipVollbild
        offen={vollbild}
        onSchliessen={() => setVollbild(false)}
        bild={uebung.bild}
        schritt={aktiv}
        anzahl={anzahl}
        text={fuelle(uebung.schritte[aktiv], profil)}
        trainer={trainer}
      />
    </section>
  );
}
