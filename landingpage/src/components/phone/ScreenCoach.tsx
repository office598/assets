import { ChevronLeft, Play, Send } from "lucide-react";
import { site } from "@/config/site";
import { SchoolMark, TabBar } from "./parts";

const nutzer =
  "ml-auto max-w-[82%] rounded-2xl rounded-br-md bg-clay-500 px-3 py-2 text-[10.5px] leading-snug text-white";
const coach =
  "mr-auto max-w-[88%] rounded-2xl rounded-bl-md border border-sand-200 bg-white px-3 py-2 text-[10.5px] leading-snug";

/** Platzhalter-Screen "KI-Coach-Chat". */
export function ScreenCoach() {
  const { name, trainer } = site.exampleSchool;

  return (
    <>
      <div className="flex shrink-0 items-center gap-2 border-b border-sand-200 px-3 pb-2 pt-1.5">
        <ChevronLeft className="size-4 text-ink-soft" />
        <SchoolMark className="size-7 rounded-full" />
        <div className="leading-none">
          <p className="text-[12.5px] font-bold tracking-tight">Coach</p>
          <p className="mt-[3px] text-[8.5px] text-ink-soft">
            antwortet nach der Methode von {name}
          </p>
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-2 bg-sand-50 px-3 py-3">
        <p className={nutzer}>
          Milo zieht an der Leine, sobald er andere Hunde sieht.
        </p>

        <div className={coach}>
          <p>
            Vergrößere zuerst den Abstand. Belohne jeden Blick zu dir, bevor
            die Leine spannt.
          </p>
          <div className="mt-2 flex items-center gap-2 rounded-lg bg-clay-50 p-1.5">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-clay-500 text-white">
              <Play className="size-2.5 fill-current" />
            </span>
            <span className="leading-tight">
              <span className="block text-[8.5px] text-ink-soft">Übung · Woche 3</span>
              <span className="block text-[10px] font-semibold text-clay-700">
                Blickkontakt unter Ablenkung
              </span>
            </span>
          </div>
        </div>

        <p className={nutzer}>Gestern hat er dabei geknurrt.</p>

        <div className={coach}>
          <p>
            Knurren ist ein wichtiges Signal. Das sollte sich {trainer}{" "}
            persönlich ansehen.
          </p>
          <span className="mt-2 inline-flex rounded-full bg-clay-500 px-2.5 py-1 text-[9.5px] font-semibold text-white">
            Einzelstunde bei {trainer} anfragen
          </span>
        </div>
      </div>

      <div className="shrink-0 bg-sand-50 px-3 pb-2.5">
        <div className="flex items-center gap-2 rounded-full border border-sand-200 bg-white py-1 pl-3 pr-1">
          <span className="flex-1 text-[10px] text-ink-soft">
            Frage an den Coach …
          </span>
          <span className="grid size-6 place-items-center rounded-full bg-clay-500 text-white">
            <Send className="size-3" strokeWidth={2.2} />
          </span>
        </div>
      </div>

      <TabBar aktiv="coach" />
    </>
  );
}
