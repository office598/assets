import { BatteryFull, Signal, Wifi } from "lucide-react";

type Props = {
  /** Beschreibung des Screens für Screenreader. */
  label: string;
  children: React.ReactNode;
  className?: string;
};

/**
 * Handy-Rahmen aus reinem HTML und CSS. Der Inhalt ist eine Illustration und
 * wird Screenreadern nur über `label` beschrieben.
 */
export function PhoneFrame({ label, children, className = "" }: Props) {
  return (
    <div
      role="img"
      aria-label={label}
      className={`relative w-[264px] shrink-0 select-none ${className}`}
    >
      <div aria-hidden>
        {/* Seitentasten */}
        <span className="absolute -left-[2px] top-[104px] h-7 w-[3px] rounded-l bg-forest-900" />
        <span className="absolute -left-[2px] top-[146px] h-12 w-[3px] rounded-l bg-forest-900" />
        <span className="absolute -right-[2px] top-[160px] h-16 w-[3px] rounded-r bg-forest-900" />

        <div className="relative rounded-[2.75rem] bg-forest-950 p-[9px] shadow-[0_36px_60px_-24px_rgba(15,29,22,0.5),0_14px_28px_-14px_rgba(15,29,22,0.35)] ring-1 ring-inset ring-white/10">
          <div className="relative flex h-[540px] flex-col overflow-hidden rounded-[2.2rem] bg-white text-ink">
            {/* Statusleiste */}
            <div className="relative flex h-11 shrink-0 items-center justify-between px-6 pt-1 text-[11px] font-semibold">
              <span>9:41</span>
              <span className="absolute left-1/2 top-[9px] h-[22px] w-[74px] -translate-x-1/2 rounded-full bg-forest-950" />
              <span className="flex items-center gap-1">
                <Signal className="size-3" strokeWidth={2.5} />
                <Wifi className="size-3" strokeWidth={2.5} />
                <BatteryFull className="size-4" strokeWidth={2} />
              </span>
            </div>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
