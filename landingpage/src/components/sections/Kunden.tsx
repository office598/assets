import { Bot, Dog, GraduationCap, ListChecks } from "lucide-react";
import { PhoneFrame } from "@/components/phone/PhoneFrame";
import { ScreenCoach } from "@/components/phone/ScreenCoach";
import { ScreenFortschritt } from "@/components/phone/ScreenFortschritt";
import { ScreenTagesplan } from "@/components/phone/ScreenTagesplan";
import { site } from "@/config/site";
import { kunden } from "@/content/texte";

const icons = [Dog, Bot, ListChecks, GraduationCap];

export function Kunden() {
  const schule = site.exampleSchool.fullName;
  const mockups = [
    {
      titel: kunden.mockups.tagesplan,
      label: `Beispiel-Screen: Tagesplan im Schlechtwetter-Modus mit vier Übungen für drinnen, App der ${schule}.`,
      screen: <ScreenTagesplan schlechtwetter />,
    },
    {
      titel: kunden.mockups.coach,
      label: `Beispiel-Screen: Chat mit dem KI-Coach. Er empfiehlt eine Übung und verweist beim Thema Knurren an die Trainerin der ${schule}.`,
      screen: <ScreenCoach />,
    },
    {
      titel: kunden.mockups.fortschritt,
      label: `Beispiel-Screen: Fortschritt des Hundes Milo mit Übungsserie, Stufen je Thema, Video-Feedback und Live-Fragestunde, App der ${schule}.`,
      screen: <ScreenFortschritt />,
    },
  ];

  return (
    <section aria-labelledby="kunden-titel" className="overflow-hidden bg-white">
      <div className="mx-auto max-w-6xl px-5 pt-20 sm:px-8 sm:pt-24 lg:pt-28">
        <h2
          id="kunden-titel"
          className="text-3xl font-semibold tracking-tight text-forest-950 sm:text-4xl"
        >
          {kunden.titel}
        </h2>

        <ul className="mt-10 grid gap-x-10 gap-y-7 sm:grid-cols-2 lg:grid-cols-4 lg:gap-x-8">
          {kunden.punkte.map((punkt, i) => {
            const Icon = icons[i];
            return (
              <li key={punkt.stark} className="flex gap-4 lg:flex-col lg:gap-0">
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-forest-50 text-forest-700">
                  <Icon className="size-5" aria-hidden />
                </span>
                <p className="text-[1.0625rem] leading-relaxed text-ink-soft lg:mt-4">
                  <strong className="font-semibold text-ink">{punkt.stark}</strong>{" "}
                  {punkt.rest}
                </p>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Handy-Mockups: am Handy seitlich wischen, ab Tablet nebeneinander. */}
      <div className="mx-auto mt-14 max-w-6xl sm:px-8 lg:mt-16">
        <div className="bg-sand-100 pb-8 pt-10 sm:rounded-[2.5rem] sm:pb-10 sm:pt-14">
          <ul
            aria-label="Beispiel-Screens der App"
            tabIndex={0}
            className="scrollbar-none flex snap-x snap-mandatory gap-6 overflow-x-auto px-5 pb-6 sm:px-10 lg:justify-center lg:gap-12 lg:overflow-visible"
          >
            {mockups.map((m, i) => (
              <li
                key={m.titel}
                className={`flex shrink-0 snap-center flex-col items-center ${
                  i === 1 ? "lg:-translate-y-5" : ""
                }`}
              >
                <PhoneFrame label={m.label}>{m.screen}</PhoneFrame>
                <p className="mt-5 text-sm font-semibold text-forest-800">
                  {m.titel}
                </p>
              </li>
            ))}
          </ul>
          <p className="px-5 text-center text-sm text-ink-soft sm:px-10">
            {kunden.mockupHinweis}
          </p>
        </div>
      </div>

      <div className="pb-20 sm:pb-24 lg:pb-28" />
    </section>
  );
}
