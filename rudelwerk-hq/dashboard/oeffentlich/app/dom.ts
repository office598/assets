/**
 * Kleine Helfer zum Bauen der Oberfläche. Texte werden immer als Text
 * eingesetzt, nie als HTML – was Agenten aus dem Netz mitbringen, kann so
 * nichts auf der Seite ausführen.
 */

type Kind = Node | string | number | null | undefined | false;
type Eigenschaften = Record<string, string | number | boolean | null | undefined | ((ereignis: any) => void)>;

export function h<K extends keyof HTMLElementTagNameMap>(
  name: K,
  eigenschaften: Eigenschaften = {},
  ...kinder: (Kind | Kind[])[]
): HTMLElementTagNameMap[K] {
  const element = document.createElement(name);
  for (const [schluessel, wert] of Object.entries(eigenschaften)) {
    if (wert === null || wert === undefined || wert === false) continue;
    if (typeof wert === "function") {
      element.addEventListener(schluessel.replace(/^on/, ""), wert);
    } else if (schluessel === "class") {
      element.className = String(wert);
    } else if (schluessel === "value" && "value" in element) {
      (element as HTMLInputElement).value = String(wert);
    } else if (wert === true) {
      element.setAttribute(schluessel, "");
    } else {
      element.setAttribute(schluessel, String(wert));
    }
  }
  haengeAn(element, kinder);
  return element;
}

function haengeAn(element: Node, kinder: (Kind | Kind[])[]): void {
  for (const kind of kinder.flat()) {
    if (kind === null || kind === undefined || kind === false) continue;
    element.appendChild(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
}

/** Ersetzt den Inhalt eines Elements. */
export function setze(element: Element, ...kinder: (Kind | Kind[])[]): void {
  element.replaceChildren();
  haengeAn(element, kinder);
}

const PFADE: Record<string, string> = {
  leads: "M4 5h4v14H4zM10 5h4v9h-4zM16 5h4v12h-4z",
  freigaben: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm-1.2 12.6-3.4-3.4 1.4-1.4 2 2 4.6-4.6 1.4 1.4z",
  protokoll: "M5 6h14v2H5zM5 11h14v2H5zM5 16h9v2H5z",
  kennzahlen: "M5 20V10h3v10zM10.5 20V4h3v16zM16 20v-7h3v7z",
  verkaeufe: "M8 8V7a4 4 0 0 1 8 0v1h3.2l.8 12H4l.8-12zm2 0h4V7a2 2 0 0 0-4 0z",
  plus: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z",
  mehr: "M6 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z",
  brief: "M3 6h18v12H3zm2 2v.4l7 4.4 7-4.4V8l-7 4.4z",
  schliessen: "M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12 19 17.6 17.6 19 12 13.4 6.4 19 5 17.6 10.6 12 5 6.4z",
  verschieben: "M10 4h4v3h3l-5 5-5-5h3zM5 14h14v2H5zM5 18h14v2H5z",
};

/** Ein kleines Symbol als Vektorgrafik. */
export function symbol(name: keyof typeof PFADE | string, groesse = 20): SVGSVGElement {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(groesse));
  svg.setAttribute("height", String(groesse));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", "symbol");
  const pfad = document.createElementNS(ns, "path");
  pfad.setAttribute("d", PFADE[name] ?? "");
  pfad.setAttribute("fill", "currentColor");
  svg.appendChild(pfad);
  return svg;
}

const datumMitZeit = new Intl.DateTimeFormat("de-AT", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
const nurDatum = new Intl.DateTimeFormat("de-AT", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const nurZeit = new Intl.DateTimeFormat("de-AT", { hour: "2-digit", minute: "2-digit" });

export const zeitpunkt = (iso: string | null): string => (iso ? datumMitZeit.format(new Date(iso)) : "–");
export const tag = (iso: string): string => nurDatum.format(new Date(iso));
export const uhrzeit = (iso: string): string => nurZeit.format(new Date(iso));

/** Nur echte Web-Adressen werden zu Links; alles andere bleibt Text. */
export function webAdresse(angabe: string): string | null {
  const text = angabe.trim();
  if (!text || /\s/.test(text)) return null;
  const mitSchema = /^https?:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(mitSchema);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/i.test(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function aussenLink(adresse: string, beschriftung: string): HTMLAnchorElement {
  return h("a", { href: adresse, target: "_blank", rel: "noopener noreferrer" }, beschriftung);
}

/** Namen der Abteilungen, wie sie im Protokoll erscheinen. */
const AKTEURE: Record<string, string> = {
  dashboard: "Du",
  import: "Import",
  recherche: "Recherche",
  vertrieb: "Vertrieb",
  posteingang: "Posteingang",
  nachfassen: "Nachfassen",
  geschaeftsfuehrung: "Geschäftsführung",
  marketing: "Marketing",
};
export const akteur = (name: string): string => AKTEURE[name] ?? name;

let meldungsZeit = 0;

/** Zeigt unten kurz eine Meldung. */
export function melde(text: string, art: "gut" | "fehler" = "gut"): void {
  let leiste = document.querySelector<HTMLElement>(".meldungsleiste");
  if (!leiste) {
    leiste = h("div", { class: "meldungsleiste", role: "status", "aria-live": "polite" });
    document.body.appendChild(leiste);
  }
  leiste.textContent = text;
  leiste.dataset.art = art;
  leiste.classList.add("sichtbar");
  window.clearTimeout(meldungsZeit);
  meldungsZeit = window.setTimeout(() => leiste?.classList.remove("sichtbar"), art === "fehler" ? 6000 : 3000);
}
