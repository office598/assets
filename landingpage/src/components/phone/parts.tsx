import {
  CalendarCheck,
  MessageCircle,
  PawPrint,
  TrendingUp,
  User,
} from "lucide-react";
import { site } from "@/config/site";

/** Bildmarke der erfundenen Beispiel-Hundeschule. */
export function SchoolMark({ className = "size-7" }: { className?: string }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-[9px] bg-clay-500 text-white ${className}`}
    >
      <PawPrint className="size-[58%]" strokeWidth={2.4} />
    </span>
  );
}

export function DogAvatar({ className = "size-8" }: { className?: string }) {
  return (
    <picture>
      <source
        type="image/avif"
        srcSet="/bilder/avatar-milo-96.avif 1x, /bilder/avatar-milo-192.avif 2x"
      />
      <img
        src="/bilder/avatar-milo-96.webp"
        srcSet="/bilder/avatar-milo-96.webp 1x, /bilder/avatar-milo-192.webp 2x"
        alt=""
        width={96}
        height={96}
        loading="lazy"
        decoding="async"
        className={`rounded-full object-cover ring-2 ring-clay-100 ${className}`}
      />
    </picture>
  );
}

/** Kopfzeile der App mit Logo der Hundeschule. */
export function AppHeader() {
  return (
    <div className="flex shrink-0 items-center justify-between px-4 pb-1 pt-1.5">
      <div className="flex items-center gap-2">
        <SchoolMark />
        <div className="leading-none">
          <p className="text-[8px] font-semibold uppercase tracking-[0.12em] text-ink-soft">
            Hundeschule
          </p>
          <p className="mt-[3px] text-[13px] font-bold tracking-tight text-clay-700">
            {site.exampleSchool.name}
          </p>
        </div>
      </div>
      <DogAvatar />
    </div>
  );
}

const tabs = [
  { id: "heute", label: "Heute", Icon: CalendarCheck },
  { id: "coach", label: "Coach", Icon: MessageCircle },
  { id: "fortschritt", label: "Fortschritt", Icon: TrendingUp },
  { id: "profil", label: "Profil", Icon: User },
] as const;

export type TabId = (typeof tabs)[number]["id"];

export function TabBar({ aktiv }: { aktiv: TabId }) {
  return (
    <div className="mt-auto shrink-0 border-t border-sand-200 bg-white px-2 pb-[18px] pt-2">
      <div className="grid grid-cols-4">
        {tabs.map(({ id, label, Icon }) => (
          <div
            key={id}
            className={`flex flex-col items-center gap-[3px] text-[8.5px] ${
              id === aktiv ? "font-bold text-clay-600" : "text-ink-soft"
            }`}
          >
            <Icon className="size-[18px]" strokeWidth={id === aktiv ? 2.4 : 1.8} />
            {label}
          </div>
        ))}
      </div>
      <span className="absolute bottom-[6px] left-1/2 h-1 w-[84px] -translate-x-1/2 rounded-full bg-ink/80" />
    </div>
  );
}
