import { loesung } from "@/content/texte";

export function Loesung() {
  return (
    <section aria-labelledby="loesung-titel" className="bg-forest-900 text-white">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24 lg:py-28">
        <h2
          id="loesung-titel"
          className="text-3xl font-semibold tracking-tight sm:text-4xl"
        >
          {loesung.titel}
        </h2>
        <ol className="mt-12 grid max-w-2xl gap-9 lg:max-w-none lg:grid-cols-3 lg:gap-8">
          {loesung.schritte.map((text, i) => (
            <li
              key={text}
              className="relative flex gap-5 lg:flex-col lg:gap-0 lg:border-t lg:border-white/15 lg:pt-7"
            >
              <span
                aria-hidden
                className="grid size-12 shrink-0 place-items-center rounded-full bg-sand-200 text-xl font-bold text-forest-900 lg:size-14 lg:text-2xl"
              >
                {i + 1}
              </span>
              <p className="pt-1.5 text-lg leading-relaxed text-forest-50 sm:text-[1.1875rem] lg:mt-6 lg:pt-0">
                <span className="sr-only">Schritt {i + 1}: </span>
                {text}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
