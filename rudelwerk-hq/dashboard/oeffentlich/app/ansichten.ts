import { ApiFehler, api } from "./api.ts";
import { akteur, h, melde, setze, tag, uhrzeit, zeitpunkt } from "./dom.ts";
import type { Freigabe, ImportErgebnis, Protokollzeile, Sperreintrag } from "./typen.ts";
import { frischeAuf, uebernimm, zustand } from "./zustand.ts";

const meldung = (fehler: unknown, ersatz: string) => (fehler instanceof ApiFehler ? fehler.message : ersatz);

function leadKnopf(id: number | null, name: string | null): HTMLElement | null {
  if (id === null || !name) return null;
  return h("a", { class: "lead-link", href: `#lead-${id}` }, name);
}

// ---------- Freigaben ----------

export function zeichneFreigaben(inhalt: HTMLElement): void {
  const freigaben = zustand.daten?.freigaben ?? [];
  setze(
    inhalt,
    h(
      "div",
      { class: "seite" },
      h("h1", {}, "Freigaben"),
      h(
        "p",
        { class: "einleitung" },
        "Alles, was nach außen gehen soll, wartet hier auf dich. Freigeben verschickt nichts: Senden musst du selbst.",
      ),
      freigaben.length
        ? freigaben.map(freigabeKarte)
        : h("div", { class: "karte leerzustand" }, h("strong", {}, "Nichts wartet auf deine Freigabe."), h("p", {}, "Sobald ein Agent einen Entwurf anlegt, erscheint er hier.")),
    ),
  );
}

function freigabeKarte(freigabe: Freigabe): HTMLElement {
  const entscheide = async (entscheidung: "freigegeben" | "verworfen") => {
    try {
      await api.entscheide(freigabe.id, entscheidung);
      melde(entscheidung === "freigegeben" ? "Freigegeben" : "Verworfen");
    } catch (fehler) {
      melde(meldung(fehler, "Das hat nicht geklappt."), "fehler");
    }
    await frischeAuf();
  };
  return h(
    "article",
    { class: "karte freigabe" },
    h(
      "header",
      {},
      h("span", { class: "etikett" }, akteur(freigabe.agent)),
      h("span", { class: "zeit" }, zeitpunkt(freigabe.erstellt)),
    ),
    h("h2", {}, freigabe.was),
    freigabe.lead_name
      ? h("p", { class: "bezug" }, "Für ", leadKnopf(freigabe.lead_id, freigabe.lead_name), freigabe.lead_email ? ` · ${freigabe.lead_email}` : "")
      : null,
    freigabe.nachricht_text
      ? h(
          "div",
          { class: "nachricht" },
          h("header", {}, h("strong", {}, freigabe.nachricht_art ?? "Nachricht")),
          freigabe.nachricht_betreff ? h("p", { class: "betreff" }, `Betreff: ${freigabe.nachricht_betreff}`) : null,
          h("p", { class: "nachricht-text" }, freigabe.nachricht_text),
          freigabe.gmail_draft_id ? h("p", { class: "leise" }, `Gmail-Entwurf: ${freigabe.gmail_draft_id}`) : null,
        )
      : null,
    h(
      "div",
      { class: "knopfreihe" },
      h("button", { type: "button", class: "knopf haupt", onclick: () => void entscheide("freigegeben") }, "Freigeben"),
      h("button", { type: "button", class: "knopf", onclick: () => void entscheide("verworfen") }, "Verwerfen"),
    ),
  );
}

// ---------- Protokoll ----------

let protokollAgent = "";

export function zeichneProtokoll(inhalt: HTMLElement): void {
  const liste = h("div", { class: "protokoll" }, h("p", { class: "laden" }, "Lädt …"));
  const agenten = ["dashboard", "import", ...(zustand.daten?.agenten.map((agent) => agent.name) ?? [])];
  const wahl = h(
    "select",
    {
      id: "protokoll-agent",
      onchange: (ereignis: Event) => {
        protokollAgent = (ereignis.target as HTMLSelectElement).value;
        void fuelle();
      },
    },
    h("option", { value: "" }, "Alle"),
    agenten.map((name) => h("option", { value: name, selected: name === protokollAgent }, akteur(name))),
  );

  async function fuelle(): Promise<void> {
    try {
      const { protokoll } = await api.protokoll(protokollAgent);
      setze(liste, protokoll.length ? gruppiere(protokoll) : h("div", { class: "karte leerzustand" }, h("strong", {}, "Noch keine Einträge.")));
    } catch (fehler) {
      setze(liste, h("p", { class: "meldung fehler" }, meldung(fehler, "Das Protokoll konnte nicht geladen werden.")));
    }
  }

  setze(
    inhalt,
    h(
      "div",
      { class: "seite" },
      h("a", { class: "zurueck nur-schmal", href: "#mehr" }, "‹ Mehr"),
      h("h1", {}, "Protokoll"),
      h("p", { class: "einleitung" }, "Wer was wann getan hat – Agenten, Import und du."),
      h("label", { class: "feld schmal", for: "protokoll-agent" }, h("span", {}, "Anzeigen"), wahl),
      liste,
    ),
  );
  void fuelle();
}

