"use client";

import { useState } from "react";
import {
  ArrowUpRight,
  MessageCircle,
  TriangleAlert,
  Upload,
  Users,
} from "lucide-react";
import { partner } from "@/config/partner";
import { trainerDaten as daten } from "./inhalte/trainer";
import { Rahmen } from "./Rahmen";
import { euro } from "./sprache";
import { adresse, aktuellerPartner, querlinks } from "./umgebung";
import { Karte, Knopf } from "./ui/basis";
import { PartnerLogo } from "./ui/marke";

function Kennzahl({
  titel,
  wert,
  zusatz,
}: {
  titel: string;
  wert: string;
  zusatz: string;
}) {
  return (
    <Karte className="p-4">
      <dt className="text-[0.875rem] leading-snug text-ink-soft">{titel}</dt>
      <dd className="mt-1.5 text-[1.75rem] font-bold leading-none tracking-tight">
        {wert}
      </dd>
      <dd className="mt-1.5 text-[0.8125rem] leading-snug text-ink-soft">{zusatz}</dd>
    </Karte>
  );
}

function Block({
  Symbol,
  titel,
  children,
}: {
  Symbol: typeof Users;
  titel: string;
  children: React.ReactNode;
}) {
  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold tracking-tight">
        <Symbol className="size-5 text-marke-text" aria-hidden />
        {titel}
      </h2>
      <Karte>{children}</Karte>
    </section>
  );
}

/** Die Trainer-Ansicht der Demo, für `/trainer`. Alle Zahlen sind Beispieldaten. */
export default function TrainerAnsicht() {
  const [{ id, unbekannt }] = useState(aktuellerPartner);
  const [meldung, setMeldung] = useState(false);
  const schule = partner[id];

  const anteilGeuebt = Math.round((daten.geuebtDieseWoche / daten.aktiveKunden) * 100);
  const wachstum = Math.round(
    (daten.einnahmenMonat / daten.einnahmenVormonat - 1) * 100,
  );
  const meisteFragen = Math.max(...daten.fragen.map((f) => f.anzahl));

  return (
    <Rahmen
      partnerId={id}
      unbekannt={unbekannt}
      titel={`Trainer-Ansicht – ${schule.name}`}
      breit
    >
      <header className="border-b border-sand-200/70 px-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))] sm:px-8">
        <div className="flex items-center gap-3">
          <PartnerLogo schule={schule} className="size-11" />
          <div className="min-w-0">
            <p className="truncate font-bold leading-snug tracking-tight text-marke-text">
              {schule.name}
            </p>
            <p className="text-[0.875rem] text-ink-soft">
              Hallo {schule.trainer}, hier ist deine Übersicht.
            </p>
          </div>
        </div>
      </header>

      <main className="px-5 pb-12 pt-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h1 className="text-[1.625rem] font-bold leading-tight tracking-tight">
            Trainer-Ansicht
          </h1>
          <span className="rounded-full bg-sand-200 px-3 py-1 text-[0.8125rem] font-semibold">
            Beispieldaten
          </span>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kennzahl
            titel="Aktive Kunden"
            wert={String(daten.aktiveKunden)}
            zusatz={`${daten.laufendeAbos} mit laufendem Abo`}
          />
          <Kennzahl
            titel="Diese Woche geübt"
            wert={String(daten.geuebtDieseWoche)}
            zusatz={`${anteilGeuebt}\u00a0% deiner Kunden`}
          />
          <Kennzahl
            titel="Drohen abzuspringen"
            wert={String(daten.abspringer.length)}
            zusatz="lange nicht geübt oder gekündigt"
          />
          <Kennzahl
            titel="Deine Einnahmen diesen Monat"
            wert={euro(daten.einnahmenMonat)}
            zusatz={`${wachstum >= 0 ? "+" : ""}${wachstum}\u00a0% zum Vormonat`}
          />
        </dl>

        <div className="mt-5 rounded-2xl bg-marke-50 p-4 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <p className="font-semibold leading-snug">Neues Material für deine Kunden</p>
            <p className="text-[0.9375rem] text-ink-soft">
              Lade ein Video hoch. Daraus entstehen Übungen, die du freigibst.
            </p>
          </div>
          <Knopf
            className="mt-3 w-full shrink-0 sm:mt-0 sm:w-auto"
            onClick={() => setMeldung(true)}
          >
            <Upload className="size-5" aria-hidden />
            Video hochladen
          </Knopf>
        </div>
        <p role="status" className="mt-2 min-h-5 px-1 text-[0.875rem] text-ink-soft">
          {meldung && "In dieser Demo ist das Hochladen ohne Funktion."}
        </p>

        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <Block Symbol={Users} titel="Wer diese Woche geübt hat">
            <ul className="divide-y divide-sand-200">
              {daten.geuebt.map((eintrag) => (
                <li key={eintrag.kunde} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-marke-100 font-bold text-marke-text">
                    {eintrag.kunde.charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1 font-semibold leading-snug">
                    {eintrag.kunde} mit {eintrag.hund}
                  </span>
                  <span className="shrink-0 text-[0.9375rem] text-ink-soft">
                    {eintrag.tage} von 7 Tagen
                  </span>
                </li>
              ))}
              <li className="px-4 py-3 text-[0.9375rem] text-ink-soft">
                und {daten.geuebtDieseWoche - daten.geuebt.length} weitere
              </li>
            </ul>
          </Block>

          <Block Symbol={TriangleAlert} titel="Wer abzuspringen droht">
            <ul className="divide-y divide-sand-200">
              {daten.abspringer.map((eintrag) => (
                <li key={eintrag.kunde} className="flex items-center gap-3 px-4 py-3">
                  <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sand-200 font-bold">
                    {eintrag.kunde.charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold leading-snug">
                      {eintrag.kunde} mit {eintrag.hund}
                    </span>
                    <span className="block text-[0.875rem] text-ink-soft">
                      {eintrag.grund}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Block>

          <Block Symbol={MessageCircle} titel="Häufigste Fragen an den KI-Coach">
            <ol className="divide-y divide-sand-200">
              {daten.fragen.map((frage, i) => (
                <li key={frage.thema} className="px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="font-semibold leading-snug">
                      {i + 1}. {frage.thema}
                    </span>
                    <span className="shrink-0 text-[0.9375rem] tabular-nums text-ink-soft">
                      {frage.anzahl}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-marke-100">
                    <div
                      className="h-full rounded-full bg-marke"
                      style={{ width: `${(frage.anzahl / meisteFragen) * 100}%` }}
                    />
                  </div>
                </li>
              ))}
            </ol>
            <p className="border-t border-sand-200 px-4 py-3 text-[0.875rem] leading-snug text-ink-soft">
              Fragen der letzten 30 Tage. {daten.weitergeleitet} Fragen zu
              Aggression oder Krankheit hat der Coach an dich verwiesen.
            </p>
          </Block>

          {querlinks() && (
            <section className="self-start">
              <a
                href={adresse("app", id)}
                className="flex items-center gap-3 rounded-2xl border border-sand-200 bg-white p-4"
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold leading-snug">
                    Kunden-App ansehen
                  </span>
                  <span className="block text-[0.875rem] text-ink-soft">
                    So sehen deine Kunden die App.
                  </span>
                </span>
                <ArrowUpRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
              </a>
            </section>
          )}
        </div>
      </main>
    </Rahmen>
  );
}
