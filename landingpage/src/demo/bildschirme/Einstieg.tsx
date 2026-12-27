import { useState } from "react";
import { ArrowLeft, ChevronRight, Gift } from "lucide-react";
import { site } from "@/config/site";
import { fragen } from "../inhalte/profil";
import { gratisUebung } from "../inhalte/uebungen";
import { gehe, hoch } from "../route";
import { useDemo } from "../speicher";
import { fuelle } from "../sprache";
import type { Profil } from "../typen";
import { datei } from "../umgebung";
import { Knopf } from "../ui/basis";
import { Feier, PartnerLogo, VideoPlatzhalter } from "../ui/marke";
import { Dauer, Schritte, Variante } from "./Uebung";

/** Bildschirm 1: Willkommen. */
export function Willkommen() {
  const { schule } = useDemo();
  return (
    <main className="flex flex-1 flex-col">
      <div className="relative">
        <img
          src={datei("bilder/hero-wald-720.webp")}
          alt=""
          className="h-[38dvh] min-h-52 w-full rounded-b-[2.25rem] object-cover"
        />
        <PartnerLogo
          schule={schule}
          className="absolute -bottom-10 left-1/2 size-20 -translate-x-1/2 shadow-lg ring-4 ring-sand-50"
        />
      </div>

      <div className="flex flex-1 flex-col px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-16 text-center">
        <p className="text-[0.9375rem] font-semibold text-marke-text">Willkommen</p>
        <h1 className="mt-2 text-[1.75rem] font-bold leading-[1.15] tracking-tight">
          Dein Trainingsplan von {schule.name}
        </h1>
        <p className="mx-auto mt-4 max-w-xs leading-relaxed text-ink-soft">
          Fünf kurze Fragen zu deinem Hund, dann startet ihr mit der ersten
          Übung.
        </p>

        <div className="mt-auto pt-8">
          <Knopf className="w-full" onClick={() => gehe("profil-1")}>
            Los geht’s
          </Knopf>
          <p className="mt-4 text-[0.8125rem] text-ink-soft">
            Demo mit Beispieldaten · Technik von {site.name}
          </p>
        </div>
      </div>
    </main>
  );
}

const felder = ["name", "alter", "liebt", "temperament", "problem"] as const;

