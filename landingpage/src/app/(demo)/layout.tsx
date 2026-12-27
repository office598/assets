import type { Metadata, Viewport } from "next";

// Die Demo soll nicht in Suchmaschinen auftauchen.
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#fbf9f5",
  // Die App füllt am Handy den ganzen Bildschirm, auch unter der Notch.
  // Die Abstände dazu setzen die Bildschirme selbst (safe-area-inset).
  viewportFit: "cover",
};

/** Rahmen der App-Demo: Kunden-App unter /app, Trainer-Ansicht unter /trainer. */
export default function DemoLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-dvh flex-1 flex-col bg-sand-200">{children}</div>;
}
