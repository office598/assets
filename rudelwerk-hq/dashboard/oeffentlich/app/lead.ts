import { ApiFehler, api } from "./api.ts";
import { akteur, aussenLink, h, melde, setze, symbol, webAdresse, zeitpunkt } from "./dom.ts";
import type { Freigabe, LeadAnsicht, Nachricht } from "./typen.ts";
import { frischeAuf, zustand } from "./zustand.ts";

let dialog: HTMLDialogElement | null = null;
let offen: number | null = null;
/** Wird gerufen, wenn das Blatt von selbst zugeht (Schließen-Knopf, Esc, Klick daneben). */
let beimSchliessen: () => void = () => {};

export function leadOffen(): boolean {
  return offen !== null;
}

export function setzeSchliessHoerer(funktion: () => void): void {
  beimSchliessen = funktion;
}

function sorgeFuerDialog(): HTMLDialogElement {
  if (dialog) return dialog;
  dialog = h("dialog", { class: "blatt", "aria-labelledby": "blatt-titel" });
  dialog.addEventListener("close", () => {
    if (offen !== null) {
      offen = null;
      beimSchliessen();
    }
  });
  // Klick auf den abgedunkelten Rand schließt.
  dialog.addEventListener("click", (ereignis) => {
    if (ereignis.target === dialog) dialog?.close();
  });
  document.body.appendChild(dialog);
  return dialog;
}

/** Öffnet die Detailansicht eines Leads. */
export async function oeffneLead(id: number): Promise<void> {
  const blatt = sorgeFuerDialog();
  offen = id;
  if (!blatt.open) {
    setze(blatt, h("p", { class: "laden" }, "Lädt …"));
    blatt.showModal();
  }
  try {
    zeichne(await api.lead(id));
  } catch (fehler) {
    melde(fehler instanceof ApiFehler ? fehler.message : "Der Lead konnte nicht geladen werden.", "fehler");
    blatt.close();
  }
}

/** Schließt die Detailansicht, ohne den Hörer zu rufen (für den Zurück-Knopf des Browsers). */
export function schliesseLead(): void {
  if (!dialog?.open) return;
  offen = null;
  dialog.close();
}

async function ausfuehren(aufgabe: () => Promise<LeadAnsicht>, erfolg: string): Promise<void> {
  try {
    const ansicht = await aufgabe();
    zeichne(ansicht);
    melde(erfolg);
    await frischeAuf();
  } catch (fehler) {
    melde(fehler instanceof ApiFehler ? fehler.message : "Das hat nicht geklappt.", "fehler");
  }
}

function zeile(bezeichnung: string, inhalt: Node | string | null): HTMLElement | null {
  if (inhalt === null || inhalt === "") return null;
  return h("div", { class: "angabe" }, h("dt", {}, bezeichnung), h("dd", {}, inhalt));
}

function feld(bezeichnung: string, name: string, wert: string, art = "text"): HTMLElement {
  return h("label", { class: "feld" }, h("span", {}, bezeichnung), h("input", { type: art, name, value: wert, autocomplete: "off" }));
}

