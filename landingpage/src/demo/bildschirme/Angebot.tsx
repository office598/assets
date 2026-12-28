import { useState } from "react";
import {
  Bone,
  Cable,
  Check,
  ChevronRight,
  GraduationCap,
  Grid3x3,
  Percent,
} from "lucide-react";
import {
  aboNamen,
  aboRabatt,
  aboTexte,
  preise,
  produkte,
  shopTexte,
  stufen,
  type Produkt,
  type Stufe,
} from "../inhalte/angebot";
import { useDemo } from "../speicher";
import { euro, fuelle } from "../sprache";
import type { AboStufe } from "../typen";
import { AppLink, Karte, Knopf } from "../ui/basis";
import { Blatt } from "../ui/Blatt";
import { Kopf, KopfZurueck } from "../ui/leisten";

const produktSymbol: Record<Produkt["id"], typeof Bone> = {
  schleppleine: Cable,
  schnueffelteppich: Grid3x3,
  snacks: Bone,
  kurs: GraduationCap,
};

/** Bildschirm 8: Shop mit vier Beispielprodukten. Gekauft wird hier nichts. */
export function Shop() {
  const { zustand, profil, schule } = useDemo();
  const [gewaehlt, setGewaehlt] = useState<Produkt | null>(null);
  if (!profil) return null;

  const abonnent = zustand.abo !== "gratis";
  const mitRabatt = (preis: number) =>
    Math.round(preis * (100 - aboRabatt)) / 100;

  return (
    <>
      <Kopf />
      <main className="px-5 pb-28 pt-6">
        <h1 className="text-[1.625rem] font-bold leading-tight tracking-tight">
          {shopTexte.titel}
        </h1>
        <p className="mt-1.5 leading-relaxed text-ink-soft">
          {fuelle(shopTexte.einleitung, profil, schule)}
        </p>

        <AppLink
          ziel="abo"
          className="mt-5 flex items-center gap-3 rounded-2xl bg-marke-100 px-4 py-3.5"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-marke text-auf-marke">
            <Percent className="size-5" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-bold leading-snug text-marke-text">
              {abonnent ? shopTexte.rabattAktiv : shopTexte.rabatt}
            </span>
            {!abonnent && (
              <span className="block text-[0.875rem] text-ink-soft">
                {shopTexte.zumAbo}
              </span>
            )}
          </span>
          {!abonnent && (
            <ChevronRight className="size-5 shrink-0 text-ink-soft" aria-hidden />
          )}
        </AppLink>

        <ul className="mt-4 space-y-3">
          {produkte.map((produkt) => {
            const Symbol = produktSymbol[produkt.id];
            return (
              <li key={produkt.id}>
                <Karte className="flex gap-4 p-4">
                  <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-marke-50 text-marke-text">
                    <Symbol className="size-8" strokeWidth={1.7} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-semibold leading-snug">{produkt.titel}</h2>
                    <p className="mt-0.5 text-[0.875rem] leading-snug text-ink-soft">
                      {fuelle(produkt.text, profil, schule)}
                    </p>
                    <div className="mt-2.5 flex items-end justify-between gap-3">
                      <p className="leading-tight">
                        {abonnent ? (
                          <>
                            <span className="block text-lg font-bold">
                              {euro(mitRabatt(produkt.preis))}
                            </span>
                            <span className="block text-[0.8125rem] text-ink-soft">
                              statt <s>{euro(produkt.preis)}</s>
                            </span>
                          </>
                        ) : (
                          <>
                            <span className="block text-lg font-bold">
                              {euro(produkt.preis)}
                            </span>
                            <span className="block text-[0.8125rem] text-marke-text">
                              {shopTexte.mitAbo} {euro(mitRabatt(produkt.preis))}
                            </span>
                          </>
                        )}
                      </p>
                      <Knopf
                        art="hell"
                        gross={false}
                        aria-label={`${produkt.titel} ${shopTexte.kaufen.toLowerCase()}`}
                        onClick={() => setGewaehlt(produkt)}
                      >
                        {shopTexte.kaufen}
                      </Knopf>
                    </div>
                  </div>
                </Karte>
              </li>
            );
          })}
        </ul>
      </main>

      <Blatt
        offen={gewaehlt !== null}
        onSchliessen={() => setGewaehlt(null)}
        titel={fuelle(shopTexte.weiterTitel, profil, schule)}
      >
        <p className="mt-3 leading-relaxed text-ink-soft">
          {fuelle(shopTexte.weiterText, profil, schule)}
        </p>
        {gewaehlt && (
          <p className="mt-4 rounded-2xl bg-white px-4 py-3 font-semibold">
            {gewaehlt.titel} ·{" "}
            {euro(abonnent ? mitRabatt(gewaehlt.preis) : gewaehlt.preis)}
          </p>
        )}
        <Knopf className="mt-6 w-full" onClick={() => setGewaehlt(null)}>
          Schließen
        </Knopf>
      </Blatt>
    </>
  );
}

function Punkte({ stufe }: { stufe: Stufe }) {
  const { profil, schule } = useDemo();
  return (
    <ul className="mt-3 space-y-1.5">
      {stufe.punkte.map((punkt) => (
        <li key={punkt} className="flex gap-2.5 text-[0.9375rem] leading-snug">
          <Check
            className="mt-0.5 size-4 shrink-0 text-marke-text"
            strokeWidth={3}
            aria-hidden
          />
          {fuelle(punkt, profil ?? {}, schule)}
        </li>
      ))}
    </ul>
  );
}

