import { BookingButton } from "@/components/booking/BookingButton";
import { Photo } from "@/components/Photo";
import { abschluss } from "@/content/texte";

export function Abschluss() {
  return (
    <section aria-labelledby="abschluss-titel" className="bg-sand-50">
      <div className="mx-auto max-w-6xl px-5 pb-20 sm:px-8 sm:pb-24 lg:pb-28">
        <div className="grid overflow-hidden rounded-[2rem] bg-forest-900 text-white md:grid-cols-2 md:rounded-[2.5rem]">
          <Photo
            name="leine"
            alt={abschluss.fotoAlt}
            sizes="(min-width: 768px) 560px, 92vw"
            rahmenClassName="relative block aspect-[3/2] md:aspect-auto md:min-h-[380px]"
            className="absolute inset-0 size-full object-cover"
          />
          <div className="flex flex-col justify-center p-7 sm:p-10 lg:p-14">
            <h2
              id="abschluss-titel"
              className="text-3xl font-semibold tracking-tight sm:text-4xl"
            >
              {abschluss.titel}
            </h2>
            <p className="mt-4 text-lg leading-relaxed text-forest-100">
              {abschluss.text}
            </p>
            <BookingButton variante="hell" className="mt-8 w-full sm:w-fit" />
          </div>
        </div>
      </div>
    </section>
  );
}
