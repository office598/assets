import { useState } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronRight,
  Crown,
  LayoutDashboard,
  Pill,
  Settings,
  Smartphone,
  Syringe,
} from "lucide-react";
import { site } from "@/config/site";
import { aboNamen } from "../inhalte/angebot";
import { namen } from "../inhalte/profil";
import { laeuftAlsApp, useInstallation } from "../installation";
import { gehe } from "../route";
import { useDemo } from "../speicher";
import { datumKurz, datumMitWochentag, naechsterSamstag, tagVersetzt } from "../sprache";
import { adresse, aufWebsite, querlinks } from "../umgebung";
import { Abschnitt, AppLink, Etikett, Karte, Knopf, Schalter } from "../ui/basis";
import { Blatt } from "../ui/Blatt";
import { Kopf, KopfZurueck } from "../ui/leisten";

function Zeile({
  Symbol,
  titel,
  text,
  children,
}: {
  Symbol: typeof Syringe;
  titel: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3.5 py-2.5 pl-4 pr-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-marke-50 text-marke-text">
        <Symbol className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1 py-1">
        <p className="font-semibold leading-snug">{titel}</p>
        <p className="text-[0.875rem] text-ink-soft">{text}</p>
      </div>
      {children}
    </div>
  );
}

function Verweis({
  ziel,
  Symbol,
  titel,
  text,
}: {
  ziel: string;
  Symbol: typeof Syringe;
  titel: string;
  text: string;
}) {
  return (
    <AppLink ziel={ziel} className="flex items-center gap-3.5 px-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-marke-50 text-marke-text">
        <Symbol className="size-5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold leading-snug">{titel}</span>
        <span className="block text-[0.875rem] text-ink-soft">{text}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
    </AppLink>
  );
}

/** Die App auf den Startbildschirm legen. Nur auf der Website sichtbar. */
function Installieren() {
  const { bereit, installiere } = useInstallation();
  const [alsApp] = useState(laeuftAlsApp);
  if (!aufWebsite() || alsApp) return null;

  return (
    <>
      <Abschnitt>Auf dem Handy</Abschnitt>
      <Karte className="p-4">
        <div className="flex gap-3.5">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-marke-50 text-marke-text">
            <Smartphone className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="font-semibold leading-snug">Als App ablegen</p>
            {bereit ? (
              <p className="text-[0.875rem] leading-relaxed text-ink-soft">
                Legt die App mit eigenem Symbol auf den Startbildschirm.
              </p>
            ) : (
              <p className="text-[0.875rem] leading-relaxed text-ink-soft">
                iPhone: in Safari auf „Teilen“ tippen, dann „Zum
                Home-Bildschirm“. Android: im Browser-Menü „App installieren“
                oder „Zum Startbildschirm hinzufügen“.
              </p>
            )}
          </div>
        </div>
        {bereit && (
          <Knopf art="hell" gross={false} className="mt-3 w-full" onClick={installiere}>
            App installieren
          </Knopf>
        )}
      </Karte>
    </>
  );
}

