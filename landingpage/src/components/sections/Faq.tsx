import { Plus } from "lucide-react";
import { faq } from "@/content/texte";

/** Aufklappbare Fragen. `<details>` braucht kein JavaScript. */
export function Faq() {
  return (
    <section aria-labelledby="faq-titel" className="bg-sand-50">
      <div className="mx-auto max-w-3xl px-5 py-20 sm:px-8 sm:py-24 lg:py-28">
        <h2
          id="faq-titel"
          className="text-3xl font-semibold tracking-tight text-forest-950 sm:text-4xl"
        >
          {faq.titel}
        </h2>
        <div className="mt-8 border-t border-sand-300">
          {faq.fragen.map((eintrag) => (
            <details
              key={eintrag.frage}
              className="group border-b border-sand-300"
            >
              <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-semibold text-forest-950 sm:text-xl">
                {eintrag.frage}
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-forest-700 transition-transform duration-200 group-open:rotate-45">
                  <Plus className="size-5" aria-hidden />
                </span>
              </summary>
              <p className="max-w-2xl pb-6 text-lg leading-relaxed text-ink-soft sm:pr-12">
                {eintrag.antwort}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
