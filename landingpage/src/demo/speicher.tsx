"use client";

import {
  createContext,
  use,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { partner, type Partner, type PartnerId } from "@/config/partner";
import { vollesProfil } from "./auswertung";
import { isoTag } from "./sprache";
import {
  leererZustand,
  type AboStufe,
  type Nachricht,
  type Profil,
  type Zustand,
} from "./typen";
import { gemerkterZustand, merkeZustand } from "./umgebung";

/**
 * Der Zustand der Demo. Er liegt nur im Browser (localStorage), getrennt je
 * Hundeschule. Es gibt keine Anmeldung und keinen Server.
 */

type Aktionen = {
  /** Eine Antwort im Hundeprofil speichern. */
  antworte: <F extends keyof Profil>(feld: F, wert: Profil[F]) => void;
  /** Eine Übung für heute abhaken. `geklappt` bleibt leer beim reinen Abhaken. */
  hakeAb: (id: string, geklappt?: boolean | null) => void;
  hakeZurueck: (id: string) => void;
  ersterErfolgGeschafft: (id: string) => void;
  schalte: (
    feld: "schlechtwetter" | "serieAn" | "beispielverlauf",
    wert: boolean,
  ) => void;
  erinnere: (feld: keyof Zustand["erinnerungen"], wert: boolean) => void;
  waehleAbo: (abo: AboStufe) => void;
  schreibe: (nachricht: Nachricht) => void;
  zuruecksetzen: () => void;
};

type Wert = {
  zustand: Zustand;
  /** Das fertige Hundeprofil, oder `null` solange Antworten fehlen. */
  profil: Profil | null;
  /** Heute als "2026-03-14". */
  tag: string;
  /** Die aktuelle Stunde (0 bis 23), für den Gruß. */
  stunde: number;
  schule: Partner;
  partnerId: PartnerId;
  aktionen: Aktionen;
};

const Kontext = createContext<Wert | null>(null);

function lade(schluessel: string): Zustand {
  const pruefe = (roh: unknown): Zustand | null => {
    if (!roh || typeof roh !== "object" || !("profil" in roh)) return null;
    const alt = roh as Partial<Zustand>;
    return {
      ...leererZustand,
      ...alt,
      erinnerungen: { ...leererZustand.erinnerungen, ...alt.erinnerungen },
    };
  };
  try {
    return (
      pruefe(gemerkterZustand()) ??
      pruefe(JSON.parse(localStorage.getItem(schluessel) ?? "null")) ??
      leererZustand
    );
  } catch {
    return leererZustand;
  }
}

export function DemoSpeicher({
  partnerId,
  children,
}: {
  partnerId: PartnerId;
  children: React.ReactNode;
}) {
  const schluessel = `demo-app:v1:${partnerId}`;
  const [zustand, setZustand] = useState<Zustand>(() => lade(schluessel));
  const [jetzt, setJetzt] = useState(() => new Date());
  const tag = isoTag(jetzt);
  const stunde = jetzt.getHours();

  const aktuell = useRef(zustand);
  useEffect(() => {
    aktuell.current = zustand;
    try {
      localStorage.setItem(schluessel, JSON.stringify(zustand));
    } catch {
      // Ohne Speicher läuft die Demo weiter, merkt sich aber nichts.
    }
  }, [schluessel, zustand]);

  useEffect(() => {
    merkeZustand(() => aktuell.current);

    // Bleibt die App über Mitternacht offen, beginnt ein neuer Tagesplan.
    const pruefeTag = () => setJetzt(new Date());
    document.addEventListener("visibilitychange", pruefeTag);
    return () => document.removeEventListener("visibilitychange", pruefeTag);
  }, []);

  const aktionen = useMemo<Aktionen>(() => {
    const heute = () => isoTag();
    return {
      antworte: (feld, wert) =>
        setZustand((z) => ({ ...z, profil: { ...z.profil, [feld]: wert } })),
      hakeAb: (id, geklappt = null) =>
        setZustand((z) => ({
          ...z,
          erledigt: [
            ...z.erledigt.filter((e) => !(e.id === id && e.tag === heute())),
            { id, tag: heute(), geklappt },
          ],
        })),
      hakeZurueck: (id) =>
        setZustand((z) => ({
          ...z,
          erledigt: z.erledigt.filter((e) => !(e.id === id && e.tag === heute())),
        })),
      ersterErfolgGeschafft: (id) =>
        setZustand((z) => ({
          ...z,
          ersterErfolg: true,
          erledigt: [
            ...z.erledigt.filter((e) => !(e.id === id && e.tag === heute())),
            { id, tag: heute(), geklappt: true },
          ],
        })),
      schalte: (feld, wert) => setZustand((z) => ({ ...z, [feld]: wert })),
      erinnere: (feld, wert) =>
        setZustand((z) => ({
          ...z,
          erinnerungen: { ...z.erinnerungen, [feld]: wert },
        })),
      waehleAbo: (abo) => setZustand((z) => ({ ...z, abo })),
      schreibe: (nachricht) =>
        setZustand((z) => ({ ...z, chat: [...z.chat, nachricht] })),
      zuruecksetzen: () => setZustand(leererZustand),
    };
  }, []);

  const wert = useMemo<Wert>(
    () => ({
      zustand,
      profil: vollesProfil(zustand),
      tag,
      stunde,
      schule: partner[partnerId],
      partnerId,
      aktionen,
    }),
    [zustand, tag, stunde, partnerId, aktionen],
  );

  return <Kontext value={wert}>{children}</Kontext>;
}

export function useDemo(): Wert {
  const wert = use(Kontext);
  if (!wert) throw new Error("useDemo braucht einen <DemoSpeicher> außen herum.");
  return wert;
}
