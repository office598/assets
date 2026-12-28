import { ApiFehler, api } from "./api.ts";
import { h, melde, setze, symbol } from "./dom.ts";
import type { Lead } from "./typen.ts";
import { frischeAuf, zustand } from "./zustand.ts";

let brett: HTMLElement | null = null;
let marken: HTMLElement | null = null;

/** Zeichnet die Ansicht „Leads“: Suche, Filter und die Spalten nach Status. */
export function zeichneLeads(inhalt: HTMLElement): void {
  const suche = h("input", {
    type: "search",
    class: "suche",
    placeholder: "Suchen …",
    "aria-label": "Leads durchsuchen",
    value: zustand.suche,
    oninput: (ereignis: Event) => {
      zustand.suche = (ereignis.target as HTMLInputElement).value;
      zeichneBrett();
    },
  });
  const filter = h(
    "div",
    { class: "auswahl", role: "group", "aria-label": "Nach Priorität filtern" },
    (["", "A", "B", "C"] as const).map((prioritaet) =>
      h(
        "button",
        {
          type: "button",
          class: "wahl",
          "aria-pressed": String(zustand.prioritaet === prioritaet),
          onclick: () => {
            zustand.prioritaet = prioritaet;
            for (const knopf of filter.querySelectorAll("button")) {
              knopf.setAttribute("aria-pressed", String(knopf.dataset.wert === prioritaet));
            }
            zeichneBrett();
          },
          "data-wert": prioritaet,
        },
        prioritaet || "Alle",
      ),
    ),
  );
  marken = h("nav", { class: "sprungmarken", "aria-label": "Zu einer Spalte springen" });
  brett = h("div", { class: "brett" });
  brett.addEventListener("pointerdown", beiZeigerUnten);
  brett.addEventListener("click", beiKlick);
  brett.addEventListener("keydown", beiTaste);
  brett.addEventListener("contextmenu", (ereignis) => {
    if (wartend || zug) ereignis.preventDefault();
  });

  setze(inhalt, h("div", { class: "werkzeugleiste" }, suche, filter), marken, brett);
  inhalt.classList.add("mit-brett");
  zeichneBrett();
}

/** Wahr, solange eine Karte gezogen wird: dann wird nicht im Hintergrund neu gezeichnet. */
export function brettBeschaeftigt(): boolean {
  return zug !== null || wartend !== null;
}

function passt(lead: Lead): boolean {
  if (zustand.prioritaet && lead.prioritaet !== zustand.prioritaet) return false;
  const suche = zustand.suche.trim().toLowerCase();
  if (!suche) return true;
  return [lead.name, lead.marke, lead.land, lead.email, lead.notiz, lead.kanal_reichweite, lead.online_angebot]
    .join("\n")
    .toLowerCase()
    .includes(suche);
}

function karte(lead: Lead): HTMLElement {
  const kontakt = lead.email
    ? h("span", { class: "kontakt hat" }, symbol("brief", 16), "E-Mail")
    : h("span", { class: "kontakt" }, "keine E-Mail");
  return h(
    "article",
    {
      class: "lead",
      tabindex: 0,
      role: "button",
      "data-id": lead.id,
      "aria-label": `${lead.name}, Priorität ${lead.prioritaet}, Status ${lead.status}. Öffnen`,
    },
    h(
      "div",
      { class: "lead-kopf" },
      h("span", { class: `prio prio-${lead.prioritaet.toLowerCase()}`, title: `Priorität ${lead.prioritaet}` }, lead.prioritaet),
      h("strong", { class: "lead-name" }, lead.name),
    ),
    lead.marke && lead.marke !== "–" ? h("div", { class: "lead-marke" }, lead.marke) : null,
    h("div", { class: "lead-fuss" }, lead.land ? h("span", { class: "land" }, lead.land) : null, kontakt),
    lead.status === "Neu"
      ? h("button", { type: "button", class: "knopf klein freigeben", "data-freigeben": lead.id }, "Freigeben")
      : null,
  );
}

