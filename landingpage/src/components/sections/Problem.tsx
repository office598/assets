import { LaptopMinimal, Moon, RotateCcw } from "lucide-react";
import { problem } from "@/content/texte";

const icons = [RotateCcw, LaptopMinimal, Moon];

export function Problem() {
  return (
    <section aria-labelledby="problem-titel" className="bg-white">
      <div className="mx-auto max-w-6xl px-5 py-20 sm:px-8 sm:py-24 lg:py-28">
        <h2
          id="problem-titel"
          className="text-3xl font-semibold tracking-tight text-forest-950 sm:text-4xl"
        >
          {problem.titel}
        </h2>
        <ul className="mt-10 grid gap-4 lg:grid-cols-3 lg:gap-5">
          {problem.karten.map((text, i) => {
            const Icon = icons[i];
            return (
              <li
                key={text}
                className="rounded-3xl bg-sand-100 p-6 sm:p-7"
              >
                <span className="grid size-11 place-items-center rounded-full bg-white text-sand-700">
                  <Icon className="size-5" aria-hidden />
                </span>
                <p className="mt-5 text-lg leading-relaxed text-ink sm:text-[1.1875rem]">
                  {text}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