/** Bildschirm 9: die Abo-Stufen. Es gibt keine Zahlung. */
export function Abo() {
  const { zustand, profil, schule, aktionen } = useDemo();
  const [basisJahr, setBasisJahr] = useState(zustand.abo !== "basis-monat");
  const [auswahl, setAuswahl] = useState<AboStufe | null>(null);
  if (!profil) return null;

  const stufeZuAbo = (id: Stufe["id"]): AboStufe =>
    id === "basis" ? (basisJahr ? "basis-jahr" : "basis-monat") : id;

  const preisZeile: Record<Exclude<Stufe["id"], "basis">, [string, string]> = {
    gratis: [euro(0), ""],
    club: [euro(preise.club), aboTexte.proMonat],
    coaching: [euro(preise.coaching), aboTexte.proMonat],
  };

  return (
    <>
      <KopfZurueck titel={aboTexte.titel} ziel="mehr" />
      <main className="px-5 pb-28 pt-5">
        <h1 className="sr-only">{aboTexte.titel}</h1>
        <p className="leading-relaxed text-ink-soft">
          {fuelle(aboTexte.einleitung, profil, schule)}
        </p>

        <div className="mt-5 space-y-4">
          {stufen.map((stufe) => {
            const abo = stufeZuAbo(stufe.id);
            const aktuell =
              stufe.id === "basis"
                ? zustand.abo === "basis-jahr" || zustand.abo === "basis-monat"
                : zustand.abo === stufe.id;
            const empfohlen = stufe.id === "basis";

            return (
              <section
                key={stufe.id}
                aria-label={stufe.titel}
                className={`rounded-3xl bg-white p-5 ${
                  empfohlen ? "border-2 border-marke" : "border border-sand-200"
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-xl font-bold tracking-tight">{stufe.titel}</h2>
                  {aktuell ? (
                    <span className="rounded-full bg-sand-200 px-3 py-1 text-[0.8125rem] font-semibold">
                      {aboTexte.aktuell}
                    </span>
                  ) : (
                    empfohlen && (
                      <span className="rounded-full bg-marke px-3 py-1 text-[0.8125rem] font-semibold text-auf-marke">
                        {aboTexte.empfohlen}
                      </span>
                    )
                  )}
                </div>

                {stufe.id === "basis" ? (
                  <div
                    role="radiogroup"
                    aria-label="Zahlweise"
                    className="mt-3 grid gap-2.5"
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={basisJahr}
                      onClick={() => setBasisJahr(true)}
                      className={`rounded-2xl border-2 p-3.5 text-left transition-colors ${
                        basisJahr ? "border-marke bg-marke-50" : "border-sand-200"
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-semibold">{aboTexte.jahr}</span>
                        <span className="rounded-full bg-marke px-2.5 py-0.5 text-[0.8125rem] font-bold text-auf-marke">
                          {aboTexte.spart}
                        </span>
                      </span>
                      <span className="mt-1 block">
                        <span className="text-2xl font-bold tracking-tight">
                          {euro(preise.basisJahr)}
                        </span>{" "}
                        <span className="text-[0.9375rem] text-ink-soft">
                          {aboTexte.proJahr}
                        </span>
                      </span>
                      <span className="block text-[0.875rem] text-ink-soft">
                        {aboTexte.entspricht.replace(
                          "{betrag}",
                          euro(Math.round((preise.basisJahr / 12) * 100) / 100),
                        )}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={!basisJahr}
                      onClick={() => setBasisJahr(false)}
                      className={`rounded-2xl border-2 p-3.5 text-left transition-colors ${
                        basisJahr ? "border-sand-200" : "border-marke bg-marke-50"
                      }`}
                    >
                      <span className="block font-semibold">{aboTexte.monat}</span>
                      <span className="mt-1 block">
                        <span className="text-2xl font-bold tracking-tight">
                          {euro(preise.basisMonat)}
                        </span>{" "}
                        <span className="text-[0.9375rem] text-ink-soft">
                          {aboTexte.proMonat}
                        </span>
                      </span>
                    </button>
                  </div>
                ) : (
                  <p className="mt-1.5">
                    <span className="text-2xl font-bold tracking-tight">
                      {preisZeile[stufe.id][0]}
                    </span>{" "}
                    <span className="text-[0.9375rem] text-ink-soft">
                      {preisZeile[stufe.id][1]}
                    </span>
                  </p>
                )}

                <Punkte stufe={stufe} />

                {(!aktuell || (stufe.id === "basis" && zustand.abo !== abo)) && (
                  <Knopf
                    art={empfohlen ? "voll" : "hell"}
                    gross={empfohlen}
                    className="mt-4 w-full"
                    onClick={() => setAuswahl(abo)}
                  >
                    {stufe.titel} {aboTexte.waehlen.toLowerCase()}
                  </Knopf>
                )}
              </section>
            );
          })}
        </div>
      </main>

      <Blatt
        offen={auswahl !== null}
        onSchliessen={() => setAuswahl(null)}
        titel={aboTexte.zahlungTitel.replace(
          "{stufe}",
          auswahl ? aboNamen[auswahl] : "",
        )}
      >
        <p className="mt-3 leading-relaxed text-ink-soft">{aboTexte.zahlungText}</p>
        <div className="mt-6 grid gap-3">
          <Knopf
            onClick={() => {
              if (auswahl) aktionen.waehleAbo(auswahl);
              setAuswahl(null);
            }}
          >
            {aboTexte.freischalten}
          </Knopf>
          <Knopf art="still" gross={false} onClick={() => setAuswahl(null)}>
            {aboTexte.abbrechen}
          </Knopf>
        </div>
      </Blatt>
    </>
  );
}
