"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useId, useImperativeHandle, useRef, useState } from "react";
import { buchung, fusszeile } from "@/content/texte";
import { sendBookingRequest } from "@/lib/booking";

export type BookingDialogHandle = { open: () => void };

const feld =
  "mt-1.5 block w-full rounded-xl border border-sand-300 bg-white px-3.5 py-3 text-base text-ink placeholder:text-ink-soft/85 focus:border-forest-600 focus:outline-none focus:ring-2 focus:ring-forest-600/25";
const beschriftung = "block text-sm font-semibold text-ink";
const optional = "ml-1.5 font-normal text-ink-soft";

export function BookingDialog({
  ref,
}: {
  ref: React.Ref<BookingDialogHandle>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<"formular" | "sendet" | "erfolg">(
    "formular",
  );
  const titelId = useId();

  useImperativeHandle(ref, () => ({
    open: () => dialog.current?.showModal(),
  }));

  function handleClose() {
    // Nach einer abgeschickten Anfrage beim nächsten Öffnen wieder leer starten.
    if (status === "erfolg") {
      form.current?.reset();
      setStatus("formular");
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const daten = new FormData(event.currentTarget);
    setStatus("sendet");
    await sendBookingRequest({
      name: String(daten.get("name") ?? ""),
      hundeschule: String(daten.get("hundeschule") ?? ""),
      web: String(daten.get("web") ?? ""),
      kundenzahl: String(daten.get("kundenzahl") ?? ""),
      nachricht: String(daten.get("nachricht") ?? ""),
    });
    setStatus("erfolg");
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titelId}
      onClose={handleClose}
      onClick={(event) => {
        // Klick auf den abgedunkelten Hintergrund schließt das Fenster.
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto overscroll-contain rounded-3xl bg-sand-50 p-0 text-ink shadow-2xl backdrop:bg-forest-950/60 backdrop:backdrop-blur-[2px]"
    >
      <div className="relative p-6 sm:p-8">
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label={buchung.schliessen}
          className="absolute right-3 top-3 grid size-11 place-items-center rounded-full text-ink-soft hover:bg-sand-200 hover:text-ink"
        >
          <X className="size-5" aria-hidden />
        </button>

        {status === "erfolg" ? (
          <div role="status" className="py-6 text-center">
            <div className="mx-auto grid size-14 place-items-center rounded-full bg-forest-100 text-forest-700">
              <Check className="size-7" aria-hidden />
            </div>
            <h2
              id={titelId}
              className="mt-5 text-2xl font-semibold tracking-tight"
            >
              {buchung.erfolgTitel}
            </h2>
            <p className="mt-2 text-ink-soft">{buchung.erfolgText}</p>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className="mt-7 inline-flex min-h-12 items-center justify-center rounded-full bg-forest-700 px-6 font-semibold text-white hover:bg-forest-800"
            >
              {buchung.schliessen}
            </button>
          </div>
        ) : (
          <>
            <h2
              id={titelId}
              className="pr-10 text-2xl font-semibold tracking-tight"
            >
              {buchung.titel}
            </h2>
            <p className="mt-2 text-ink-soft">{buchung.einleitung}</p>

            <form ref={form} onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={beschriftung}>
                  {buchung.felder.name}
                  <input
                    name="name"
                    type="text"
                    required
                    autoComplete="name"
                    className={feld}
                  />
                </label>
                <label className={beschriftung}>
                  {buchung.felder.hundeschule}
                  <input
                    name="hundeschule"
                    type="text"
                    required
                    autoComplete="organization"
                    className={feld}
                  />
                </label>
              </div>

              <label className={beschriftung}>
                {buchung.felder.web}
                <input
                  name="web"
                  type="text"
                  required
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  placeholder={buchung.felder.webPlatzhalter}
                  className={feld}
                />
              </label>

              <label className={beschriftung}>
                {buchung.felder.kunden}
                <span className={optional}>({buchung.felder.optional})</span>
                <select name="kundenzahl" defaultValue="" className={feld}>
                  <option value="">{buchung.felder.kundenLeer}</option>
                  {buchung.felder.kundenOptionen.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>

              <label className={beschriftung}>
                {buchung.felder.nachricht}
                <span className={optional}>({buchung.felder.optional})</span>
                <textarea
                  name="nachricht"
                  rows={3}
                  placeholder={buchung.felder.nachrichtPlatzhalter}
                  className={feld}
                />
              </label>

              <button
                type="submit"
                disabled={status === "sendet"}
                className="inline-flex min-h-13 w-full items-center justify-center rounded-full bg-forest-700 px-6 text-base font-semibold text-white hover:bg-forest-800 disabled:opacity-60"
              >
                {buchung.absenden}
              </button>

              <p className="text-center text-sm text-ink-soft">
                {buchung.datenschutz}{" "}
                <Link
                  href="/datenschutz/"
                  className="underline underline-offset-2 hover:text-ink"
                >
                  {fusszeile.datenschutz}
                </Link>
              </p>
            </form>
          </>
        )}
      </div>
    </dialog>
  );
}
