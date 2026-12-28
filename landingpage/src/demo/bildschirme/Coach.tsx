import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { coachTexte, vorschlaege } from "../inhalte/coach";
import { useDemo } from "../speicher";
import { fuelle } from "../sprache";
import { PartnerLogo } from "../ui/marke";

const blaseIch =
  "ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-marke px-4 py-2.5 leading-relaxed text-auf-marke";
const blaseCoach =
  "mr-auto max-w-[90%] rounded-2xl rounded-bl-md border border-sand-200 bg-white px-4 py-2.5 leading-relaxed";

/** So lange „tippt“ der Coach, bevor die hinterlegte Antwort erscheint. */
const BEDENKZEIT_MS = 900;

/** Bildschirm 6: Chat mit dem Coach. Die Antworten sind fest hinterlegt. */
export function Coach() {
  const { zustand, profil, schule, aktionen } = useDemo();
  const [tippt, setTippt] = useState(false);
  const [eingabe, setEingabe] = useState("");
  const ende = useRef<HTMLDivElement>(null);
  const nachrichten = zustand.chat.length;

  // Bei neuen Nachrichten ans Ende des Gesprächs rollen.
  useEffect(() => {
    if (nachrichten === 0 && !tippt) return;
    const bild = requestAnimationFrame(() =>
      ende.current?.scrollIntoView({ block: "end" }),
    );
    return () => cancelAnimationFrame(bild);
  }, [nachrichten, tippt]);

  if (!profil) return null;

  function frage(text: string, antwort: string) {
    if (tippt) return;
    aktionen.schreibe({ von: "ich", text });
    setTippt(true);
    window.setTimeout(() => {
      aktionen.schreibe({ von: "coach", text: antwort });
      setTippt(false);
    }, BEDENKZEIT_MS);
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-sand-200/70 bg-sand-50/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="flex h-14 items-center gap-3 px-5">
          <PartnerLogo schule={schule} className="size-9 !rounded-full" />
          <div className="min-w-0 leading-tight">
            <h1 className="text-[1.0625rem] font-bold tracking-tight">KI-Coach</h1>
            <p className="truncate text-[0.8125rem] text-ink-soft">
              {fuelle(coachTexte.untertitel, profil, schule)}
            </p>
          </div>
        </div>
      </header>

      <main className="flex flex-col gap-3 px-4 pb-[calc(13.5rem+env(safe-area-inset-bottom))] pt-5">
        <p className={blaseCoach}>{fuelle(coachTexte.begruessung, profil, schule)}</p>

        {zustand.chat.map((nachricht, i) => (
          <p key={i} className={nachricht.von === "ich" ? blaseIch : blaseCoach}>
            {nachricht.text}
          </p>
        ))}

        {tippt && (
          <p className={`${blaseCoach} flex items-center gap-1.5 py-4`} aria-label="Der Coach schreibt">
            {[0, 160, 320].map((verzoegerung) => (
              <span
                key={verzoegerung}
                className="size-2 animate-tippen rounded-full bg-ink-soft"
                style={{ animationDelay: `${verzoegerung}ms` }}
              />
            ))}
          </p>
        )}

        <div className="mt-2">
          <h2 className="text-[0.8125rem] font-semibold text-ink-soft">
            {coachTexte.vorschlaege}
          </h2>
          <div className="mt-2 grid gap-2">
            {vorschlaege(profil).map((vorschlag) => (
              <button
                key={vorschlag.id}
                type="button"
                disabled={tippt}
                onClick={() =>
                  frage(fuelle(vorschlag.frage, profil), fuelle(vorschlag.antwort, profil))
                }
                className="min-h-12 rounded-2xl bg-marke-100 px-4 py-2.5 text-left font-semibold leading-snug text-marke-text hover:bg-marke-200 active:bg-marke-200 disabled:opacity-60"
              >
                {fuelle(vorschlag.frage, profil)}
              </button>
            ))}
          </div>
        </div>

        <div ref={ende} className="scroll-mb-56" />
      </main>

      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 mx-auto w-full max-w-[30rem] border-t border-sand-200/70 bg-sand-50/95 px-4 pb-2.5 pt-2.5 backdrop-blur-md">
        <form
          className="flex items-center gap-2 rounded-full border border-sand-300 bg-white py-1 pl-4 pr-1 focus-within:border-marke"
          onSubmit={(ereignis) => {
            ereignis.preventDefault();
            const text = eingabe.trim();
            if (!text) return;
            setEingabe("");
            frage(text, fuelle(coachTexte.demoAntwort, profil, schule));
          }}
        >
          <input
            id="coach-frage"
            name="coach-frage"
            type="text"
            value={eingabe}
            onChange={(ereignis) => setEingabe(ereignis.target.value)}
            placeholder={coachTexte.eingabe}
            aria-label={coachTexte.eingabe}
            autoComplete="off"
            enterKeyHint="send"
            className="min-h-11 min-w-0 flex-1 bg-transparent text-base placeholder:text-ink-soft focus:outline-none"
          />
          <button
            type="submit"
            aria-label={coachTexte.senden}
            disabled={!eingabe.trim() || tippt}
            className="grid size-11 shrink-0 place-items-center rounded-full bg-marke text-auf-marke disabled:opacity-45"
          >
            <Send className="size-5" aria-hidden />
          </button>
        </form>
        <p className="mt-2 px-1 text-center text-[0.75rem] leading-snug text-ink-soft">
          {coachTexte.hinweis}
        </p>
      </div>
    </>
  );
}
