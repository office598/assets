import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { fusszeile } from "@/content/texte";
import { Footer } from "./Footer";
import { Header } from "./Header";

/** Gemeinsames Gerüst für Impressum und Datenschutz. */
export function LegalPage({ titel }: { titel: string }) {
  return (
    <>
      <Header mitKnopf={false} />
      <main id="inhalt" className="flex-1 bg-white">
        <div className="mx-auto max-w-3xl px-5 py-14 sm:px-8 sm:py-20">
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-2 rounded-lg text-[0.9375rem] font-medium text-forest-700 underline-offset-4 hover:underline"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {fusszeile.zurueck}
          </Link>
          <h1 className="mt-6 text-4xl font-semibold tracking-tight text-forest-950 sm:text-5xl">
            {titel}
          </h1>
          <p className="mt-8 text-lg leading-relaxed text-ink-soft">
            {fusszeile.platzhalter}
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