/** Zeichnet nur die Spalten neu und behält die Rollpositionen. */
export function zeichneBrett(): void {
  const daten = zustand.daten;
  if (!brett || !marken || !daten) return;

  const links = brett.scrollLeft;
  const hoehen = new Map<string, number>();
  for (const liste of brett.querySelectorAll<HTMLElement>(".karten")) {
    hoehen.set(liste.dataset.status ?? "", liste.scrollTop);
  }
  const fokus = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(".lead")?.dataset.id;

  const sichtbar = daten.leads.filter(passt);
  const spalten = daten.status.map((status) => {
    const leads = sichtbar.filter((lead) => lead.status === status);
    const kennung = `spalte-${status.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    return h(
      "section",
      { class: "spalte", "data-status": status, id: kennung, "aria-label": `${status}, ${leads.length} Leads` },
      h("header", { class: "spalte-kopf" }, h("h2", {}, status), h("span", { class: "zahl" }, leads.length)),
      h(
        "div",
        { class: "karten", "data-status": status },
        leads.length ? leads.map(karte) : h("p", { class: "leer" }, zustand.suche || zustand.prioritaet ? "Kein Treffer" : "Noch leer"),
      ),
    );
  });
  setze(brett, spalten);
  setze(
    marken,
    daten.status.map((status, i) =>
      h(
        "button",
        {
          type: "button",
          class: "marke",
          onclick: () => spalten[i].scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" }),
        },
        status,
        h("span", { class: "zahl" }, sichtbar.filter((lead) => lead.status === status).length),
      ),
    ),
  );

  brett.scrollLeft = links;
  for (const liste of brett.querySelectorAll<HTMLElement>(".karten")) {
    liste.scrollTop = hoehen.get(liste.dataset.status ?? "") ?? 0;
  }
  if (fokus) brett.querySelector<HTMLElement>(`.lead[data-id="${fokus}"]`)?.focus({ preventScroll: true });
}

/** Setzt einen Lead in eine andere Spalte: sofort sichtbar, dann beim Server gespeichert. */
export async function verschiebe(id: number, status: string): Promise<void> {
  const lead = zustand.daten?.leads.find((eintrag) => eintrag.id === id);
  if (!lead || lead.status === status) return;
  const vorher = lead.status;
  lead.status = status;
  zeichneBrett();
  try {
    await api.aendereLead(id, { status });
    melde(`${lead.name}: ${vorher} → ${status}`);
  } catch (fehler) {
    lead.status = vorher;
    zeichneBrett();
    melde(fehler instanceof ApiFehler ? fehler.message : "Das Verschieben hat nicht geklappt.", "fehler");
  }
  await frischeAuf();
}

// ---------- Öffnen ----------

let geradeGezogen = false;

function beiKlick(ereignis: MouseEvent): void {
  const ziel = ereignis.target as HTMLElement;
  const freigeben = ziel.closest<HTMLElement>("[data-freigeben]");
  if (freigeben) {
    ereignis.stopPropagation();
    void verschiebe(Number(freigeben.dataset.freigeben), "Freigegeben");
    return;
  }
  const lead = ziel.closest<HTMLElement>(".lead");
  if (lead && !geradeGezogen) window.location.hash = `lead-${lead.dataset.id}`;
}

function beiTaste(ereignis: KeyboardEvent): void {
  const ziel = ereignis.target as HTMLElement;
  if (!ziel.classList.contains("lead")) return;
  if (ereignis.key === "Enter" || ereignis.key === " ") {
    ereignis.preventDefault();
    window.location.hash = `lead-${ziel.dataset.id}`;
  }
}

// ---------- Ziehen mit Maus und Finger ----------

interface Wartend {
  karte: HTMLElement;
  zeiger: number;
  x: number;
  y: number;
  finger: boolean;
  uhr: number;
}

interface Zug {
  karte: HTMLElement;
  id: number;
  von: string;
  geist: HTMLElement;
  dx: number;
  dy: number;
  ziel: HTMLElement | null;
  x: number;
  y: number;
  rollen: number;
}

let wartend: Wartend | null = null;
let zug: Zug | null = null;

function beiZeigerUnten(ereignis: PointerEvent): void {
  if (ereignis.button !== 0 || zug) return;
  const ziel = ereignis.target as HTMLElement;
  if (ziel.closest("button")) return;
  const lead = ziel.closest<HTMLElement>(".lead");
  if (!lead) return;
  const finger = ereignis.pointerType !== "mouse";
  wartend = {
    karte: lead,
    zeiger: ereignis.pointerId,
    x: ereignis.clientX,
    y: ereignis.clientY,
    finger,
    // Mit dem Finger beginnt das Ziehen erst nach kurzem Halten, sonst wäre Wischen unmöglich.
    uhr: finger ? window.setTimeout(() => wartend && beginne(wartend.x, wartend.y), 350) : 0,
  };
}

function beginne(x: number, y: number): void {
  if (!wartend) return;
  const { karte: lead, finger } = wartend;
  window.clearTimeout(wartend.uhr);
  wartend = null;

  const rahmen = lead.getBoundingClientRect();
  const geist = lead.cloneNode(true) as HTMLElement;
  geist.classList.add("geist");
  geist.removeAttribute("tabindex");
  geist.style.width = `${rahmen.width}px`;
  document.body.appendChild(geist);
  lead.classList.add("gezogen");
  document.body.classList.add("zieht");
  if (finger) navigator.vibrate?.(12);

  zug = {
    karte: lead,
    id: Number(lead.dataset.id),
    von: lead.closest<HTMLElement>(".spalte")?.dataset.status ?? "",
    geist,
    dx: x - rahmen.left,
    dy: y - rahmen.top,
    ziel: null,
    x,
    y,
    rollen: 0,
  };
  bewege(x, y);
  zug.rollen = window.requestAnimationFrame(rolle);
}

function bewege(x: number, y: number): void {
  if (!zug) return;
  zug.x = x;
  zug.y = y;
  zug.geist.style.transform = `translate(${x - zug.dx}px, ${y - zug.dy}px) rotate(2deg)`;
  const spalte =
    document
      .elementsFromPoint(x, y)
      .map((element) => element.closest<HTMLElement>(".spalte"))
      .find((element) => element !== null && element !== undefined) ?? null;
  if (spalte !== zug.ziel) {
    zug.ziel?.classList.remove("ziel");
    zug.ziel = spalte;
    if (spalte && spalte.dataset.status !== zug.von) spalte.classList.add("ziel");
  }
}

/** Rollt das Brett zur Seite, solange die Karte am Rand gehalten wird. */
function rolle(): void {
  if (!zug || !brett) return;
  const rahmen = brett.getBoundingClientRect();
  const rand = Math.min(64, rahmen.width / 5);
  // Je näher am Rand, desto schneller: 4 bis 16 Bildpunkte pro Bild.
  const tempo = (abstand: number) => 4 + 12 * Math.min(1, Math.max(0, (rand - abstand) / rand));
  if (zug.x < rahmen.left + rand) brett.scrollLeft -= tempo(zug.x - rahmen.left);
  else if (zug.x > rahmen.right - rand) brett.scrollLeft += tempo(rahmen.right - zug.x);
  else {
    zug.rollen = window.requestAnimationFrame(rolle);
    return;
  }
  // Unter der ruhenden Karte liegt jetzt eine andere Spalte.
  bewege(zug.x, zug.y);
  zug.rollen = window.requestAnimationFrame(rolle);
}

function beende(ablegen: boolean): void {
  if (wartend) {
    window.clearTimeout(wartend.uhr);
    wartend = null;
  }
  if (!zug) return;
  const { geist, karte: lead, ziel, id, von, rollen } = zug;
  window.cancelAnimationFrame(rollen);
  geist.remove();
  lead.classList.remove("gezogen");
  ziel?.classList.remove("ziel");
  document.body.classList.remove("zieht");
  zug = null;
  // Der Klick, der auf das Loslassen folgt, soll die Karte nicht öffnen.
  geradeGezogen = true;
  window.setTimeout(() => (geradeGezogen = false), 0);
  const status = ziel?.dataset.status;
  if (ablegen && status && status !== von) void verschiebe(id, status);
}

window.addEventListener("pointermove", (ereignis) => {
  if (zug) {
    bewege(ereignis.clientX, ereignis.clientY);
    return;
  }
  if (!wartend || ereignis.pointerId !== wartend.zeiger) return;
  const weg = Math.hypot(ereignis.clientX - wartend.x, ereignis.clientY - wartend.y);
  if (wartend.finger) {
    // Bewegung vor Ablauf der Haltezeit ist Wischen, kein Ziehen.
    if (weg > 10) {
      window.clearTimeout(wartend.uhr);
      wartend = null;
    }
  } else if (weg > 6) {
    beginne(ereignis.clientX, ereignis.clientY);
  }
});
window.addEventListener("pointerup", () => beende(true));
window.addEventListener("pointercancel", () => beende(false));
window.addEventListener("keydown", (ereignis) => {
  if (ereignis.key === "Escape" && zug) beende(false);
});
// Während des Ziehens mit dem Finger darf die Seite nicht mitrollen.
document.addEventListener(
  "touchmove",
  (ereignis) => {
    if (zug) ereignis.preventDefault();
  },
  { passive: false },
);
