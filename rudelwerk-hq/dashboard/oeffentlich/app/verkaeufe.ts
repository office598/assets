/**
 * Der Bereich „Verkäufe“: Partner, Abos und Umsatz über alle Branchen.
 * Oben die Gesamtzahlen, darunter die Filter, der Verlauf pro Monat und die
 * Aufteilung nach Partner, Stufe und Branche. Eingetragen wird von Hand oder
 * per CSV-Datei.
 */
import { ApiFehler, api } from "./api.ts";
import { h, melde, setze, symbol } from "./dom.ts";
import type { Monatswert, Partner, Verkauf, VerkaufAnsicht, VerkaufImportErgebnis } from "./typen.ts";

type Zeitraum = "monat" | "vormonat" | "jahr" | "alles" | "eigener";
type Mass = "umsatz_cent" | "unser_anteil_cent" | "neue_abos" | "kuendigungen";

const ZEITRAEUME: { id: Zeitraum; name: string; umsatz: string }[] = [
  { id: "monat", name: "Dieser Monat", umsatz: "Umsatz diesen Monat" },
  { id: "vormonat", name: "Letzter Monat", umsatz: "Umsatz letzten Monat" },
  { id: "jahr", name: "Dieses Jahr", umsatz: "Umsatz dieses Jahr" },
  { id: "alles", name: "Gesamte Zeit", umsatz: "Umsatz insgesamt" },
  { id: "eigener", name: "Eigener Zeitraum", umsatz: "Umsatz im Zeitraum" },
];

const MASSE: { id: Mass; name: string; geld: boolean }[] = [
  { id: "umsatz_cent", name: "Umsatz", geld: true },
  { id: "unser_anteil_cent", name: "Unser Anteil", geld: true },
  { id: "neue_abos", name: "Neue Abos", geld: false },
  { id: "kuendigungen", name: "Kündigungen", geld: false },
];

const VARIANTEN: Record<string, string> = {
  A: "A – eigene App unter eigenem Namen",
  B: "B – eigener Bereich in der gemeinsamen App",
};

const filter = { zeitraum: "monat" as Zeitraum, von: "", bis: "", branche: "", partner: "", stufe: "" };
let mass: Mass = "umsatz_cent";
let daten: VerkaufAnsicht | null = null;
let buehne: HTMLElement | null = null;
let anfrageNummer = 0;
let importErgebnis: VerkaufImportErgebnis | null = null;
/** Welche aufklappbaren Teile offen sind: bleibt über das Neuzeichnen hinweg. */
const aufgeklappt = new Set<string>();

const meldung = (fehler: unknown, ersatz: string) => (fehler instanceof ApiFehler ? fehler.message : ersatz);

// ---------- Zahlen und Daten in Worten ----------

const euroGenau = new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR" });
const euroRund = new Intl.NumberFormat("de-AT", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
// Stückzahlen mit Punkt als Tausenderzeichen, passend zu den Geldbeträgen.
const ganz = new Intl.NumberFormat("de-DE");
const monatLang = new Intl.DateTimeFormat("de-AT", { month: "long", year: "numeric" });
const monatKurz = new Intl.DateTimeFormat("de-AT", { month: "short" });
const monatMitJahr = new Intl.DateTimeFormat("de-AT", { month: "short", year: "numeric" });
const tagKurz = new Intl.DateTimeFormat("de-AT", { day: "numeric", month: "numeric", year: "numeric" });

const euro = (cent: number): string => euroGenau.format(cent / 100);
/** Für die großen Kacheln: ab 10.000 Euro ohne Cent, damit die Zahl Platz hat. */
const euroGross = (cent: number): string => (Math.abs(cent) >= 1_000_000 ? euroRund : euroGenau).format(cent / 100);
const prozent = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const mehrzahl = (anzahl: number, eins: string, viele: string): string => `${ganz.format(anzahl)} ${anzahl === 1 ? eins : viele}`;

const zwei = (zahl: number): string => String(zahl).padStart(2, "0");
const isoTag = (datum: Date): string => `${datum.getFullYear()}-${zwei(datum.getMonth() + 1)}-${zwei(datum.getDate())}`;
function ausIso(iso: string): Date {
  const [jahr, monat, tag] = iso.split("-").map(Number);
  return new Date(jahr, (monat || 1) - 1, tag || 1);
}

/** Erster und letzter Tag des gewählten Zeitraums. Leer heißt: keine Grenze. */
function grenzen(): { von: string; bis: string } {
  const heute = new Date();
  const jahr = heute.getFullYear();
  const monat = heute.getMonth();
  switch (filter.zeitraum) {
    case "monat":
      return { von: isoTag(new Date(jahr, monat, 1)), bis: isoTag(new Date(jahr, monat + 1, 0)) };
    case "vormonat":
      return { von: isoTag(new Date(jahr, monat - 1, 1)), bis: isoTag(new Date(jahr, monat, 0)) };
    case "jahr":
      return { von: `${jahr}-01-01`, bis: `${jahr}-12-31` };
    case "alles":
      return { von: "", bis: "" };
    case "eigener":
      return { von: filter.von, bis: filter.bis };
  }
}

function zeitraumInWorten(): string {
  const { von, bis } = grenzen();
  switch (filter.zeitraum) {
    case "monat":
    case "vormonat":
      return monatLang.format(ausIso(von));
    case "jahr":
      return von.slice(0, 4);
    case "alles":
      return "Gesamte Zeit";
    case "eigener":
      if (von && bis) return `${tagKurz.format(ausIso(von))} bis ${tagKurz.format(ausIso(bis))}`;
      if (von) return `ab ${tagKurz.format(ausIso(von))}`;
      if (bis) return `bis ${tagKurz.format(ausIso(bis))}`;
      return "Gesamte Zeit";
  }
}

/** Liest einen Betrag fürs Vorrechnen im Formular. Geprüft wird später am Server. */
function liesEuro(eingabe: string): number | null {
  const text = eingabe.replace(/[€\s]|eur/gi, "");
  if (!text) return 0;
  let zahl: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(text)) zahl = text.replaceAll(".", "").replace(",", ".");
  else if (/^\d+([.,]\d{1,2})?$/.test(text)) zahl = text.replace(",", ".");
  else return null;
  return Math.round(Number(zahl) * 100);
}

// ---------- Laden ----------

