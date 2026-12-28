import { ChartNoAxesColumn, ShieldCheck, ShoppingBag, Wallet } from "lucide-react";
import { Photo } from "@/components/Photo";
import { trainer } from "@/content/texte";

const icons = [Wallet, ShoppingBag, ChartNoAxesColumn, ShieldCheck];

export function Trainer() {
  return (
    <section aria-labelledby="trainer-titel" className="bg-sand-50">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:px-8 sm:py-24 lg:grid-cols-2 lg:gap-16 lg:py-28">
        <div>
          <h2
            id="trainer-titel"
            className="text-3xl font-semibold tracking-tight text-forest-950 sm:text-4xl"
          >
            {trainer.titel}
          </h2>
          <ul className="mt-9 space-y-6">
            {trainer.punkte.map((punkt, i) => {
              const Icon = icons[i];
              return (
                <li key={punkt.stark} className="flex gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-forest-700 text-white">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <p className="pt-1.5 text-lg leading-relaxed text-ink-soft">
                    <strong className="font-semibold text-ink">{punkt.stark}</strong>{" "}
                    {punkt.rest}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Am Handy unter dem Text, am Desktop links daneben. */}
        <Photo
          name="gruppe"
          alt={trainer.fotoAlt}
          sizes="(min-width: 1024px) 520px, 92vw"
          rahmenClassName="block lg:order-first"
          className="aspect-[3/2] w-full rounded-[2rem] object-cover lg:aspect-[4/3]"
        />
      </div>
    </section>
  );
}