function gruppiere(protokoll: Protokollzeile[]): HTMLElement[] {
  const tage = new Map<string, Protokollzeile[]>();
  for (const eintrag of protokoll) {
    const schluessel = tag(eintrag.zeit);
    tage.set(schluessel, [...(tage.get(schluessel) ?? []), eintrag]);
  }
  return [...tage.entries()].map(([datum, eintraege]) =>
    h(
      "section",
      { class: "tag" },
      h("h2", {}, datum),
      h(
        "ul",
        { class: "karte eintraege" },
        eintraege.map((eintrag) =>
          h(
            "li",
            {},
            h("span", { class: "zeit" }, uhrzeit(eintrag.zeit)),
            h(
              "div",
              {},
              h("span", { class: `etikett akteur-${eintrag.agent}` }, akteur(eintrag.agent)),
              " ",
              h("strong", {}, eintrag.aktion),
              eintrag.lead_name ? [" · ", leadKnopf(eintrag.lead_id, eintrag.lead_name)] : null,
              eintrag.details ? h("p", { class: "details" }, eintrag.details) : null,
            ),
          ),
        ),
      ),
    ),
  );
}

// ---------- Kennzahlen ----------

export function zeichneKennzahlen(inhalt: HTMLElement): void {
  const daten = zustand.daten;
  if (!daten?.kennzahlen) return;
  const zahlen = daten.kennzahlen;
  const quote = zahlen.antwortquote === null ? "–" : `${Math.round(zahlen.antwortquote * 100)} %`;
  const groesste = Math.max(1, ...Object.values(zahlen.nach_status));

  const kachel = (wert: string | number, bezeichnung: string, zusatz: string) =>
    h("div", { class: "karte kachel" }, h("span", { class: "wert" }, wert), h("span", { class: "bezeichnung" }, bezeichnung), h("span", { class: "zusatz" }, zusatz));

  const grenze = (bezeichnung: string, wert: number, hoechstens: number) =>
    h(
      "div",
      { class: "grenze" },
      h("div", { class: "grenze-kopf" }, h("span", {}, bezeichnung), h("strong", {}, `${wert} von ${hoechstens}`)),
      h("progress", { max: hoechstens, value: Math.min(wert, hoechstens), "aria-label": bezeichnung }),
    );

  setze(
    inhalt,
    h(
      "div",
      { class: "seite" },
      h("h1", {}, "Kennzahlen"),
      h(
        "div",
        { class: "kacheln" },
        kachel(zahlen.neue_leads_woche, "Neue Leads diese Woche", `${zahlen.leads_gesamt} insgesamt`),
        kachel(
          quote,
          "Antwortquote",
          zahlen.angeschrieben ? `${zahlen.antworten} von ${zahlen.angeschrieben} Angeschriebenen` : "noch niemand angeschrieben",
        ),
        kachel(zahlen.gespraeche, "Gespräche", "Leads, die im Gespräch waren"),
        kachel(zahlen.partner, "Partner", "gewonnen"),
      ),
      h(
        "section",
        { class: "karte" },
        h("h2", {}, "Leads nach Status"),
        h(
          "ul",
          { class: "balken" },
          daten.status.map((status) => {
            const anzahl = zahlen.nach_status[status] ?? 0;
            return h(
              "li",
              {},
              h("span", { class: "balken-name" }, status),
              h("progress", { max: groesste, value: anzahl, "aria-label": `${status}: ${anzahl}` }),
              h("strong", {}, anzahl),
            );
          }),
        ),
      ),
      h(
        "section",
        { class: "karte" },
        h("h2", {}, "Heute von den Agenten"),
        h("p", { class: "leise" }, "Grenzen gegen Ausreißer. Ist eine erreicht, lehnen die Werkzeuge weitere Einträge ab."),
        grenze("Neue Leads", zahlen.heute.leads, zahlen.heute.leads_grenze),
        grenze("Entwürfe", zahlen.heute.entwuerfe, zahlen.heute.entwuerfe_grenze),
      ),
    ),
  );
}

// ---------- Mehr: Branchenpaket, Import, Sperrliste, Agenten ----------

