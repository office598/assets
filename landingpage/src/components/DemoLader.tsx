"use client";

import dynamic from "next/dynamic";

// Die Demo liest Adresse und Browser-Speicher. Sie entsteht deshalb erst im
// Browser und nicht schon beim Bauen der Seite.
const DemoApp = dynamic(() => import("@/demo/DemoApp"), { ssr: false });
const TrainerAnsicht = dynamic(() => import("@/demo/TrainerAnsicht"), { ssr: false });

export function DemoLader({ ansicht }: { ansicht: "app" | "trainer" }) {
  return ansicht === "app" ? <DemoApp /> : <TrainerAnsicht />;
}
