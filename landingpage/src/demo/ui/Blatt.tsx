import { useEffect, useRef } from "react";
import { X } from "lucide-react";

type Props = {
  offen: boolean;
  onSchliessen: () => void;
  titel: string;
  children: React.ReactNode;
};

/**
 * Fenster, das von unten hereinkommt. Für Platzhalter (Shop, Zahlung, Termin)
 * und Rückfragen. Schließt mit dem Kreuz, mit Escape und beim Tippen daneben.
 */
export function Blatt({ offen, onSchliessen, titel, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const fenster = dialog.current;
    if (!fenster) return;
    if (offen && !fenster.open) fenster.showModal();
    if (!offen && fenster.open) fenster.close();
  }, [offen]);

  return (
    <dialog
      ref={dialog}
      aria-label={titel}
      onClose={onSchliessen}
      onClick={(ereignis) => {
        if (ereignis.target === ereignis.currentTarget) onSchliessen();
      }}
      className="mx-auto mb-0 mt-auto max-h-[85dvh] w-full max-w-[30rem] overflow-y-auto overscroll-contain rounded-t-3xl bg-sand-50 p-0 text-ink shadow-2xl backdrop:bg-ink/55 open:animate-blatt"
    >
      <div className="relative px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-7">
        <button
          type="button"
          onClick={onSchliessen}
          aria-label="Schließen"
          className="absolute right-2.5 top-2.5 grid size-11 place-items-center rounded-full text-ink-soft hover:bg-sand-200"
        >
          <X className="size-5" aria-hidden />
        </button>
        <h2 className="pr-10 text-xl font-bold leading-snug tracking-tight">
          {titel}
        </h2>
        {children}
      </div>
    </dialog>
  );
}