export function zeichneMehr(inhalt: HTMLElement): void {
  const daten = zustand.daten;
  if (!daten) return;
  const paket = daten.paket;

  const paketWahl = h(
    "select",
    {
      id: "paket-wahl",
      onchange: async (ereignis: Event) => {
        const id = (ereignis.target as HTMLSelectElement).value;
        try {
          uebernimm(await api.waehlePaket(id));
          // Farben, Titel und Icon gehören zum Paket: einmal neu laden.
          window.location.reload();
        } catch (fehler) {
          melde(meldung(fehler, "Das Paket konnte nicht gewählt werden."), "fehler");
        }
      },
    },
    daten.pakete.map((eintrag) =>
      h(
        "option",
        { value: eintrag.id, selected: eintrag.id === paket?.id, disabled: !eintrag.gueltig },
        eintrag.gueltig ? `${eintrag.markenname} (${eintrag.id})` : `${eintrag.id} – fehlerhaft`,
      ),
    ),
  );

  const angabe = (bezeichnung: string, wert: string | null) =>
    h("div", { class: "angabe" }, h("dt", {}, bezeichnung), h("dd", {}, wert || h("span", { class: "leise" }, "noch nicht eingetragen")));

  const paketKarte = h(
    "section",
    { class: "karte" },
    h("h2", {}, "Branchenpaket"),
    h("p", { class: "leise" }, "Alles Branchenspezifische kommt aus dem aktiven Paket. Jedes Paket hat seine eigenen Daten."),
    h("label", { class: "feld", for: "paket-wahl" }, h("span", {}, "Aktives Paket"), paketWahl),
    daten.pakete.filter((eintrag) => !eintrag.gueltig).map((eintrag) => h("p", { class: "meldung fehler" }, eintrag.fehler)),
    paket
      ? [
          paket.hinweise.length
            ? h("ul", { class: "hinweise" }, paket.hinweise.map((hinweis) => h("li", {}, hinweis)))
            : h("p", { class: "meldung gut" }, "Das Paket ist vollständig."),
          h(
            "dl",
            { class: "angaben" },
            angabe("Zielgruppe", paket.zielgruppe),
            angabe("Länder", paket.laender.join(", ")),
            angabe("Suchbegriffe", paket.suchbegriffe.join(" · ")),
            angabe("Priorität A", paket.prioritaet_regeln.A),
            angabe("Priorität B", paket.prioritaet_regeln.B),
            angabe("Priorität C", paket.prioritaet_regeln.C),
            angabe("Absender-Adresse", paket.absender_adresse),
            angabe("Termin-Link", paket.termin_link),
            angabe("Vertriebs-Paket", paket.vertriebs_paket_vorhanden ? "vorhanden" : null),
          ),
          h("p", { class: "leise" }, `Geändert wird das in der Datei branchen/${paket.id}/branche.json.`),
        ]
      : h("p", { class: "meldung fehler" }, "Es gibt noch kein gültiges Branchenpaket."),
  );

  // Import
  const ergebnisFeld = h("div", { class: "import-ergebnis", role: "status" });
  const dateiWahl = h("input", {
    type: "file",
    id: "import-datei",
    accept: ".csv,text/csv,text/plain",
    onchange: async () => {
      const datei = dateiWahl.files?.[0];
      if (!datei) return;
      setze(ergebnisFeld, h("p", { class: "laden" }, "Importiert …"));
      try {
        const { ergebnis } = await api.importiere(await datei.text());
        setze(ergebnisFeld, importBericht(ergebnis));
        await frischeAuf();
      } catch (fehler) {
        setze(ergebnisFeld, h("p", { class: "meldung fehler" }, meldung(fehler, "Der Import hat nicht geklappt.")));
      }
      dateiWahl.value = "";
    },
  });
  const importKarte = h(
    "section",
    { class: "karte" },
    h("h2", {}, "Kontaktliste importieren"),
    h(
      "p",
      { class: "leise" },
      "CSV-Datei mit den Spalten Name, Marke, Priorität, Status, Land, Kanal & Reichweite, Online-Angebot, Website, Kontaktweg, Notiz. Was schon da ist oder auf der Sperrliste steht, wird übersprungen.",
    ),
    h("label", { class: "knopf dateiknopf", for: "import-datei" }, "CSV-Datei wählen"),
    dateiWahl,
    ergebnisFeld,
  );

  // Sperrliste
  const sperrListe = h("div", {}, h("p", { class: "laden" }, "Lädt …"));
  const zeigeSperrliste = (liste: Sperreintrag[]) =>
    setze(
      sperrListe,
      liste.length
        ? h(
            "ul",
            { class: "sperrliste" },
            liste.map((eintrag) =>
              h(
                "li",
                {},
                h("div", {}, h("strong", {}, eintrag.eintrag), h("p", { class: "leise" }, [eintrag.grund, zeitpunkt(eintrag.datum)].filter(Boolean).join(" · "))),
                h(
                  "button",
                  {
                    type: "button",
                    class: "knopf klein",
                    "aria-label": `${eintrag.eintrag} von der Sperrliste nehmen`,
                    onclick: async () => {
                      try {
                        zeigeSperrliste((await api.entsperre(eintrag.id)).sperrliste);
                        melde("Von der Sperrliste genommen");
                      } catch (fehler) {
                        melde(meldung(fehler, "Das hat nicht geklappt."), "fehler");
                      }
                    },
                  },
                  "Entfernen",
                ),
              ),
            ),
          )
        : h("p", { class: "leise" }, "Die Sperrliste ist leer."),
    );
  const sperrForm = h(
    "form",
    {
      class: "sperr-form",
      onsubmit: async (ereignis: Event) => {
        ereignis.preventDefault();
        const formular = ereignis.target as HTMLFormElement;
        const eingaben = new FormData(formular);
        try {
          zeigeSperrliste((await api.sperre(String(eingaben.get("eintrag")), String(eingaben.get("grund")))).sperrliste);
          formular.reset();
          melde("Auf die Sperrliste gesetzt");
        } catch (fehler) {
          melde(meldung(fehler, "Das hat nicht geklappt."), "fehler");
        }
      },
    },
    h("label", { class: "feld" }, h("span", {}, "E-Mail-Adresse oder Domain"), h("input", { name: "eintrag", required: true, autocomplete: "off", placeholder: "name@beispiel.at oder beispiel.at" })),
    h("label", { class: "feld" }, h("span", {}, "Grund"), h("input", { name: "grund", autocomplete: "off" })),
    h("button", { type: "submit", class: "knopf" }, "Sperren"),
  );
  const sperrKarte = h(
    "section",
    { class: "karte" },
    h("h2", {}, "Sperrliste"),
    h("p", { class: "leise" }, "Wer hier steht, wird nicht gespeichert und bekommt keinen Entwurf. Eine Domain sperrt alle Adressen dieser Domain."),
    sperrListe,
    sperrForm,
  );
  api
    .sperrliste()
    .then(({ sperrliste }) => zeigeSperrliste(sperrliste))
    .catch((fehler) => setze(sperrListe, h("p", { class: "meldung fehler" }, meldung(fehler, "Die Sperrliste konnte nicht geladen werden."))));

  // Agenten
  const agentenKarte = h(
    "section",
    { class: "karte" },
    h("h2", {}, "Agenten"),
    h("p", { class: "leise" }, "Sechs Abteilungen, jede mit einer Datei agents/<name>/AUFTRAG.md."),
    h(
      "ul",
      { class: "agenten" },
      daten.agenten.map((agent) =>
        h("li", {}, h("strong", {}, agent.titel), h("span", { class: `etikett ${agent.platzhalter ? "" : "gut"}` }, agent.platzhalter ? "Platzhalter" : "Auftrag vorhanden")),
      ),
    ),
  );

  setze(
    inhalt,
    h(
      "div",
      { class: "seite" },
      h("h1", {}, "Mehr"),
      h(
        "a",
        { class: "karte verweis nur-schmal", href: "#protokoll" },
        h("span", {}, h("strong", {}, "Aktivitätsprotokoll"), h("span", { class: "leise" }, "Wer hat wann was getan")),
        h("span", { "aria-hidden": "true" }, "›"),
      ),
      paketKarte,
      importKarte,
      sperrKarte,
      agentenKarte,
      daten.anmeldung
        ? h("form", { method: "post", action: "/abmelden", class: "abmelden" }, h("button", { type: "submit", class: "knopf" }, "Abmelden"))
        : null,
    ),
  );
}

