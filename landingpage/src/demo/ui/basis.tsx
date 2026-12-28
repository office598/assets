import { gehe } from "../route";

/** Kleine Bausteine der App-Demo: Knopf, Link, Schalter, Karte, Etikett. */

type KnopfArt = "voll" | "hell" | "rand" | "still";

const knopfFarbe: Record<KnopfArt, string> = {
  voll: "bg-marke text-auf-marke hover:bg-marke-dunkel active:bg-marke-dunkel",
  hell: "bg-marke-100 text-marke-text hover:bg-marke-200 active:bg-marke-200",
  rand: "border-2 border-sand-300 bg-white text-ink hover:bg-sand-100 active:bg-sand-100",
  still: "text-marke-text hover:bg-marke-50 active:bg-marke-50",
};

export function knopfKlassen(art: KnopfArt = "voll", gross = true): string {
  return [
    "inline-flex select-none items-center justify-center gap-2 rounded-2xl px-5 text-center font-semibold transition-colors disabled:opacity-45",
    gross ? "min-h-14 text-[1.0625rem]" : "min-h-12 text-base",
    knopfFarbe[art],
  ].join(" ");
}

type KnopfProps = React.ComponentProps<"button"> & {
  art?: KnopfArt;
  /** Große Knöpfe sind die Regel. `false` für Knöpfe in Listen. */
  gross?: boolean;
};

export function Knopf({ art, gross, className = "", ...rest }: KnopfProps) {
  return (
    <button
      type="button"
      className={`${knopfKlassen(art, gross)} ${className}`}
      {...rest}
    />
  );
}

type AppLinkProps = Omit<React.ComponentProps<"a">, "href"> & {
  /** Name des Bildschirms, z. B. "coach" oder "uebung-blickkontakt". */
  ziel: string;
};

/** Link zu einem anderen Bildschirm der App. */
export function AppLink({ ziel, onClick, ...rest }: AppLinkProps) {
  return (
    <a
      href={`#${ziel}`}
      onClick={(ereignis) => {
        onClick?.(ereignis);
        if (
          ereignis.defaultPrevented ||
          ereignis.button !== 0 ||
          ereignis.metaKey ||
          ereignis.ctrlKey ||
          ereignis.shiftKey ||
          ereignis.altKey
        ) {
          return;
        }
        ereignis.preventDefault();
        gehe(ziel);
      }}
      {...rest}
    />
  );
}

export function Schalter({
  an,
  onChange,
  label,
}: {
  an: boolean;
  onChange: (an: boolean) => void;
  /** Wofür der Schalter ist, für Screenreader. */
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={an}
      aria-label={label}
      onClick={() => onChange(!an)}
      className="grid h-11 w-14 shrink-0 place-items-center rounded-full"
    >
      <span
        className={`relative block h-8 w-14 rounded-full transition-colors ${
          an ? "bg-marke" : "bg-ink-soft/65"
        }`}
      >
        <span
          className={`absolute left-1 top-1 size-6 rounded-full bg-white shadow-sm transition-transform ${
            an ? "translate-x-6" : ""
          }`}
        />
      </span>
    </button>
  );
}

export function Karte({ className = "", ...rest }: React.ComponentProps<"div">) {
  return (
    <div
      className={`rounded-2xl border border-sand-200 bg-white ${className}`}
      {...rest}
    />
  );
}

export function Etikett({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-marke-50 px-3 py-1 text-[0.8125rem] font-semibold text-marke-text">
      {children}
    </span>
  );
}

/** Überschrift eines Abschnitts innerhalb eines Bildschirms. */
export function Abschnitt({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 mt-8 text-[0.9375rem] font-semibold text-ink-soft">
      {children}
    </h2>
  );
}
