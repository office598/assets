# Landingpage

Einseitige Landingpage auf Deutsch mit einem einzigen Ziel: Hundetrainer und
Hundeschulen buchen ein Kennenlerngespräch.

Gebaut mit Next.js und Tailwind CSS, als statische Seite exportierbar (kein
Server nötig).

## Lokal starten

Voraussetzung: [Node.js](https://nodejs.org) ab Version 20.9.

```bash
cd landingpage
npm install
npm run dev
```

Danach im Browser <http://localhost:3000> öffnen. Änderungen an Dateien
erscheinen sofort.

Weitere Befehle:

| Befehl             | Was er tut                                                        |
| ------------------ | ----------------------------------------------------------------- |
| `npm run build`    | Baut die fertige Seite als reines HTML, CSS und JS nach `out/`    |
| `npm run vorschau` | Zeigt den gebauten Ordner `out/` lokal an (nach `npm run build`)  |
| `npm run bilder`   | Rechnet die Fotos aus `bilder-original/` neu in Web-Größen um     |
| `npm run artefakt` | Baut die Seite und erzeugt daraus die Vorschau-Fassung `artefakt/` |
| `npm run lint`     | Prüft den Code                                                    |

## Was du wo änderst

| Was                              | Wo                                                         |
| -------------------------------- | ---------------------------------------------------------- |
| **Markenname**                   | `src/config/site.ts`, Zeile `name`                         |
| **Buchungslink** (Calendly, Cal) | `src/config/site.ts`, Zeile `bookingUrl`                   |
| Name der Beispiel-Hundeschule    | `src/config/site.ts`, Block `exampleSchool`                |
| Alle Texte der Startseite        | `src/content/texte.ts`                                     |
| Inhalte der Handy-Mockups        | `src/components/phone/`                                    |
| Farben                           | `src/app/globals.css`, Block `@theme`                      |
| Impressum und Datenschutz        | `src/components/LegalPage.tsx` und `src/content/texte.ts`  |

Der Markenname steht nur an dieser einen Stelle. Logo, Texte, Seitentitel und
Fußzeile holen ihn sich von dort.

## Buchung

Alle Knöpfe „Kennenlerngespräch buchen“ öffnen im Moment ein Formular (Name,
Hundeschule, Website oder Instagram, ungefähre Kundenzahl, Nachricht).

**Wichtig:** Das Formular verschickt noch nichts. Es zeigt nur eine
Erfolgsmeldung. Vor dem Livegang eine der beiden Möglichkeiten umsetzen:

1. **Calendly oder Cal.com:** In `src/config/site.ts` bei `bookingUrl` den Link
   eintragen, zum Beispiel `"https://cal.com/dein-name/kennenlernen"`. Dann
   öffnen alle Knöpfe diesen Link in einem neuen Tab und das Formular wird
   nicht mehr gezeigt.
2. **Formular behalten:** In `src/lib/booking.ts` in der Funktion
   `sendBookingRequest` die Daten an einen Formular-Dienst oder eine eigene
   Schnittstelle schicken. Die Stelle ist dort markiert.

## Fotos austauschen

Die Hundefotos sind Platzhalter von Unsplash.

1. Neues Foto unter demselben Dateinamen in `bilder-original/` ablegen
   (`wald.jpg`, `gruppe.jpg`, `welpe.jpg`, `leine.jpg`).
2. `npm run bilder` ausführen. Das Skript schneidet zu und erzeugt AVIF und
   WebP in mehreren Breiten in `public/bilder/`.
3. Den Bildtext (`fotoAlt`) in `src/content/texte.ts` anpassen.

Zuschnitt und Größen stehen oben in `scripts/bilder.mjs`.

### Bildquellen

Alle vier Fotos stammen vom Unsplash-Bildserver und stehen unter der
[Unsplash-Lizenz](https://unsplash.com/license) (kostenlos nutzbar, auch
gewerblich, Namensnennung nicht vorgeschrieben).

| Datei        | Verwendung                 | Quelle                                                              |
| ------------ | -------------------------- | ------------------------------------------------------------------- |
| `wald.jpg`   | Kopfbereich, App-Profilbild | `https://images.unsplash.com/photo-1524511751214-b0a384dd9afe`      |
| `gruppe.jpg` | „Was du bekommst“          | `https://images.unsplash.com/photo-1556866261-8763a7662333`         |
| `welpe.jpg`  | Sachkundenachweis          | `https://images.unsplash.com/photo-1600804340584-c7db2eacf0bf`      |
| `leine.jpg`  | Abschluss                  | `https://images.unsplash.com/photo-1530700131180-d43d9b8cc41f`      |

Die Namen der Fotografen ließen sich beim Erstellen nicht automatisch abrufen.
Wer sie nennen möchte, findet sie über die Bildersuche auf unsplash.com.

## Vorschau zum Weiterleiten (Claude-Artefakt)

`npm run artefakt` erzeugt im Ordner `artefakt/` eine eigenständige Fassung der
Seite, die als Artefakt auf claude.ai läuft und sich von dort teilen lässt.
Der Ordner wird nicht eingecheckt, er entsteht bei jedem Aufruf neu.

Die Fassung zeigt dieselbe Seite, mit vier Unterschieden:

- Impressum und Datenschutz sind Ansichten derselben Seite (`#impressum`,
  `#datenschutz`) statt eigener Adressen.
- Die Fotos liegen nur als WebP vor, nicht zusätzlich als AVIF.
- Im Erfolgsfenster des Formulars steht dazu, dass nichts gesendet wurde.
  Den Text findest du in `src/content/texte.ts` unter `vorschauHinweis`.
- Ein eingetragener Buchungslink (`bookingUrl`) öffnet sich wie auf der
  echten Seite in einem neuen Tab.

Nach Änderungen an Texten oder Design: `npm run artefakt` erneut ausführen und
das Artefakt neu hochladen lassen.

## Veröffentlichen auf Vercel

1. Den Code in ein GitHub-Repository legen (ist er bereits, im Ordner
   `landingpage`).
2. Auf <https://vercel.com> mit dem GitHub-Konto anmelden.
3. **Add New → Project** wählen und das Repository importieren.
4. Bei **Root Directory** den Ordner `landingpage` auswählen. Das ist nötig,
   weil die Seite in einem Unterordner des Repositorys liegt.
5. Als Framework erkennt Vercel **Next.js** von selbst. Alle anderen Felder
   leer lassen und auf **Deploy** klicken.

Nach etwa einer Minute ist die Seite unter einer Adresse wie
`dein-projekt.vercel.app` erreichbar. Jeder weitere Push auf den Hauptzweig
(`main`) veröffentlicht automatisch neu. Eine eigene Domain lässt sich im
Projekt unter **Settings → Domains** eintragen.

Weil die Seite statisch ist, läuft der Ordner `out/` auch auf jedem anderen
Webspace: `npm run build` ausführen und den Inhalt von `out/` hochladen.

**Vor dem Livegang prüfen:** Der kostenlose Vercel-Tarif heißt „Hobby“. Ob er
für eine gewerbliche Seite genutzt werden darf, steht in Vercels
Nutzungsbedingungen (Stichwort „Fair Use“, „commercial usage“). Das ließ sich
beim Erstellen dieser Anleitung nicht nachlesen. Falls der Tarif nur private
Nutzung erlaubt, kann die Seite ohne Änderung auf einen anderen Anbieter für
statische Seiten umziehen.

## Technik in Kürze

- Next.js (App Router) mit `output: "export"`, Tailwind CSS 4, TypeScript
- Schrift Figtree, beim Bauen heruntergeladen und von der eigenen Domain
  ausgeliefert (keine Anfrage der Besucher an Google)
- Handy-Mockups aus HTML und CSS, keine Bilddateien
- JavaScript im Browser nur für das Buchungsfenster; die aufklappbaren Fragen
  funktionieren ohne