async function ladeDaten(): Promise<void> {
  const nummer = ++anfrageNummer;
  const { von, bis } = grenzen();
  const anfrage: Record<string, string> = { heute: isoTag(new Date()) };
  if (von) anfrage.von = von;
  if (bis) anfrage.bis = bis;
  if (filter.partner) anfrage.partner = filter.partner;
  else if (filter.branche) anfrage.branche = filter.branche;
  if (filter.stufe) anfrage.stufe = filter.stufe;
  try {
    const antwort = await api.verkaeufe(anfrage);
    if (nummer !== anfrageNummer) return;
    daten = antwort;
    zeichne();
  } catch (fehler) {
    if (nummer !== anfrageNummer) return;
    // Eine Branche, die es nicht mehr gibt: Filter lösen und noch einmal.
    if (fehler instanceof ApiFehler && fehler.code === "paket_unbekannt" && (filter.branche || filter.partner)) {
      filter.branche = "";
      filter.partner = "";
      return ladeDaten();
    }
    if (daten) melde(meldung(fehler, "Die Verkäufe konnten nicht geladen werden."), "fehler");
    else if (buehne) {
      setze(buehne, h("h1", {}, "Verkäufe"), h("p", { class: "meldung fehler" }, meldung(fehler, "Die Verkäufe konnten nicht geladen werden.")));
    }
  }
}

export function zeichneVerkaeufe(inhalt: HTMLElement): void {
  buehne = h("div", { class: "seite breit verkaeufe" }, h("h1", {}, "Verkäufe"), h("p", { class: "laden" }, "Lädt …"));
  setze(inhalt, buehne);
  if (daten) zeichne();
  void ladeDaten();
}

// ---------- Bausteine ----------

function aufklappbar(id: string, ueberschrift: string, ...inhalt: (Node | null)[]): HTMLElement {
  const element = h("details", { class: "aufklappen", id, open: aufgeklappt.has(id) }, h("summary", {}, ueberschrift), ...inhalt);
  element.addEventListener("toggle", () => {
    if (element.open) aufgeklappt.add(id);
    else aufgeklappt.delete(id);
  });
  return element;
}

type Zelle = Node | string | number | null;

/**
 * Eine schlichte Tabelle: erste Spalte Text, die übrigen Zahlen. Die Rollen
 * stehen ausdrücklich da, weil die Tabelle am Handy anders angeordnet wird und
 * Vorleseprogramme sie trotzdem als Tabelle erkennen sollen.
 */
function tabelle(kopf: { name: string; klasse?: string }[], zeilen: Zelle[][], beschriftung: string, art = ""): HTMLElement {
  const klasse = (spalte: number) => [spalte > 0 ? "zahl-zelle" : "", kopf[spalte]?.klasse ?? ""].filter(Boolean).join(" ");
  const zelle = (inhalt: Zelle, spalte: number) =>
    spalte === 0
      ? h("th", { scope: "row", role: "rowheader", class: klasse(spalte) }, inhalt)
      : h("td", { role: "cell", class: klasse(spalte), "data-spalte": kopf[spalte]?.name }, inhalt);
  return h(
    "div",
    { class: "tabellenrahmen" },
    h(
      "table",
      { class: `zahlentabelle ${art}`, role: "table", "aria-label": beschriftung },
      h(
        "thead",
        { role: "rowgroup" },
        h(
          "tr",
          { role: "row" },
          kopf.map((spalte, i) => h("th", { scope: "col", role: "columnheader", class: klasse(i) }, spalte.name)),
        ),
      ),
      h(
        "tbody",
        { role: "rowgroup" },
        zeilen.map((zeile) => h("tr", { role: "row" }, zeile.map(zelle))),
      ),
    ),
  );
}

function wahlfeld(
  id: string,
  bezeichnung: string,
  optionen: { wert: string; name: string }[],
  gewaehlt: string,
  beiWahl: (wert: string) => void,
): HTMLElement {
  return h(
    "label",
    { class: "feld", for: id },
    h("span", {}, bezeichnung),
    h(
      "select",
      { id, onchange: (ereignis: Event) => beiWahl((ereignis.target as HTMLSelectElement).value) },
      optionen.map((option) => h("option", { value: option.wert, selected: option.wert === gewaehlt }, option.name)),
    ),
  );
}

const brancheName = (id: string): string => daten?.auswahl.branchen.find((eintrag) => eintrag.id === id)?.markenname ?? id;
const mehrereBranchen = (): boolean => (daten?.auswahl.branchen.length ?? 0) > 1;

// ---------- Die Ansicht ----------

