import { Leaf } from "lucide-react";
import { BookingButton } from "@/components/booking/BookingButton";
import { Photo } from "@/components/Photo";
import { PhoneFrame } from "@/components/phone/PhoneFrame";
import { ScreenTagesplan } from "@/components/phone/ScreenTagesplan";
import { site } from "@/config/site";
import { cta, hero } from "@/content/texte";

export function Hero() {
  return (
    <section className="overflow-hidden bg-sand-50">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-16 pt-10 sm:px-8 sm:pb-20 sm:pt-14 lg:grid-cols-[minmax(0,1fr)_30rem] lg:gap-14 lg:pb-24 lg:pt-16">
        <div>
          <p className="text-base font-semibold text-forest-600">
            {hero.dachzeile}
          </p>
          <h1 className="mt-4 text-[clamp(1.875rem,8.6vw,2.125rem)] font-semibold leading-[1.1] tracking-tight text-forest-950 sm:text-[2.75rem] sm:leading-[1.08] lg:text-[2.625rem] xl:text-[3.25rem]">
            {hero.titel}{" "}
            <span className="block text-forest-600">{hero.titelZusatz}</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-soft sm:text-[1.1875rem]">
            {hero.unterzeile}
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:items-start">
            <BookingButton className="w-full sm:w-auto" />
            <p className="text-center text-[0.9375rem] text-ink-soft sm:pl-1 sm:text-left">
              {cta.hinweis}
            </p>
          </div>

          <p className="mt-9 flex items-start gap-2.5 border-t border-sand-200 pt-6 text-[0.9375rem] font-medium text-forest-800">
            <Leaf className="mt-0.5 size-[18px] shrink-0 text-forest-500" aria-hidden />
            {hero.grundsatz}
          </p>
        </div>

        {/* Bild: Tagesplan-Mockup vor einem Hundefoto */}
        <div className="relative mx-auto w-full max-w-[23rem] sm:h-[590px] sm:max-w-[30rem]">
          <Photo
            name="hero-wald"
            alt={hero.fotoAlt}
            vorrang
            sizes="(min-width: 640px) 400px, 90vw"
            className="aspect-[4/3] w-full rounded-[2rem] object-cover object-[50%_62%] sm:absolute sm:left-0 sm:top-1/2 sm:aspect-square sm:w-[76%] sm:-translate-y-1/2"
          />
          <PhoneFrame
            label={`Beispiel-Screen: Tagesplan für den Hund Milo in der App der ${site.exampleSchool.fullName}. Zwei von vier Übungen sind abgehakt.`}
            className="mx-auto -mt-[4.75rem] sm:absolute sm:right-0 sm:top-1/2 sm:mt-0 sm:-translate-y-1/2"
          >
            <ScreenTagesplan />
          </PhoneFrame>
        </div>
      </div>
    </section>
  );
}
