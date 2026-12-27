const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const EMAIL_GANZ = new RegExp(`^${EMAIL.source}$`, "i");
const DOMAIN = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/i;

/** Die erste E-Mail-Adresse in einem Text, klein geschrieben. */
export function emailAus(text: string): string | null {
  const treffer = EMAIL.exec(text);
  return treffer ? treffer[0].toLowerCase() : null;
}

export function istEmail(text: string): boolean {
  return EMAIL_GANZ.test(text.trim());
}

export function istDomain(text: string): boolean {
  return DOMAIN.test(text.trim());
}

/** Nur echte Web-Adressen mit http oder https. */
export function istHttpUrl(text: string): boolean {
  try {
    const url = new URL(text.trim());
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Macht aus einer Website-Angabe eine vergleichbare Form: ohne http(s), ohne
 * www., ohne Schrägstrich am Ende, klein geschrieben. Angaben, die keine
 * Adresse sind (etwa „Website prüfen“), ergeben null.
 */
export function websiteSchluessel(angabe: string): string | null {
  let text = angabe.trim().toLowerCase();
  if (!text || /\s/.test(text)) return null;
  text = text.replace(/^https?:\/\//, "").replace(/^www\./, "");
  text = text.replace(/[?#].*$/, "").replace(/\/+$/, "");
  const host = text.split("/")[0];
  return DOMAIN.test(host) ? text : null;
}

/** Die Domain einer Website-Angabe oder einer E-Mail-Adresse. */
export function domainAus(angabe: string): string | null {
  const text = angabe.trim().toLowerCase();
  if (text.includes("@") && !text.includes("/")) {
    const domain = text.slice(text.lastIndexOf("@") + 1);
    return DOMAIN.test(domain) ? domain : null;
  }
  const schluessel = websiteSchluessel(text);
  return schluessel ? schluessel.split("/")[0] : null;
}
