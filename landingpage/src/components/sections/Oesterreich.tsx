import { Photo } from "@/components/Photo";
import { oesterreich } from "@/content/texte";

export function Oesterreich() {
  return (
    <section aria-labelledby="oesterreich-titel" className="bg-white">
      <div className="mx-auto max-w-6xl px-5 pb-20 sm:px-8 sm:pb-24 lg:pb-28">
        <div className="grid overflow-hidden rounded-[2rem] bg-sand-100 md:grid-cols-[1.25fr_1fr] md:rounded-[2.5rem]">
          <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-14">
            <p className="text-base font-semibold text-forest-600">
              {oesterreich.dachzeile}
            </p>
            <h2
              id="oesterreich-titel"
              className="mt-3 text-3xl font-semibold tracking-tight text-forest-950 sm:text-4xl"
            >
              {oesterreich.titel}
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-ink-soft sm:text-[1.1875rem]">
              {oesterreich.text}
            </p>
          </div>
          <Photo
            name="welpe"
            alt={oesterreich.fotoAlt}
            sizes="(min-width: 768px) 440px, 92vw"
            rahmenClassName="relative block aspect-[4/3] md:aspect-auto md:min-h-[400px]"
            className="absolute inset-0 size-full object-cover object-[50%_32%]"
          />
        </div>
      </div>
    </section>
  );
}