function zeichne(): void {
  if (!buehne || !daten) return;
  const ansicht = daten;
  const fokus = document.activeElement instanceof HTMLElement && buehne.contains(document.activeElement) ? document.activeElement.id : "";
  const zeitraum = ZEITRAEUME.find((eintrag) => eintrag.id === filter.zeitraum)!;
  const { bis } = grenzen();
  const heute = isoTag(new Date());
  const gesamt = ansicht.gesamt;
  const hatPartner = ansicht.auswahl.partner.length > 0;

  // Für welchen Ausschnitt die Zahlen gelten, in Worten.
  const partnerWahl = ansicht.auswahl.partner.find((eintrag) => `${eintrag.branche}:${eintrag.id}` === filter.partner);
  const geltung = [
    zeitraumInWorten(),
    partnerWahl ? partnerWahl.name : filter.branche ? brancheName(filter.branche) : mehrereBranchen() ? "alle Branchen" : null,
    filter.stufe ? `Stufe ${filter.stufe}` : null,
  ].filter(Boolean);

  const kachel = (wert: string, bezeichnung: string, zusatz: string, klasse = "") =>
    h(
      "div",
      { class: `karte kachel ${klasse}` },
      h("span", { class: "wert" }, wert),
      h("span", { class: "bezeichnung" }, bezeichnung),
      h("span", { class: "zusatz" }, zusatz),
    );

  const umsatzZusatz = [
    mehrzahl(gesamt.kaeufe, "Kauf", "Käufe"),
    mehrzahl(gesamt.verlaengerungen, "Verlängerung", "Verlängerungen"),
    gesamt.erstattungen ? mehrzahl(gesamt.erstattungen, "Erstattung", "Erstattungen") : null,
  ]
    .filter(Boolean)
    .join(", ");

  const kacheln = h(
    "div",
    { class: "kacheln fuenf" },
    kachel(ganz.format(gesamt.partner_aktiv), "Partner", gesamt.partner_aktiv ? `Variante A: ${gesamt.partner_a} · B: ${gesamt.partner_b}` : "noch keiner aktiv"),
    kachel(ganz.format(gesamt.aktive_abos), "Aktive Abos", !bis || bis >= heute ? "Stand heute" : `Stand ${tagKurz.format(ausIso(bis))}`),
    kachel(euroGross(gesamt.umsatz_cent), zeitraum.umsatz, umsatzZusatz, "gross"),
    kachel(euroGross(gesamt.unser_anteil_cent), "Unser Anteil", "nach Umsatzteilung und Zahlungsgebühren"),
    kachel(ganz.format(gesamt.kuendigungen), "Kündigungen", zeitraumInWorten()),
  );

  const neuZeichnenNachWahl = () => {
    zeichne();
    void ladeDaten();
  };

  // Partner zur Wahl: nur die der gewählten Branche.
  const partnerOptionen = ansicht.auswahl.partner
    .filter((eintrag) => !filter.branche || eintrag.branche === filter.branche)
    .map((eintrag) => ({
      wert: `${eintrag.branche}:${eintrag.id}`,
      name: mehrereBranchen() && !filter.branche ? `${eintrag.name} (${brancheName(eintrag.branche)})` : eintrag.name,
    }));
  const filterAktiv = filter.zeitraum !== "monat" || filter.branche || filter.partner || filter.stufe;

  const filterLeiste = h(
    "form",
    { class: "karte filter", "aria-label": "Filter", onsubmit: (ereignis: Event) => ereignis.preventDefault() },
    wahlfeld(
      "filter-zeitraum",
      "Zeitraum",
      ZEITRAEUME.map((eintrag) => ({ wert: eintrag.id, name: eintrag.name })),
      filter.zeitraum,
      (wert) => {
        if (wert === "eigener" && !filter.von && !filter.bis) Object.assign(filter, grenzen());
        filter.zeitraum = wert as Zeitraum;
        neuZeichnenNachWahl();
      },
    ),
    filter.zeitraum === "eigener"
      ? [
          h(
            "label",
            { class: "feld", for: "filter-von" },
            h("span", {}, "Von"),
            h("input", {
              type: "date",
              id: "filter-von",
              value: filter.von,
              onchange: (ereignis: Event) => {
                filter.von = (ereignis.target as HTMLInputElement).value;
                void ladeDaten();
              },
            }),
          ),
          h(
            "label",
            { class: "feld", for: "filter-bis" },
            h("span", {}, "Bis"),
            h("input", {
              type: "date",
              id: "filter-bis",
              value: filter.bis,
              onchange: (ereignis: Event) => {
                filter.bis = (ereignis.target as HTMLInputElement).value;
                void ladeDaten();
              },
            }),
          ),
        ]
      : null,
    wahlfeld(
      "filter-branche",
      "Branche",
      [{ wert: "", name: "Alle Branchen" }, ...ansicht.auswahl.branchen.map((eintrag) => ({ wert: eintrag.id, name: eintrag.markenname }))],
      filter.branche,
      (wert) => {
        filter.branche = wert;
        if (filter.partner && wert && !filter.partner.startsWith(`${wert}:`)) filter.partner = "";
        neuZeichnenNachWahl();
      },
    ),
    wahlfeld("filter-partner", "Partner", [{ wert: "", name: "Alle Partner" }, ...partnerOptionen], filter.partner, (wert) => {
      filter.partner = wert;
      neuZeichnenNachWahl();
    }),
    wahlfeld(
      "filter-stufe",
      "Stufe",
      [{ wert: "", name: "Alle Stufen" }, ...ansicht.auswahl.stufen.map((stufe) => ({ wert: stufe, name: stufe }))],
      filter.stufe,
      (wert) => {
        filter.stufe = wert;
        neuZeichnenNachWahl();
      },
    ),
    filterAktiv
      ? h(
          "button",
          {
            type: "button",
            class: "knopf klein filter-zurueck",
            id: "filter-zurueck",
            onclick: () => {
              Object.assign(filter, { zeitraum: "monat", von: "", bis: "", branche: "", partner: "", stufe: "" });
              neuZeichnenNachWahl();
            },
          },
          "Filter zurücksetzen",
        )
      : null,
  );

  setze(
    buehne,
    h(
      "div",
      { class: "seitenkopf" },
      h("div", {}, h("h1", {}, "Verkäufe"), h("p", { class: "geltung", id: "geltung" }, geltung.join(" · "))),
      hatPartner
        ? h(
            "button",
            { type: "button", class: "knopf haupt", id: "verkauf-neu", onclick: () => oeffneVerkaufFormular() },
            symbol("plus", 18),
            "Verkauf eintragen",
          )
        : null,
    ),
    kacheln,
    filterLeiste,
    hatPartner
      ? null
      : h(
          "div",
          { class: "karte leerzustand" },
          h("strong", {}, "Noch keine Partner."),
          h("p", {}, "Lege den ersten Partner an. Danach kannst du Käufe, Verlängerungen und Kündigungen eintragen, von Hand oder aus einer CSV-Datei."),
          h(
            "button",
            { type: "button", class: "knopf haupt", id: "partner-neu", onclick: () => oeffnePartnerFormular(null) },
            symbol("plus", 18),
            "Partner anlegen",
          ),
        ),
    verlaufKarte(ansicht),
    hatPartner ? partnerKarte(ansicht) : null,
    ansicht.nach_stufe.length ? stufenKarte(ansicht) : null,
    mehrereBranchen() && !filter.branche && !filter.partner ? branchenKarte(ansicht) : null,
    ansicht.verkaeufe_gesamt ? eintraegeKarte(ansicht) : null,
    importKarte(),
  );
  if (fokus) document.getElementById(fokus)?.focus({ preventScroll: true });
}

// ---------- Verlauf pro Monat ----------

/** Eine runde Obergrenze für die Achse, bei der auch die Mitte eine runde Zahl ist. */
function obergrenze(hoechster: number, geld: boolean): number {
  const einheit = geld ? 100 : 1;
  const wert = Math.max(hoechster / einheit, geld ? 1 : 2);
  const stufe = 10 ** Math.floor(Math.log10(wert));
  let oben = [1, 2, 4, 5, 10].map((faktor) => faktor * stufe).find((kandidat) => kandidat >= wert) ?? 10 * stufe;
  if (!geld && oben % 2) oben += 1;
  return oben * einheit;
}

