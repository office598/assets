import type {
  ImportErgebnis,
  LeadAnsicht,
  Partner,
  Protokollzeile,
  Sperreintrag,
  Uebersicht,
  VerkaufAnsicht,
  VerkaufImportErgebnis,
} from "./typen.ts";

/** Fehler mit der Meldung des Servers, so wie sie angezeigt werden kann. */
export class ApiFehler extends Error {
  code: string;
  constructor(code: string, meldung: string) {
    super(meldung);
    this.code = code;
  }
}

async function rufe<T>(methode: string, pfad: string, inhalt?: unknown): Promise<T> {
  let antwort: Response;
  try {
    antwort = await fetch(pfad, {
      method: methode,
      headers: inhalt === undefined ? {} : { "Content-Type": "application/json" },
      body: inhalt === undefined ? undefined : JSON.stringify(inhalt),
      credentials: "same-origin",
    });
  } catch {
    throw new ApiFehler("verbindung", "Keine Verbindung zum Server. Läuft er noch?");
  }
  if (antwort.status === 401) {
    window.location.href = "/anmelden";
    throw new ApiFehler("anmeldung", "Bitte melde dich an.");
  }
  let daten: any = null;
  try {
    daten = await antwort.json();
  } catch {
    daten = null;
  }
  if (!antwort.ok || !daten || daten.ok === false) {
    throw new ApiFehler(daten?.code ?? "unerwartet", daten?.meldung ?? "Das hat nicht geklappt.");
  }
  return daten as T;
}

export const api = {
  uebersicht: () => rufe<Uebersicht>("GET", "/api/uebersicht"),
  waehlePaket: (id: string) => rufe<Uebersicht>("POST", "/api/paket", { id }),
  lead: (id: number) => rufe<LeadAnsicht>("GET", `/api/leads/${id}`),
  aendereLead: (id: number, aenderung: Record<string, string>) => rufe<LeadAnsicht>("PATCH", `/api/leads/${id}`, aenderung),
  sperreLead: (id: number, grund: string) => rufe<LeadAnsicht>("POST", `/api/leads/${id}/sperren`, { grund }),
  entscheide: (id: number, entscheidung: "freigegeben" | "verworfen") =>
    rufe<{ ok: true }>("POST", `/api/freigaben/${id}`, { entscheidung }),
  nachrichtStatus: (id: number, status: string) => rufe<LeadAnsicht>("POST", `/api/nachrichten/${id}`, { status }),
  protokoll: (agent: string) =>
    rufe<{ protokoll: Protokollzeile[] }>("GET", `/api/protokoll?limit=300${agent ? `&agent=${encodeURIComponent(agent)}` : ""}`),
  sperrliste: () => rufe<{ sperrliste: Sperreintrag[] }>("GET", "/api/sperrliste"),
  sperre: (eintrag: string, grund: string) => rufe<{ sperrliste: Sperreintrag[] }>("POST", "/api/sperrliste", { eintrag, grund }),
  entsperre: (id: number) => rufe<{ sperrliste: Sperreintrag[] }>("DELETE", `/api/sperrliste/${id}`),
  importiere: (csv: string) => rufe<{ ergebnis: ImportErgebnis }>("POST", "/api/import", { csv }),

  verkaeufe: (filter: Record<string, string>) => rufe<VerkaufAnsicht>("GET", `/api/verkaeufe?${new URLSearchParams(filter)}`),
  trageVerkaufEin: (eingabe: Record<string, string>) => rufe<{ ok: true }>("POST", "/api/verkaeufe", eingabe),
  loescheVerkauf: (branche: string, id: number) => rufe<{ ok: true }>("DELETE", `/api/verkaeufe/${encodeURIComponent(branche)}/${id}`),
  legePartnerAn: (eingabe: Record<string, string>) => rufe<{ partner: Partner }>("POST", "/api/partner", eingabe),
  aenderePartner: (branche: string, id: number, eingabe: Record<string, string>) =>
    rufe<{ partner: Partner }>("PATCH", `/api/partner/${encodeURIComponent(branche)}/${id}`, eingabe),
  loeschePartner: (branche: string, id: number) => rufe<{ ok: true }>("DELETE", `/api/partner/${encodeURIComponent(branche)}/${id}`),
  importiereVerkaeufe: (csv: string) => rufe<{ ergebnis: VerkaufImportErgebnis }>("POST", "/api/verkaeufe/import", { csv }),
};
