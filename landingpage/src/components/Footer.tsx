import Link from "next/link";
import { site } from "@/config/site";
import { fusszeile } from "@/content/texte";
import { Logo } from "./Logo";

export function Footer() {
  const jahr = new Date().getFullYear();
  const link =
    "inline-flex min-h-11 items-center rounded-lg text-ink-soft underline-offset-4 hover:text-ink hover:underline";

  return (
    <footer className="border-t border-sand-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-8 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-5">
          <Logo />
          <p className="text-sm text-ink-soft">
            © {jahr} {site.name}
          </p>
        </div>
        <nav aria-label="Rechtliches" className="flex gap-6 text-[0.9375rem]">
          <Link href="/impressum/" className={link}>
            {fusszeile.impressum}
          </Link>
          <Link href="/datenschutz/" className={link}>
            {fusszeile.datenschutz}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