function importBericht(ergebnis: ImportErgebnis): HTMLElement {
  const zeilen: (HTMLElement | null)[] = [
    h(
      "p",
      { class: "meldung gut" },
      `${ergebnis.gelesen} ${ergebnis.gelesen === 1 ? "Zeile" : "Zeilen"} gelesen, ${ergebnis.angelegt} ${ergebnis.angelegt === 1 ? "Lead" : "Leads"} angelegt, davon ${ergebnis.mit_email} mit E-Mail-Adresse.`,
    ),
    ergebnis.doppelt.length ? h("p", {}, `Schon vorhanden und übersprungen: ${ergebnis.doppelt.length}.`) : null,
    ergebnis.gesperrt.length
      ? h("p", {}, `Auf der Sperrliste und übersprungen: ${ergebnis.gesperrt.map((eintrag) => eintrag.name).join(", ")}.`)
      : null,
    ergebnis.fehler.length
      ? h("ul", { class: "hinweise" }, ergebnis.fehler.map((eintrag) => h("li", {}, `Zeile ${eintrag.zeile}: ${eintrag.grund}`)))
      : null,
    ergebnis.warnungen.length ? h("ul", { class: "hinweise" }, ergebnis.warnungen.map((warnung) => h("li", {}, warnung))) : null,
  ];
  return h("div", {}, zeilen);
}