/** Bildschirm 10: Gesundheit, Sachkundenachweis, Termine und Verwaltung. */
export function Mehr() {
  const { zustand, profil, schule, tag, aktionen } = useDemo();
  const [termin, setTermin] = useState(false);
  if (!profil) return null;

  // Beispieltermine, immer ein paar Tage in der Zukunft.
  const impfung = tagVersetzt(tag, 23);
  const entwurmung = tagVersetzt(tag, 9);
  const praxisstunde = naechsterSamstag(tag, 6);
  const { erinnerungen } = zustand;

  return (
    <>
      <Kopf />
      <main className="px-5 pb-28 pt-6">
        <h1 className="text-[1.625rem] font-bold leading-tight tracking-tight">Mehr</h1>

        <Karte className="mt-5 p-4">
          <div className="flex items-center gap-3.5">
            <span className="grid size-14 shrink-0 place-items-center rounded-full bg-marke text-2xl font-bold text-auf-marke">
              {profil.name.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-bold leading-snug">{profil.name}</p>
              <p className="text-[0.875rem] text-ink-soft">
                Thema: {namen.problem[profil.problem]}
              </p>
            </div>
            <AppLink
              ziel="profil-1"
              className="shrink-0 rounded-full px-3 py-2 text-[0.9375rem] font-semibold text-marke-text hover:bg-marke-50"
            >
              Ändern
            </AppLink>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Etikett>{namen.alter[profil.alter]}</Etikett>
            <Etikett>{namen.liebt[profil.liebt]}</Etikett>
            <Etikett>{namen.temperament[profil.temperament]}</Etikett>
          </div>
        </Karte>

        <Abschnitt>Gesundheit</Abschnitt>
        <Karte className="divide-y divide-sand-200">
          <Zeile
            Symbol={Syringe}
            titel="Impfung"
            text={`Nächster Termin: ${datumKurz(impfung)}`}
          >
            <Schalter
              an={erinnerungen.impfung}
              onChange={(an) => aktionen.erinnere("impfung", an)}
              label="An die Impfung erinnern"
            />
          </Zeile>
          <Zeile
            Symbol={Pill}
            titel="Entwurmung"
            text={`Nächster Termin: ${datumKurz(entwurmung)}`}
          >
            <Schalter
              an={erinnerungen.entwurmung}
              onChange={(an) => aktionen.erinnere("entwurmung", an)}
              label="An die Entwurmung erinnern"
            />
          </Zeile>
        </Karte>
        <p className="mt-2 px-1 text-[0.8125rem] text-ink-soft">
          Eingeschaltete Erinnerungen kommen drei Tage vorher.
        </p>

        <Abschnitt>Sachkundenachweis Österreich</Abschnitt>
        <Karte className="divide-y divide-sand-200">
          <div className="flex items-center gap-3.5 px-4 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-marke-100 text-marke-text">
              <Check className="size-5" strokeWidth={3} aria-hidden />
            </span>
            <div>
              <p className="font-semibold leading-snug">Theorie-Kurs</p>
              <p className="text-[0.875rem] text-ink-soft">Erledigt</p>
            </div>
          </div>
          <Zeile
            Symbol={BadgeCheck}
            titel={`Praxisstunde bei ${schule.trainer}`}
            text={`${datumMitWochentag(praxisstunde)}, 10:00 Uhr`}
          >
            <Schalter
              an={erinnerungen.praxisstunde}
              onChange={(an) => aktionen.erinnere("praxisstunde", an)}
              label="An die Praxisstunde erinnern"
            />
          </Zeile>
        </Karte>
        <p className="mt-2 px-1 text-[0.8125rem] text-ink-soft">
          {erinnerungen.praxisstunde
            ? "Wir erinnern dich am Vortag an die Praxisstunde."
            : "Die Erinnerung an die Praxisstunde ist ausgeschaltet."}
        </p>

        <Abschnitt>Termine</Abschnitt>
        <Karte className="p-4">
          <div className="flex gap-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-marke-50 text-marke-text">
              <CalendarDays className="size-5" aria-hidden />
            </span>
            <div>
              <p className="font-semibold leading-snug">
                Einzelstunde oder Kurs bei {schule.trainer}
              </p>
              <p className="text-[0.875rem] text-ink-soft">
                Such dir einen freien Termin aus.
              </p>
            </div>
          </div>
          <Knopf art="hell" gross={false} className="mt-3 w-full" onClick={() => setTermin(true)}>
            Termin buchen
          </Knopf>
        </Karte>

        <Abschnitt>Verwaltung</Abschnitt>
        <Karte className="divide-y divide-sand-200">
          <Verweis ziel="abo" Symbol={Crown} titel="Abo" text={aboNamen[zustand.abo]} />
          <Verweis
            ziel="einstellungen"
            Symbol={Settings}
            titel="Einstellungen"
            text="Serie, Demo zurücksetzen"
          />
        </Karte>

        <Installieren />
      </main>

      <Blatt offen={termin} onSchliessen={() => setTermin(false)} titel="Termin buchen">
        <p className="mt-3 leading-relaxed text-ink-soft">
          Platzhalter: Hier erscheint später der Terminkalender von {schule.name}.
          In dieser Demo lassen sich keine Termine buchen.
        </p>
        <Knopf className="mt-6 w-full" onClick={() => setTermin(false)}>
          Schließen
        </Knopf>
      </Blatt>
    </>
  );
}

/** Einstellungen: Serie abschalten, Beispielverlauf, Demo zurücksetzen. */
export function Einstellungen() {
  const { zustand, profil, partnerId, aktionen } = useDemo();
  const [rueckfrage, setRueckfrage] = useState(false);
  if (!profil) return null;

  return (
    <>
      <KopfZurueck titel="Einstellungen" ziel="mehr" />
      <main className="px-5 pb-28 pt-2">
        <h1 className="sr-only">Einstellungen</h1>

        <Abschnitt>Training</Abschnitt>
        <Karte>
          <div className="flex items-center gap-3 py-2.5 pl-4 pr-3">
            <div className="min-w-0 flex-1 py-1">
              <p className="font-semibold leading-snug">Serie anzeigen</p>
              <p className="text-[0.875rem] text-ink-soft">
                Zählt die Tage, an denen ihr in Folge geübt habt.
              </p>
            </div>
            <Schalter
              an={zustand.serieAn}
              onChange={(an) => aktionen.schalte("serieAn", an)}
              label="Serie anzeigen"
            />
          </div>
        </Karte>

        <Abschnitt>Demo</Abschnitt>
        <Karte className="divide-y divide-sand-200">
          <div className="flex items-center gap-3 py-2.5 pl-4 pr-3">
            <div className="min-w-0 flex-1 py-1">
              <p className="font-semibold leading-snug">Beispielverlauf</p>
              <p className="text-[0.875rem] text-ink-soft">
                Zeigt die App so, als wäre {profil.name} schon drei Wochen dabei.
              </p>
            </div>
            <Schalter
              an={zustand.beispielverlauf}
              onChange={(an) => aktionen.schalte("beispielverlauf", an)}
              label="Beispielverlauf"
            />
          </div>
          {querlinks() && (
            <a
              href={adresse("trainer", partnerId)}
              className="flex items-center gap-3.5 px-4 py-3"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-marke-50 text-marke-text">
                <LayoutDashboard className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold leading-snug">Trainer-Ansicht</span>
                <span className="block text-[0.875rem] text-ink-soft">
                  So sieht es die Hundeschule.
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
            </a>
          )}
        </Karte>

        <Knopf art="rand" className="mt-4 w-full" onClick={() => setRueckfrage(true)}>
          Demo zurücksetzen
        </Knopf>

        <p className="mt-6 text-center text-[0.8125rem] leading-relaxed text-ink-soft">
          Demo mit Beispieldaten. Keine Anmeldung, keine Zahlung, keine echte KI.
          <br />
          Technik von {site.name}
        </p>
      </main>

      <Blatt
        offen={rueckfrage}
        onSchliessen={() => setRueckfrage(false)}
        titel="Demo zurücksetzen?"
      >
        <p className="mt-3 leading-relaxed text-ink-soft">
          Hundeprofil, abgehakte Übungen und der Chat werden gelöscht. Die Demo
          beginnt wieder beim Willkommen.
        </p>
        <div className="mt-6 grid gap-3">
          <Knopf
            onClick={() => {
              setRueckfrage(false);
              aktionen.zuruecksetzen();
              gehe("willkommen", { ersetzen: true });
            }}
          >
            Zurücksetzen
          </Knopf>
          <Knopf art="still" gross={false} onClick={() => setRueckfrage(false)}>
            Abbrechen
          </Knopf>
        </div>
      </Blatt>
    </>
  );
}