function verlaufKarte(ansicht: VerkaufAnsicht): HTMLElement {
  const verlauf = ansicht.verlauf;
  const erster = ausIso(`${verlauf[0].monat}-01`);
  const letzter = ausIso(`${verlauf[verlauf.length - 1].monat}-01`);
  const eingrenzung = [
    filter.partner ? ansicht.auswahl.partner.find((eintrag) => `${eintrag.branche}:${eintrag.id}` === filter.partner)?.name : filter.branche ? brancheName(filter.branche) : null,
    filter.stufe ? `Stufe ${filter.stufe}` : null,
  ].filter(Boolean);

  const monatsTabelle = tabelle(
    // Das weiche Trennzeichen lässt die Überschrift am Handy umbrechen.
    [{ name: "Monat" }, { name: "Umsatz" }, { name: "Unser Anteil" }, { name: "Neue Abos" }, { name: "Kündi\u00ADgungen" }],
    [...verlauf]
      .reverse()
      .map((eintrag) => [
        monatMitJahr.format(ausIso(`${eintrag.monat}-01`)),
        euro(eintrag.umsatz_cent),
        euro(eintrag.unser_anteil_cent),
        ganz.format(eintrag.neue_abos),
        ganz.format(eintrag.kuendigungen),
      ]),
    "Verlauf pro Monat, neuester Monat zuerst",
    "monate",
  );

  return h(
    "section",
    { class: "karte", "aria-labelledby": "verlauf-titel" },
    h("h2", { id: "verlauf-titel" }, "Verlauf pro Monat"),
    h(
      "p",
      { class: "leise" },
      `Die letzten zwölf Monate, ${monatLang.format(erster)} bis ${monatLang.format(letzter)}${eingrenzung.length ? `, nur ${eingrenzung.join(", ")}` : ""}. Der Zeitraum oben ändert diesen Verlauf nicht.`,
    ),
    h(
      "div",
      { class: "auswahl mass-wahl", role: "group", "aria-label": "Was der Verlauf zeigt" },
      MASSE.map((eintrag) =>
        h(
          "button",
          {
            type: "button",
            class: "wahl",
            id: `mass-${eintrag.id}`,
            "aria-pressed": String(mass === eintrag.id),
            onclick: () => {
              mass = eintrag.id;
              zeichne();
            },
          },
          eintrag.name,
        ),
      ),
    ),
    diagramm(verlauf),
    aufklappbar("verlauf-tabelle", "Als Tabelle anzeigen", monatsTabelle),
  );
}

/** Säulen für zwölf Monate. Eine Reihe, eine Achse; der genaue Wert steht im Hinweis und in der Tabelle. */
function diagramm(verlauf: Monatswert[]): HTMLElement {
  const info = MASSE.find((eintrag) => eintrag.id === mass)!;
  const werte = verlauf.map((eintrag) => eintrag[mass]);
  if (werte.every((wert) => wert === 0)) {
    return h("p", { class: "diagramm-leer" }, "In den letzten zwölf Monaten ist dazu noch nichts eingetragen.");
  }
  const hoechster = Math.max(0, ...werte);
  const oben = obergrenze(hoechster, info.geld);
  const genau = (wert: number) => (info.geld ? euro(wert) : ganz.format(wert));
  const rund = (wert: number) => (info.geld ? (wert % 100 === 0 ? euroRund : euroGenau).format(wert / 100) : ganz.format(wert));
  const aktuell = verlauf.length - 1;
  const spitze = werte.indexOf(hoechster);

  const hinweis = h("div", { class: "tipp", "aria-hidden": "true", hidden: true });
  const rahmen = h("div", { class: "diagramm", role: "group", "aria-label": `${info.name} pro Monat` });

  const verberge = () => {
    hinweis.hidden = true;
    rahmen.classList.remove("zeigt-tipp");
  };
  const zeige = (knopf: HTMLElement, stab: HTMLElement, i: number) => {
    const datum = ausIso(`${verlauf[i].monat}-01`);
    setze(
      hinweis,
      h("strong", {}, genau(werte[i])),
      ` ${info.name}`,
      h("span", { class: "tipp-zeit" }, `${monatLang.format(datum)}${i === aktuell ? " · läuft noch" : ""}`),
    );
    hinweis.hidden = false;
    // Solange der Hinweis offen ist, treten die festen Beschriftungen zurück.
    rahmen.classList.add("zeigt-tipp");
    const aussen = rahmen.getBoundingClientRect();
    const spalte = knopf.getBoundingClientRect();
    const oberkante = Math.min(stab.getBoundingClientRect().top, spalte.bottom - 2);
    const links = spalte.left + spalte.width / 2 - aussen.left - hinweis.offsetWidth / 2;
    hinweis.style.left = `${Math.max(0, Math.min(links, aussen.width - hinweis.offsetWidth))}px`;
    hinweis.style.top = `${Math.max(0, oberkante - aussen.top - hinweis.offsetHeight - 8)}px`;
  };

  const saeulen = verlauf.map((eintrag, i) => {
    const wert = werte[i];
    const datum = ausIso(`${eintrag.monat}-01`);
    const anteil = Math.max(0, Math.min(100, (wert / oben) * 100));
    const stab = h("span", { class: wert < 0 ? "stab negativ" : "stab" });
    stab.style.height = wert > 0 ? `max(2px, ${anteil.toFixed(2)}%)` : wert < 0 ? "2px" : "0";
    // Beschriftet werden nur der laufende Monat und der höchste, wenn er weit genug weg ist.
    const beschriften = wert !== 0 && (i === aktuell || (i === spitze && aktuell - spitze > 2));
    const wertText = beschriften ? h("span", { class: "stab-wert" }, rund(wert)) : null;
    if (wertText) wertText.style.bottom = `calc(${anteil.toFixed(2)}% + 4px)`;
    const knopf: HTMLElement = h(
      "button",
      {
        type: "button",
        class: "saeule",
        "aria-label": `${monatLang.format(datum)}: ${genau(wert)} ${info.name}${i === aktuell ? ", läuft noch" : ""}`,
        onfocus: () => zeige(knopf, stab, i),
        onblur: verberge,
        onclick: () => zeige(knopf, stab, i),
        onpointerenter: (ereignis: PointerEvent) => {
          if (ereignis.pointerType === "mouse") zeige(knopf, stab, i);
        },
        onpointerleave: (ereignis: PointerEvent) => {
          if (ereignis.pointerType === "mouse" && document.activeElement !== knopf) verberge();
        },
      },
      wertText,
      stab,
    );
    return h("li", {}, knopf);
  });

  const linie = (stelle: string) => {
    const element = h("span", { class: "gitterlinie" });
    element.style.bottom = stelle;
    return element;
  };

  setze(
    rahmen,
    h("div", { class: "achse", "aria-hidden": "true" }, h("span", {}, rund(oben)), h("span", {}, rund(oben / 2)), h("span", {}, rund(0))),
    h("div", { class: "flaeche" }, linie("100%"), linie("50%"), linie("0"), h("ol", { class: "saeulen" }, saeulen)),
    h(
      "div",
      { class: "monate", "aria-hidden": "true" },
      verlauf.map((eintrag, i) =>
        h("span", { class: i === aktuell ? "aktuell" : "" }, monatKurz.format(ausIso(`${eintrag.monat}-01`)).replace(".", "")),
      ),
    ),
    hinweis,
  );
  return rahmen;
}

