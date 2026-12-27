# Landingpage und App-Demo

In diesem Ordner liegen zwei Dinge:

1. **Landingpage** (`/`): einseitige Seite auf Deutsch mit einem einzigen Ziel:
   Hundetrainer und Hundeschulen buchen ein Kennenlerngespräch.
2. **App-Demo** (`/app` und `/trainer`): klickbarer Prototyp der App für
   Hundebesitzer und eine einfache Trainer-Ansicht, zum Herzeigen bei
   Hundetrainern. Mehr dazu im Abschnitt [App-Demo](#app-demo).

Gebaut mit Next.js und Tailwind CSS, als statische Seite exportierbar (kein
Server nötig).

## Lokal starten

Voraussetzung: [Node.js](https://nodejs.org) ab Version 20.9.

```bash
cd landingpage
npm install
npm run dev
```

Danach im Browser <http://localhost:3000> öffnen, die App-Demo unter
<http://localhost:3000/app>. Änderungen an Dateien erscheinen sofort.

Weitere Befehle:

| Befehl             | Was er tut                                                        |
| ------------------ | ----------------------------------------------------------------- |
| `npm run build`    | Baut die fertige Seite als reines HTML, CSS und JS nach `out/`    |
| `npm run vorschau` | Zeigt den gebauten Ordner `out/` lokal an (nach `npm run build`)  |
| `npm run bilder`   | Rechnet die Fotos aus `bilder-original/` neu in Web-Größen um     |
| `npm run artefakt` | Baut die Seite und erzeugt daraus die Vorschau-Fassung `artefakt/` |
| `npm run artefakt:demo` | Erzeugt App-Demo und Trainer-Ansicht als Fassung zum Weiterleiten (`artefakt-demo/`) |
| `npm run lint`     | Prüft den Code                                                    |

## Was du wo änderst

| Was                              | Wo                                                         |
| -------------------------------- | ---------------------------------------------------------- |
| **Markenname**                   | `src/config/site.ts`, Zeile `name`                         |
| **Buchungslink** (Calendly, Cal) | `src/config/site.ts`, Zeile `bookingUrl`                   |
| Beispiel-Hundeschule (Name, Farbe, Logo) | `src/config/partner.ts`, Eintrag `musterpfote`     |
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

## App-Demo

Klickbarer Prototyp zum Herzeigen. **Alles sind Beispieldaten im Code:** keine
Anmeldung, keine Zahlung, keine echte KI, kein Server. Was jemand in der Demo
eintippt oder abhakt, bleibt nur im Browser dieses Geräts.

| Adresse                 | Was                                                       |
| ----------------------- | --------------------------------------------------------- |
| `/app`                  | Die App für Hundebesitzer, im Namen der Hundeschule       |
| `/trainer`              | Die Übersicht für die Hundeschule                         |
| `/app?partner=<name>`   | Dieselbe App für eine andere Hundeschule (siehe unten)    |
| `/trainer?partner=<name>` | Dieselbe Übersicht für eine andere Hundeschule          |

Der Ablauf in der App: Willkommen → Hundeprofil in fünf Fragen → Gratis-Übung
zum gewählten Problem → Tagesplan. Unten liegt die Leiste mit Heute, Coach,
Fortschritt, Shop und Mehr. Abo und Einstellungen sind unter „Mehr“.

Zwei Helfer fürs Vorführen stehen unter **Mehr → Einstellungen**:

- **Beispielverlauf:** zeigt die App so, als wäre der Hund schon drei Wochen
  dabei (Serie, erledigte Übungen).
- **Demo zurücksetzen:** löscht Profil, Haken und Chat. Die Demo beginnt wieder
  beim Willkommen. Praktisch vor dem nächsten Termin.

### Neue Demo für eine Hundeschule anlegen

Alles steht in **einer** Datei: `src/config/partner.ts`. Beispiel für eine
Hundeschule „Waldpfote“:

1. Einen Block in der Liste `partner` ergänzen. Der Schlüssel vorne (hier
   `waldpfote`) ist der Name in der Adresse. Erlaubt sind Kleinbuchstaben,
   Ziffern und Bindestriche.

   ```ts
   waldpfote: {
     name: "Hundeschule Waldpfote",   // voller Name
     kurzname: "Waldpfote",           // für enge Stellen und unter dem App-Symbol
     trainer: "Anna",                 // Vorname, kommt in den Texten vor
     farbe: "#3f6b4f",                // Markenfarbe als Hex-Wert
     logo: "logos/waldpfote.svg",     // oder "" für das Platzhalter-Logo
   },
   ```

2. Das Logo (SVG oder PNG, am besten quadratisch) unter
   `public/logos/waldpfote.svg` ablegen. Ohne Logo `logo: ""` lassen, dann
   erscheint eine Pfote in der Markenfarbe.
3. Speichern und aufrufen: `/app?partner=waldpfote` und
   `/trainer?partner=waldpfote`.

Mehr ist nicht nötig. Aus der einen Farbe leitet die App ihre Töne selbst ab
(Knöpfe, helle Flächen, Textfarbe) und achtet darauf, dass Schrift darauf
lesbar bleibt. App-Symbol und die Angaben zum Installieren entstehen beim Bauen
automatisch aus Name, Farbe und Logo.

Als fertiges zweites Beispiel ist `beispielwiese` eingetragen
(`/app?partner=beispielwiese`). Welche Hundeschule ohne `?partner=…` erscheint,
legt `standardPartner` in derselben Datei fest. Jede Hundeschule hat ihren
eigenen Stand im Browser, die Demos kommen sich nicht in die Quere.

Ein Tippfehler in der Datei (fehlende Farbe, falscher Schlüssel) bricht mit
einer deutschen Fehlermeldung ab, die die Stelle nennt. Steht in der Adresse
ein Partner, den es nicht gibt, zeigt die App die Standard-Hundeschule und
einen Hinweis.

### Als App auf dem Handy ablegen

Die App kommt nicht in den App Store, sondern wird direkt von der Website
installiert. Die Demo lässt sich deshalb wie eine App auf den Startbildschirm
legen, mit Namen und Symbol der jeweiligen Hundeschule. Sie öffnet sich dann
ohne Browserleiste.

Beim ersten Öffnen im Browser zeigt die App oben den Hinweis **App
installieren**:

- **Android:** mit dem Knopf „Installieren“, sobald der Browser das anbietet
  (Chrome, Edge). Sonst nennt der Hinweis den Weg über das Browser-Menü („App
  installieren“ oder „Zum Startbildschirm hinzufügen“).
- **iPhone:** mit der kurzen Anleitung „Teilen“, dann „Zum Home-Bildschirm“.
  Einen Installieren-Knopf erlaubt Apple im Browser nicht.

Wer den Hinweis schließt oder die App installiert hat, sieht ihn nicht wieder.
Dieselbe Anleitung steht dauerhaft unter **Mehr**. In der installierten App
und in der Trainer-Ansicht erscheint der Hinweis nicht, in der
Artefakt-Fassung auch nicht, weil sich von dort nichts installieren lässt.

Dafür muss die Seite im Internet unter `https://` erreichbar sein (siehe
[Veröffentlichen auf Vercel](#veröffentlichen-auf-vercel)). Die Demo braucht
eine Internetverbindung, einen Offline-Modus hat sie nicht.

### Inhalte der Demo ändern

| Was                                   | Wo                              |
| ------------------------------------- | ------------------------------- |
| Hundeschulen (Name, Farbe, Logo)      | `src/config/partner.ts`         |
| Übungen, Tagespläne, Varianten        | `src/demo/inhalte/uebungen.ts`  |
| Fragen im Hundeprofil, Lebensphasen   | `src/demo/inhalte/profil.ts`    |
| Fragen und Antworten des Coachs       | `src/demo/inhalte/coach.ts`     |
| Produkte, Preise, Abo-Stufen          | `src/demo/inhalte/angebot.ts`   |
| Zahlen der Trainer-Ansicht            | `src/demo/inhalte/trainer.ts`   |
| Die Bildschirme selbst                | `src/demo/bildschirme/`         |

### App-Demo zum Weiterleiten (Claude-Artefakt)

`npm run artefakt:demo` erzeugt im Ordner `artefakt-demo/` zwei eigenständige
Fassungen, `app/` und `trainer/`. Sie laufen als Artefakt auf claude.ai und
lassen sich von dort als Link teilen und am Handy öffnen. Für eine andere
Hundeschule: `npm run artefakt:demo -- beispielwiese`.

Unterschiede zur Website: Die Hundeschule steht fest (kein `?partner=…`), es
gibt keine Installation als App und keinen Link zwischen App und
Trainer-Ansicht.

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
- App-Demo (`src/demo`): läuft ganz im Browser, der Stand liegt in
  `localStorage`, die Bildschirme wechseln über `#…` in der Adresse (so bleibt
  `?partner=…` erhalten und die Zurück-Taste des Handys funktioniert)
- App-Symbole und Manifest je Hundeschule erzeugt
  `src/app/partner/[id]/[datei]/route.ts` beim Bauen
