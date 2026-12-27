"use client";

import { site } from "@/config/site";
import { cta } from "@/content/texte";
import { useBooking } from "./BookingProvider";

type Props = {
  /** `dunkel` für helle Flächen, `hell` für die dunkelgrünen Flächen. */
  variante?: "dunkel" | "hell";
  groesse?: "normal" | "klein";
  className?: string;
};

const basis =
  "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-semibold transition-colors duration-150";

const varianten = {
  dunkel: "bg-forest-700 text-white hover:bg-forest-800",
  hell: "bg-sand-100 text-forest-900 hover:bg-white focus-visible:outline-sand-100",
};

const groessen = {
  normal: "min-h-14 px-7 text-[1.0625rem]",
  klein: "min-h-11 px-4 text-sm sm:px-5",
};

/**
 * Der eine Knopf der Seite. Öffnet das Formular oder, sobald in
 * `src/config/site.ts` ein `bookingUrl` eingetragen ist, den Buchungslink.
 */
export function BookingButton({
  variante = "dunkel",
  groesse = "normal",
  className = "",
}: Props) {
  const { open } = useBooking();
  const klassen = `${basis} ${varianten[variante]} ${groessen[groesse]} ${className}`;

  // In der Kopfzeile ist am Handy nur Platz für die kurze Beschriftung.
  const beschriftung =
    groesse === "klein" ? (
      <>
        <span className="sm:hidden">{cta.labelKurz}</span>
        <span className="hidden sm:inline">{cta.label}</span>
      </>
    ) : (
      cta.label
    );

  if (site.bookingUrl) {
    return (
      <a
        href={site.bookingUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={klassen}
      >
        {beschriftung}
      </a>
    );
  }

  return (
    <button
      type="button"
      data-buchung-oeffnen
      onClick={open}
      className={klassen}
    >
      {beschriftung}
    </button>
  );
}