// ---------- Aufteilungen ----------

function abosHinweis(): string {
  return `Abos: Stand am Ende des Zeitraums. Umsatz und Anteile: ${zeitraumInWorten()}.`;
}

function partnerKarte(ansicht: VerkaufAnsicht): HTMLElement {
  const zeilen = ansicht.nach_partner.map((zeile) => {
    const partner = ansicht.partner.find((eintrag) => eintrag.branche === zeile.branche && eintrag.id === zeile.partner_id);
    const angaben = [
      mehrereBranchen() ? brancheName(zeile.branche) : null,
      `Variante ${zeile.variante}`,
      partner ? `${prozent.format(partner.anteil_partner_prozent)} %` : null,
    ].filter(Boolean);
    return [
      h(
        "div",
        { class: "partner-zelle" },
        h(
          "button",
          {
            type: "button",
            class: "textknopf",
            id: `partner-${zeile.branche}-${zeile.partner_id}`,
            "aria-label": `${zeile.name} bearbeiten`,
            onclick: () => partner && oeffnePartnerFormular(partner),
          },
          zeile.name,
        ),
        h(
          "span",
          { class: "leise" },
          angaben.join(" · "),
          zeile.status !== "aktiv" ? [" · ", h("span", { class: "etikett" }, zeile.status)] : null,
        ),
      ),
      ganz.format(zeile.aktive_abos),
      euro(zeile.umsatz_cent),
      euro(zeile.anteil_partner_cent),
      euro(zeile.unser_anteil_cent),
    ];
  });
  return h(
    "section",
    { class: "karte", "aria-labelledby": "partner-titel" },
    h(
      "div",
      { class: "kartenkopf" },
      h("h2", { id: "partner-titel" }, "Nach Partner"),
      h("button", { type: "button", class: "knopf klein", id: "partner-neu", onclick: () => oeffnePartnerFormular(null) }, "Partner anlegen"),
    ),
    h("p", { class: "leise" }, `${abosHinweis()} Tippe auf einen Namen, um den Partner zu bearbeiten.`),
    zeilen.length
      ? tabelle(
          [{ name: "Partner" }, { name: "Abos" }, { name: "Umsatz" }, { name: "Anteil Partner", klasse: "nur-breit" }, { name: "Unser Anteil" }],
          zeilen,
          "Abos und Umsatz nach Partner",
          "gestapelt",
        )
      : h("p", { class: "leise" }, "Zu dieser Auswahl gibt es keinen Partner."),
  );
}

function stufenKarte(ansicht: VerkaufAnsicht): HTMLElement {
  return h(
    "section",
    { class: "karte", "aria-labelledby": "stufen-titel" },
    h("h2", { id: "stufen-titel" }, "Nach Stufe"),
    h("p", { class: "leise" }, abosHinweis()),
    tabelle(
      [{ name: "Stufe" }, { name: "Abos" }, { name: "Umsatz" }, { name: "Unser Anteil" }],
      ansicht.nach_stufe.map((zeile) => [zeile.stufe, ganz.format(zeile.aktive_abos), euro(zeile.umsatz_cent), euro(zeile.unser_anteil_cent)]),
      "Abos und Umsatz nach Stufe",
    ),
  );
}

function branchenKarte(ansicht: VerkaufAnsicht): HTMLElement {
  return h(
    "section",
    { class: "karte", "aria-labelledby": "branchen-titel" },
    h("h2", { id: "branchen-titel" }, "Nach Branche"),
    h("p", { class: "leise" }, abosHinweis()),
    tabelle(
      [{ name: "Branche" }, { name: "Partner", klasse: "nur-breit" }, { name: "Abos" }, { name: "Umsatz" }, { name: "Unser Anteil" }],
      ansicht.nach_branche.map((zeile) => [
        zeile.markenname,
        ganz.format(zeile.partner_aktiv),
        ganz.format(zeile.aktive_abos),
        euro(zeile.umsatz_cent),
        euro(zeile.unser_anteil_cent),
      ]),
      "Partner, Abos und Umsatz nach Branche",
    ),
  );
}

// ---------- Einzelne Einträge ----------

function eintraegeKarte(ansicht: VerkaufAnsicht): HTMLElement {
  const zeile = (verkauf: Verkauf) => {
    let bereit = false;
    let frist = 0;
    const knopf: HTMLButtonElement = h(
      "button",
      {
        type: "button",
        class: "knopf klein gefahr",
        id: `verkauf-loeschen-${verkauf.branche}-${verkauf.id}`,
        "aria-label": `Eintrag vom ${tagKurz.format(ausIso(verkauf.datum))} für ${verkauf.partner_name} löschen`,
        onclick: async () => {
          if (!bereit) {
            // Erst beim zweiten Tippen wird gelöscht.
            bereit = true;
            knopf.textContent = "Wirklich löschen?";
            frist = window.setTimeout(() => {
              bereit = false;
              knopf.textContent = "Löschen";
            }, 4000);
            return;
          }
          window.clearTimeout(frist);
          try {
            await api.loescheVerkauf(verkauf.branche, verkauf.id);
            melde("Eintrag gelöscht");
          } catch (fehler) {
            melde(meldung(fehler, "Das hat nicht geklappt."), "fehler");
          }
          await ladeDaten();
        },
      },
      "Löschen",
    );
    const geld =
      verkauf.ereignis === "Kündigung"
        ? null
        : `${verkauf.ereignis === "Erstattung" ? "−" : ""}${euro(verkauf.brutto_cent)} brutto, davon ${euro(verkauf.unser_anteil_cent)} für uns`;
    return h(
      "li",
      {},
      h(
        "div",
        {},
        h("strong", {}, `${tagKurz.format(ausIso(verkauf.datum))} · ${verkauf.partner_name}`),
        h("p", { class: "leise" }, [`${ganz.format(verkauf.anzahl)} × ${verkauf.ereignis}`, verkauf.stufe, geld].filter(Boolean).join(" · ")),
        verkauf.notiz || verkauf.externe_id
          ? h("p", { class: "leise" }, [verkauf.notiz, verkauf.externe_id ? `Externe ID: ${verkauf.externe_id}` : null].filter(Boolean).join(" · "))
          : null,
      ),
      knopf,
    );
  };
  return h(
    "section",
    { class: "karte", "aria-labelledby": "eintraege-titel" },
    h("h2", { id: "eintraege-titel" }, "Einzelne Einträge"),
    aufklappbar(
      "eintraege",
      `${mehrzahl(ansicht.verkaeufe_gesamt, "Eintrag", "Einträge")} im Zeitraum anzeigen`,
      ansicht.verkaeufe_gesamt > ansicht.verkaeufe.length
        ? h("p", { class: "leise" }, `Zu sehen sind die neuesten ${ansicht.verkaeufe.length}. Grenze den Zeitraum ein, um ältere zu sehen.`)
        : null,
      h("ul", { class: "eintragsliste" }, ansicht.verkaeufe.map(zeile)),
    ),
  );
}

