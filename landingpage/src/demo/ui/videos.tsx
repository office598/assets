import { useEffect, useRef, useState } from "react";
import { Maximize2, Pause, Play, Volume2, VolumeX, X } from "lucide-react";
import { videos, type Uebung } from "../inhalte/uebungen";
import { fuelle } from "../sprache";
import type { Profil } from "../typen";
import { datei } from "../umgebung";
import { Knopf } from "./basis";

/**
 * Die Videos einer Übung: erst die Vorbereitung, dann die Übung selbst, bei
 * manchen noch ein drittes zum Steigern. Oben läuft das Video, darunter stehen
 * die Schritte. Der Schritt, den das Video gerade erklärt, ist hervorgehoben;
 * antippen springt an diese Stelle.
 *
 * Die Videos sind Platzhalter: Ausschnitte aus dem Foto der Übung, die sich
 * langsam bewegen. Es wird kein Video geladen und kein Ton abgespielt.
 */

type Bild = Uebung["bild"];

const bildDatei: Record<Bild, string> = {
  leine: "bilder/leine-800.webp",
  gruppe: "bilder/gruppe-800.webp",
  welpe: "bilder/welpe-800.webp",
  "hero-wald": "bilder/hero-wald-720.webp",
};

/** Vier Einstellungen je Foto, damit jeder Schritt ein anderes Bild zeigt. */
const blickpunkte: Record<Bild, [string, string, string, string]> = {
  leine: ["50% 40%", "56% 42%", "46% 50%", "42% 72%"],
  gruppe: ["52% 50%", "24% 36%", "72% 36%", "42% 52%"],
  welpe: ["55% 32%", "72% 30%", "62% 28%", "50% 20%"],
  "hero-wald": ["42% 42%", "42% 28%", "46% 42%", "38% 34%"],
};

/** Bewegung der vier Einstellungen: Zoom von, bis. */
const zoom = [
  { von: 1, bis: 1.2 },
  { von: 1.6, bis: 1.35 },
  { von: 1.25, bis: 1.5 },
  { von: 1.45, bis: 1.1 },
];

/** Wie lange das Video bei einem Schritt bleibt: so lange, wie man zum Lesen braucht. */
const sekunden = (text: string) => Math.max(4, Math.round(text.length / 13));

const wenigerBewegung = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type VideoProps = {
  bild: Bild;
  /** Welche der vier Einstellungen zu sehen ist. */
  einstellung: number;
  schritt: number;
  anzahl: number;
  dauer: number;
  /** Zählt bei jedem Sprung hoch, damit der Schritt von vorn beginnt. */
  sprung: number;
  laeuft: boolean;
  /** Ohne Bewegung zeigt das Video nur das Standbild des Schritts. */
  still: boolean;
  onSchrittZuEnde: () => void;
};

/** Das bewegte Bild samt Zeitleiste. Füllt den umgebenden Kasten. */
function Videobild({
  bild,
  einstellung,
  schritt,
  anzahl,
  dauer,
  sprung,
  laeuft,
  still,
  onSchrittZuEnde,
}: VideoProps) {
  const { von, bis } = zoom[einstellung];
  const punkt = blickpunkte[bild][einstellung];
  const lauf = {
    animationDuration: `${dauer}s`,
    animationPlayState: laeuft ? "running" : "paused",
  };
  return (
    <>
      <img
        key={`${einstellung}-${sprung}`}
        src={datei(bildDatei[bild])}
        alt=""
        decoding="sync"
        className={`absolute inset-0 size-full object-cover ${still ? "" : "animate-video"}`}
        style={
          {
            ...lauf,
            objectPosition: punkt,
            transformOrigin: punkt,
            transform: `scale(${von})`,
            "--video-bis": bis,
          } as React.CSSProperties
        }
      />
      <span className="absolute inset-0 bg-linear-to-t from-ink/65 via-transparent to-ink/10" />
      <span className="absolute inset-x-3 bottom-2.5 flex gap-1">
        {Array.from({ length: anzahl }, (_, i) => (
          <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/35">
            {i < schritt || (still && i === schritt) ? (
              <span className="block h-full bg-white" />
            ) : (
              i === schritt && (
                <span
                  key={sprung}
                  className="block h-full origin-left animate-video-zeit bg-white"
                  style={{ ...lauf, transform: "scaleX(0)" }}
                  onAnimationEnd={onSchrittZuEnde}
                />
              )
            )}
          </span>
        ))}
      </span>
    </>
  );
}