function zeichne(ansicht: LeadAnsicht): void {
  if (!dialog) return;
  const { lead, nachrichten, freigaben, protokoll } = ansicht;
  const status = zustand.daten?.status ?? [lead.status];
  const website = webAdresse(lead.website);
  const quelle = webAdresse(lead.quelle_url);

  const statusWahl = h(
    "select",
    {
      id: "blatt-status",
      onchange: (ereignis: Event) => {
        const neu = (ereignis.target as HTMLSelectElement).value;
        void ausfuehren(() => api.aendereLead(lead.id, { status: neu }), `Status: ${neu}`);
      },
    },
    status.map((eintrag) => h("option", { value: eintrag, selected: eintrag === lead.status }, eintrag)),
  );
  const prioWahl = h(
    "select",
    {
      id: "blatt-prio",
      onchange: (ereignis: Event) => {
        const neu = (ereignis.target as HTMLSelectElement).value;
        void ausfuehren(() => api.aendereLead(lead.id, { prioritaet: neu }), `Priorität: ${neu}`);
      },
    },
    ["A", "B", "C"].map((eintrag) => h("option", { value: eintrag, selected: eintrag === lead.prioritaet }, eintrag)),
  );

  const notiz = h("textarea", { id: "blatt-notiz", rows: 3, value: lead.notiz }, lead.notiz);

  const bearbeiten = h(
    "form",
    {
      class: "bearbeiten",
      onsubmit: (ereignis: Event) => {
        ereignis.preventDefault();
        const eingaben: Record<string, string> = {};
        for (const [name, wert] of new FormData(ereignis.target as HTMLFormElement)) eingaben[name] = String(wert);
        void ausfuehren(() => api.aendereLead(lead.id, eingaben), "Angaben gespeichert");
      },
    },
    feld("Name", "name", lead.name),
    feld("Marke", "marke", lead.marke),
    feld("Land", "land", lead.land),
    feld("E-Mail (geschäftlich, aus dem Impressum)", "email", lead.email, "email"),
    feld("Quelle der Kontaktdaten (Adresse der Seite)", "quelle_url", lead.quelle_url, "url"),
    feld("Hinweis zum Kontaktweg", "kontakt_hinweis", lead.kontakt_hinweis),
    feld("Website", "website", lead.website),
    feld("Kanal und Reichweite", "kanal_reichweite", lead.kanal_reichweite),
    feld("Online-Angebot", "online_angebot", lead.online_angebot),
    h("button", { type: "submit", class: "knopf" }, "Angaben speichern"),
  );

  let sperrStufe = 0;
  const sperrKnopf = h(
    "button",
    {
      type: "button",
      class: "knopf gefahr",
      onclick: () => {
        if (sperrStufe === 0) {
          sperrStufe = 1;
          sperrKnopf.textContent = "Wirklich sperren? Noch einmal tippen";
          return;
        }
        void ausfuehren(() => api.sperreLead(lead.id, ""), `${lead.name} steht jetzt auf der Sperrliste`);
      },
    },
    "Nicht mehr kontaktieren",
  );

  setze(
    dialog,
    h(
      "header",
      { class: "blatt-kopf" },
      h(
        "div",
        {},
        h("h2", { id: "blatt-titel" }, lead.name),
        h("p", { class: "unterzeile" }, [lead.marke, lead.land].filter((teil) => teil && teil !== "–").join(" · ")),
      ),
      h("button", { type: "button", class: "rund", "aria-label": "Schließen", onclick: () => dialog?.close() }, symbol("schliessen")),
    ),
    h(
      "div",
      { class: "blatt-inhalt" },
      h(
        "div",
        { class: "feldreihe" },
        h("label", { class: "feld", for: "blatt-status" }, h("span", {}, "Status"), statusWahl),
        h("label", { class: "feld schmal", for: "blatt-prio" }, h("span", {}, "Priorität"), prioWahl),
      ),

      h(
        "section",
        {},
        h("h3", {}, "Kontakt"),
        h(
          "dl",
          { class: "angaben" },
          zeile("E-Mail", lead.email ? h("a", { href: `mailto:${lead.email}` }, lead.email) : h("span", { class: "leise" }, "noch keine Adresse")),
          zeile("Hinweis", lead.kontakt_hinweis),
          zeile("Website", website ? aussenLink(website, lead.website) : lead.website),
          zeile(
            "Quelle",
            quelle
              ? aussenLink(quelle, lead.quelle_url)
              : h("span", { class: "etikett warn" }, lead.email ? "Quelle fehlt – bitte nachtragen" : "noch keine Quelle"),
          ),
        ),
      ),

      h(
        "section",
        {},
        h("h3", {}, "Über den Lead"),
        h(
          "dl",
          { class: "angaben" },
          zeile("Kanal und Reichweite", lead.kanal_reichweite),
          zeile("Online-Angebot", lead.online_angebot),
          zeile("Angelegt", `${zeitpunkt(lead.erstellt)} · ${akteur(lead.herkunft)}`),
        ),
        h("details", { class: "aufklappen" }, h("summary", {}, "Angaben bearbeiten"), bearbeiten),
      ),

      h(
        "section",
        {},
        h("h3", {}, h("label", { for: "blatt-notiz" }, "Notiz")),
        notiz,
        h(
          "button",
          {
            type: "button",
            class: "knopf",
            onclick: () => void ausfuehren(() => api.aendereLead(lead.id, { notiz: notiz.value }), "Notiz gespeichert"),
          },
          "Notiz speichern",
        ),
      ),

      h(
        "section",
        {},
        h("h3", {}, "Nachrichten"),
        nachrichten.length
          ? nachrichten.map((nachricht) => nachrichtKarte(nachricht, freigaben))
          : h("p", { class: "leise" }, "Noch keine Nachrichten. Entwürfe legen später die Agenten an."),
      ),

      h(
        "section",
        {},
        h("h3", {}, "Verlauf"),
        protokoll.length
          ? h(
              "ul",
              { class: "verlauf" },
              protokoll.map((eintrag) =>
                h(
                  "li",
                  {},
                  h("span", { class: "zeit" }, zeitpunkt(eintrag.zeit)),
                  h("span", {}, h("strong", {}, akteur(eintrag.agent)), ` · ${eintrag.aktion}`, eintrag.details ? `: ${eintrag.details}` : ""),
                ),
              ),
            )
          : h("p", { class: "leise" }, "Noch nichts passiert."),
      ),

      h(
        "section",
        { class: "abschluss" },
        h("p", { class: "leise" }, "Setzt die Adresse auf die Sperrliste und den Lead auf „Absage“. Danach legt kein Agent mehr einen Entwurf für ihn an."),
        sperrKnopf,
      ),
    ),
  );

  function nachrichtKarte(nachricht: Nachricht, alle: Freigabe[]): HTMLElement {
    const freigabe = alle.find((eintrag) => eintrag.message_id === nachricht.id && eintrag.status === "offen");
    const entscheide = (entscheidung: "freigegeben" | "verworfen") =>
      void ausfuehren(async () => {
        if (freigabe) await api.entscheide(freigabe.id, entscheidung);
        else await api.nachrichtStatus(nachricht.id, entscheidung);
        return api.lead(lead.id);
      }, entscheidung === "freigegeben" ? "Freigegeben" : "Verworfen");

    return h(
      "article",
      { class: "nachricht" },
      h(
        "header",
        {},
        h("strong", {}, nachricht.art),
        h("span", { class: `etikett status-${nachricht.status}` }, nachricht.status),
        h("span", { class: "zeit" }, `${zeitpunkt(nachricht.erstellt)} · ${akteur(nachricht.agent)}`),
      ),
      nachricht.betreff ? h("p", { class: "betreff" }, `Betreff: ${nachricht.betreff}`) : null,
      h("p", { class: "nachricht-text" }, nachricht.entwurfstext),
      nachricht.gmail_draft_id ? h("p", { class: "leise" }, `Gmail-Entwurf: ${nachricht.gmail_draft_id}`) : null,
      nachricht.status === "Entwurf"
        ? h(
            "div",
            { class: "knopfreihe" },
            h("button", { type: "button", class: "knopf haupt", onclick: () => entscheide("freigegeben") }, "Freigeben"),
            h("button", { type: "button", class: "knopf", onclick: () => entscheide("verworfen") }, "Verwerfen"),
          )
        : null,
      nachricht.status === "freigegeben"
        ? h(
            "div",
            { class: "knopfreihe" },
            h("p", { class: "leise" }, "Senden musst du selbst, in deinem Mailprogramm. Danach:"),
            h(
              "button",
              {
                type: "button",
                class: "knopf haupt",
                onclick: () => void ausfuehren(() => api.nachrichtStatus(nachricht.id, "gesendet"), "Als gesendet markiert"),
              },
              "Als gesendet markieren",
            ),
          )
        : null,
    );
  }
}
