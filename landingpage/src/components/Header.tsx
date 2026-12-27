import Link from "next/link";
import { site } from "@/config/site";
import { BookingButton } from "./booking/BookingButton";
import { Logo } from "./Logo";

export function Header({ mitKnopf = true }: { mitKnopf?: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-sand-200/70 bg-sand-50/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          href="/"
          aria-label={`${site.name}, zur Startseite`}
          className="rounded-lg"
        >
          <Logo />
        </Link>
        {mitKnopf && <BookingButton groesse="klein" />}
      </div>
    </header>
  );
}