// ---------- CSV-Import ----------

function importBericht(ergebnis: VerkaufImportErgebnis): HTMLElement {
  const was = ergebnis.art === "partner" ? mehrzahl(ergebnis.angelegt, "Partner angelegt", "Partner angelegt") : mehrzahl(ergebnis.angelegt, "Verkaufszeile eingetragen", "Verkaufszeilen eingetragen");
  return h(
    "div",
    {},
    h(
      "p",
      { class: ergebnis.angelegt ? "meldung gut" : "meldung fehler" },
      `${ergebnis.art === "partner" ? "Partnerliste" : "Verkaufsliste"}: ${mehrzahl(ergebnis.gelesen, "Zeile", "Zeilen")} gelesen, ${was}.`,
    ),
    ergebnis.doppelt.length ? h("p", {}, `Schon vorhanden und übersprungen: ${ergebnis.doppelt.length}.`) : null,
    ergebnis.fehler.length
      ? h("ul", { class: "hinweise" }, ergebnis.fehler.map((eintrag) => h("li", {}, `Zeile ${eintrag.zeile}: ${eintrag.grund}`)))
      : null,
    ergebnis.warnungen.length ? h("ul", { class: "hinweise" }, ergebnis.warnungen.map((warnung) => h("li", {}, warnung))) : null,
  );
}

function importKarte(): HTMLElement {
  const ergebnisFeld = h("div", { class: "import-ergebnis", role: "status" }, importErgebnis ? importBericht(importErgebnis) : null);
  const dateiWahl = h("input", {
    type: "file",
    id: "verkauf-datei",
    accept: ".csv,text/csv,text/plain",
    onchange: async () => {
      const datei = dateiWahl.files?.[0];
      if (!datei) return;
      setze(ergebnisFeld, h("p", { class: "laden" }, "Liest die Datei …"));
      try {
        importErgebnis = (await api.importiereVerkaeufe(await datei.text())).ergebnis;
        await ladeDaten();
      } catch (fehler) {
        importErgebnis = null;
        setze(ergebnisFeld, h("p", { class: "meldung fehler" }, meldung(fehler, "Der Import hat nicht geklappt.")));
      }
      dateiWahl.value = "";
    },
  });
  const spalten = (name: string, liste: string) => h("div", { class: "angabe" }, h("dt", {}, name), h("dd", {}, liste));
  return h(
    "section",
    { class: "karte", "aria-labelledby": "import-titel" },
    h("h2", { id: "import-titel" }, "Aus einer Datei eintragen"),
    h(
      "p",
      { class: "leise" },
      "Eine CSV-Datei mit Partnern oder mit Verkäufen, zum Beispiel aus Excel. Erst die Partner, dann die Verkäufe. Eine Zeile mit externer ID wird nur einmal eingetragen.",
    ),
    h("label", { class: "knopf dateiknopf", for: "verkauf-datei" }, "CSV-Datei wählen"),
    dateiWahl,
    ergebnisFeld,
    h(
      "p",
      { class: "leise" },
      "Leere Vorlagen: ",
      h("a", { href: "/api/vorlagen/partner.csv", download: "partner.csv" }, "Partner"),
      " · ",
      h("a", { href: "/api/vorlagen/verkaeufe.csv", download: "verkaeufe.csv" }, "Verkäufe"),
    ),
    aufklappbar(
      "import-hilfe",
      "So sind die Dateien aufgebaut",
      h(
        "dl",
        { class: "angaben" },
        spalten("Partner", "Name, Branche, Variante (A oder B), Lead, Start, Umsatzanteil Partner in Prozent, Status, Notiz"),
        spalten(
          "Verkäufe",
          "Partner, Branche, Stufe, Zahlungsanbieter, Ereignis (Kauf, Verlängerung, Kündigung, Erstattung), Anzahl, Betrag brutto, Zahlungsgebühr, Netto, Anteil Partner, Unser Anteil, Datum, Externe ID, Notiz",
        ),
        spalten(
          "Gut zu wissen",
          "Ohne Branche gilt das aktive Paket. Beträge gelten für die ganze Zeile. Fehlen Netto und die Anteile, rechnet das Dashboard sie aus Betrag, Gebühr und dem Umsatzanteil des Partners.",
        ),
      ),
    ),
  );
}

// ---------- Formulare ----------

/** Öffnet ein Blatt von unten (am Handy) oder von der Seite (am großen Bildschirm). */
function oeffneBlatt(titel: string, baue: (schliesse: () => void) => (Node | null)[]): void {
  const dialog = h("dialog", { class: "blatt", "aria-labelledby": "formular-titel" });
  const schliesse = () => dialog.close();
  setze(
    dialog,
    h(
      "header",
      { class: "blatt-kopf" },
      h("h2", { id: "formular-titel" }, titel),
      h("button", { type: "button", class: "rund", "aria-label": "Schließen", onclick: schliesse }, symbol("schliessen")),
    ),
    h("div", { class: "blatt-inhalt" }, baue(schliesse)),
  );
  dialog.addEventListener("close", () => {
    window.removeEventListener("hashchange", schliesse);
    dialog.remove();
  });
  dialog.addEventListener("click", (ereignis) => {
    if (ereignis.target === dialog) dialog.close();
  });
  // Der Zurück-Knopf wechselt den Bereich: dann soll kein Formular davor stehen bleiben.
  window.addEventListener("hashchange", schliesse);
  document.body.appendChild(dialog);
  dialog.showModal();
}

function eingabe(bezeichnung: string, eigenschaften: Record<string, string | number | boolean | null>, hinweis?: string): HTMLElement {
  return h("label", { class: "feld" }, h("span", {}, bezeichnung), h("input", { autocomplete: "off", ...eigenschaften }), hinweis ? h("small", {}, hinweis) : null);
}

function auswahlfeld(bezeichnung: string, name: string, optionen: { wert: string; name: string }[], gewaehlt: string): HTMLElement {
  return h(
    "label",
    { class: "feld" },
    h("span", {}, bezeichnung),
    h("select", { name }, optionen.map((option) => h("option", { value: option.wert, selected: option.wert === gewaehlt }, option.name))),
  );
}

