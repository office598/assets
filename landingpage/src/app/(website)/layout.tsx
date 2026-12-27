import { BookingProvider } from "@/components/booking/BookingProvider";

/** Rahmen der Website: Startseite, Impressum, Datenschutz. */
export default function WebsiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <a
        href="#inhalt"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-forest-800 focus:px-4 focus:py-2 focus:text-white"
      >
        Zum Inhalt springen
      </a>
      <BookingProvider>{children}</BookingProvider>
    </>
  );
}
