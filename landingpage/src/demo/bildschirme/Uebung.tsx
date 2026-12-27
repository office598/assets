import { useState } from "react";
import { Clock, House, MessageCircle, Sparkles, Trees } from "lucide-react";
import { heuteErledigt } from "../auswertung";
import { uebungen, variante, type Uebung as UebungTyp } from "../inhalte/uebungen";
import { hoch } from "../route";
import { useDemo } from "../speicher";
import { fuelle, genitiv } from "../sprache";
import type { Profil } from "../typen";
import { AppLink, Knopf, knopfKlassen } from "../ui/basis";
import { KopfZurueck } from "../ui/leisten";
import { Feier, VideoPlatzhalter } from "../ui/marke";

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

export function Schritte({ uebung, profil }: { uebung: UebungTyp; profil: Profil }) {
  return (
    <ol className="mt-4 space-y-3.5">
      {uebung.schritte.map((schritt, i) => (
        <li key={schritt} className="flex gap-3.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-marke-100 text-[0.9375rem] font-bold text-marke-text">
            {i + 1}
          </span>
          <p className="pt-0.5 leading-relaxed">{fuelle(schritt, profil)}</p>
        </li>
      ))}
    </ol>
  );
}

/** Die Variante der Übung, die zum Hundeprofil passt. */
export function Variante({ profil }: { profil: Profil }) {
  const v = variante(profil);
  return (
    <div className="mt-7 rounded-2xl bg-marke-50 p-4">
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

/** Bildschirm 5: eine Übung aus dem Tagesplan. */
export function Uebung({ id }: { id: string }) {
  const { zustand, profil, schule, tag, aktionen } = useDemo();
  const uebung = uebungen[id];
  const eintrag = heuteErledigt(zustand, tag).find((e) => e.id === id);
  const [bewertung, setBewertung] = useState<boolean | null>(
    eintrag?.geklappt ?? null,
  );

  if (!profil || !uebung) return null;

  function bewerte(geklappt: boolean) {
    aktionen.hakeAb(id, geklappt);
    setBewertung(geklappt);
  }

  return (
    <>
      <KopfZurueck titel="Übung" ziel="heute" />
      <main className="px-5 pb-28 pt-5">
        <h1 className="text-[1.5rem] font-bold leading-tight tracking-tight">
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

        {bewertung === null ? (
          <div className="mt-8 grid gap-3">
            {eintrag && (
              <p className="text-center text-[0.9375rem] text-ink-soft">
                Heute schon abgehakt. Wie lief es?
              </p>
            )}
            <Knopf onClick={() => bewerte(true)}>Hat geklappt</Knopf>
            <Knopf art="rand" onClick={() => bewerte(false)}>
              Hat nicht geklappt
            </Knopf>
          </div>
        ) : bewertung ? (
          <div role="status" className="mt-8 animate-einblenden text-center">
            <Feier />
            <p className="mt-4 text-xl font-bold tracking-tight">
              Stark, {profil.name}!
            </p>
            <p className="mt-1.5 text-ink-soft">
              Die Übung ist für heute abgehakt.
            </p>
            <div className="mt-6 grid gap-3">
              <Knopf onClick={() => hoch("heute")}>Zurück zum Plan</Knopf>
              <Knopf art="still" gross={false} onClick={() => setBewertung(null)}>
                Anders bewerten
              </Knopf>
            </div>
          </div>
        ) : (
          <div role="status" className="mt-8 animate-einblenden">
            <div className="rounded-2xl border border-sand-200 bg-white p-5">
              <p className="text-lg font-bold tracking-tight">
                Kein Problem, das gehört dazu.
              </p>
              <p className="mt-2 leading-relaxed text-ink-soft">
                Geübt habt ihr trotzdem, also zählt der Tag. Morgen bekommt{" "}
                {profil.name} einen kleineren Schritt.
              </p>
            </div>
            <div className="mt-4 grid gap-3">
              <AppLink ziel="coach" className={knopfKlassen("hell")}>
                <MessageCircle className="size-5" aria-hidden />
                Coach fragen
              </AppLink>
              <Knopf onClick={() => hoch("heute")}>Zurück zum Plan</Knopf>
              <Knopf art="still" gross={false} onClick={() => setBewertung(null)}>
                Anders bewerten
              </Knopf>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
