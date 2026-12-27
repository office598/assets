"use client";

import { createContext, useCallback, useContext, useMemo, useRef } from "react";
import { BookingDialog, type BookingDialogHandle } from "./BookingDialog";

type BookingContextValue = { open: () => void };

const BookingContext = createContext<BookingContextValue | null>(null);

export function useBooking(): BookingContextValue {
  const value = useContext(BookingContext);
  if (!value) {
    throw new Error("useBooking braucht einen <BookingProvider> weiter oben.");
  }
  return value;
}

/** Hält das eine Buchungsfenster bereit, das alle Knöpfe der Seite öffnen. */
export function BookingProvider({ children }: { children: React.ReactNode }) {
  const dialog = useRef<BookingDialogHandle>(null);
  const open = useCallback(() => dialog.current?.open(), []);
  const value = useMemo(() => ({ open }), [open]);

  return (
    <BookingContext.Provider value={value}>
      {children}
      <BookingDialog ref={dialog} />
    </BookingContext.Provider>
  );
}
