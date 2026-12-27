import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import { BookingProvider } from "@/components/booking/BookingProvider";
import { site } from "@/config/site";
import { meta } from "@/content/texte";
import "./globals.css";

// Die Schrift wird beim Bauen heruntergeladen und von der eigenen Domain
// ausgeliefert. Besucher schicken keine Anfrage an Google.
const figtree = Figtree({
  variable: "--font-figtree",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: meta.titel,
    template: `%s – ${site.name}`,
  },
  description: meta.beschreibung,
  applicationName: site.name,
  openGraph: {
    title: meta.titel,
    description: meta.beschreibung,
    siteName: site.name,
    locale: "de_AT",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#fbf9f5",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="de" className={`${figtree.variable} antialiased`}>
      <body className="flex min-h-dvh flex-col font-sans">
        <a
          href="#inhalt"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-forest-800 focus:px-4 focus:py-2 focus:text-white"
        >
          Zum Inhalt springen
        </a>
        <BookingProvider>{children}</BookingProvider>
      </body>
    </html>
  );
}
