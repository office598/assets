import { Check, CloudRain, Play } from "lucide-react";
import { AppHeader, TabBar } from "./parts";

type Aufgabe = { titel: string; info: string; erledigt?: boolean; video?: boolean };

const draussen: Aufgabe[] = [
  { titel: "Rückruf mit Futterbelohnung", info: "5 Min · draußen", erledigt: true },
  { titel: "Ruhe auf der Decke", info: "8 Min · drinnen", erledigt: true },
  { titel: "Leine: Richtungswechsel", info: "10 Min · mit Video", video: true },
  { titel: "Impulskontrolle am Napf", info: "5 Min · drinnen" },
];

const drinnen: Aufgabe[] = [
  { titel: "Futtersuche im Wohnzimmer", info: "6 Min · Nasenarbeit", erledigt: true },
  { titel: "Handtarget üben", info: "5 Min · mit Video", video: true },
  { titel: "Deckentraining mit Ablenkung", info: "8 Min · drinnen" },
  { titel: "Ruhiges Kauen zum Abschluss", info: "10 Min · drinnen" },
];

/** Platzhalter-Screen "Tagesplan". Mit `schlechtwetter` die Variante für drinnen. */
export function ScreenTagesplan({ schlechtwetter = false }: { schlechtwetter?: boolean }) {
  const aufgaben = schlechtwetter ? drinnen : draussen;
  const erledigt = aufgaben.filter((a) => a.erledigt).length;

  return (
    <>
      <AppHeader />

      <div className="px-4 pt-2.5">
        <p className="text-[10.5px] text-ink-soft">Guten Morgen, Lena</p>
        <p className="mt-0.5 text-[17px] font-bold leading-tight tracking-tight">
          Milos Plan für heute
        </p>
        <div className="mt-2 flex gap-1 text-[9px] font-semibold">
          <span className="rounded-full bg-clay-500 px-2 py-[3px] text-white">Tag 12</span>
          <span className="rounded-full bg-clay-50 px-2 py-[3px] text-clay-700">verfressen</span>
          <span className="rounded-full bg-clay-50 px-2 py-[3px] text-clay-700">triebig</span>
        </div>
      </div>

      <div className="px-4 pt-3">
        <div className="flex items-center justify-between text-[9.5px] text-ink-soft">
          <span>
            {erledigt} von {aufgaben.length} erledigt
          </span>
          <span>ca. 28 Min</span>
        </div>
        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-clay-100">
          <div
            className="h-full rounded-full bg-clay-500"
            style={{ width: `${(erledigt / aufgaben.length) * 100}%` }}
          />
        </div>
      </div>

      <ul className="space-y-1.5 px-4 pt-3">
        {aufgaben.map((a) => (
          <li
            key={a.titel}
            className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 ${
              a.erledigt ? "border-transparent bg-sand-100/70" : "border-sand-200 bg-white"
            }`}
          >
            <span
              className={`grid size-[18px] shrink-0 place-items-center rounded-full ${
                a.erledigt ? "bg-clay-500 text-white" : "border-[1.5px] border-clay-200"
              }`}
            >
              {a.erledigt && <Check className="size-3" strokeWidth={3.2} />}
            </span>
            <span className="min-w-0 flex-1">
              <span
                className={`block truncate text-[11px] font-semibold leading-tight ${
                  a.erledigt ? "text-ink-soft line-through decoration-ink-soft/50" : ""
                }`}
              >
                {a.titel}
              </span>
              <span className="mt-[2px] block text-[9px] text-ink-soft">{a.info}</span>
            </span>
            {a.video && (
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-clay-50 text-clay-600">
                <Play className="size-2.5 fill-current" />
              </span>
            )}
          </li>
        ))}
      </ul>

      <div className="px-4 pt-2.5">
        <div
          className={`flex items-center gap-2 rounded-xl px-2.5 py-2 ${
            schlechtwetter ? "bg-clay-500 text-white" : "bg-clay-50 text-clay-700"
          }`}
        >
          <CloudRain className="size-4 shrink-0" strokeWidth={2} />
          <span className="flex-1 text-[9.5px] font-semibold leading-tight">
            {schlechtwetter ? "Schlechtwetter-Modus: heute drinnen" : "Regen? Schlechtwetter-Modus"}
          </span>
          <span
            className={`flex h-[14px] w-6 shrink-0 items-center rounded-full p-[2px] ${
              schlechtwetter ? "justify-end bg-white/35" : "bg-clay-200"
            }`}
          >
            <span className="size-[10px] rounded-full bg-white" />
          </span>
        </div>
      </div>

      <TabBar aktiv="heute" />
    </>
  );
}