function oeffnePartnerFormular(partner: Partner | null): void {
  if (!daten) return;
  const ansicht = daten;
  const branchen = ansicht.auswahl.branchen;
  if (branchen.length === 0) return;
  const startBranche = partner?.branche ?? (filter.branche || ansicht.auswahl.aktive_branche || branchen[0].id);

  oeffneBlatt(partner ? "Partner bearbeiten" : "Partner anlegen", (schliesse) => {
    const fehlerFeld = h("p", { class: "meldung fehler", role: "alert", hidden: true });
    const leadWahl = h("select", { name: "lead_id" });
    const anteil = h("input", {
      name: "anteil_partner_prozent",
      inputmode: "decimal",
      autocomplete: "off",
      required: true,
      value: partner ? String(partner.anteil_partner_prozent).replace(".", ",") : "",
    });
    const fuelleZurBranche = (branche: string) => {
      setze(
        leadWahl,
        h("option", { value: "" }, "– kein Lead –"),
        ansicht.auswahl.leads
          .filter((lead) => lead.branche === branche)
          .sort((a, b) => a.name.localeCompare(b.name, "de"))
          .map((lead) =>
            h("option", { value: String(lead.id), selected: lead.id === partner?.lead_id }, lead.marke && lead.marke !== "–" ? `${lead.name} (${lead.marke})` : lead.name),
          ),
      );
      // Bei einem neuen Partner die übliche Umsatzteilung der Branche vorschlagen.
      const vorgabe = branchen.find((eintrag) => eintrag.id === branche)?.umsatzanteil_partner_prozent;
      if (!partner && !anteil.dataset.selbst) anteil.value = vorgabe === null || vorgabe === undefined ? "" : String(vorgabe).replace(".", ",");
    };
    anteil.addEventListener("input", () => {
      anteil.dataset.selbst = "ja";
    });
    fuelleZurBranche(startBranche);

    const brancheFeld =
      partner || branchen.length === 1
        ? h("input", { type: "hidden", name: "branche", value: startBranche })
        : h(
            "label",
            { class: "feld" },
            h("span", {}, "Branche"),
            h(
              "select",
              { name: "branche", onchange: (ereignis: Event) => fuelleZurBranche((ereignis.target as HTMLSelectElement).value) },
              branchen.map((eintrag) => h("option", { value: eintrag.id, selected: eintrag.id === startBranche }, eintrag.markenname)),
            ),
          );

    const speichern = h("button", { type: "submit", class: "knopf haupt" }, partner ? "Speichern" : "Partner anlegen");
    const formular = h(
      "form",
      {
        class: "bearbeiten",
        id: "partner-formular",
        onsubmit: async (ereignis: Event) => {
          ereignis.preventDefault();
          const werte: Record<string, string> = {};
          for (const [name, wert] of new FormData(formular)) werte[name] = String(wert);
          speichern.disabled = true;
          fehlerFeld.hidden = true;
          try {
            if (partner) await api.aenderePartner(partner.branche, partner.id, werte);
            else await api.legePartnerAn(werte);
            schliesse();
            melde(partner ? "Gespeichert" : "Partner angelegt");
            await ladeDaten();
          } catch (fehler) {
            fehlerFeld.textContent = meldung(fehler, "Das hat nicht geklappt.");
            fehlerFeld.hidden = false;
            speichern.disabled = false;
          }
        },
      },
      brancheFeld,
      partner && branchen.length > 1 ? h("p", { class: "leise" }, `Branche: ${brancheName(partner.branche)}`) : null,
      eingabe("Name", { name: "name", required: true, value: partner?.name ?? "", maxlength: 200 }),
      auswahlfeld(
        "Variante",
        "variante",
        Object.entries(VARIANTEN).map(([wert, name]) => ({ wert, name })),
        partner?.variante ?? "A",
      ),
      h("label", { class: "feld" }, h("span", {}, "Verknüpfter Lead"), leadWahl),
      h("div", { class: "feldpaar" }, eingabe("Start", { type: "date", name: "start", value: partner?.start ?? "" }), h("label", { class: "feld" }, h("span", {}, "Umsatzanteil Partner in %"), anteil)),
      auswahlfeld(
        "Status",
        "status",
        ansicht.auswahl.partner_status.map((status) => ({ wert: status, name: status })),
        partner?.status ?? "aktiv",
      ),
      h("label", { class: "feld" }, h("span", {}, "Notiz"), h("textarea", { name: "notiz", rows: 2 }, partner?.notiz ?? "")),
      fehlerFeld,
      speichern,
    );

    let loeschBereit = false;
    const loeschen: HTMLButtonElement | null = partner
      ? h(
          "button",
          {
            type: "button",
            class: "knopf gefahr",
            onclick: async () => {
              if (!loeschBereit) {
                loeschBereit = true;
                loeschen!.textContent = "Wirklich löschen?";
                return;
              }
              try {
                await api.loeschePartner(partner.branche, partner.id);
                schliesse();
                melde("Partner gelöscht");
                if (filter.partner === `${partner.branche}:${partner.id}`) filter.partner = "";
                await ladeDaten();
              } catch (fehler) {
                fehlerFeld.textContent = meldung(fehler, "Das hat nicht geklappt.");
                fehlerFeld.hidden = false;
                loeschBereit = false;
                loeschen!.textContent = "Partner löschen";
              }
            },
          },
          "Partner löschen",
        )
      : null;

    return [formular, loeschen ? h("section", { class: "abschluss" }, h("p", { class: "leise" }, "Löschen geht nur, solange keine Verkäufe eingetragen sind. Sonst den Status auf „beendet“ setzen."), loeschen) : null];
  });
}

