import { Check, ChevronRight, Flame, Video } from "lucide-react";
import { anzahlErledigt, serie, wocheMitStand } from "../auswertung";
import { lebensphasen } from "../inhalte/profil";
import { uebungen } from "../inhalte/uebungen";
import { useDemo } from "../speicher";
import { datumKurz, genitiv } from "../sprache";
import { Abschnitt, AppLink, Karte } from "../ui/basis";
import { Kopf } from "../ui/leisten";
import { tageText } from "./Heute";

/** Bildschirm 7: Lebensphasen-Pfad, erledigte Übungen, Serie. */
export function Fortschritt() {
  const { zustand, profil, schule, tag } = useDemo();
  if (!profil) return null;

  const tage = serie(zustand, tag);
  const woche = wocheMitStand(zustand, tag);
  const erledigt = anzahlErledigt(zustand);
  const phase = lebensphasen.findIndex((p) => p.wert === profil.alter);
  const zuletzt = [...zustand.erledigt].reverse().slice(0, 4);

  return (
    <>
      <Kopf />
      <main className="px-5 pb-28 pt-6">
        <h1 className="text-[1.625rem] font-bold leading-tight tracking-tight">
          {genitiv(profil.name)} Fortschritt
        </h1>

        <div className="mt-5 rounded-2xl bg-marke p-4 text-auf-marke">
          <div className="flex items-center gap-2.5">
            <Flame className="size-6 shrink-0" aria-hidden />
            <p className="text-lg font-bold leading-snug">
              {zustand.serieAn
                ? tage > 0
                  ? `${tageText(tage)} in Folge geübt`
                  : "Heute startet eure Serie"
                : "Diese Woche"}
            </p>
          </div>
          <ol className="mt-4 grid grid-cols-7 text-center text-[0.75rem] font-semibold">
            {woche.map((t) => (
              <li key={t.kurz} className="flex flex-col items-center gap-1.5">
                <span
                  className={`grid size-8 place-items-center rounded-full ${
                    t.geuebt
                      ? "bg-auf-marke text-marke"
                      : t.heute
                        ? "border-2 border-auf-marke"
                        : "border-2 border-auf-marke/35"
                  }`}
                >
                  {t.geuebt && <Check className="size-4" strokeWidth={3.4} aria-hidden />}
                </span>
                <span className={t.geuebt || t.heute ? "" : "opacity-70"}>
                  {t.kurz}
                  <span className="sr-only">
                    {t.geuebt ? ": geübt" : t.heute ? ": heute, noch offen" : ": offen"}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>

        <dl className="mt-3 grid grid-cols-2 gap-3">
          <Karte className="p-4">
            <dt className="text-[0.875rem] text-ink-soft">Erledigte Übungen</dt>
            <dd className="mt-1 text-[1.75rem] font-bold leading-none tracking-tight">
              {erledigt}
            </dd>
          </Karte>
          <Karte className="p-4">
            <dt className="text-[0.875rem] text-ink-soft">Serie</dt>
            <dd className="mt-1 text-[1.75rem] font-bold leading-none tracking-tight">
              {zustand.serieAn ? tageText(tage) : "aus"}
            </dd>
          </Karte>
        </dl>

        <Abschnitt>Lebensphasen</Abschnitt>
        <Karte className="p-5">
          <ol>
            {lebensphasen.map((p, i) => {
              const vorbei = i < phase;
              const jetzt = i === phase;
              const letzte = i === lebensphasen.length - 1;
              return (
                <li key={p.wert} className="relative flex gap-4 pb-6 last:pb-0">
                  {!letzte && (
                    <span
                      className={`absolute left-[15px] top-8 h-[calc(100%-2rem)] w-0.5 ${
                        vorbei ? "bg-marke" : "bg-sand-200"
                      }`}
                    />
                  )}
                  <span
                    className={`relative grid size-8 shrink-0 place-items-center rounded-full ${
                      jetzt
                        ? "bg-marke text-auf-marke ring-4 ring-marke-100"
                        : vorbei
                          ? "bg-marke-100 text-marke-text"
                          : "border-2 border-sand-300 bg-white"
                    }`}
                  >
                    {vorbei && <Check className="size-4" strokeWidth={3} aria-hidden />}
                    {jetzt && <span className="size-2.5 rounded-full bg-auf-marke" />}
                  </span>
                  <div className="min-w-0 pt-0.5">
                    <p className={`font-semibold leading-snug ${jetzt || vorbei ? "" : "text-ink-soft"}`}>
                      {p.titel}
                      {jetzt && (
                        <span className="ml-2 rounded-full bg-marke-100 px-2 py-0.5 text-[0.75rem] font-semibold text-marke-text">
                          {profil.name} ist hier
                        </span>
                      )}
                    </p>
                    <p className="mt-0.5 text-[0.9375rem] text-ink-soft">{p.text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </Karte>

        <Abschnitt>Zuletzt erledigt</Abschnitt>
        <Karte>
          <ul className="divide-y divide-sand-200">
            {zuletzt.map((eintrag) => (
              <li
                key={`${eintrag.tag}-${eintrag.id}`}
                className="flex items-center gap-3 px-4 py-3"
              >
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-marke-100 text-marke-text">
                  <Check className="size-4" strokeWidth={3} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">
                    {uebungen[eintrag.id]?.titel ?? "Übung"}
                  </span>
                  <span className="block text-[0.875rem] text-ink-soft">
                    {eintrag.tag === tag ? "Heute" : datumKurz(eintrag.tag)}
                    {eintrag.geklappt === false && " · noch nicht ganz geklappt"}
                  </span>
                </span>
              </li>
            ))}
            {zustand.beispielverlauf && (
              <li className="px-4 py-3 text-[0.9375rem] text-ink-soft">
                und 23 weitere aus den letzten drei Wochen
              </li>
            )}
          </ul>
        </Karte>

        <AppLink
          ziel="abo"
          className="mt-4 flex items-center gap-3 rounded-2xl bg-marke-50 p-4"
        >
          <Video className="size-6 shrink-0 text-marke-text" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block font-semibold leading-snug">
              Video-Feedback von {schule.trainer}
            </span>
            <span className="block text-[0.875rem] text-ink-soft">
              Im Club-Abo: Übung filmen, Rückmeldung bekommen.
            </span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
        </AppLink>
      </main>
    </>
  );
}
