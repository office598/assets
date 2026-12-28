import { readFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { partner, partnerIds, istPartnerId, type Partner } from "@/config/partner";
import { markenfarben } from "@/demo/farben";

/**
 * App-Symbol und Web-App-Manifest je Hundeschule, erzeugt aus
 * `src/config/partner.ts`. Beim Bauen entstehen daraus feste Dateien, z. B.
 * /partner/musterpfote/manifest.webmanifest und /partner/musterpfote/icon-192.png.
 */

export const dynamic = "force-static";
export const dynamicParams = false;

const HINTERGRUND = "#fbf9f5";

/** Dateiname → Kantenlänge, Rand um das Zeichen, Form. */
const symbole = {
  "icon-192.png": { groesse: 192, anteil: 0.56, rund: true },
  "icon-512.png": { groesse: 512, anteil: 0.56, rund: true },
  // "Maskable": Android schneidet das Symbol selbst zu, das Zeichen bleibt klein.
  "maskable-512.png": { groesse: 512, anteil: 0.44, rund: false },
  // iPhone: quadratisch und ohne Transparenz, die Ecken rundet iOS.
  "apple-touch-icon.png": { groesse: 180, anteil: 0.56, rund: false },
} as const;

const dateien = ["manifest.webmanifest", ...Object.keys(symbole)];

export function generateStaticParams() {
  return partnerIds.flatMap((id) => dateien.map((datei) => ({ id, datei })));
}

function manifest(id: string, schule: Partner) {
  return {
    id: `/app/?partner=${id}`,
    name: schule.name,
    short_name: schule.kurzname,
    description: `Dein Trainingsplan von ${schule.name}`,
    lang: "de",
    start_url: `/app/?partner=${id}`,
    scope: "/app/",
    display: "standalone",
    orientation: "portrait",
    background_color: HINTERGRUND,
    theme_color: HINTERGRUND,
    icons: [
      { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

/** Platzhalter-Symbol: Pfote (Lucide „paw-print“) auf der Markenfarbe. */
function pfotenSymbol(schule: Partner, groesse: number, anteil: number, rund: boolean) {
  const farben = markenfarben(schule.farbe);
  const massstab = (groesse * anteil) / 24;
  const versatz = (groesse - 24 * massstab) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${groesse}" height="${groesse}">
    <rect width="${groesse}" height="${groesse}" rx="${rund ? groesse * 0.24 : 0}" fill="${farben.marke}"/>
    <g transform="translate(${versatz} ${versatz}) scale(${massstab})" fill="none" stroke="${farben.aufMarke}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="11" cy="4" r="2"/><circle cx="18" cy="8" r="2"/><circle cx="20" cy="16" r="2"/>
      <path d="M9 10a5 5 0 0 1 5 5v3.5a3.5 3.5 0 0 1-6.84 1.045q-.64-2.065-2.7-2.705A3.5 3.5 0 0 1 5.5 10Z"/>
    </g>
  </svg>`;
}

async function symbol(schule: Partner, datei: keyof typeof symbole): Promise<Buffer> {
  const { groesse, anteil, rund } = symbole[datei];

  if (!schule.logo) {
    const bild = sharp(Buffer.from(pfotenSymbol(schule, groesse, anteil, rund)));
    // Ohne runde Ecken braucht das Symbol keine Transparenz (iOS zeigt sie schwarz).
    return (rund ? bild : bild.flatten({ background: schule.farbe })).png().toBuffer();
  }

  // Eigenes Logo: rund zugeschnitten füllt es das Symbol, sonst steht es mit
  // Rand auf Weiß.
  const logo = await readFile(path.join(process.cwd(), "public", schule.logo));
  const kante = rund ? groesse : Math.round(groesse * (anteil + 0.22));
  const bild = await sharp(logo, { density: 384 })
    .resize(kante, kante, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  if (rund) return bild;
  return sharp({
    create: { width: groesse, height: groesse, channels: 3, background: "#ffffff" },
  })
    .composite([{ input: bild, gravity: "centre" }])
    .png()
    .toBuffer();
}

export async function GET(
  _anfrage: Request,
  { params }: { params: Promise<{ id: string; datei: string }> },
) {
  const { id, datei } = await params;
  if (!istPartnerId(id)) return new Response("Nicht gefunden", { status: 404 });
  const schule: Partner = partner[id];

  if (datei === "manifest.webmanifest") {
    return new Response(JSON.stringify(manifest(id, schule), null, 2), {
      headers: { "Content-Type": "application/manifest+json; charset=utf-8" },
    });
  }
  if (datei in symbole) {
    const png = await symbol(schule, datei as keyof typeof symbole);
    return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png" } });
  }
  return new Response("Nicht gefunden", { status: 404 });
}