function oeffneVerkaufFormular(): void {
  if (!daten) return;
  const ansicht = daten;
  // Nur Branchen, in denen es schon einen Partner gibt.
  const branchen = ansicht.auswahl.branchen.filter((eintrag) => ansicht.partner.some((partner) => partner.branche === eintrag.id));
  if (branchen.length === 0) return;
  const gewaehlterPartner = filter.partner ? filter.partner.slice(filter.partner.lastIndexOf(":") + 1) : "";
  const wunschBranche = filter.partner ? filter.partner.slice(0, filter.partner.lastIndexOf(":")) : filter.branche || ansicht.auswahl.aktive_branche || "";
  const startBranche = branchen.some((eintrag) => eintrag.id === wunschBranche) ? wunschBranche : branchen[0].id;
  const ANDERE = "__andere__";

  oeffneBlatt("Verkauf eintragen", (schliesse) => {
    const fehlerFeld = h("p", { class: "meldung fehler", role: "alert", hidden: true });
    const partnerWahl = h("select", { name: "partner_id", required: true });
    const stufeWahl = h("select", { name: "stufe_wahl" });
    const stufeFrei = h("input", { name: "stufe_frei", autocomplete: "off", maxlength: 60, "aria-label": "Name der Stufe" });
    const ereignisWahl = h(
      "select",
      { name: "ereignis" },
      ansicht.auswahl.ereignisse.map((ereignis) => h("option", { value: ereignis }, ereignis)),
    );
    const anzahl = h("input", { name: "anzahl", type: "number", min: 1, step: 1, value: 1, inputmode: "numeric", required: true });
    const brutto = h("input", { name: "brutto", inputmode: "decimal", autocomplete: "off", placeholder: "7,00" });
    const gebuehr = h("input", { name: "gebuehr", inputmode: "decimal", autocomplete: "off", placeholder: "0,40" });
    const bruttoHinweis = h("small", {});
    const vorschau = h("p", { class: "vorschau", role: "status" });
    const geldTeil = h(
      "div",
      { class: "geld-teil" },
      h("div", { class: "feldpaar" }, h("label", { class: "feld" }, h("span", {}, "Betrag brutto in €"), brutto, bruttoHinweis), h("label", { class: "feld" }, h("span", {}, "Zahlungsgebühr in €"), gebuehr)),
      vorschau,
    );
    let branche = startBranche;

    const partnerDerBranche = () => ansicht.partner.filter((partner) => partner.branche === branche);
    const fuelleZurBranche = () => {
      setze(
        partnerWahl,
        partnerDerBranche().map((partner) =>
          h("option", { value: String(partner.id), selected: branche === startBranche && String(partner.id) === gewaehlterPartner }, partner.name),
        ),
      );
      const stufen = [...new Set([...(branchen.find((eintrag) => eintrag.id === branche)?.stufen ?? []), ...ansicht.auswahl.stufen])];
      setze(
        stufeWahl,
        stufen.map((stufe) => h("option", { value: stufe, selected: stufe === filter.stufe }, stufe)),
        h("option", { value: ANDERE }, "Andere Stufe …"),
      );
      rechne();
    };
    const rechne = () => {
      const kuendigung = ereignisWahl.value === "Kündigung";
      geldTeil.hidden = kuendigung;
      stufeFrei.hidden = stufeWahl.value !== ANDERE;
      stufeFrei.required = stufeWahl.value === ANDERE;
      const menge = Number(anzahl.value) || 1;
      bruttoHinweis.textContent = menge > 1 ? `Summe für alle ${ganz.format(menge)}, nicht der Preis pro Abo.` : "";
      const partner = partnerDerBranche().find((eintrag) => String(eintrag.id) === partnerWahl.value);
      const summe = liesEuro(brutto.value);
      const kosten = liesEuro(gebuehr.value);
      if (kuendigung || !partner || summe === null || kosten === null || summe === 0) {
        vorschau.textContent = summe === null || kosten === null ? "Betrag bitte so eingeben: 7,00" : "";
        return;
      }
      const netto = summe - kosten;
      const anteilPartner = Math.round((netto * partner.anteil_partner_prozent) / 100);
      vorschau.textContent = `${ereignisWahl.value === "Erstattung" ? "Wird abgezogen: " : ""}Netto ${euro(netto)} · ${partner.name} (${prozent.format(partner.anteil_partner_prozent)} %) ${euro(anteilPartner)} · für uns ${euro(netto - anteilPartner)}`;
    };
    for (const element of [partnerWahl, stufeWahl, ereignisWahl, anzahl, brutto, gebuehr]) {
      element.addEventListener("input", rechne);
      element.addEventListener("change", rechne);
    }
    fuelleZurBranche();

    const brancheFeld =
      branchen.length === 1
        ? null
        : h(
            "label",
            { class: "feld" },
            h("span", {}, "Branche"),
            h(
              "select",
              {
                name: "branche_wahl",
                onchange: (ereignis: Event) => {
                  branche = (ereignis.target as HTMLSelectElement).value;
                  fuelleZurBranche();
                },
              },
              branchen.map((eintrag) => h("option", { value: eintrag.id, selected: eintrag.id === startBranche }, eintrag.markenname)),
            ),
          );

    const speichern = h("button", { type: "submit", class: "knopf haupt" }, "Eintragen");
    const formular = h(
      "form",
      {
        class: "bearbeiten",
        id: "verkauf-formular",
        onsubmit: async (ereignis: Event) => {
          ereignis.preventDefault();
          const felder = new FormData(formular);
          const wert = (name: string) => String(felder.get(name) ?? "").trim();
          const werte: Record<string, string> = {
            branche,
            partner_id: wert("partner_id"),
            stufe: wert("stufe_wahl") === ANDERE ? wert("stufe_frei") : wert("stufe_wahl"),
            ereignis: wert("ereignis"),
            anzahl: wert("anzahl"),
            datum: wert("datum"),
            brutto: wert("brutto"),
            gebuehr: wert("gebuehr"),
            zahlungsanbieter: wert("zahlungsanbieter"),
            externe_id: wert("externe_id"),
            notiz: wert("notiz"),
          };
          speichern.disabled = true;
          fehlerFeld.hidden = true;
          try {
            await api.trageVerkaufEin(werte);
            schliesse();
            melde("Eingetragen");
            await ladeDaten();
          } catch (fehler) {
            fehlerFeld.textContent = meldung(fehler, "Das hat nicht geklappt.");
            fehlerFeld.hidden = false;
            speichern.disabled = false;
          }
        },
      },
      brancheFeld,
      h("label", { class: "feld" }, h("span", {}, "Partner"), partnerWahl),
      h("div", { class: "feldpaar" }, h("label", { class: "feld" }, h("span", {}, "Stufe"), stufeWahl), h("label", { class: "feld" }, h("span", {}, "Ereignis"), ereignisWahl)),
      stufeFrei,
      h("div", { class: "feldpaar" }, h("label", { class: "feld" }, h("span", {}, "Anzahl"), anzahl), eingabe("Datum", { type: "date", name: "datum", value: isoTag(new Date()), required: true })),
      geldTeil,
      h(
        "details",
        { class: "aufklappen" },
        h("summary", {}, "Weitere Angaben"),
        h(
          "div",
          { class: "bearbeiten" },
          eingabe("Zahlungsanbieter", { name: "zahlungsanbieter", value: "Stripe" }),
          eingabe("Externe ID", { name: "externe_id" }, "Die Nummer der Zahlung beim Anbieter. Mit ihr wird nichts doppelt eingetragen."),
          h("label", { class: "feld" }, h("span", {}, "Notiz"), h("textarea", { name: "notiz", rows: 2 })),
        ),
      ),
      fehlerFeld,
      speichern,
    );
    return [formular];
  });
}
