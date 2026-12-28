import {
  ArrowLeft,
  CalendarCheck,
  Ellipsis,
  MessageCircle,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { hoch } from "../route";
import { useDemo } from "../speicher";
import { AppLink } from "./basis";
import { PartnerLogo } from "./marke";

/** Kopfzeile der Hauptbildschirme: Logo und Name der Hundeschule. */
export function Kopf({ rechts }: { rechts?: React.ReactNode }) {
  const { schule } = useDemo();
  return (
    <header className="sticky top-0 z-30 border-b border-sand-200/70 bg-sand-50/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="flex h-14 items-center justify-between gap-3 px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <PartnerLogo schule={schule} className="size-9" />
          <p className="truncate text-[0.9375rem] font-bold tracking-tight text-marke-text">
            {schule.name}
          </p>
        </div>
        {rechts}
      </div>
    </header>
  );
}

/** Kopfzeile der Unterbildschirme: Zurück-Pfeil und Titel. */
export function KopfZurueck({ titel, ziel }: { titel: string; ziel: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-sand-200/70 bg-sand-50/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      <div className="flex h-14 items-center gap-1 px-2.5">
        <button
          type="button"
          onClick={() => hoch(ziel)}
          aria-label="Zurück"
          className="grid size-11 place-items-center rounded-full text-ink hover:bg-sand-200"
        >
          <ArrowLeft className="size-[22px]" aria-hidden />
        </button>
        <p className="truncate text-[1.0625rem] font-bold tracking-tight">{titel}</p>
      </div>
    </header>
  );
}

export const reiter = [
  { ziel: "heute", label: "Heute", Icon: CalendarCheck },
  { ziel: "coach", label: "Coach", Icon: MessageCircle },
  { ziel: "fortschritt", label: "Fortschritt", Icon: TrendingUp },
  { ziel: "shop", label: "Shop", Icon: ShoppingBag },
  { ziel: "mehr", label: "Mehr", Icon: Ellipsis },
] as const;

export type Reiter = (typeof reiter)[number]["ziel"];

/** Navigationsleiste am unteren Rand. */
export function Navigation({ aktiv }: { aktiv: Reiter }) {
  return (
    <nav
      aria-label="Hauptnavigation"
      className="fixed inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[30rem] border-t border-sand-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
    >
      <ul className="grid h-16 grid-cols-5">
        {reiter.map(({ ziel, label, Icon }) => {
          const istAktiv = ziel === aktiv;
          return (
            <li key={ziel}>
              <AppLink
                ziel={ziel}
                aria-current={istAktiv ? "page" : undefined}
                className={`flex h-full flex-col items-center justify-center gap-0.5 text-[0.6875rem] ${
                  istAktiv ? "font-bold text-marke-text" : "font-medium text-ink-soft"
                }`}
              >
                <span
                  className={`grid h-7 w-12 place-items-center rounded-full ${
                    istAktiv ? "bg-marke-100" : ""
                  }`}
                >
                  <Icon
                    className="size-[22px]"
                    strokeWidth={istAktiv ? 2.4 : 1.9}
                    aria-hidden
                  />
                </span>
                {label}
              </AppLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
