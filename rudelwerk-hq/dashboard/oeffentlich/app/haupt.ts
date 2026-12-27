import { ApiFehler } from "./api.ts";
import { zeichneFreigaben, zeichneKennzahlen, zeichneMehr, zeichneProtokoll } from "./ansichten.ts";
import { brettBeschaeftigt, zeichneBrett, zeichneLeads } from "./brett.ts";
import { h, setze, symbol } from "./dom.ts";
import { leadOffen, oeffneLead, schliesseLead, setzeSchliessHoerer } from "./lead.ts";
import { zeichneVerkaeufe } from "./verkaeufe.ts";
import { beiAenderung, frischeAuf, lade, zustand } from "./zustand.ts";

const ANSICHTEN = [
  { id: "leads", name: "Leads", zeichne: zeichneLeads },
  { id: "freigaben", name: "Freigaben", zeichne: zeichneFreigaben },
  { id: "verkaeufe", name: "Verkäufe", zeichne: zeichneVerkaeufe },
  { id: "kennzahlen", name: "Kennzahlen", zeichne: zeichneKennzahlen },
  // Am Handy steht das Protokoll nicht in der Leiste unten, sondern unter „Mehr“.
  { id: "protokoll", name: "Protokoll", zeichne: zeichneProtokoll },
  { id: "mehr", name: "Mehr", zeichne: zeichneMehr },
] as const;
type AnsichtId = (typeof ANSICHTEN)[number]["id"];

let ansicht: AnsichtId = "leads";
let inhalt: HTMLElement;
let titel: HTMLElement;
let hinweis: HTMLElement;
const navLinks = new Map<AnsichtId, HTMLAnchorElement>();
let freigabeZahl: HTMLElement;

function baueRahmen(): void {
  const app = document.getElementById("app")!;
  titel = h("strong", { class: "titel" }, "HQ");
  hinweis = h("span", { class: "getrennt", role: "status" });
  freigabeZahl = h("span", { class: "zahl anzahl-freigaben", hidden: true });
  const nav = h(
    "nav",
    { class: "hauptnav", "aria-label": "Bereiche" },
    ANSICHTEN.map((eintrag) => {
      const link = h(
        "a",
        { href: `#${eintrag.id}`, class: eintrag.id === "protokoll" ? "nur-breit" : "" },
        h("span", { class: "nav-symbol" }, symbol(eintrag.id, 22), eintrag.id === "freigaben" ? freigabeZahl : null),
        h("span", { class: "nav-name" }, eintrag.name),
      );
      navLinks.set(eintrag.id, link);
      return link;
    }),
  );
  inhalt = h("main", { id: "inhalt", tabindex: -1 });
  setze(app, h("header", { class: "kopf" }, h("div", { class: "kopf-marke" }, h("span", { class: "logo", "aria-hidden": "true" }), titel, hinweis), nav), inhalt);
}

/** Aktualisiert, was in jedem Bereich sichtbar ist: Titel, Zähler, Verbindungshinweis. */
function zeichneRahmen(): void {
  const daten = zustand.daten;
  titel.textContent = daten?.paket ? `${daten.paket.markenname} HQ` : "HQ";
  hinweis.textContent = zustand.getrennt ? "Keine Verbindung zum Server" : "";
  const offene = daten?.freigaben?.length ?? 0;
  freigabeZahl.textContent = String(offene);
  freigabeZahl.hidden = offene === 0;
  navLinks.get("freigaben")?.setAttribute("aria-label", offene ? `Freigaben, ${offene} offen` : "Freigaben");
  for (const [id, link] of navLinks) {
    if (id === ansicht) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  // Am Handy liegt das Protokoll unter „Mehr“: dort bleibt „Mehr“ hervorgehoben.
  navLinks.get("mehr")?.classList.toggle("darunter", ansicht === "protokoll");
}

/** Zeichnet den gewählten Bereich ganz neu. */
function zeichneAnsicht(): void {
  zeichneRahmen();
  inhalt.className = "";
  const daten = zustand.daten;
  if (!daten) return;
  if (!daten.paket && ansicht !== "mehr") {
    setze(
      inhalt,
      h(
        "div",
        { class: "seite" },
        h("h1", {}, "Noch kein Branchenpaket"),
        h(
          "p",
          { class: "einleitung" },
          "Im Ordner branchen/ liegt kein gültiges Paket. Kopiere den Ordner vorlage, gib ihm einen Namen und fülle branche.json aus.",
        ),
        daten.pakete.filter((paket) => !paket.gueltig).map((paket) => h("p", { class: "meldung fehler" }, paket.fehler)),
      ),
    );
    return;
  }
  ANSICHTEN.find((eintrag) => eintrag.id === ansicht)!.zeichne(inhalt);
}

/** Nach frischen Daten: nur das neu zeichnen, was dabei nichts kaputt macht. */
function nachAenderung(): void {
  zeichneRahmen();
  if (!zustand.daten) return;
  if (ansicht === "leads" && zustand.daten.paket) {
    zeichneBrett();
    return;
  }
  // Protokoll und „Mehr“ laden ihre Listen selbst und haben Formulare: nicht dazwischenfunken.
  if (ansicht === "freigaben" || ansicht === "kennzahlen") zeichneAnsicht();
}

function route(auffrischen = true): void {
  const hash = window.location.hash.slice(1);
  const lead = /^lead-(\d+)$/.exec(hash);
  if (lead) {
    void oeffneLead(Number(lead[1]));
    return;
  }
  schliesseLead();
  const neu = ANSICHTEN.find((eintrag) => eintrag.id === hash)?.id ?? "leads";
  const gewechselt = neu !== ansicht || !inhalt.hasChildNodes();
  ansicht = neu;
  if (gewechselt) {
    zeichneAnsicht();
    inhalt.scrollTop = 0;
    // Agenten können inzwischen geschrieben haben.
    if (auffrischen) void frischeAuf();
  } else {
    nachAenderung();
  }
}

async function starte(): Promise<void> {
  baueRahmen();
  beiAenderung(nachAenderung);
  // Schließt jemand das Lead-Blatt, zeigt die Adresse wieder den Bereich dahinter.
  setzeSchliessHoerer(() => {
    if (/^#lead-\d+$/.test(window.location.hash)) {
      window.history.replaceState(null, "", `#${ansicht}`);
    }
    void frischeAuf();
  });
  window.addEventListener("hashchange", () => route());

  try {
    await lade();
  } catch (fehler) {
    setze(
      inhalt,
      h("div", { class: "seite" }, h("p", { class: "meldung fehler" }, fehler instanceof ApiFehler ? fehler.message : "Das Dashboard konnte nicht geladen werden.")),
    );
    return;
  }
  route(false);

  // Agenten schreiben im Hintergrund: regelmäßig nachsehen, aber niemanden beim Arbeiten stören.
  const ruhig = () => document.visibilityState === "visible" && !brettBeschaeftigt() && !leadOffen();
  window.setInterval(() => {
    if (ruhig()) void frischeAuf();
  }, 20_000);
  document.addEventListener("visibilitychange", () => {
    if (ruhig()) void frischeAuf();
  });
}

void starte();
