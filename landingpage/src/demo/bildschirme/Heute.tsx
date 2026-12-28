import { Check, ChevronRight, CloudRain, Flame, PartyPopper } from "lucide-react";
import { heuteErledigt, serie } from "../auswertung";
import { namen } from "../inhalte/profil";
import { tagesplan, videos } from "../inhalte/uebungen";
import { useDemo } from "../speicher";
import { genitiv, gruss } from "../sprache";
import { AppLink, Etikett, Schalter } from "../ui/basis";
import { Kopf } from "../ui/leisten";

export const tageText = (anzahl: number) =>
  anzahl === 1 ? "1 Tag" : `${anzahl} Tage`;

/** Bildschirm 4: der Tagesplan. */
export function Heute() {
  const { zustand, profil, tag, stunde, aktionen } = useDemo();
  if (!profil) return null;

  const plan = tagesplan(profil.problem, zustand.schlechtwetter);
  const abgehakt = new Set(heuteErledigt(zustand, tag).map((e) => e.id));
  const erledigt = plan.filter((u) => abgehakt.has(u.id)).length;
  const minuten = plan.reduce((summe, u) => summe + u.minuten, 0);
  const tage = serie(zustand, tag);
  const allesErledigt = erledigt === plan.length;

  return (
    <>
      <Kopf
        rechts={
          zustand.serieAn && (
            <AppLink
              ziel="fortschritt"
              aria-label={`Serie: ${tageText(tage)} in Folge`}
              className="flex h-11 shrink-0 items-center gap-1 rounded-full bg-marke-50 px-3.5 text-[0.9375rem] font-bold text-marke-text"
            >
              <Flame className="size-4" aria-hidden />
              {tage}
            </AppLink>
          )
        }
      />

      <main className="px-5 pb-28 pt-6">
        <p className="text-[0.9375rem] text-ink-soft">{gruss(stunde)}</p>
        <h1 className="mt-0.5 text-[1.625rem] font-bold leading-tight tracking-tight">
          {genitiv(profil.name)} Plan für heute
        </h1>
        <div className="mt-3 flex flex-wrap gap-2">
          <Etikett>{namen.alter[profil.alter]}</Etikett>
          <Etikett>{namen.liebt[profil.liebt]}</Etikett>
          <Etikett>{namen.temperament[profil.temperament]}</Etikett>
        </div>

        <div className="mt-6">
          <div className="flex items-center justify-between text-[0.9375rem] text-ink-soft">
            <span>
              {erledigt} von {plan.length} erledigt
            </span>
            <span>ca. {minuten} Min</span>
          </div>
          <div
            className="mt-2 h-2 overflow-hidden rounded-full bg-marke-100"
            role="progressbar"
            aria-label="Tagesplan"
            aria-valuemin={0}
            aria-valuemax={plan.length}
            aria-valuenow={erledigt}
          >
            <div
              className="h-full rounded-full bg-marke transition-[width] duration-300"
              style={{ width: `${(erledigt / plan.length) * 100}%` }}
            />
          </div>
        </div>

        <ul className="mt-5 space-y-3">
          {plan.map((uebung) => {
            const fertig = abgehakt.has(uebung.id);
            return (
              <li
                key={uebung.id}
                className={`flex items-center gap-1 rounded-2xl border pr-3 transition-colors ${
                  fertig ? "border-transparent bg-sand-100" : "border-sand-200 bg-white"
                }`}
              >
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={fertig}
                  aria-label={`${uebung.titel} abhaken`}
                  onClick={() =>
                    fertig ? aktionen.hakeZurueck(uebung.id) : aktionen.hakeAb(uebung.id)
                  }
                  className="grid size-14 shrink-0 place-items-center rounded-2xl"
                >
                  <span
                    className={`grid size-7 place-items-center rounded-full transition-colors ${
                      fertig ? "bg-marke text-auf-marke" : "border-2 border-ink-soft/40 bg-white"
                    }`}
                  >
                    {fertig && <Check className="size-4" strokeWidth={3.2} aria-hidden />}
                  </span>
                </button>
                <AppLink
                  ziel={`uebung-${uebung.id}`}
                  className="flex min-h-[4.5rem] min-w-0 flex-1 items-center justify-between gap-2 py-3"
                >
                  <span className="min-w-0">
                    <span
                      className={`block font-semibold leading-snug ${
                        fertig ? "text-ink-soft line-through decoration-ink-soft/50" : ""
                      }`}
                    >
                      {uebung.titel}
                    </span>
                    <span className="mt-0.5 block text-[0.875rem] text-ink-soft">
                      {uebung.minuten} Min ·{" "}
                      {uebung.ort === "draussen" ? "draußen" : "drinnen"} ·{" "}
                      {videos(uebung).length} Videos
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
                </AppLink>
              </li>
            );
          })}
        </ul>

        <div
          className={`mt-4 flex items-center gap-3 rounded-2xl py-1.5 pl-4 pr-3 transition-colors ${
            zustand.schlechtwetter ? "bg-marke-100" : "bg-marke-50"
          }`}
        >
          <CloudRain className="size-6 shrink-0 text-marke-text" aria-hidden />
          <div className="min-w-0 flex-1 py-2">
            <p className="font-semibold leading-snug">Schlechtwetter</p>
            <p className="text-[0.875rem] text-ink-soft">
              {zustand.schlechtwetter
                ? "Heute stehen Übungen für drinnen im Plan."
                : "Tauscht den Plan gegen Übungen für drinnen."}
            </p>
          </div>
          <Schalter
            an={zustand.schlechtwetter}
            onChange={(an) => aktionen.schalte("schlechtwetter", an)}
            label="Schlechtwetter"
          />
        </div>

        {allesErledigt && (
          <div
            role="status"
            className="mt-4 flex animate-einblenden items-center gap-3 rounded-2xl bg-marke p-4 text-auf-marke"
          >
            <PartyPopper className="size-7 shrink-0" aria-hidden />
            <div>
              <p className="font-bold leading-snug">Alles geschafft für heute.</p>
              <p className="text-[0.9375rem] opacity-90">
                {zustand.serieAn
                  ? `Eure Serie: ${tageText(tage)} in Folge.`
                  : `Morgen wartet ${genitiv(profil.name)} nächster Plan.`}
              </p>
            </div>
          </div>
        )}
      </main>
    </>
  );
}
