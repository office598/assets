import { CalendarDays, Check, Flame, Play } from "lucide-react";
import { site } from "@/config/site";
import { AppHeader, DogAvatar, TabBar } from "./parts";

const tage = [
  { tag: "Mo", geuebt: true },
  { tag: "Di", geuebt: true },
  { tag: "Mi", geuebt: true },
  { tag: "Do", geuebt: true },
  { tag: "Fr", geuebt: true },
  { tag: "Sa", heute: true },
  { tag: "So" },
];

const themen = [
  { name: "Rückruf", stufe: 4 },
  { name: "Ruhe auf der Decke", stufe: 3 },
  { name: "Leinenführigkeit", stufe: 3 },
  { name: "Impulskontrolle", stufe: 2 },
];

/** Platzhalter-Screen "Fortschritt". */
export function ScreenFortschritt() {
  const { trainer } = site.exampleSchool;

  return (
    <>
      <AppHeader />

      <div className="px-4 pt-2.5">
        <p className="text-[17px] font-bold leading-tight tracking-tight">
          Milos Fortschritt
        </p>
      </div>

      <div className="px-4 pt-2.5">
        <div className="rounded-2xl bg-clay-500 px-3 py-2.5 text-white">
          <div className="flex items-center gap-2">
            <Flame className="size-5" strokeWidth={2} />
            <p className="text-[12px] font-bold">12 Tage in Folge geübt</p>
          </div>
          <div className="mt-2.5 grid grid-cols-7 gap-1 text-center text-[8px] font-semibold">
            {tage.map((t) => (
              <div key={t.tag} className="flex flex-col items-center gap-1">
                <span
                  className={`grid size-[18px] place-items-center rounded-full ${
                    t.geuebt
                      ? "bg-white text-clay-600"
                      : t.heute
                        ? "border-[1.5px] border-white"
                        : "border-[1.5px] border-white/35"
                  }`}
                >
                  {t.geuebt && <Check className="size-2.5" strokeWidth={3.5} />}
                </span>
                <span className={t.geuebt || t.heute ? "" : "opacity-60"}>{t.tag}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <ul className="space-y-2.5 px-4 pt-3.5">
        {themen.map((t) => (
          <li key={t.name}>
            <div className="flex items-baseline justify-between">
              <span className="text-[11px] font-semibold">{t.name}</span>
              <span className="text-[9px] text-ink-soft">Stufe {t.stufe} von 5</span>
            </div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-clay-100">
              <div
                className="h-full rounded-full bg-clay-500"
                style={{ width: `${(t.stufe / 5) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ul>

      <div className="px-4 pt-3.5">
        <div className="flex items-center gap-2.5 rounded-xl border border-sand-200 p-2">
          <span className="relative shrink-0">
            <DogAvatar className="size-9 !rounded-lg !ring-0" />
            <span className="absolute inset-0 grid place-items-center rounded-lg bg-ink/30 text-white">
              <Play className="size-3 fill-current" />
            </span>
          </span>
          <span className="min-w-0 leading-tight">
            <span className="block text-[10.5px] font-semibold">
              Video-Feedback von {trainer}
            </span>
            <span className="mt-[2px] block text-[9px] text-ink-soft">
              „Schöner Rückruf. Belohne noch etwas früher.“
            </span>
          </span>
        </div>
      </div>

      <div className="px-4 pt-2">
        <div className="flex items-center gap-2 rounded-xl bg-clay-50 px-2.5 py-2 text-clay-700">
          <CalendarDays className="size-4 shrink-0" strokeWidth={2} />
          <span className="text-[9.5px] font-semibold">
            Live-Fragestunde mit {trainer} · Do, 19:00
          </span>
        </div>
      </div>

      <TabBar aktiv="fortschritt" />
    </>
  );
}