/** Bildschirm 2: Hundeprofil, eine Frage je Schritt. */
export function Profilschritt({ schritt }: { schritt: number }) {
  const { zustand, aktionen } = useDemo();
  const profil = zustand.profil;
  const feld = felder[schritt - 1];
  const [entwurf, setEntwurf] = useState(profil.name ?? "");

  function weiter(antwort: Partial<Profil>) {
    const stand = { ...profil, ...antwort };
    if (schritt < felder.length) {
      gehe(`profil-${schritt + 1}`);
      return;
    }
    // Nach der letzten Frage: Fehlt noch eine Antwort, geht es dorthin zurück.
    const offen = felder.findIndex((f) => !stand[f]);
    if (offen !== -1) gehe(`profil-${offen + 1}`);
    else gehe(zustand.ersterErfolg ? "heute" : "erfolg");
  }

  function waehle(f: Exclude<keyof Profil, "name">, wert: string) {
    aktionen.antworte(f, wert as never);
    weiter({ [f]: wert } as Partial<Profil>);
  }

  const zurueckZiel =
    schritt > 1
      ? `profil-${schritt - 1}`
      : zustand.ersterErfolg
        ? "mehr"
        : "willkommen";

  return (
    <main className="flex flex-1 flex-col px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(0.75rem,env(safe-area-inset-top))]">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => hoch(zurueckZiel)}
          aria-label="Zurück"
          className="-ml-2 grid size-11 place-items-center rounded-full hover:bg-sand-200"
        >
          <ArrowLeft className="size-[22px]" aria-hidden />
        </button>
        <div
          className="flex flex-1 gap-1.5"
          role="progressbar"
          aria-label="Hundeprofil"
          aria-valuemin={1}
          aria-valuemax={felder.length}
          aria-valuenow={schritt}
        >
          {felder.map((f, i) => (
            <span
              key={f}
              className={`h-1.5 flex-1 rounded-full ${i < schritt ? "bg-marke" : "bg-sand-200"}`}
            />
          ))}
        </div>
        <p className="w-11 text-right text-[0.9375rem] tabular-nums text-ink-soft">
          {schritt}/{felder.length}
        </p>
      </div>

      {feld === "name" ? (
        <form
          className="flex flex-1 flex-col"
          onSubmit={(ereignis) => {
            ereignis.preventDefault();
            const name = entwurf.trim();
            if (!name) return;
            aktionen.antworte("name", name);
            weiter({ name });
          }}
        >
          <h1 className="mt-8 text-[1.625rem] font-bold leading-tight tracking-tight">
            <label htmlFor="hundename">{fragen.name.frage}</label>
          </h1>
          <input
            id="hundename"
            name="hundename"
            type="text"
            value={entwurf}
            onChange={(ereignis) => setEntwurf(ereignis.target.value)}
            placeholder={fragen.name.platzhalter}
            maxLength={20}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="next"
            autoFocus
            className="mt-6 block min-h-16 w-full rounded-2xl border-2 border-sand-300 bg-white px-5 text-xl font-semibold placeholder:font-normal placeholder:text-ink-soft/70 focus:border-marke focus:outline-none"
          />
          <Knopf type="submit" disabled={!entwurf.trim()} className="mt-4 w-full">
            Weiter
          </Knopf>
        </form>
      ) : (
        <>
          <h1 className="mt-8 text-[1.625rem] font-bold leading-tight tracking-tight">
            {fuelle(fragen[feld].frage, profil)}
          </h1>
          <div className="mt-6 grid gap-3">
            {fragen[feld].optionen.map((option) => {
              const gewaehlt = profil[feld] === option.wert;
              return (
                <button
                  key={option.wert}
                  type="button"
                  aria-pressed={gewaehlt}
                  onClick={() => waehle(feld, option.wert)}
                  className={`flex min-h-[4.25rem] items-center justify-between gap-3 rounded-2xl border-2 px-5 py-2.5 text-left transition-colors ${
                    gewaehlt
                      ? "border-marke bg-marke-50"
                      : "border-sand-200 bg-white hover:border-marke-200 active:bg-marke-50"
                  }`}
                >
                  <span>
                    <span className="block text-lg font-semibold leading-snug">
                      {option.titel}
                    </span>
                    {"hinweis" in option && (
                      <span className="block text-[0.9375rem] text-ink-soft">
                        {option.hinweis}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
                </button>
              );
            })}
          </div>
        </>
      )}
    </main>
  );
}

/** Bildschirm 3: die Gratis-Übung passend zum gewählten Problem. */
export function ErsterErfolg() {
  const { profil, schule, aktionen } = useDemo();
  const [gefeiert, setGefeiert] = useState(false);
  if (!profil) return null;
  const uebung = gratisUebung(profil.problem);

  if (gefeiert) {
    return (
      <main
        role="status"
        className="flex flex-1 flex-col items-center justify-center px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-10 text-center"
      >
        <Feier />
        <h1 className="mt-6 text-[1.75rem] font-bold leading-tight tracking-tight">
          Geschafft!
        </h1>
        <p className="mx-auto mt-3 max-w-xs leading-relaxed text-ink-soft">
          {profil.name} und du habt die erste Übung gemeistert. Morgen geht es
          in kleinen Schritten weiter.
        </p>
        <Knopf
          className="mt-10 w-full"
          onClick={() => {
            aktionen.ersterErfolgGeschafft(uebung.id);
            gehe("heute", { ersetzen: true });
          }}
        >
          Zum Tagesplan
        </Knopf>
      </main>
    );
  }

  return (
    <main className="px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <p className="inline-flex items-center gap-1.5 rounded-full bg-marke-100 px-3 py-1 text-[0.8125rem] font-semibold text-marke-text">
        <Gift className="size-4" aria-hidden />
        Gratis-Übung
      </p>
      <p className="mt-4 text-[0.9375rem] font-semibold text-ink-soft">
        Euer erster Erfolg
      </p>
      <h1 className="mt-1 text-[1.5rem] font-bold leading-tight tracking-tight">
        {uebung.titel}
      </h1>
      <div className="mt-2.5">
        <Dauer uebung={uebung} />
      </div>
      <p className="mt-3 leading-relaxed text-ink-soft">
        {fuelle(uebung.ziel, profil)}
      </p>

      <div className="mt-5">
        <VideoPlatzhalter bild={uebung.bild} trainer={schule.trainer} />
      </div>

      <h2 className="mt-7 text-lg font-bold tracking-tight">So geht’s</h2>
      <Schritte uebung={uebung} profil={profil} />
      <Variante profil={profil} />

      <Knopf className="mt-8 w-full" onClick={() => setGefeiert(true)}>
        Erledigt
      </Knopf>
    </main>
  );
}
