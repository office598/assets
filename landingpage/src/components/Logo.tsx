import { site } from "@/config/site";

/** Platzhalter-Bildmarke: drei Punkte, die zusammen unterwegs sind. */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={className}
      aria-hidden
      focusable="false"
    >
      <rect width="32" height="32" rx="9" className="fill-forest-700" />
      <circle cx="11" cy="19.5" r="5" className="fill-sand-100" />
      <circle cx="20.5" cy="13" r="3.4" className="fill-sand-300" />
      <circle cx="24.5" cy="21.5" r="2.1" className="fill-sand-400" />
    </svg>
  );
}

export function Logo({ hell = false }: { hell?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className="size-8 shrink-0" />
      <span
        className={`text-[1.3rem] font-bold tracking-tight ${hell ? "text-white" : "text-forest-900"}`}
      >
        {site.name}
      </span>
    </span>
  );
}
