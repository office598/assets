import { Footer } from "@/components/Footer";
import { Header } from "@/components/Header";
import { Abschluss } from "@/components/sections/Abschluss";
import { Faq } from "@/components/sections/Faq";
import { Hero } from "@/components/sections/Hero";
import { Kunden } from "@/components/sections/Kunden";
import { Loesung } from "@/components/sections/Loesung";
import { Oesterreich } from "@/components/sections/Oesterreich";
import { Problem } from "@/components/sections/Problem";
import { Trainer } from "@/components/sections/Trainer";
import { Wege } from "@/components/sections/Wege";

export default function Startseite() {
  return (
    <>
      <Header />
      <main id="inhalt" className="flex-1">
        <Hero />
        <Problem />
        <Loesung />
        <Kunden />
        <Trainer />
        <Wege />
        <Oesterreich />
        <Faq />
        <Abschluss />
      </main>
      <Footer />
    </>
  );
}