function PauseKnopf({ laeuft, onWechsel }: { laeuft: boolean; onWechsel: () => void }) {
  const Symbol = laeuft ? Pause : Play;
  return (
    <button
      type="button"
      onClick={onWechsel}
      aria-label={laeuft ? "Video anhalten" : "Video abspielen"}
      className="absolute bottom-4 left-1 grid size-11 place-items-center text-white focus-visible:-outline-offset-4 focus-visible:outline-white"
    >
      <span className="grid size-8 place-items-center rounded-full bg-ink/55">
        <Symbol className="size-4 fill-current" aria-hidden />
      </span>
    </button>
  );
}

/** Das Video im Vollbild, dort später mit Ton. */
function Vollbild({
  offen,
  onSchliessen,
  titel,
  children,
}: {
  offen: boolean;
  onSchliessen: () => void;
  titel: string;
  children: React.ReactNode;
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
      aria-label={`Video: ${titel}`}
      onClose={onSchliessen}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-ink p-0 text-white backdrop:bg-ink"
    >
      {offen && (
        <div className="mx-auto flex h-full max-w-[30rem] flex-col">
          <div className="flex items-center justify-between gap-3 pb-1.5 pl-5 pr-2.5 pt-[max(0.375rem,env(safe-area-inset-top))]">
            <p className="font-semibold">{titel}</p>
            <button
              type="button"
              onClick={onSchliessen}
              aria-label="Vollbild schließen"
              className="grid size-11 place-items-center rounded-full hover:bg-white/15 focus-visible:outline-white"
            >
              <X className="size-6" aria-hidden />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Uebungsvideos({
  uebung,
  profil,
  trainer,
  unterKopfzeile = false,
  children,
}: {
  uebung: Uebung;
  profil: Profil;
  trainer: string;
  /** Hat der Bildschirm eine feste Kopfzeile, bleibt das Video darunter stehen. */
  unterKopfzeile?: boolean;
  /** Was nach dem letzten Video statt „Weiter“ steht. */
  children: React.ReactNode;
}) {
  const [still] = useState(wenigerBewegung);
  const [teil, setTeil] = useState(0);
  const [stelle, setStelle] = useState({ schritt: 0, sprung: 0 });
  const [laeuft, setLaeuft] = useState(!still);
  const [vollbild, setVollbild] = useState(false);
  // Kurz nach dem Wechsel zum nächsten Video nimmt die Ansicht keine Tipps an.
  // Sonst träfe ein Doppeltipp auf „Weiter“ das, was danach an der Stelle steht.
  const [wechselt, setWechselt] = useState(false);

  useEffect(() => {
    if (!wechselt) return;
    const wecker = setTimeout(() => setWechselt(false), 500);
    return () => clearTimeout(wecker);
  }, [wechselt, teil]);

  const alle = videos(uebung);
  const video = alle[teil];
  const naechstes = alle[teil + 1];
  const { schritt, sprung } = stelle;
  const anzahl = video.schritte.length;
  const text = fuelle(video.schritte[schritt].text, profil);

  const springe = (ziel: number) =>
    setStelle((alt) => ({ schritt: ziel, sprung: alt.sprung + 1 }));

  function zeige(neu: number) {
    if (neu === teil) return;
    setTeil(neu);
    springe(0);
    setLaeuft(!still);
    setWechselt(true);
    window.scrollTo({ top: 0, behavior: still ? "instant" : "smooth" });
  }

  const videobild: Omit<VideoProps, "laeuft"> = {
    bild: uebung.bild,
    einstellung: (schritt + teil * 2) % 4,
    schritt,
    anzahl,
    dauer: sekunden(text),
    sprung,
    still,
    // Nach dem letzten Schritt beginnt das Video von vorn.
    onSchrittZuEnde: () => springe((schritt + 1) % anzahl),
  };

  return (
    <section aria-label="Videos zur Übung">
      <p aria-live="polite" className="sr-only">
        Video {teil + 1} von {alle.length}: {video.titel}
      </p>
      <ol className="flex gap-2">
        {alle.map(({ titel }, i) => (
          <li key={titel} className="flex-1">
            <button
              type="button"
              aria-current={i === teil ? "step" : undefined}
              onClick={() => zeige(i)}
              className="block w-full pb-1.5 text-left"
            >
              <span
                className={`block h-1.5 rounded-full transition-colors ${i <= teil ? "bg-marke" : "bg-sand-200"}`}
              />
              <span className="mt-2 block text-[0.75rem] leading-none text-ink-soft">
                Video {i + 1}
              </span>
              <span
                className={`mt-1 block text-[0.9375rem] font-semibold leading-tight ${
                  i === teil ? "text-marke-text" : "text-ink-soft"
                }`}
              >
                {titel}
              </span>
            </button>
          </li>
        ))}
      </ol>

      <div className={wechselt ? "pointer-events-none" : ""}>
        {/* Das Video bleibt beim Scrollen durch die Schritte oben stehen. */}
        <div
          className={`sticky z-20 -mx-5 bg-sand-50 px-5 pb-2 pt-2.5 ${
            unterKopfzeile ? "top-[calc(3.5rem+env(safe-area-inset-top))]" : "top-0"
          }`}
        >
          <div className="relative h-[clamp(9rem,28dvh,15rem)] overflow-hidden rounded-2xl bg-ink">
            <button
              type="button"
              onClick={() => {
                setVollbild(true);
                setLaeuft(!still);
              }}
              aria-label={`Video „${video.titel}“ im Vollbild mit Ton zeigen (Platzhalter)`}
              className="absolute inset-0 size-full focus-visible:-outline-offset-4 focus-visible:outline-white"
            >
              <Videobild {...videobild} laeuft={laeuft && !vollbild} />
              <span
                className={`absolute bottom-6 right-3.5 flex items-center justify-between text-[0.8125rem] font-semibold text-white ${still ? "left-3.5" : "left-[3.25rem]"}`}
              >
                <span>Video von {trainer}</span>
                <span className="flex items-center gap-3">
                  <VolumeX className="size-4" aria-hidden />
                  <Maximize2 className="size-4" aria-hidden />
                </span>
              </span>
            </button>
            {!still && <PauseKnopf laeuft={laeuft} onWechsel={() => setLaeuft(!laeuft)} />}
          </div>
        </div>

        <ol className="mt-1 space-y-1">
          {video.schritte.map((punkt, i) => {
            const aktiv = i === schritt;
            return (
              <li key={punkt.text}>
                <button
                  type="button"
                  aria-current={aktiv ? "step" : undefined}
                  onClick={() => springe(i)}
                  className={`flex w-full gap-3.5 rounded-2xl px-3 py-2.5 text-left transition-colors ${
                    aktiv ? "bg-marke-50" : "hover:bg-sand-100"
                  }`}
                >
                  <span
                    className={`grid size-8 shrink-0 place-items-center rounded-full text-[0.9375rem] font-bold transition-colors ${
                      aktiv ? "bg-marke text-auf-marke" : "bg-marke-100 text-marke-text"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <span className="pt-1 leading-snug">
                    {punkt.titel && (
                      <span className="mb-0.5 block font-semibold">{punkt.titel}</span>
                    )}
                    <span className={punkt.titel ? "text-[0.9375rem] text-ink-soft" : ""}>
                      {fuelle(punkt.text, profil)}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>

      <div className={`mt-4 ${wechselt ? "pointer-events-none" : ""}`}>
        {naechstes ? (
          <Knopf className="w-full" onClick={() => zeige(teil + 1)}>
            Weiter: {naechstes.titel}
          </Knopf>
        ) : (
          children
        )}
      </div>

      <Vollbild offen={vollbild} onSchliessen={() => setVollbild(false)} titel={video.titel}>
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <Videobild {...videobild} laeuft={laeuft} />
          {!still && <PauseKnopf laeuft={laeuft} onWechsel={() => setLaeuft(!laeuft)} />}
        </div>
        <div className="px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4">
          <p className="min-h-[5.25rem] text-[1.0625rem] leading-relaxed">
            <span className="font-semibold">
              {video.schritte[schritt].titel ?? `Schritt ${schritt + 1}`}:
            </span>{" "}
            {text}
          </p>
          <p className="mt-2 flex items-start gap-2.5 text-[0.9375rem] leading-snug text-white/80">
            <Volume2 className="mt-px size-5 shrink-0" aria-hidden />
            Platzhalter: Hier läuft später das Video von {trainer}, mit Ton.
          </p>
        </div>
      </Vollbild>
    </section>
  );
}
