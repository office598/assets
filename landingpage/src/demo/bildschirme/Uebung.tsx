import { useEffect, useRef, useState } from "react";
import { Clock, House, MessageCircle, Sparkles, Trees } from "lucide-react";
import { heuteErledigt } from "../auswertung";
import { uebungen, variante, type Uebung as UebungTyp } from "../inhalte/uebungen";
import { hoch } from "../route";
import { useDemo } from "../speicher";
import { fuelle, genitiv } from "../sprache";
import type { Profil } from "../typen";
import { AppLink, Knopf, knopfKlassen } from "../ui/basis";
import { KopfZurueck } from "../ui/leisten";
import { Feier } from "../ui/marke";
import { Schrittfolge } from "../ui/schritte";

export function Dauer({ uebung }: { uebung: UebungTyp }) {
  const draussen = uebung.ort === "draussen";
  const Ort = draussen ? Trees : House;
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.9375rem] text-ink-soft">
      <span className="flex items-center gap-1.5">
        <Clock className="size-4" aria-hidden />
        {uebung.minuten} Min
      </span>
      <span className="flex items-center gap-1.5">
        <Ort className="size-4" aria-hidden />
        {draussen ? "draußen" : "drinnen"}
      </span>
    </p>
  );
}

/** Unter den Schritten: wozu die Übung gut ist und die Variante für diesen Hund. */
export function Hintergrund({ uebung, profil }: { uebung: UebungTyp; profil: Profil }) {
  return (
    <>
      <h2 className="mt-8 text-lg font-bold tracking-tight">Worum es geht</h2>
      <p className="mt-1.5 leading-relaxed text-ink-soft">{fuelle(uebung.ziel, profil)}</p>
      <Variante profil={profil} />
    </>
  );
}

/** Die Variante der Übung, die zum Hundeprofil passt. */
function Variante({ profil }: { profil: Profil }) {
  const v = variante(profil);
  return (
    <div className="mt-5 rounded-2xl bg-marke-50 p-4">
      <p className="flex items-center gap-2 text-[0.8125rem] font-semibold text-marke-text">
        <Sparkles className="size-4" aria-hidden />
        Passend zu {genitiv(profil.name)} Profil
      </p>
      <p className="mt-2 font-semibold leading-snug">{v.titel}</p>
      <p className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-soft">
        {fuelle(v.text, profil)}
      </p>
      {v.zusatz.map((zeile) => (
        <p key={zeile} className="mt-1.5 text-[0.9375rem] leading-relaxed text-ink-soft">
          {fuelle(zeile, profil)}
        </p>
      ))}
    </div>
  );
}

/** Bildschirm 5: eine Übung aus dem Tagesplan, Schritt für Schritt. */
export function Uebung({ id }: { id: string }) {
  const { zustand, profil, schule, tag, aktionen } = useDemo();
  const uebung = uebungen[id];
  const eintrag = heuteErledigt(zustand, tag).find((e) => e.id === id);
  const [bewertung, setBewertung] = useState<boolean | null>(
    eintrag?.geklappt ?? null,
  );
  const ergebnis = useRef<HTMLDivElement>(null);
  const geradeBewertet = useRef(false);

  // Nach dem Bewerten das Ergebnis über die Navigationsleiste holen.
  useEffect(() => {
    if (!geradeBewertet.current) return;
    geradeBewertet.current = false;
    ergebnis.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [bewertung]);

  if (!profil || !uebung) return null;

  function bewerte(geklappt: boolean) {
    aktionen.hakeAb(id, geklappt);
    geradeBewertet.current = true;
    setBewertung(geklappt);
  }

  return (
    <>
      <KopfZurueck titel="Übung" ziel="heute" />
      <main className="px-5 pb-28 pt-4">
        <h1 className="text-[1.375rem] font-bold leading-tight tracking-tight">
          {uebung.titel}
        </h1>
        <div className="mb-4 mt-2">
          <Dauer uebung={uebung} />
        </div>

        <Schrittfolge uebung={uebung} profil={profil} trainer={schule.trainer}>
          {(zurueck) =>
            bewertung === null ? (
              <div className="grid gap-3">
                {eintrag && (
                  <p className="text-center text-[0.9375rem] text-ink-soft">
                    Heute schon abgehakt. Wie lief es?
                  </p>
                )}
                <div className="flex gap-3">
                  {zurueck}
                  <Knopf className="flex-1" onClick={() => bewerte(true)}>
                    Hat geklappt
                  </Knopf>
                </div>
                <Knopf art="rand" onClick={() => bewerte(false)}>
                  Hat nicht geklappt
                </Knopf>
              </div>
            ) : (
              <div
                ref={ergebnis}
                role="status"
                className="animate-einblenden scroll-mb-28 pt-2"
              >
                {bewertung ? (
                  <div className="text-center">
                    <Feier />
                    <p className="mt-4 text-xl font-bold tracking-tight">
                      Stark, {profil.name}!
                    </p>
                    <p className="mt-1.5 text-ink-soft">
                      Die Übung ist für heute abgehakt.
                    </p>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-sand-200 bg-white p-5">
                    <p className="text-lg font-bold tracking-tight">
                      Kein Problem, das gehört dazu.
                    </p>
                    <p className="mt-2 leading-relaxed text-ink-soft">
                      Geübt habt ihr trotzdem, also zählt der Tag. Morgen bekommt{" "}
                      {profil.name} einen kleineren Schritt.
                    </p>
                  </div>
                )}
                <div className="mt-5 grid gap-3">
                  {!bewertung && (
                    <AppLink ziel="coach" className={knopfKlassen("hell")}>
                      <MessageCircle className="size-5" aria-hidden />
                      Coach fragen
                    </AppLink>
                  )}
                  <Knopf onClick={() => hoch("heute")}>Zurück zum Plan</Knopf>
                  <Knopf art="still" gross={false} onClick={() => setBewertung(null)}>
                    Anders bewerten
                  </Knopf>
                </div>
              </div>
            )
          }
        </Schrittfolge>

        <Hintergrund uebung={uebung} profil={profil} />
      </main>
    </>
  );
}
