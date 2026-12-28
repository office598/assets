import bilder from "@/content/bilder.json";

type BildName = keyof typeof bilder;

type Props = {
  /** Name aus `scripts/bilder.mjs`, z. B. "hero-wald". */
  name: BildName;
  alt: string;
  /** Wie breit das Bild auf dem Bildschirm ist, z. B. "(min-width: 1024px) 440px, 90vw". */
  sizes: string;
  /** Nur für das erste, sofort sichtbare Bild der Seite. */
  vorrang?: boolean;
  className?: string;
  /** Klassen für den Rahmen um das Bild, z. B. um eine Fläche ganz zu füllen. */
  rahmenClassName?: string;
};

/**
 * Foto in AVIF und WebP, in mehreren Breiten. Der Browser lädt nur die Größe,
 * die er wirklich braucht.
 */
export function Photo({
  name,
  alt,
  sizes,
  vorrang = false,
  className,
  rahmenClassName,
}: Props) {
  const { breiten, breite, hoehe } = bilder[name];
  const srcSet = (endung: string) =>
    breiten.map((b) => `/bilder/${name}-${b}.${endung} ${b}w`).join(", ");

  return (
    <picture className={rahmenClassName}>
      <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
      <img
        src={`/bilder/${name}-${breiten[breiten.length - 1]}.webp`}
        alt={alt}
        width={breite}
        height={hoehe}
        loading={vorrang ? "eager" : "lazy"}
        fetchPriority={vorrang ? "high" : "auto"}
        decoding="async"
        className={className}
      />
    </picture>
  );
}
