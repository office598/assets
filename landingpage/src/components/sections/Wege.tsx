import { Smartphone, Store } from "lucide-react";
import { BookingButton } from "@/components/booking/BookingButton";
import { wege } from "@/content/texte";

const icons = [Smartphone, Store];

export function Wege() {
  return (
    <section aria-labelledby="wege-titel" className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24 lg:py-28">
        <h2
          id="wege-titel"
          className="text-3xl font-semibold tracking-tight text-forest-950 sm:text-4xl"
        >
          {wege.titel}
        </h2>

        <ul className="mt-10 grid gap-4 md:grid-cols-2 md:gap-6">
          {wege.karten.map((karte, i) => {
            const Icon = icons[i];
            return (
              <li
                key={karte.titel}
                className="rounded-3xl border border-sand-200 bg-sand-50 p-7 sm:p-9"
              >
                <span className="grid size-12 place-items-center rounded-2xl bg-forest-700 text-white">
                  <Icon className="size-6" aria-hidden />
                </span>
                <p className="mt-6 text-base font-semibold text-forest-600">
                  {karte.fuer}
                </p>
                <h3 className="mt-1 text-2xl font-semibold tracking-tight text-forest-950 sm:text-[1.75rem]">
                  {karte.titel}
                </h3>
                <p className="mt-3 text-lg leading-relaxed text-ink-soft">
                  {karte.text}
                </p>
              </li>
            );
          })}
        </ul>

        <div className="mt-4 flex flex-col gap-6 rounded-3xl bg-forest-50 p-7 sm:p-9 md:mt-6 md:flex-row md:items-center md:justify-between md:gap-10">
          <p className="text-2xl font-semibold leading-snug tracking-tight text-forest-950 sm:text-[1.75rem]">
            {wege.preis}{" "}
            <span className="text-forest-600">{wege.preisZusatz}</span>
          </p>
          <BookingButton className="w-full shrink-0 md:w-auto" />
        </div>
      </div>
    </section>
  );
}
