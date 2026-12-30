# Frühtour – Bauplan für den Prototyp

Fahrer-Werkzeug für die Nacht: Ausfahrliste fotografieren (oder als Screenshot/PDF laden), die App liest die Stopps aus, führt Stopp für Stopp durch die Tour und übergibt die Navigation an Google Maps. Eigenständiges Testprojekt, kein Bezug zur Lieferdienst-Demo im Nachbarordner.

Verbindlich für alle, die daran bauen. Erst Abschnitt 1–5 lesen, dann den eigenen Teil in 6.

## 1. Was die App können muss

1. **Einlesen.** Fotos, Screenshots oder ein PDF der Ausfahrliste hinzufügen (mehrere Seiten). Claude liest daraus Tour, Datum, Bäckerei, Summenliste und alle Stopps mit Nummer, Adresse, Ablagehinweis, Name, PLZ/Ort, Vermerk „NEU“ und Artikeln. Ohne Claude: Stopps von Hand eingeben. Zum Ausprobieren: eine Beispiel-Tour laden.
2. **Prüfen.** Die gelesenen Stopps als Liste; Kontrolle gegen die Summenliste im Kopf der Liste (Stück je Artikel) und auf fehlende Stoppnummern; jeden Stopp bearbeiten; Reihenfolge wie auf der Liste, einzeln verschiebbar, dazu „Reihenfolge vorschlagen“ (Claude, grob nach Orten, mit Start bei der Bäckerei und Ende nahe der Heimadresse).
3. **Packen** (bei der Bäckerei). Ladeliste (Summen) zum Abhaken und Sackerl je Stopp zum Abhaken.
4. **Fahren.** Immer der nächste Stopp groß: Nummer, Adresse, Ort, Name, Ablagehinweis, Artikel wie am Zettel, Zugangshilfe. Ein Tipp „Zugestellt & weiter“ verbucht und öffnet die Navigation zum nächsten Stopp. Alternativ 10er-Etappen für Google Maps. Problem melden, Rückgängig, Vorlesen, Bildschirm bleibt an.
5. **Fertig.** Zusammenfassung, Heimfahrt, Tour abschließen.
6. **Zugangshilfen.** Je Adresse Notiz, Code, Fotos und ein Navigationspunkt; bleiben über Touren hinweg erhalten und hängen sich an neue Listen automatisch an.
7. **Einstellungen.** Name, Startadresse (Bäckerei), Heimadresse, Navigations-App (Google Maps, Apple Karten, Waze), Vorlesen, Darstellung (Automatisch nach Uhrzeit, Hell, Dunkel), Lieferschluss werktags/Wochenende.

Ablauf einer Nacht: von zu Hause zur Bäckerei (Navigation zur Startadresse) → Liste einlesen und prüfen → packen → Stopps fahren → nach Hause (Navigation zur Heimadresse).

## 2. Technische Regeln

- Kein Build-Schritt. Klassische Skripte, Namensraum `window.App`, Preact + htm aus `js/vendor/htm-preact.umd.js` (global `htmPreact`). Jede Datei eine IIFE auf `globalThis`. Logikdateien (`model`, `maps`, `extract` ohne Bildteil, `store`) laufen auch in Node.
- `index.html` ist ein Artefakt-Fragment: kein `<!doctype>`, `<html>`, `<head>`, `<body>`. Oben `<title>Frühtour</title>`, `<meta name="claude:viewport-fit-sides" content="cover">`, Font-Link, CSS-Link; dann `<div id="app"></div>`; dann Skripte. Lokale Vorschau über `tools/serve.mjs`.
- Die Seite läuft in einem gesperrten Rahmen: keine externen Requests (`fetch` nur auf eigene Dateien), kein `eval`, kein `alert/confirm/prompt`, kein `window.open`, keine Downloads, keine iframes. Externe Seiten nur als echte Links `<a href target="_blank" rel="noopener">`. Web Worker nur aus eigenen Dateien.
- Plattform-Fähigkeiten gibt es nur über `await claude.use(name)`; das Ergebnis kann `null` sein, `window.claude` kann ganz fehlen. **Jede Funktion muss ohne sie brauchbar bleiben.** Die Typdefinitionen sind maßgeblich und vor dem Schreiben zu lesen: `/tmp/claude-0/bundled-skills/2.1.334/9fceee34d6094f18a3616bbf8b1db8b9/artifact-capabilities/0.2.100/` mit `claude.d.ts`, `sample.d.ts`, `db.d.ts`, `assets.d.ts`, `tts.d.ts`, `user.d.ts`. Nie `window.claude.<name>` lesen, nie in Schleifen oder Timern Claude fragen, Fehler nach `code` behandeln, Werte aus Claude, der Datenbank oder von anderen Nutzern nur als Text setzen (nie als HTML).
- Erklärt werden beim Veröffentlichen: `sample` mit Bildern, `db`, `user`, `assets` (Upload auch für Mitwirkende), `tts`.
- Speicherung: Die Tour und die Einstellungen liegen **nur auf dem Gerät** (`localStorage`, Schlüssel `fruehtour-v1`; Fotos ohne `assets` in IndexedDB). Die Tour enthält Kundendaten und wird nie in die gemeinsame Datenbank geschrieben. Nur Zugangshilfen gehen in `db` (Sammlung `hilfen`, für alle sichtbar, die die Seite nutzen dürfen), mit lokalem Zwischenspeicher. Jeder Zugriff auf `localStorage`/IndexedDB in try/catch; nach jeder Aktion sichern, beim Laden nahtlos an der alten Stelle weitermachen (das Handy kann die Seite im Hintergrund neu laden).
- Keine echten Kundendaten im Code, in Beispielen oder Tests. Alle Namen und Adressen der Beispiel-Tour sind erfunden.
- Deutsch (Österreich), Anrede „du“ (Kollegen-Werkzeug), kurze Sätze, keine Emojis als Icons.
- Kein `git commit`, kein `git push` durch Agenten. Fremde Dateien nicht ändern.

## 3. Dateien

```
fruehtour/
  index.html, css/app.css                         B
  js/vendor/htm-preact.umd.js, pdf.min.js, pdf.worker.min.js   vorhanden bzw. A legt pdf.js ab
  js/lib.js                                       B   App.lib = htmPreact
  js/model.js      A   Datenformen, Normalisierung, Prüfungen, Beispiel-Tour
  js/maps.js       A   Navigations-Links
  js/platform.js   A   Claude-Fähigkeiten mit Rückfallebenen
  js/extract.js    A   Bilder/PDF vorbereiten, Claude fragen, Seiten zusammenführen
  js/store.js      A   Zustand, Aktionen, Persistenz
  js/ui.js         B   Bausteine
  js/views.js (ggf. geteilt in views-*.js)   B   Bildschirme
  js/app.js        B   Start, Gerüst, Darstellung
  tools/serve.mjs, shot.mjs, smoke.mjs   B (Vorlage: ../fruehstuecksdienst-demo/tools)
  tools/test-core.mjs, tools/mock-claude.js   A
```
Skript-Reihenfolge: vendor → lib → model → maps → platform → extract → store → ui → views → app. B legt `index.html` mit allen Dateien an; A legt für B keine Dateien an und umgekehrt.

## 4. Vertrag zwischen Logik (A) und Oberfläche (B)

### 4.1 Zustand `App.store.getState()`
```js
{
  settings: { name:'', start:{ label:'', address:'' }, home:{ address:'' }, navApp:'google'|'apple'|'waze',
              speak:false, theme:'auto'|'light'|'dark', deadline:{ weekday:'06:30', weekend:'08:30' }, setupDone:false },
  screen: 'start'|'einlesen'|'pruefen'|'packen'|'fahren'|'fertig'|'hilfen'|'einstellungen',
  import: { pages:[ { id, kind:'image'|'pdf-page', name, thumbUrl, status:'wartet'|'liest'|'fertig'|'fehler', found:0, error:'' } ],
            running:false, error:'', progress:'' },
  tour: null | {
    id, title, date /* 'YYYY-MM-DD' */, depot, km, partner, sample:false,
    totals: [ { name, qty } ],
    stops: [ { id, no /* Nummer auf der Liste */, address /* 'Musterweg 3' */, plz, city, name, note, isNew,
               items:[ { name, qty, packed:false } ], unsure:'', cut:false,
               status:'open'|'done'|'problem', doneAt:null, problem:'', helpKey } ],   // Reihenfolge im Array = Fahrreihenfolge
    phase: 'pruefen'|'packen'|'fahren'|'fertig', mode:'einzeln'|'etappen', etappeStart: null /* Index des ersten Stopps der laufenden Etappe */,
    load: { [produktSchluessel]: true }, startedAt:null, finishedAt:null,
    suggestion: null | { order:[stopId…], reason:'', moved:0 }, readTier:'default'|'complex', history:[ /* für Rückgängig */ ]
  },
  helps: { [helpKey]: { text:'', code:'', navPoint:null|{ lat, lng }, photos:[ { id, url, caption } ], updatedAt, by:'' } },
  caps: { sample:false, images:false, maxImages:0, db:false, assets:false, tts:false, user:false, ready:false },
  lastTour: null | { date, title, stops, done, problems, startedAt, finishedAt }
}
```
`App.useStore()` liefert den Zustand und rendert bei jeder Änderung neu.

### 4.2 Aktionen `App.actions`
- Einstellungen: `setSettings(patch)`, `go(screen)`.
- Einlesen: `importAdd(fileList)` (Bilder und PDF; PDF-Seiten werden zu Bildern), `importRemove(pageId)`, `importRun()` (async; setzt Status je Seite, legt bei Erfolg die Tour an und wechselt zu `pruefen`), `importCancel()`, `reread('complex')`, `loadSampleTour()`, `newEmptyTour()`.
- Prüfen: `updateStop(id, patch)`, `addStop(afterId)`, `removeStop(id)`, `moveStop(id, -1|1)`, `setItem(stopId, index, { name, qty })`, `addItem(stopId)`, `removeItem(stopId, index)`, `suggestOrder()` (async), `applySuggestion()`, `dismissSuggestion()`, `resetOrder()` (zurück zur Listen-Reihenfolge).
- Packen: `setPhase(phase)`, `togglePacked(stopId, index)`, `packAll(stopId, bool)`, `toggleLoad(key)`.
- Fahren: `markDone(stopId)`, `markProblem(stopId, reason)`, `reopen(stopId)`, `undo()`, `setMode(mode)`, `startEtappe()`, `finishTour()`, `discardTour()`.
- Zugangshilfen: `saveHelp(key, patch)`, `addHelpPhoto(key, file, caption)` → `{ ok, reason }`, `removeHelpPhoto(key, photoId)`, `removeHelp(key)`.
- `speak(text)`, `stopSpeaking()`.

### 4.3 Selektoren `App.sel`
`currentStop(tour)` · `nextStop(tour)` (der übernächste offene) · `progress(tour)` → `{ total, done, problems, open }` · `pieces(stop)` · `tourPieces(tour)` · `totalsCheck(tour)` → `{ hasTotals, ok, rows:[ { name, list, read, diff } ] }` · `gaps(tour)` → fehlende Stoppnummern · `fullAddress(stop)` → „Musterweg 3, 5300 Hallwang, Österreich“ · `navUrl(state, stop)` · `navUrlTo(state, 'start'|'home')` · `etappe(state)` → `{ index, count, from, to, stops, url, done, nextFrom }` (je 10 Stopps) · `eta(state)` → `{ avgMin, finishAt, deadline, late }` (ab 3 erledigten Stopps) · `helpFor(state, stop)` · `speakText(state, stop)` · `packProgress(tour)` · `loadList(tour)` → `[ { key, name, qty, checked } ]` · `itemsText(stop)`.

### 4.4 Navigation (`js/maps.js`)
- Google: `https://www.google.com/maps/dir/?api=1&destination=<Ziel>&travelmode=driving&dir_action=navigate`; Etappe zusätzlich `&waypoints=<a|b|…>` (höchstens 9 Zwischenziele + Ziel = 10 Stopps). Ziel ist die volle Adresse (URL-kodiert) oder `lat,lng`, wenn die Zugangshilfe einen Navigationspunkt hat.
- Apple Karten: `https://maps.apple.com/?daddr=<Ziel>&dirflg=d`. Waze: `https://waze.com/ul?q=<Ziel>&navigate=yes` bzw. `ll=<lat>,<lng>`. Etappen gibt es nur mit Google Maps.

### 4.5 Einlesen mit Claude (`js/extract.js`)
- Bilder vor dem Senden drehen (EXIF) und auf höchstens 2400 px lange Kante bringen. Die Plattform verkleinert jedes Bild auf rund 1,2 Megapixel; eine Seite wird deshalb in zwei überlappende Hälften geteilt (oben 0–58 %, unten 42–100 %) und beide in einem Aufruf geschickt, wenn `limits().images.maxCount ≥ 2`, sonst die ganze Seite. Ein Aufruf je Seite, nacheinander, nur auf Tipp des Nutzers; nie automatisch wiederholen.
- `sample.json(prompt, { images, modelTier, signal, onText, cache:false })`. Fortschritt aus dem Strom: Anzahl bereits erkannter Stopps.
- Auftrag an Claude (deutsch, in der Datei als Konstante): Aufbau der Ausfahrliste erklären (Kopf mit Tour, Logistikpartner, Datum, Seite, Kommissionierzone/Bäckerei, km; auf Seite 1 eine mehrspaltige Summenliste „Menge Artikel“; danach nummerierte Stopps zwischen gestrichelten Linien: links Nummer, Straße und Hausnummer, darunter optional ein Ablage- oder Weghinweis über ein bis zwei Zeilen; rechts „Nachname, Vorname“, darunter „A-PLZ Ort“, kann umbrechen; optional der Vermerk NEU; darunter Artikel als „Menge Artikel“ in mehreren Spalten, Namen können umbrechen, z. B. „Dämpfi- Stangerl“ = „Dämpfi-Stangerl“). Handschriftliche Häkchen und Striche ignorieren. Nichts erfinden, Unsicheres im Feld `unsicher` nennen, am Bildrand abgeschnittene Stopps mit `abgeschnitten:true` ausgeben. Nur JSON:
  `{"seite":1,"tour":"","datum":"TT.MM.JJ","partner":"","depot":"","km":0,"summen":[{"menge":15,"artikel":"Semmel"}],"stopps":[{"nr":1,"adresse":"","hinweis":"","name":"","plz":"","ort":"","neu":false,"artikel":[{"menge":1,"artikel":""}],"unsicher":"","abgeschnitten":false}]}`
- Zusammenführen: Stopps aller Seiten nach `nr`; doppelte (über Seiten oder Hälften geschnitten) vereinen und zur Prüfung markieren. Danach `totalsCheck` und `gaps`.
- Reihenfolge-Vorschlag: ein Text-Aufruf mit Startadresse, Heimadresse und den Stopps (Nummer, Adresse, PLZ, Ort). Antwort `{"reihenfolge":[nr…],"grund":""}`; nur annehmen, wenn es genau eine Umordnung aller Stopps ist. Regel im Auftrag: Stopps eines Orts zusammenhalten, in der Nähe der Startadresse beginnen, nahe der Heimadresse enden, die Listen-Reihenfolge innerhalb eines Orts beibehalten.
- Fehlertexte für Menschen je `code` (z. B. `not_granted`: „Ohne Freigabe kann Claude die Liste nicht lesen. Du kannst die Stopps von Hand eingeben.“; `rate_limited`: „Claude ist gerade ausgelastet oder dein Kontingent ist erschöpft. Versuch es später nochmal.“; `image_rejected`, `invalid_json`, `refused`, sonst allgemein).

### 4.6 Zugangshilfen
`helpKey` = Adresse + PLZ, klein geschrieben, Umlaute und ß aufgelöst, ohne Leer- und Sonderzeichen. Beim Anlegen einer Tour hängt sich eine vorhandene Hilfe automatisch an. Fotos: im Browser auf höchstens 1280 px verkleinert; mit `assets` hochgeladen (URL in der Hilfe), sonst lokal in IndexedDB. Höchstens 4 Fotos je Adresse.

## 5. Gestaltung

**Idee „Armaturenbrett“.** Ein Werkzeug für die Nacht im Auto: wenig, groß, eindeutig. Der Anker ist die Stoppnummer als großes Schild. Bernstein als einzige Akzentfarbe (wie Instrumentenbeleuchtung, nachts gut sichtbar, blendet nicht). Kein Schmuck, keine Karten-Stapel, keine Verläufe. Alles Wichtige im Daumenbereich unten.

Darstellung: `auto` = dunkel von 19:00 bis 07:00, sonst hell; `light`/`dark` fest. Umsetzung: `document.documentElement.dataset.appTheme = 'dark'|'light'`; `:root` trägt die hellen Werte, `:root[data-app-theme="dark"]` die dunklen samt `color-scheme: dark`, `:root[data-app-theme="light"]` erzwingt hell. Zusätzlich die üblichen Blöcke für `prefers-color-scheme: dark` (mit `:root:not([data-theme="light"]):not([data-app-theme])`) und `:root[data-theme="dark"]:not([data-app-theme])`, damit die Seite vor dem ersten Skriptlauf stimmt. `body` hat immer einen eigenen Hintergrund aus den Tokens.

```
Token          hell        dunkel
--bg           #F3F5F7     #0F1317
--surface      #FFFFFF     #181E24
--surface-2    #E8ECF0     #212A32
--ink          #111920     #F1F4F6
--muted        #55626E     #9AA7B3
--line         #D3DAE1     #2D3742
--accent       #FFB020     #FFB020     Hauptknopf, Stoppschild
--accent-ink   #1C1300     #1C1300     Text auf Akzent
--accent-text  #8F5600     #FFC457     Akzent als Text
--ok           #17804F     #4CC38A
--ok-soft      #DCF2E6     #14342A
--warn         #8F5500     #F2B552
--warn-soft    #FCEBCB     #3A2B0E
--bad          #BF3A2F     #FF7A6E
--bad-soft     #FADFDC     #43201D
--info         #1F5FA8     #7DB8FF
--info-soft    #DEE9F8     #172A45
```
Schrift: `--font-head: "Barlow Semi Condensed", "Barlow", system-ui, sans-serif` (Adressen, Nummern, Überschriften; 600–700), `--font-body: "Barlow", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`. Ziffern tabellarisch. Font-Link: `https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Semi+Condensed:wght@500;600;700&display=swap`.
Größen: Fließtext 17 px; Adresse des aktuellen Stopps 30–34 px; Artikelzeilen 20 px mit fester Mengen-Spalte („3 × Buttercroissant“); Hauptknopf 64 px hoch über die volle Breite; alle Tippflächen mindestens 48 px. Radien: Bedienelemente 12 px, Flächen 16 px.
Seitenregeln: Gutter `padding-left: max(16px, env(safe-area-inset-left, 0px))` (rechts ebenso) am Innenwrapper; feste Leiste unten mit `padding-bottom: env(safe-area-inset-bottom, 0px)`; Kopfleiste `position: sticky; top: env(safe-area-inset-top, 0px)` plus `body::before`-Band; `height:100%` statt `100vh`; nie horizontales Scrollen bei 360–430 px. Ab 720 px bleibt die App eine zentrierte Spalte (max. 520 px).

## 6. Arbeitsteile

### A – Logik
`model.js`, `maps.js`, `platform.js`, `extract.js`, `store.js`, `tools/test-core.mjs`, `tools/mock-claude.js`, dazu pdf.js (Version 3.11.174, klassische Dateien `build/pdf.min.js` und `build/pdf.worker.min.js` aus dem npm-Paket `pdfjs-dist@3.11.174`) nach `js/vendor/`; es wird erst geladen, wenn ein PDF gewählt wird.
- `App.platform`: einmaliges, nicht blockierendes Erkunden der Fähigkeiten (`caps` im Zustand, `ready` nach spätestens 10 s); `ask.json(prompt, opts)`; `speak` (Fähigkeit `tts`, sonst `speechSynthesis`, sonst still); Zugangshilfen in `db` (Sammlung `hilfen`, ein Dokument je `helpKey`, `onSnapshot` einmal) mit lokalem Zwischenspeicher; Fotos über `assets` oder IndexedDB; Bildschirm-Wachhalten (`navigator.wakeLock`, Ablehnung hinnehmen).
- Beispiel-Tour: 14 erfundene Stopps in mehreren Orten, mit Hinweisen, einem „NEU“, einer Summenliste, die genau zu den Stopps passt, und zwei vorbereiteten Zugangshilfen.
- `tools/mock-claude.js`: ein `window.claude`-Ersatz nur für Tests (wird vom Test-Werkzeug vor den Seitenskripten eingespielt, nie von `index.html` geladen): `sample`/`sample.json`/`limits` mit fester Antwort passend zu einer erfundenen Test-Liste, `db` im Speicher, `assets`, `tts`, `user`.
- `tools/test-core.mjs` (Node): Normalisierung und `helpKey`; `totalsCheck` (passend und mit Abweichung); `gaps`; Zusammenführen zweier Seiten mit einem geteilten Stopp; Navigations-Links (Einzelziel, Etappe mit genau 9 Zwischenzielen, Navigationspunkt, Apple, Waze); Etappen-Grenzen bei 23 Stopps; `markDone`/`undo`/`markProblem`; `eta`; Persistenz-Rundlauf; Annahme und Ablehnung eines Reihenfolge-Vorschlags.
- Zusätzlich eine erfundene Test-Liste im Aufbau der echten Ausfahrliste als HTML erzeugen, mit Playwright als PNG rendern (nur im Scratchpad) und selbst mit dem Read-Werkzeug ansehen: Der Auftragstext aus `extract.js` muss an diesem Bild nachvollziehbar zum erwarteten JSON führen. Ergebnis im Bericht nennen.

### B – Oberfläche
`index.html`, `css/app.css`, `js/lib.js`, `js/ui.js`, `js/views*.js`, `js/app.js`, `tools/serve.mjs`, `shot.mjs`, `smoke.mjs`.
- **Start:** ohne Tour: großer Knopf „Liste einlesen“, darunter „Stopps von Hand eingeben“ und „Beispiel-Tour laden“; beim ersten Mal zwei Felder für Start- und Heimadresse (überspringbar); „Zur Bäckerei navigieren“, sobald eine Startadresse da ist. Mit Tour: Karte „Tour fortsetzen“ mit Fortschritt. Letzte Tour als kleine Zeile.
- **Einlesen:** Dateien wählen (Kamera, Fotos, PDF: `<input type="file" accept="image/*,application/pdf" multiple>`, daneben ein zweiter Knopf mit `capture="environment"` für die Kamera), Seiten als Vorschaubilder mit Entfernen; Hinweis in einem Satz, dass die Bilder zum Auslesen an Claude gehen und die Tour auf dem Gerät bleibt; „Auslesen“ mit Fortschritt je Seite („Seite 2 von 3 · 7 Stopps erkannt“) und „Abbrechen“; klare Fehlertexte; ohne Claude nur Handeingabe und Beispiel.
- **Prüfen:** Kopf mit Tour, Datum, Stopps, Stück; Kontrollzeile („Summen stimmen: 95 von 95 Stück“ bzw. Abweichungen je Artikel und fehlende Stoppnummern, mit „Genauer lesen“); Stoppliste kompakt (Nr., Adresse, Ort, Name, Stück; Markierung bei `unsure`/`cut`); Stopp antippen → Bearbeiten im Sheet (alle Felder, Artikel mit Menge); Verschieben mit ▲▼; „Reihenfolge vorschlagen“ mit Vorschau (was sich ändert, Begründung, Übernehmen/Verwerfen) und „Wie auf der Liste“; unten „Weiter zum Packen“ und „Gleich losfahren“.
- **Packen:** Umschalter „Ladeliste | Sackerl“. Ladeliste: Artikel mit Summe, große Abhak-Zeilen. Sackerl: je Stopp Nummer, Adresse, Artikel zum Abhaken, „Alles gepackt“. Fortschritt oben, unten „Tour starten“.
- **Fahren:** Kopf: „Stopp 5 von 19“, Fortschrittsbalken, Uhrzeit, voraussichtliches Ende gegen Lieferschluss (ab 3 Stopps), Knopf „Liste“. Stoppkarte wie in Abschnitt 5. Zugangshilfe sichtbar (Fotos antippbar groß), „Hilfe ergänzen“. Leiste unten: „Zugestellt & weiter“ als echter Link zur Navigation des nächsten Stopps, der zugleich verbucht; beim letzten Stopp „Zugestellt · Tour fertig“. Zweite Reihe: „Navigation“ (zum aktuellen Stopp), „Problem“, „Vorlesen“. Umschalter „Einzeln | 10er-Etappe“: in Etappen zeigt ein Band „Etappe 2 · Stopps 11–20“ mit „In Google Maps öffnen“, der Hauptknopf heißt „Zugestellt“ (ohne Navigation), nach dem letzten Stopp der Etappe „Nächste Etappe starten“. „Liste“ öffnet alle Stopps mit Status; erledigte lassen sich wieder öffnen. Nach jeder Aktion ein kurzer Hinweis mit „Rückgängig“. Wenn die Seite wieder sichtbar wird und Vorlesen an ist, den aktuellen Stopp einmal vorlesen. Bildschirm wachhalten.
- **Fertig:** erledigt, Probleme, Dauer; „Nach Hause navigieren“; „Tour abschließen“ (löscht die Kundendaten der Tour vom Gerät, behält nur die Zusammenfassung); „Neue Liste“.
- **Zugangshilfen:** Liste aller gespeicherten Adressen mit Suche, Bearbeiten, Löschen; Hinweis, dass sie für alle sichtbar sind, die diese Seite nutzen dürfen.
- **Einstellungen:** wie in Abschnitt 1 Punkt 7, dazu „Alle Daten auf diesem Gerät löschen“ mit Rückfrage auf der Seite.
- Werkzeuge wie im Nachbarprojekt; `shot.mjs`/`smoke.mjs` können mit `--mock` den Claude-Ersatz aus `tools/mock-claude.js` einspielen und mit `--eval` Zustände herstellen.
- Selbst ansehen (Read): Start, Einlesen mit zwei Seiten, Prüfen (mit Abweichung), Packen, Fahren (Stopp mit Zugangshilfe; Etappen-Modus), Liste, Fertig, Einstellungen – jeweils 390 × 844 dunkel, die wichtigsten auch hell und bei 360 px Breite.

## 7. Abnahme
`node tools/test-core.mjs` grün; `node tools/smoke.mjs --mock` ohne Fehler und ohne horizontales Scrollen; die Beispiel-Tour lässt sich per Skript von Start bis Fertig durchspielen; ohne `window.claude` startet die Seite fehlerfrei und bietet Handeingabe und Beispiel an. Abschlussbericht kurz: was fertig ist, was offen blieb, was vom anderen Teil fehlt.

## 8. Runde 2 – Navigation ab Stopp 1, Produktbilder, Admin-Bereich, Kilometer und Verdienst

Rückmeldung aus dem ersten Test: (1) beim ersten Stopp öffnet sich keine Navigation, erst ab dem zweiten; (2) neue Fahrer kennen die Produkte nicht – Produktbild beim Antippen; (3) Fotos und Wegbeschreibungen sollen zentral in einer Kundenkartei gepflegt werden und allen Fahrern automatisch erscheinen, Probleme der Fahrer sollen beim Admin ankommen, dazu oben ein Umschalter in einen Admin-Bereich; (4) am Ende der Tour Kilometer und Netto-Verdienst (Vergütung je Stück, Mindestbetrag je Tour).

Abschnitte 1–7 gelten weiter. Wo Abschnitt 8 etwas anderes sagt, gilt Abschnitt 8.

### 8.1 Rollen und was die Plattform erlaubt

- **Admin** ist, wer das Artefakt besitzt oder bearbeiten darf: `caps.isAdmin = isOwner() || canEdit()` (Fähigkeit `user`, beides ohne Deklaration lesbar). `caps.isOwner` zusätzlich.
- **Zentral schreiben** dürfen nur Besitzer, Bearbeiter und Mitwirkende aus der Organisation des Besitzers. Wer von außen mit einem eigenen (auch kostenlosen) Konto kommt, liest zentrale Daten nur. `caps.canWrite = await user.can('data.write')` ist `true`, `false` oder `null` (unbekannt: versuchen). Lehnt die Plattform ein korrektes Schreiben mit `invalid_argument` ab, setzt die Logik `caps.writeRefused = true` und versucht es in diesem Besuch nicht mehr. `sel.mayWrite(state)` = `caps.db && caps.canWrite !== false && !caps.writeRefused`.
- Zentrale Daten werden nur gelesen, wenn jemand angemeldet ist. **Alles muss auch ohne `db` funktionieren** (dann nur auf dem Gerät).
- Sammlungen und Regeln (werden beim Veröffentlichen erklärt, nicht im Code):

| Pfad | Inhalt | lesen | schreiben |
|---|---|---|---|
| `hilfen/<helpKey>` | Kundenkartei (Zugangshilfen) | alle | Mitwirkende und höher |
| `produkte/<productKey>` | Produktkatalog | alle | Admin |
| `config/app` | zentrale Vorgaben | alle | Admin |
| `meldungen/<fahrerKey>` | Problem-Meldungen, ein Dokument je Fahrer | Admin; jeder sein eigenes | Admin; jeder sein eigenes |

  Regeln: `{path:"produkte",write:"admin"}`, `{path:"config",write:"admin"}`, `{path:"meldungen",read:"admin",write:"admin"}`, `{path:"meldungen/{self}",read:"interact",write:"interact"}`. `fahrerKey` ist deshalb genau `await user.id()`; hat ein Admin keine Kennung, eine zufällige Gerätekennung (`localStorage['fruehtour-device']`).
- Die Tour selbst bleibt auf dem Gerät. In `meldungen` stehen je Problem Datum, Tour, Stoppnummer, Adresse, Name, Grund und Fahrername – das ist gewollt und nur für Admins lesbar.
- `db`-Regeln aus `db.d.ts` beachten: `update()` verlangt ein vorhandenes Dokument und führt verschachtelte Objekte zusammen (Felder löschen geht nur über `set()` mit dem ganzen Dokument); je Dokument ein Schreibvorgang nach dem anderen; genau ein `onSnapshot` je Sammlung/Dokument, nie aus dem Rendern heraus.

### 8.2 Zustand (Ergänzungen)

```js
settings: { …, pay: { perPiece: null, minPerTour: null } }      // null = zentrale Vorgabe verwenden
screen:   … | 'admin' | 'produkte' | 'fahrtenbuch'              // 'hilfen' bleibt und heißt in der Oberfläche „Kundenkartei“
adminTab: 'meldungen' | 'kartei' | 'produkte' | 'zentral'
caps:     { …, isAdmin:false, isOwner:false, canWrite:null, writeRefused:false }
tour:     { …, kmDriven: null /* vom Fahrer eingegeben */, etappeNav: null /* id des ersten Stopps der zuletzt in Maps geöffneten Etappe */ }
stop:     { …, navAt: null /* ms: Navigation zu diesem Stopp wurde aus der App gestartet */,
               report: null | { id, sent: true|false } }
helps[key]:    { …, label, address:'', plz:'', city:'', name:'' /* nur wenn ein Admin ihn einträgt */ }
products: { [productKey]: { name, text:'', thumb:'' /* kleine data:-URL, ca. 128 px */, photos:[ { id, url, caption, kind } ], updatedAt, by } }
central:  null | { start:{ label:'', address:'' }, pay:{ perPiece:null, minPerTour:null }, contact:{ whatsapp:'' }, updatedAt, by }
reports:  [ { id, owner /* fahrerKey */, at, date, tour, no, label, name, helpKey, reason, by, status:'offen'|'erledigt', doneAt:null, sample:false /* aus einer Beispiel-Tour */ } ]  // nur bei Admins gefüllt, neueste zuerst
reportsState: 'aus' | 'laedt' | 'bereit' | 'fehler'
history:  [ { id, date, title, stops, done, problems, pieces, km, minutes, earned, startedAt, finishedAt } ]   // neueste zuerst, höchstens 120, ohne Kundendaten
```
`lastTour` bleibt bestehen (= jüngster Eintrag). Alte gespeicherte Stände ohne die neuen Felder müssen sauber laden (fehlende Felder ergänzen; aus einem alten `lastTour` wird der erste `history`-Eintrag).

### 8.3 Aktionen (Ergänzungen)

- **Navigation:** `markNav(stopId)` · `startDriving()` (Phase und Bildschirm `fahren`; setzt `navAt` beim ersten offenen Stopp, im Etappen-Modus stattdessen `etappeNav`) · `markDoneNav(stopId)` (wie `markDone`, setzt zusätzlich `navAt` beim dann nächsten offenen Stopp) · `markEtappeNav()` · `startEtappe()` bleibt. `reopen(stopId)` löscht `navAt`. `undo()` stellt `navAt` und `report` des Stopps wieder her.
- **Meldungen:** `markProblem(stopId, reason)` legt zusätzlich `stop.report = { id, sent:false }` an und schickt die Meldung los (ein Versuch); das Ergebnis setzt `sent`. `undo()`/`reopen()` eines Problem-Stopps ziehen die Meldung zurück. `retryReports()` → `Promise<{ sent, failed }>`: ein weiterer Versuch für alle nicht gesendeten Meldungen der Tour; läuft automatisch genau einmal, wenn die Fähigkeiten bereit sind, und einmal bei `finishTour()`, sonst nur auf Tipp. Admin: `resolveReport(owner, id, done)` · `removeReport(owner, id)`. Der Admin-Abruf startet von selbst, sobald `caps.isAdmin && caps.db` (ein `onSnapshot` auf `meldungen`).
- **Produkte** (nur Admin, sonst `{ ok:false, reason:'forbidden' }`): `saveProduct(key, { name, text })` · `addProductPhoto(key, file)` → `{ ok, reason }` (höchstens 3 Fotos, lange Kante höchstens 1000 px; aus dem ersten Foto entsteht `thumb`) · `removeProductPhoto(key, photoId)` · `removeProduct(key)`.
- **Kundenkartei:** `saveHelp(key, patch)` nimmt zusätzlich `address`, `plz`, `city`, `name` · `createHelp({ address, plz, city, name })` → `{ ok, key, existed }` (bildet `helpKey` und `label` „Straße 1, PLZ Ort“).
- **Zentrale Vorgaben** (nur Admin): `saveCentral(patch)` → `Promise<boolean>`.
- **Kilometer/Fahrtenbuch:** `setKm(zahl | null)` · `discardTour()` schreibt die Zusammenfassung jeder echten (nicht Beispiel-)Tour, die gestartet wurde, nach `history` · `removeHistory(id)`.
- **Admin-Ansicht:** `setAdminTab(tab)`; Umschalten über `go('admin')` und `go(<Fahrer-Bildschirm>)`.

### 8.4 Selektoren (Ergänzungen)

- `eff(state)` → `{ start:{ label, address }, perPiece, minPerTour, whatsapp }`: eigene Einstellung gewinnt, wenn sie gesetzt ist, sonst die zentrale Vorgabe, sonst leer/`null`. `navUrlTo(state,'start')` nutzt das.
- `startUrl(state)` → der Link, den „Tour starten“ öffnet (erster offener Stopp bzw. die Etappe; `''` ohne Ziel).
- `etappe(state)` zusätzlich `opened` (diese Etappe wurde schon in Maps geöffnet) und `nextUrl` (Link der Etappe, die `startEtappe()` jetzt beginnen würde, sonst `''`).
- `productInfo(state, name)` → immer ein Objekt `{ key, name, text, thumb, photos, has }` (`has` = es gibt Foto oder Text).
- `productList(state)` → Katalog plus Artikel der aktuellen Tour ohne Eintrag: `[ { key, name, text, thumb, photos, has, inTour, qty } ]`, nach Name sortiert.
- `kartei(state, query)` → `[ { key, label, name, help, inTour, stopNo } ]` (Suche über Adresse, Ort, Name, Text) · `tourAddresses(state)` → `[ { key, label, no, has } ]` für die Stopps der aktuellen Tour.
- `earnings(state, tour?)` → `{ pieces, perPiece, raw, min, total, minApplied, known }` (`raw` = Stück × Satz auf Cent gerundet; `total` = mindestens `min`; `known:false`, solange kein Satz hinterlegt ist). Gezählt werden alle Stück der Liste.
- `distance(tour)` → `{ km, source:'eingabe'|'liste'|null }` · `duration(tour)` → Minuten oder `null`.
- `months(state)` → `['2026-12', …]` · `monthStats(state, 'YYYY-MM')` → `{ tours, stops, pieces, km, minutes, earned }`.
- `openReports(state)` → Anzahl offener Meldungen (Admin) · `unsentReports(tour)` → Stopps mit nicht gesendeter Meldung.
- `problemShare(state)` → `{ text, url }`: Text mit allen Problem-Stopps der Tour (Tour, Datum, je Stopp Nummer, Adresse, Name, Grund, am Ende der Fahrername) und Link `https://wa.me/<Ziffern>?text=…` bzw. ohne hinterlegte Nummer `https://wa.me/?text=…`.
- `mayWrite(state)` siehe 8.1.

### 8.5 Logik im Einzelnen (Teil A)

- `platform.js`: Rollen lesen; die Abgleich-Logik der Zugangshilfen so verallgemeinern, dass sie auch `produkte` trägt (lokaler Zwischenspeicher `fruehtour-produkte-v1`); abgelehntes Schreiben wie in 8.1 (Eintrag bleibt auf dem Gerät, `unsynced`, kein Dauerversuch bei jedem Snapshot); `P.central` (Dokument `config/app`, ein `onSnapshot`, Zwischenspeicher `fruehtour-central-v1`, `save`); `P.reports` (`add`, `remove`, Admin: `watch`, `setStatus`, `removeAs`). Meldungs-Dokument: `{ uid, by, updatedAt, items: { [id]: { at, date, tour, no, label, name, helpKey, reason, by, status, doneAt } } }`; hinzufügen per `get()` → `update()` bzw. `set()`; entfernen per `get()` → `set()`; über 150 Einträgen die ältesten erledigten verwerfen.
- Beträge: Komma und Punkt als Dezimalzeichen annehmen (`M.parseMoney('0,5')` → `0.5`), Ausgabe `M.fmtMoney(12.5)` → „12,50 €“, `M.fmtKm`.
- `tools/mock-claude.js`: `__mockClaudeConfig.level` = `'owner'` (Standard) | `'admin'` | `'interact'` | `'view'` steuert `isOwner`/`canEdit`/`can` und setzt die Regeln aus 8.1 durch (abgelehntes Schreiben: `{ code:'invalid_argument' }`; `meldungen` unterhalb der Stufe Admin: nur das eigene Dokument sichtbar, Admins sehen alle); `update()` mit verschachteltem Zusammenführen und Fehler bei fehlendem Dokument; `__mockClaudeConfig.seed = { 'produkte/kornspitz': {…}, 'config/app': {…}, 'meldungen/u_test': {…} }` füllt die Datenbank vor dem Start.
- `tools/test-core.mjs` zusätzlich: `navAt`-Ablauf (Start, `markDoneNav`, Problem, `reopen`, `undo`); `startUrl` einzeln und Etappe; `etappe().opened/nextUrl`; `earnings` unter und über dem Mindestbetrag und ohne Satz; `eff` (eigen vor zentral); `distance`; `history` und `monthStats`; Laden eines alten Speicherstands; Produkt speichern/Foto/entfernen als Admin und abgelehnt als Fahrer; Meldung senden, zurückziehen, als Admin erledigen und löschen; Meldung bei Stufe `view` bleibt `sent:false` und `writeRefused` wird gesetzt; `problemShare`; `createHelp`. Beispielzahlen in Tests frei wählen (z. B. 0,50 je Stück, Mindestbetrag 40) – keine echten Sätze, Namen oder Adressen.

### 8.6 Oberfläche (Teil B)

**Fahren – der Hauptknopf sagt immer, was als Nächstes zu tun ist.**
- „Tour starten“ (Packen) und „Gleich losfahren“ (Prüfen) sind echte Links auf `sel.startUrl(s)` und rufen `startDriving()`; ohne Ziel normale Knöpfe.
- Einzeln: Hat der aktuelle Stopp kein `navAt` (erster Stopp, nach einem Problem, nach Wieder-Öffnen) und gibt es einen Link, ist der Hauptknopf **„Navigation starten“** (Link zum aktuellen Stopp, `markNav`). In der zweiten Reihe steht dann an erster Stelle „Zugestellt“ (kleiner, als Link zum nächsten Stopp mit `markDoneNav`, beim letzten Stopp als Knopf). Mit `navAt`: Hauptknopf „Zugestellt & weiter“ (Link zum nächsten Stopp, `markDoneNav`), zweite Reihe „Navigation“ wie bisher.
- Etappen: ist die laufende Etappe noch nicht geöffnet (`!et.opened`), Hauptknopf „Etappe in Google Maps öffnen“ (`markEtappeNav`); danach „Zugestellt“; nach dem letzten Stopp der Etappe „Nächste Etappe öffnen“ als Link auf `et.nextUrl` (`startEtappe()` + `markEtappeNav()`).
- Nach „Problem“: Hinweis sagt, ob die Meldung beim Admin angekommen ist („Problem gemeldet“ / „Problem gespeichert – noch nicht gesendet“).

**Produkte.**
- Packen (Ladeliste und Sackerl): rechts in jeder Artikelzeile ein kleines Vorschaubild (48 px, `thumb`), wenn es eines gibt; antippen öffnet das **Produktblatt** (großes Foto, weitere Fotos blätterbar, Name, Beschreibung). Der Rest der Zeile hakt weiter ab. Ohne Foto: für Admins ein kleiner Kamera-Knopf an derselben Stelle, für Fahrer nichts (gibt es nur Text, ein kleines Info-Zeichen).
- Produktblatt für Admins zusätzlich: Foto aufnehmen/auswählen, Foto entfernen, Beschreibung, Speichern. Lädt ein Foto nicht, das Vorschaubild groß zeigen.
- Bildschirm „Produkte“ (Menü, für alle): Raster mit Bild und Name, Suche; für Admins oben „Ohne Foto zuerst“ und „Produkt hinzufügen“.

**Admin-Bereich.**
- Nur für Admins: oben in der Kopfleiste ein Umschalter „Fahrer | Admin“, an „Admin“ die Zahl offener Meldungen. „Admin“ öffnet `screen:'admin'` mit vier Reitern.
- *Meldungen:* offen zuerst; je Meldung Grund, „Stopp 7 · Musterweg 3, 5300 Hallwang“, Name, Tour, Datum und Uhrzeit, Fahrer; Aktionen „Erledigt“ (umschaltbar), „Hilfe anlegen“ bzw. „Hilfe öffnen“ (Karteieintrag dieser Adresse), „Löschen“. Filter „Offen | Alle“. Leerer Zustand und Ladezustand.
- *Kundenkartei:* dieselbe Liste wie im Menüpunkt „Kundenkartei“ (früher „Zugangshilfen“), für Admins mit „Neue Adresse“ (Straße und Hausnummer, PLZ, Ort, optional Name → danach der gewohnte Hilfe-Editor) und „Löschen“; darüber ein einklappbarer Abschnitt „Aktuelle Tour“ mit allen Stopps und dem Vermerk, ob es schon einen Eintrag gibt. Fahrer sehen die Kartei mit Suche und können bearbeiten, aber nicht löschen oder neu anlegen. Einträge, die nur auf dem Gerät liegen, tragen den Vermerk „nur auf diesem Gerät“.
- *Produkte:* der Produkte-Bildschirm.
- *Zentral:* Startadresse (Bezeichnung und Adresse), Vergütung je Stück, Mindestbetrag je Tour, WhatsApp-Nummer für Meldungen; Hinweis, dass diese Vorgaben für alle gelten, die nichts Eigenes eingestellt haben.

**Fertig.** Vier Kennzahlen: Zeit, Kilometer, Stück, Verdienst netto. Kilometer antippbar (ein Feld „Gefahrene Kilometer“, vorbelegt mit dem Wert der Liste; Herkunft klein darunter: „laut Liste“ / „eingegeben“). Unter dem Verdienst die Rechnung in einer Zeile („89 Stück × 0,50 € = 44,50 €“, bei Mindestbetrag „auf 50,00 € aufgerundet“); ohne hinterlegten Satz ein Link in die Einstellungen. Bei Problemen die Liste mit Sendestatus; sind Meldungen nicht gesendet: „Nochmal senden“ und „Per WhatsApp schicken“ (Link aus `problemShare`).

**Fahrtenbuch** (Menü; auch über die Zeile „Letzte Tour“ am Start): Monat wählen, Summen (Touren, Stück, Kilometer, Zeit, Verdienst), darunter die Touren; Eintrag löschbar.

**Einstellungen:** zusätzlich „Vergütung je Stück“ und „Mindestbetrag je Tour“ (leer = zentrale Vorgabe, die als Platzhalter erscheint); bei der Startadresse ebenso.

**Menü:** Start/Tour, Produkte, Kundenkartei, Fahrtenbuch, Einstellungen.

### 8.7 Abnahme Runde 2

Wie Abschnitt 7, dazu: Beispiel-Tour per Skript von „Tour starten“ bis „Fertig“ – beim ersten Stopp ist der Hauptknopf „Navigation starten“ bzw. der Start-Link trägt die Adresse des ersten Stopps; mit `level:'view'` gibt es keinen Admin-Umschalter und kein Schreiben; mit `level:'owner'` lassen sich ein Produkt mit Foto, ein Karteieintrag und die zentralen Vorgaben anlegen und eine Meldung erscheint im Admin-Bereich.

## 9. Führung durch die App

Eine geführte Vorstellung aller Funktionen mit Sprechblasen: Der erklärte Bereich bleibt hell, alles andere wird abgedunkelt. Gedacht für jemanden, der die App zum ersten Mal sieht (Partner, neue Fahrer). Sie läuft an erfundenen Beispieldaten und ist eine Vorführung, kein Übungsmodus: Die Führung stellt jeden Zustand selbst her, die App darunter ist währenddessen nicht bedienbar.

### 9.1 Vorführmodus (Logik)

- `state.demo: false|true`, `state.guide: null | { i }` (Schrittnummer ab 0), `state.guideView: null | { packTab:'lade'|'sack' }`, `settings.guideSeen: false`.
- `guideStart()`: merkt sich den echten Zustand im Speicher, schaltet `P.setDemo(true)`, setzt `demo:true`, `guide:{ i:0 }`.
- `guideSet(patch)`: nur im Vorführmodus; legt Teile des Zustands direkt fest (`screen`, `tour`, `adminTab`, `helps`, `products`, `central`, `reports`, `reportsState`, `history`, `guideView`, einzelne `caps`). `guideGo(i)` wechselt den Schritt.
- `guideEnd()`: stellt den gemerkten Zustand wieder her, liest Kartei, Produkte, Vorgaben, Meldungen und Fähigkeiten frisch von der Plattform, `P.setDemo(false)`, `demo:false`, `guide:null`, `settings.guideSeen = true`.
- **Nichts aus der Vorführung verlässt den Arbeitsspeicher.** Solange `demo` gilt: kein Schreiben nach `localStorage` (ein Neuladen mitten in der Führung landet im echten Zustand), Änderungen von der Plattform werden nicht in den Zustand übernommen (erst beim Beenden), und `platform.js` blockt jedes zentrale Schreiben, jeden Aufruf an Claude und jede Foto-Ablage (`canPush()` falsch, `ask.json` und `photos.add` lehnen ab, `reports.*` schreiben nicht).
- Tests: Führung starten bei laufender echter Tour → während der Führung bleibt `localStorage['fruehtour-v1']` unverändert → nach `guideEnd()` ist der Zustand derselbe wie vorher (bis auf `guideSeen`); im Vorführmodus erreicht kein Schreibvorgang die Datenbank, auch nicht über `saveHelp`, `markProblem`, `saveProduct`, `saveCentral`; `guideSet` außerhalb des Vorführmodus tut nichts.

### 9.2 Beispieldaten

- Tour: `M.sampleTour()`; daraus baut die Führung je Schritt den passenden Stand (siehe Tabelle).
- Produkte: echte Fotos als Dateien unter `img/demo/` (je Produkt ein Vorschaubild 128 px und ein großes Bild 640 px lange Kante, JPEG), aus den Fotos des Nachbarprojekts `../fruehstuecksdienst-demo/img/` erzeugt: Semmel (`p-kaisersemmel`), Handsemmerl (`p-handsemmel`), Salzstangerl (`p-salzstangerl`), Kornweckerl (`p-kornweckerl`), Breze (`p-laugenbreze`), Buttercroissant (`p-buttercroissant`), Krapfen (`p-marillenkrapfen`). Die übrigen Artikel der Beispiel-Tour bleiben ohne Foto. Kurze Beschreibung je Produkt (ein Satz, was man sieht).
- Lizenzen: Die Fotos stammen von Wikimedia Commons (Angaben in `../fruehstuecksdienst-demo/img/credits*.json`: Titel, Urheber, Lizenz, Quelle). Daraus `docs/BILDNACHWEIS.md` und in der App ein Blatt „Bildnachweis“ (Einstellungen, ganz unten) mit Titel, Urheber, Lizenz und Quelle je Bild samt Hinweis „zugeschnitten und verkleinert“.
- Zugangshilfe für den Fahren-Schritt: Beschreibung, Code, Navigationspunkt und nach Möglichkeit ein Foto (ein gemeinfreies oder CC0-Bild eines Hauseingangs oder Gartentors von Wikimedia Commons über die offizielle API; wenn das nicht auf Anhieb klappt, ohne Foto).
- Meldungen: drei erfundene (zwei offen, eine erledigt) zu Adressen der Beispiel-Tour. Fahrtenbuch: drei erfundene Einträge im laufenden Monat.
- Zentrale Vorgaben: Ist der Betrachter wirklich Admin, die echten; sonst Beispielwerte (0,50 € je Stück, Mindestbetrag 40 €, erfundene Adresse und Nummer).
- `caps` in der Vorführung: `sample`, `images`, `db`, `canWrite` an, `writeRefused` aus (damit die Bildschirme vollständig aussehen); `isAdmin` nur in den Admin-Schritten erzwungen, sonst der echte Wert.

### 9.3 Darstellung

- Abdunkelung: festes Element über der ganzen Seite, das alle Tipps abfängt; darin ein „Loch“ in Form des Ziels (abgerundet, 8 px Luft, dünner Bernstein-Rand). Das Loch gleitet beim Schrittwechsel zur neuen Stelle (250 ms; ohne Bewegung bei `prefers-reduced-motion`). Schritte ohne Ziel: nur Abdunkelung, Sprechblase in der Mitte.
- Sprechblase: `role="dialog"`, `aria-modal`, Titel, Text, oben klein „Kapitel · Schritt 7 von 26“ und ein Fortschrittsbalken; Knöpfe „Zurück“ und „Weiter“ (letzter Schritt „Fertig“), dazu ein Schließen-Knopf „Führung beenden“. Ein kleiner Pfeil zeigt zum Ziel. Platz: unter dem Ziel, wenn dort genug Raum ist, sonst darüber; reicht beides nicht, dockt sie am gegenüberliegenden Bildschirmrand an. Nie außerhalb des Bildschirms, nie breiter als 360 px.
- Vor dem Messen wird das Ziel in die Mitte gescrollt. Neu gemessen wird nach dem Zeichnen, bei Größenänderung und beim Scrollen. Fehlt das Ziel länger als 1,5 s, erscheint die Sprechblase mittig ohne Loch.
- Die App darunter ist `inert` (auch die Blätter). Tastatur: Esc beendet, Pfeil rechts/links blättert, der Fokus liegt auf „Weiter“.
- Ziele bekommen in den Ansichten ein Attribut `data-guide="…"`; die Schritte wählen nur darüber aus.
- Einstieg: Menüpunkt „Führung“; am Start ein Knopf „Führung ansehen“; solange `guideSeen` falsch ist, oben am Start eine Karte „Neu hier? Die Führung zeigt dir in drei Minuten alle Funktionen an einer Beispiel-Tour.“ mit „Führung starten“ und „Später“ (setzt `guideSeen`).

### 9.4 Schritte (Texte verbindlich)

| # | Kapitel | Bildschirm und Stand | Ziel | Titel | Text |
|---|---|---|---|---|---|
| 1 | Start | Start, keine Tour | – | Willkommen bei Frühtour | Frühtour begleitet die Zustelltour von der Liste bis nach Hause. Diese Führung zeigt dir alle Funktionen an einer erfundenen Beispiel-Tour. An deinen eigenen Daten ändert sie nichts. |
| 2 | Start | Start | Knopf „Liste einlesen“ | Am Anfang steht die Liste | Jede Tour beginnt hier: die Ausfahrliste fotografieren oder als Screenshot oder PDF laden. |
| 3 | Einlesen | Einlesen, leer | die Knöpfe zum Hinzufügen | Foto, Screenshot oder PDF | Mehrere Seiten gehen auf einmal. Claude liest daraus Tour, Stopps, Adressen, Ablagehinweise und Artikel. Die Bilder gehen nur zum Auslesen an Claude; die fertige Tour liegt danach allein auf dem Handy. |
| 4 | Prüfen | Prüfen, Beispiel-Tour | Kontrollzeile | Die App zählt nach | Stimmt die gelesene Stückzahl mit der Summenliste am Zettel überein? Abweichungen und fehlende Stoppnummern fallen sofort auf. |
| 5 | Prüfen | wie 4 | die ersten drei Stopps | Jeder Stopp lässt sich ändern | Antippen öffnet den Stopp zum Bearbeiten: Adresse, Name, Hinweis und Artikel. Stopps lassen sich auch von Hand ergänzen. |
| 6 | Prüfen | wie 4 | „Reihenfolge vorschlagen“ | Reihenfolge | Gefahren wird wie auf der Liste. Wer mag, lässt sich eine Reihenfolge nach Orten vorschlagen – mit Start bei der Bäckerei und Ende nahe der eigenen Heimadresse. |
| 7 | Packen | Packen, Reiter Ladeliste | die ersten Zeilen der Ladeliste | Ladeliste | Alles, was ins Auto muss, als Summe je Artikel. Abhaken, damit nichts in der Backstube liegen bleibt. |
| 8 | Packen | wie 7 | Vorschaubild bei „Semmel“ | Produktbilder | Neue Fahrer kennen die Namen oft noch nicht. Ein Tipp auf das Bild zeigt, wie das Produkt aussieht. |
| 9 | Packen | Produktblatt „Semmel“ offen | das Blatt | Foto und Beschreibung | Fotos und Beschreibungen legt der Admin einmal zentral an. Danach sieht sie jeder Fahrer automatisch. |
| 10 | Packen | Reiter Sackerl | das erste Sackerl | Ein Sackerl je Stopp | Für jeden Kunden steht da, was ins Sackerl gehört. Abhaken, und das Sackerl ist fertig. |
| 11 | Packen | wie 10 | „Tour starten“ | Tour starten | Ein Tipp, und Google Maps führt zum ersten Stopp. Wer lieber Apple Karten oder Waze nimmt, stellt das in den Einstellungen um. |
| 12 | Fahren | Fahren: Stopps 1–3 erledigt, Stopp 4 aktuell mit `navAt` und Zugangshilfe | Stoppkarte | Immer der nächste Stopp | Groß und auch nachts gut lesbar: Stoppnummer, Adresse, Name, Ablagehinweis und die Artikel genau wie am Zettel. |
| 13 | Fahren | wie 12 | Zugangshilfe in der Karte | Hilfe für schwierige Adressen | Keine Hausnummer, kein Name an der Klingel, Adresse zu neu für Google? Beschreibung, Code und Fotos stehen direkt beim Stopp. Wer sie einmal einträgt, hilft allen, die die Tour später fahren. |
| 14 | Fahren | wie 12 | Hauptknopf | Zugestellt & weiter | Ein Tipp verbucht den Stopp und öffnet die Navigation zum nächsten. So geht es nahtlos weiter, auch bei 40 Stopps und mehr. |
| 15 | Fahren | Etappen-Modus | Umschalter „Einzeln \| 10er-Etappe“ | Oder in 10er-Etappen | Google Maps nimmt höchstens 10 Stopps auf einmal. Die App teilt die Tour deshalb in Etappen und übergibt die nächste, sobald eine geschafft ist. |
| 16 | Fahren | wie 12 | zweite Knopfreihe | Problem, Vorlesen, Navigation | Niemand da oder Adresse nicht gefunden: Mit „Problem“ ist das in zwei Tipps gemeldet. „Vorlesen“ sagt den Stopp an, ohne dass man aufs Handy schauen muss. |
| 17 | Fahren | wie 12 | Kopf mit Fortschritt und Zeit | Die Zeit im Blick | Oben stehen Fortschritt und das voraussichtliche Ende – im Vergleich zum Lieferschluss. |
| 18 | Fertig | Fertig: zwei Probleme (gemeldet), Dauer 3:05 h | alle Kacheln | Tour fertig | Erledigte Stopps, Probleme, Dauer und Kilometer. Dazu der Verdienst netto mit der Rechnung: Stück mal Vergütung, mindestens der Mindestbetrag. |
| 19 | Fertig | wie 18 | Abschnitt „Nicht zugestellt“ mit WhatsApp-Knopf | Probleme weitergeben | Gemeldete Probleme landen beim Admin. Zusätzlich gehen sie mit einem Tipp als fertige Nachricht per WhatsApp hinaus. |
| 20 | Fahrtenbuch | Fahrtenbuch mit drei Einträgen | Monatssummen | Fahrtenbuch | Jede abgeschlossene Tour zählt mit: Touren, Stück, Kilometer, Stunden und Verdienst je Monat. Kundendaten werden dafür nicht aufgehoben. |
| 21 | Admin | Admin, Reiter Meldungen | Umschalter „Fahrer \| Admin“ | Der Admin-Bereich | Diesen Schalter sehen nur Admins. Dahinter liegt alles, was zentral für alle Fahrer gepflegt wird. |
| 22 | Admin | wie 21 | die erste Meldung | Meldungen | Jedes gemeldete Problem erscheint hier mit Stopp, Adresse, Grund und Fahrer. Abhaken, wenn es geklärt ist, oder gleich eine Hilfe zur Adresse anlegen. |
| 23 | Admin | Reiter Kartei | die Liste der Einträge | Kundenkartei | Hinweise, Codes und Fotos zu jeder Adresse, zentral gepflegt. Sie hängen sich automatisch an jede neue Liste, in der die Adresse vorkommt. |
| 24 | Admin | Reiter Produkte | Zählzeile und Raster | Produkte | Der Katalog mit Fotos und Beschreibungen. Oben steht, bei wie vielen Produkten noch ein Foto fehlt. |
| 25 | Admin | Reiter Zentral | das Formular | Zentrale Vorgaben | Startadresse der Bäckerei, Vergütung je Stück und Mindestbetrag gelten für alle Fahrer, die nichts Eigenes eingestellt haben. |
| 26 | Ende | Start, keine Tour | – | Das war die Führung | Zum Ausprobieren: am Start „Beispiel-Tour laden“ und einfach durchklicken. Die Führung findest du jederzeit im Menü. |

### 9.5 Abnahme

Die Führung läuft bei 390 × 844 und 360 × 740, hell und dunkel, von Schritt 1 bis 26 und zurück: Jedes Ziel existiert, das Loch liegt sichtbar im Bildschirm, die Sprechblase ganz im Bildschirm und verdeckt das Ziel nicht (außer es ist höher als der halbe Bildschirm), kein horizontales Scrollen, keine Seitenfehler. Beenden an jeder Stelle stellt den vorherigen Zustand her. Mit dem Claude-Ersatz: während der gesamten Führung kein Schreibvorgang und kein Aufruf an Claude.

## 10. Runde 3 – Rückmeldung aus der ersten echten Tour

Erste echte Tour (54 Stopps) lief gut. Änderungen daraus. Abschnitte 1–9 gelten weiter; wo Abschnitt 10 etwas anderes sagt, gilt Abschnitt 10.

### 10.1 Melden statt „Problem“ (Logik)

Eine Meldung ist ein Hinweis an den Admin und hat mit „zugestellt oder nicht“ zunächst nichts zu tun. Beispiel: geklingelt, niemand kam, Sackerl vor die Tür gestellt → gemeldet **und** zugestellt.

- `stop.report: null | { id, sent, kind:'problem'|'hinweis', reason:'', text:'', photo: null|{ id, url, kind }, delivered: true|false|null }`. `stop.status` bleibt `open|done|problem`; `problem` heißt ab jetzt nur noch „nicht zugestellt“.
- `reportStop(stopId, { kind, reason, text, file, notDelivered })` → `Promise<{ sent }>`: legt die Meldung an bzw. ersetzt die bestehende des Stopps. `notDelivered:true` setzt zusätzlich den Status `problem` (wie bisher `markProblem`, das als Hülle bleibt). Ohne `notDelivered` bleibt der Status, wie er ist.
- `markDone`/`markDoneNav` auf einem Stopp mit Meldung behalten die Meldung und setzen `delivered:true` (eine gesendete Meldung wird dabei einmal nachgeführt). `markDelivered(stopId)`: aus „nicht zugestellt“ wird „zugestellt“, die Meldung bleibt.
- **Zurückgezogen wird eine Meldung nur noch** über „Rückgängig“ direkt nach dem Melden (`undo`) oder ausdrücklich über `withdrawReport(stopId)`. `reopen` löscht keine Meldung mehr. (Fehler aus der ersten Tour: Der Pfeil „wieder öffnen“ im Fertig-Bildschirm hat die Meldung beim Admin gelöscht.)
- Meldungs-Eintrag zentral zusätzlich: `kind`, `text`, `delivered`, `photo:{ id }`. `P.reports.update(id, patch)` für das Nachführen.
- Foto zur Meldung (höchstens eines) nur, wenn der Betrachter hochladen darf (`caps.assets`).
- Alte gespeicherte Touren laden sauber: aus `status:'problem'` + `problem:'…'` wird eine Meldung mit `kind:'problem'`, `delivered:false`.
- Selektoren: `tourReports(tour)` (alle Stopps mit Meldung), `unsentReports` (Meldung vorhanden und nicht gesendet), `problemShare` listet alle Meldungen mit „zugestellt“/„nicht zugestellt“.
- Admin: `adoptReport(owner, id)` übernimmt eine Meldung in die Kundenkartei (Text wird an die Beschreibung angehängt, Foto angehängt, solange unter 4; Meldung wird „erledigt“) und liefert den `helpKey`.

### 10.2 Fahren-Bildschirm

- **Navigation ist grün.** Der Knopf „Navigation“ in der zweiten Reihe ist grün gefüllt; ebenso der Hauptknopf, wenn er eine reine Navigation startet („Navigation starten“, „Etappe in Google Maps öffnen“, „Nächste Etappe öffnen“) sowie „Nach Hause navigieren“ und „Zur Bäckerei navigieren“. „Zugestellt & weiter“ bleibt Bernstein. Neue Tokens `--go` / `--go-ink` (hell: #17804F / #FFFFFF, dunkel: #4CC38A / #06281A).
- **Stoppkarte, von oben nach unten:** Nummer und Adresse · Name · **Ablagehinweis des Kunden** als eigener Block mit kleiner Überschrift „Ablage“ und einem Sackerl-Zeichen (nicht mehr die Kartennadel), Text groß · Vermerke (Probe, Reklamation …) · **Zugangshilfe aus der Kartei** an der Stelle, wo bisher die Artikel standen: Beschreibung, Code groß, Fotos als große Vorschaubilder (antippen = groß) · eingeklappte Zeile **„Inhalt · 4 Stück“** (antippen klappt die Artikel auf) · Vermerk „gemeldet: …“, wenn es eine Meldung gibt · „Danach: …“.
- Kein „Hilfe ergänzen/bearbeiten“ mehr in der Fahrer-Ansicht. Die Kartei pflegt nur der Admin.
- Zweite Reihe: „Navigation“ (grün) · **„Melden“** (statt „Problem“) · „Vorlesen“.
- **Melden-Blatt:** Auswahl (eine): „Niemand angetroffen“, „Adresse nicht gefunden“, „Kein Zugang“, „Annahme verweigert“, „Hinweis zur Adresse“ · Textfeld „Was sollen die anderen wissen?“ · „Foto dazu“ (nur wenn Hochladen möglich) · unten zwei Knöpfe: **„Melden“** (Stopp bleibt, wie er ist) und **„Melden · nicht zugestellt“** (Stopp gilt als nicht zugestellt, weiter zum nächsten). Gibt es schon eine Meldung: Blatt ist vorbelegt, dazu „Meldung zurückziehen“. Mindestens Auswahl oder Text nötig.
- Hinweis nach dem Melden: „Stopp 10: gemeldet“ bzw. „… gespeichert – noch nicht gesendet“, mit „Rückgängig“.

### 10.3 Fertig-Bildschirm

- Kachel „Probleme“ heißt „nicht zugestellt“.
- Abschnitt **„Meldungen dieser Tour“**: je Stopp mit Meldung Nummer, Adresse, Grund/Text, Vermerke „zugestellt“ bzw. „nicht zugestellt“ und „gemeldet“ bzw. „nicht gesendet“. Bei „nicht zugestellt“ ein Knopf **„Doch zugestellt“**. Der Pfeil „wieder öffnen“ entfällt.
- „Per WhatsApp schicken“ und „Nochmal senden“ wie bisher.

### 10.4 Admin-Bereich und Menü

- Menü für alle: Start · Fahrtenbuch · Einstellungen · Führung · (Admin-Bereich nur für Admins). Die Menüpunkte „Kundenkartei“ und „Produkte“ entfallen, ebenso der Knopf „Zugangshilfen“ in den Einstellungen. Produktbilder bleiben über die Vorschaubilder beim Packen erreichbar.
- Kartei (Admin): der Abschnitt „Aktuelle Tour“ entfällt. Hinweistext: „Was du hier einträgst, sehen die Fahrer beim jeweiligen Stopp. Die Kartei selbst sehen nur Admins.“
- Meldungen (Admin): Art (Problem/Hinweis), Text, Foto, „zugestellt“/„nicht zugestellt“; Aktion **„In Kartei übernehmen“** (führt `adoptReport` aus und öffnet danach den Eintrag zum Nachbessern) statt „Hilfe anlegen/öffnen“; „Erledigt“ und Löschen wie bisher.

### 10.5 Führung

Texte anpassen (Schrittnummern wie in 9.4):
- 12 Text: „Groß und auch nachts gut lesbar: Stoppnummer, Adresse, Name und der Ablagehinweis des Kunden. Was im Sackerl ist, lässt sich bei Bedarf aufklappen.“
- 13 Text: „Keine Hausnummer, kein Name an der Klingel, Adresse zu neu für Google? Beschreibung, Code und Fotos aus der Kundenkartei stehen direkt beim Stopp. Neue Hinweise melden die Fahrer mit einem Tipp, der Admin übernimmt sie in die Kartei.“
- 16 Titel „Melden, Vorlesen, Navigation“, Text: „Niemand da, Adresse nicht gefunden oder ein Hinweis für die Kollegen: „Melden“ schickt das in zwei Tipps an den Admin – auch wenn trotzdem zugestellt wurde. „Vorlesen“ sagt den Stopp an.“
- 19 Titel „Meldungen weitergeben“, Text: „Alle Meldungen der Tour auf einen Blick. Sie landen beim Admin und gehen zusätzlich mit einem Tipp als fertige Nachricht per WhatsApp hinaus.“
- 22 Text: „Jede Meldung erscheint hier mit Stopp, Adresse, Grund und Fahrer. Hinweise wandern mit einem Tipp in die Kundenkartei.“

### 10.6 Touren und Tagesübersicht (zweiter Teil, nach 10.1–10.5)

- Zentrale Tourenliste (`config/touren`: `{ list:[ { key, name, days:[0..6] } ], alarm:'04:30' }`), gepflegt unter Admin → Zentral; `key` = normalisierter Tourname aus dem PDF-Kopf.
- Jedes Gerät führt für seine echte Tour (keine Beispiel-Tour) einen Stand in `status/<Datum>_<tourKey>`: `{ date, tourKey, title, by, phase:'da'|'packt'|'unterwegs'|'fertig', total, done, notDelivered, curNo, arrivedAt, packAt, startedAt, finishedAt, updatedAt }` – geschrieben beim Einlesen, beim ersten Abhaken, bei „Tour starten“, nach jedem Stopp und am Ende. Regel beim Veröffentlichen: `{ path:"status", read:"interact", write:"interact" }`.
- Admin → neuer erster Reiter **„Heute“**: je Tour des Tages Name, Fahrer, Stand („noch nicht da“ · „da seit 02:10“ · „packt seit 02:14“ · „unterwegs · Stopp 25 von 54“ · „fertig 06:46 · 53 von 54“) mit Fortschrittsbalken; nach der Alarmzeit sind fehlende Touren rot markiert und oben steht „2 Touren fehlen noch“. Touren, die sich melden, aber nicht in der Liste stehen, erscheinen mit „In die Liste aufnehmen“. Stände, die älter als 14 Tage sind, räumt der Admin-Bildschirm weg.
- Benachrichtigung bei geschlossener App und die Erinnerung für den vorletzten Fahrer kommen erst mit dem Umzug auf die eigene Website (dort können alle Fahrer schreiben und ein Server kann zur Alarmzeit prüfen).
- Umsetzung (Stand Teil 2): Zustand `tourList` (`null` oder `{ list, alarm, updatedAt, by }`), `dayDate`, `dayStatus`, `dayStatusState`; `tour.statusDate`, `tour.arrivedAt`, `tour.packAt`. Aktionen `saveTourList`, `addTourToList`, `setDay`, `cleanupStatus`; Selektor `dayBoard(state, now)`. Der Tagesstand wird in `commit()` verglichen und höchstens einmal je echter Änderung geschrieben; die Plattform hält je Dokument einen laufenden und einen wartenden Schreibvorgang (`P.status.write`). Der Admin liest `status` mit `where('date','==',Tag)`, nur solange „Heute“ offen ist oder einmal offen war. Standardreiter im Admin-Bereich ist „Heute“. Die Führung hat 27 Schritte (Schritt 22 „Heute“, Kapitel Admin).

### 10.7 Vorlesen entfällt

Nach der ersten Tour als unnötig gestrichen: der Knopf „Vorlesen“ am Fahren-Bildschirm, die Einstellung dazu und das automatische Vorlesen beim Zurückkommen. Die zweite Knopfreihe hat damit zwei Knöpfe: „Navigation“ (grün) und „Melden“. Führung Schritt 16: Titel „Melden und Navigation“.

### 10.8 Videos bei Zugangshilfen

- Karteieinträge (`hilfen`) tragen `videos: [ { id, url, kind:'asset', size, type } ]`, höchstens 3 je Adresse. In der db steht nur `videos:[{ id, size, type }]` (fehlt, wenn leer), `url` wird als `/_blob/<id>` gebaut; alte Einträge laden mit `[]`.
- `P.videos.add(file, { onProgress, signal })` ruft zuerst `P.videos.prepare` auf und lädt das Ergebnis über `assets.upload` hoch. Die Plattform nimmt nur `video/mp4` und `video/webm`, höchstens 20 MiB. `prepare` gibt solche Dateien unverändert zurück; alles andere (iPhone-`.mov`, größer als 20 MiB) wird im Browser verkleinert: Video lautlos abspielen, Bilder auf eine Zeichenfläche malen, mit `MediaRecorder` aufnehmen (Ziel-Bitrate 0,6 bis 1,6 Mbit/s, lange Kante 1280 bzw. 960 px, höchstens 180 s). Gründe: `no_upload`, `type`, `no_convert`, `undecodable`, `too_long`, `too_big`, `convert`, `cancelled`, `upload` (mit `detail` = Fehlercode), im Vorführmodus `demo`. Kein lokaler Ersatz. Testhaken `P.videos._limits = { maxBytes, forceConvert }`.
- Store (nur Admin, ein zentraler Schreibvorgang je Aktion): `addHelpVideo(key, file)` (`max`, `forbidden`, `sizeMB`), `removeHelpVideo(key, id)` löscht auch das Asset; `removeHelp` löscht die Videos des Eintrags mit.
- Hilfe-Editor (nur aus dem Admin-Bereich, mit `caps.assets`): „Videos (n von 3)“ mit Liste (Abspielen, Entfernen), „Aus Fotos“ und „Kamera“, Fortschrittsbalken mit „Abbrechen“ beim Verkleinern, Hinweis beim Hochladen, Meldung je Grund. Fahren-Bildschirm: Knopf „Video ansehen“ (bei mehreren „Video 1“ …) öffnet ein Fenster mit `<video controls playsinline preload="metadata">`, `src` erst beim Öffnen; bei Fehler Hinweistext. Kartei-Zeile: „1 Video“.
- Nicht geprüft: echter Upload und echte Wiedergabe (Mock und Tests spielen kein Video ab).

### 10.9 Anzahl Sackerl

- Jeder Stopp hat `bags` (ganze Zahl 1 bis 4, Standard 1). `M.normBags` macht aus allem Ungültigen 1 und klemmt auf 1..4; `newStop` und das Laden gespeicherter Touren nutzen es, ältere Touren laden mit 1.
- Aktion `setBags(stopId, n)` (klemmt auf 1..4): kein Rückgängig-Eintrag, der Gepackt-Stand bleibt unberührt.
- Packen, Reiter „Sackerl“: je Stopp direkt über „Alles gepackt“ eine Zeile „Sackerl“ mit den Knöpfen 1 2 3 4 (`data-role="bags"`, `data-bags`, `aria-pressed`, mindestens 48 × 48 px). Ein Tipp setzt den Wert.
- Fahren: Der Inhalt-Knopf zeigt „Inhalt · 20 Stück · 2 Sackerl“. Ab 2 Sackerl steht unter dem Namen ein auffälliger Block mit Sackerl-Symbol und „2 Sackerl“ (`#stop-bags`, Warnton); bei „Danach“ kommt dann der Hinweis „2 Sackerl“ zu den Markierungen.
- Führung: Schritt „Ein Sackerl je Stopp“ nennt die Anzahl in einem Satz; es bleiben 27 Schritte.

### 10.10 Prüfen und Packen – Rückmeldungen

- Prüfen: Stimmen die Stückzahlen, steht statt der grünen Notiz nur der Chip „Stückzahl stimmt“ in der Kopfzeile (`data-guide="pruefen-check"` bleibt in allen drei Fällen an einem Element). Abweichung und „Keine Summenliste“ bleiben als Notiz. Die Zeile „Verschieben / Wie auf der Liste“ steht jetzt über dem Knopf „Reihenfolge vorschlagen“ (`btn block small`, Badge „Beta“; `#suggest` und `pruefen-suggest` unverändert).
- Packen: Vorgabe ist der Reiter „Sackerl“ (`'sack'`), danach „Übersicht“ (intern weiter `'lade'`). Die Übersicht ist nur Anzeige: Menge, Name und Produktbild-Knopf je Artikel, keine Kästchen, „52 Artikel · 331 Stück“ statt Fortschrittsbalken. `toggleLoad` und `tour.load` bleiben im Store, die Oberfläche zeigt keinen „geladen“-Stand mehr (`packProgress` ohne `loadTotal`/`loadChecked`).
- „Mitnehmen: 5 Preislisten · 2 Isoliertaschen“ (`#load-extra`) steht in beiden Reitern direkt unter dem Umschalter, leer ausgeblendet.
- Vermerke je Stopp: `M.packNotes(stop)` liefert `[{ code, label, text, tone }]` (Texte in `MARKS.note`, ersetzt `packTasks`): „Probe – Preisliste beilegen“, „Neukunde – Morgengold Isoliertasche beifügen“, „Reklamation – bitte hier besonders aufpassen“ (Warnton), je eine Zeile; Trinkgeld und unbekannte Vermerke ohne Zeile.
- Fahren: Ist ein Stopp nur teilweise abgehakt (mindestens eine Position `packed === true` und eine nicht), steht unter dem Sackerl-Block `#stop-notpacked` (Warnton) „Beim Packen nicht abgehakt: 2 × Krapfen, 1 × Semmel“. Regel: `M.notPacked(stop)` / `M.notPackedText(stop)`. Nichts abgehakt oder alles abgehakt: kein Block.
- Führung: Schritt „Reihenfolge“ nennt „Beta“, Schritt „Ladeliste“ heißt „Übersicht“; es bleiben 27 Schritte.

### 10.11 Admin-Zugang

- Der Einstieg in den Admin-Bereich ist nur noch auf der Startseite und nur für Admins (`caps.isAdmin`): ganz unten der stille Knopf „Admin-Bereich“ (`#start-admin`, `data-guide="admin-entry"`, mit Zahl der offenen Meldungen als Badge). Der Umschalter „Fahrer | Admin“ (`ModeBar`) und der Menüpunkt „Admin-Bereich“ entfallen; Fahrer sehen davon nichts.
- Vorläufige Anmeldung: Der Admin-Bereich bleibt gesperrt, bis jemand Benutzer `Test` und Passwort `Test` eingibt (ohne Groß-/Kleinschreibung, Leerzeichen am Rand egal). Das Blatt „Admin-Anmeldung“ (`#admin-user`, `#admin-pass`, `#admin-login`, Enter im Passwortfeld sendet) bleibt bei falscher Eingabe offen und meldet „Benutzer oder Passwort stimmt nicht.“. Ist man schon angemeldet, öffnet der Knopf den Admin-Bereich direkt.
- Zustand `adminUnlocked` (nicht gespeichert, nach dem Laden immer `false`; ein geladener Bildschirm `admin` wird zu `start`, das frühere automatische Zurückspringen nach der Plattform-Bestätigung entfällt). Aktionen `adminLogin(user, pass)` (`true`/`false`, für Nicht-Admins immer `false`) und `adminLock()` (sperrt und geht zum Start). `go('admin')` gilt nur mit `caps.isAdmin` und (`adminUnlocked` oder Vorführmodus); beim Zeichnen zeigt ein gesperrter Bildschirm `admin` den Start. Im Admin-Bereich unten „Abmelden“ (`#admin-logout`); der Zurück-Pfeil sperrt nicht.
- Die Führung (Vorführmodus) braucht keine Anmeldung; Schritt „Der Admin-Bereich“ zeigt den neuen Knopf auf der Startseite (`admin-entry`), die folgenden Admin-Schritte öffnen den Bereich wie bisher. Es bleiben 27 Schritte; nach der Führung ist der echte Stand wie vorher.
- Kein echter Schutz: Die Anmeldung ist nur eine provisorische Bildschirmsperre. Geschützt sind die Daten allein durch die Zugriffsstufe der Plattform; alle `caps.isAdmin`-Prüfungen an den Datenaktionen bleiben unverändert.

### 10.12 Packen von hinten

- Wer mit dem letzten Stopp beginnt, hat Stopp 1 oben in der Kiste. Im Reiter „Sackerl“ steht dafür unter dem Fortschritt der Knopf „Reihenfolge umkehren“ (`#pack-order`, `aria-pressed`), bei mehr als einem Stopp.
- Umgekehrt ist nur die Anzeige der Sackerl-Karten; die Tour, die „Übersicht“ und das Fahren bleiben unverändert. Aktiv steht darunter `#pack-order-hint`: „Letzter Stopp zuerst. So liegt Stopp 1 oben in der Kiste.“
- Gemerkt wird es als Geräte-Einstellung `settings.packReverse` (Standard `false`), also auch für die nächste Tour.

### 10.13 Bildschirm bleibt beim Packen an

- Die Bildschirmsperre (`App.platform.wakeLock`) wird jetzt auch auf dem Bildschirm „Packen“ angefordert, nicht nur beim Fahren; auf allen anderen Bildschirmen wird sie freigegeben. Lehnt der Browser ab, bleibt alles wie bisher.

### 10.14 Summenkontrolle: Zahl im Artikelnamen, Wortlaut, Schreibweisen

- **PDF lesen:** Bricht ein Artikelname so um, dass eine Zeile nur aus einer Zahl besteht („Wurzelbrot“ / „250“), hielt der Leser die Zahl für eine Stoppnummer bzw. Menge; die Liste fiel dann auf das Lesen mit Claude zurück. `markWords` in `pdfparse.js` erkennt solche Zahlen jetzt als Text: Sie stehen bündig (±1) im normalen Zeilenabstand unter einem Textstück. Mengen stehen rechtsbündig links vom Namen, Stoppnummern in ihrer eigenen Spalte.
- **Wortlaut der Abweichung (Prüfen):** „Stückzahl weicht ab“, darunter ein Satz, was verglichen wird, je Artikel „Summenliste 3, bei den Stopps 1“ (`#check-rows`) und eine Zeile zur Gesamtzahl (`#check-total`): stimmt sie, steht dort, dass vermutlich ein Name verschieden gelesen wurde.
- **Schreibweisen angleichen:** `M.alignItemNames(tour)` läuft in `X.toTour`. Steht ein Artikel eines Stopps nicht in der Summenliste, gibt es dort aber genau einen fast gleich geschriebenen (ein Zeichen Unterschied, ab 10 Zeichen zwei; gleiche Ziffern), dem noch so viele Stück fehlen, bekommt er dessen Schreibweise. Echte Abweichungen bleiben sichtbar.

### 10.15 Zurück zum Packen, Sprung zum nächsten Sackerl, auffällige Vermerke

- **Zurück zum Packen:** Der Zurück-Pfeil auf „Fahren“ (`#back`, `aria-label` „Zurück zum Packen“) führt zum Packen statt zum Start (`A.backToPacking()`). Ist noch kein Stopp erledigt oder gemeldet, gilt die Tour wieder als nicht gestartet (`startedAt`, `navAt`, `etappeStart`, `etappeNav` leer); sonst bleibt alles und der Knopf am Packen heißt „Weiterfahren“. Zum Start kommt man über das Menü.
- **Sprung:** Wird ein Sackerl durch den letzten Haken oder „Alles gepackt“ fertig, rollt die Seite nach 250 ms zum nächsten offenen Sackerl (`packJump`, nicht in der Führung, ohne Animation bei „weniger Bewegung“). Liegt es direkt darunter, bleibt die Zeile „Sackerl 1–4“ des fertigen Stopps oben stehen; sie steht deshalb jetzt unter „Alles gepackt“ und nennt die Stoppnummer.
- **Vermerke:** `.packnote` ist ein gefüllter Balken mit Zeichen und 3 px Rahmen, das ganze Sackerl (`.panel.marked`) bekommt denselben 3-px-Rahmen. Farben: Probe Bernstein, Neukunde Blau, Reklamation Rot (`m-PRO`, `m-NEU`, `m-RKL`; bei mehreren bestimmt Reklamation vor Neukunde vor Probe den Rahmen).

### 10.16 Fahren: Stopps durchblättern

- Neben „Stopp 5 von 23“ stehen zwei umrandete Pfeile (`#stop-prev`, `#stop-next`, 48 px). Sie zeigen den vorigen bzw. nächsten Stopp **nur zur Ansicht** (`peekId`, örtlicher Zustand in `FahrenInner`); „dran“ bleibt immer der erste offene Stopp. In „Liste“ springt ein Tipp auf eine Zeile ebenfalls dorthin.
- Ansicht: Karte gestrichelt umrandet (`.stopcard.peek`), oben `#peek-band` mit Zustand („erledigt 05:12“, „nicht zugestellt“, „noch offen“) und „Nur Ansicht · dran ist Stopp 5“. Adresse, Ablage, Zugangshilfe und Inhalt gehören zum angesehenen Stopp, „Danach“ entfällt.
- Leiste in der Ansicht: „Navigation zu Stopp 4“ (`#peek-nav`, ändert nichts an der Tour), links „Zu Stopp 5“ (`#peek-back`), rechts bei offenen Stopps „Zugestellt“ (`#peek-done`, Abhaken außer der Reihe mit Rückgängig), sonst „Wieder öffnen“ (`#peek-reopen`). Beide verbuchenden Knöpfe laufen über die Doppeltipp-Sperre `booking()`. „Melden“ gibt es nur am aktuellen Stopp.
- Wechselt der aktuelle Stopp (abgehakt, wieder geöffnet, rückgängig), endet die Ansicht von selbst.
- Kopfzeile: „Stopp 12“ und „von 14“ bleiben je zusammen und brechen nur dazwischen um, falls es eng wird (Ersatzschrift ohne Netz).

### 10.17 Sprachen

- **Grundsatz:** Der deutsche Text ist der Schlüssel. `tr('Zugestellt')` liefert auf Deutsch genau diesen Text, in jeder anderen Sprache den Eintrag aus `js/lang/<code>.js`. Fehlt ein Eintrag, bleibt es deutsch. Deutsch ändert sich dadurch nie, und eine halbfertige Sprache ist benutzbar.
- **Bausteine** (`js/i18n.js`, läuft auch in Node): `App.i18n.t(key, vars)` mit Platzhaltern `{n}`; `mark(key)` für feste Listen am Dateianfang (übersetzt wird erst beim Zeichnen mit `tr(wert)`); `plural(n, eins, viele)`; Zusatz `##…` am Schlüssel unterscheidet gleiche Wörter und wird nie angezeigt. In jeder Datei heißen die Helfer `tr` und `trMark`.
- **Sprachwahl:** `settings.lang` – leer heißt „wie das Gerät“ (erste Sprache des Geräts, die es gibt, sonst Deutsch). Umschalter unten auf der Startseite (`#start-lang`) und in den Einstellungen (`#set-lang`); die Namen stehen immer in der eigenen Sprache.
- **Bleibt deutsch:** Admin-Bereich (`views-admin.js`); alles, was an die Zentrale geht oder für sie gespeichert wird (WhatsApp-Text, Grund einer Meldung – der Fahrer sieht ihn übersetzt); die Ansage am Stopp; die Anweisungen an Claude; Beispiel- und Kundendaten.
- **Neue Sprache in drei Schritten:** `node tools/i18n-check.mjs --template hu > js/lang/hu.js` (alle Schlüssel, Englisch als Hilfe), übersetzen, in `LANGS` (`js/i18n.js`) und `index.html` eintragen.
- **Prüfen:** `node tools/i18n-check.mjs` (jeder Text im Code hat eine Übersetzung, kein sichtbarer Text ohne `tr()`, Platzhalter gleich) und `node tools/i18n-walk.mjs` (läuft die Bildschirme in einer Prüfsprache ab, in der jeder übersetzbare Text in ⟦Klammern⟧ steht; mit `--lang en --width 360` zeigt es, wo englischer Text nicht passt). Der Rauchtest läuft fest auf Deutsch (`locale: de-AT`).
- **Grenze:** Mehrzahl kennt zwei Formen (eins, viele). Sprachen mit mehr Formen brauchen eine Erweiterung von `plural`.

### 10.18 10er-Etappen entfernt

- Die zweite Fahrweise „10er-Etappe“ (bis zu 10 Stopps auf einmal an Google Maps) gibt es nicht mehr. Grund: Kaum jemand nutzt sie, sie verwirrt neue Fahrer, und nach einer Unterbrechung (Handy verbindet sich neu mit dem Auto) beginnt Google Maps die Etappe von vorn. Es gibt nur noch einen Weg: Stopp für Stopp mit „Zugestellt & weiter“.
- Entfernt: Umschalter „Einzeln / 10er-Etappe“, Etappen-Leiste und Etappen-Knöpfe auf dem Fahren-Bildschirm; Schritt „Oder in 10er-Etappen“ der Führung (jetzt 26 Schritte); Hinweis in den Einstellungen; `etappe()`, `setMode`, `startEtappe`, `markEtappeNav` im Speicher; `etappeUrl` in `maps.js`; die Felder `mode`, `etappeStart`, `etappeNav` der Tour.
- Alte gespeicherte Touren: die drei Felder fallen beim Laden weg, die Tour fährt beim ersten offenen Stopp einzeln weiter.
- Abschnitte weiter oben, die Etappen beschreiben, gelten damit nicht mehr.

## 11. Admin-Bereich für den Franchise-Partner

Aus Fahrersicht ist die App fertig genug für weitere Tests. Jetzt soll der Admin-Bereich für den Franchise-Partner so nützlich werden, dass er die App für alle seine Touren einsetzt. Vier Fragen muss er beantworten: Wer fährt welche Tour? Was läuft gerade? Was passiert, wenn jemand ausfällt? Was bekommt jeder Fahrer am Monatsende? Was sich automatisieren lässt, läuft automatisch. Der Admin-Bereich bleibt deutsch (10.17); was Fahrer sehen, läuft über `tr()` und bekommt englische Einträge.

**Bestand:** Der Reiter „Heute“ (10.6) zeigt je Tour Stand und Fortschritt und markiert fehlende Touren nach der Alarmzeit rot. Grenzen der Plattform (siehe `db.d.ts`): Schreiben dürfen Besitzer, Bearbeiter (`admin`) und Mitwirkende aus der Organisation (`interact`); Besucher von außen lesen nur (`view`). Alles in Abschnitt 11 muss ohne `db` und für Leser ohne Schreibrecht sauber laufen (dann fehlt die Funktion still oder mit einem Hinweis, nichts bricht).

**Entscheidungen des Partners (Stand Dezember):**
- Die Ausfahrliste lädt heute jeder Fahrer mit eigenem Login als PDF von der Seite des Franchise-Gebers, dazu die Etiketten der Sackerl. Neu: Der Admin legt die Listen zentral ab, damit Springer und Notdienst sie im Ernstfall sofort haben (11.3).
- Wer im Notdienst übernimmt, bekommt die normale Stückvergütung und dazu einen einstellbaren Zuschlag. Wer den Notdienst verursacht (nicht erschienen), bekommt für die Tour nichts und eine einstellbare Pauschale abgezogen.
- Reklamationen erfasst der Admin von Hand, wenn sie beim Franchise-Geber eingehen. Abgezogen wird der Verkaufspreis des Artikels. Manche Reklamationen betreffen die Bäckerei (Qualität): Deshalb hat jede Reklamation einen Verursacher, und nur „Fahrer“ wird abgezogen, erst nach Klärung.
- Der Partner rechnet heute mit einer langen E-Mail je Fahrer ab. Die App erzeugt genau diesen Text automatisch, dazu eine Tabelle.
- Was im Artefakt nicht geht (Push-Nachricht bei geschlossener App, Alarm vom Server, Anmeldung ohne Claude-Konto, mehrere Betriebe), kommt mit der eigenen Website. Es bleibt im Plan und gehört in die Präsentation (11.10).

### 11.1 Runde „Admin 1“: Umfang

Gebaut wird jetzt: Fahrer und Einteilung (11.2), zentrale Listen (11.3), Übergabe mit Ausschreiben, Vergeben, automatischem Ausschreiben zur Alarmzeit und Pop-up bei den Fahrern (11.4), Heute-Ausbau (11.5), Reklamationen und Abrechnung (11.6), die Fahrerseite dazu (11.7). **Nicht** in dieser Runde: Aufteilen einer Tour auf mehrere Fahrer mit Einfügen in deren Route (11.9) – das greift in den Fahren-Kern ein, der bis nach den Tests am Wochenende unverändert bleibt.

Grundregeln für alles Neue:
- Keine echten Beträge, Namen, Adressen oder Telefonnummern in Code, Tests oder Beispieldaten (Beispielwerte frei wählen).
- Je Dokument ein Schreibvorgang nach dem anderen (`writeChain`), geschrieben wird nur bei echter Änderung, nie aus dem Rendern, nie aus einem Snapshot-Rückruf heraus (Ausnahme: die in 11.4 beschriebenen Einmal-Schreibvorgänge, jeweils mit Sperre und Prüfung vorher).
- Genau ein `onSnapshot` je Dokument bzw. Abfrage, nie aus dem Rendern. Abmelden, wenn es nicht mehr gebraucht wird.
- Während der Führung (`mem.demo`) wird nichts gelesen oder geschrieben; die neuen Zustandsfelder kommen in `GUIDE_KEYS`.
- Alles, was aus der Datenbank kommt, wird normalisiert (`M.norm…`), Texte gekürzt, nie als HTML verwendet.

### 11.2 Fahrer und Einteilung

**Datenbank**
| Pfad | Inhalt | lesen | schreiben |
|---|---|---|---|
| `team/fahrer` | `{ list:[ { id, name, role:'stamm'\|'springer', active, uid, fee } ], updatedAt, by }` | alle (`view`) | Admin |
| `intern/kontakt` | `{ phones:{ [fahrerId]: '+43…' }, rates:{ [fahrerId]: { perPiece, minPerTour } } (11.14), updatedAt, by }` | Admin | Admin |
| `claims/<uid>` | `{ uid, fahrerId, name, at }` – „Ich bin …“ eines Fahrers | Admin; jeder seinen eigenen | Admin; jeder seinen eigenen |
| `config/touren` | wie 10.6, je Tour zusätzlich `driver:{ '0'..'6': fahrerId }` (Stammfahrer je Wochentag, fehlt = keiner) und oben `autoOffer:true` | alle | Admin |
| `einteilung/<Datum>` | `{ date, tours:{ [tourKey]: { driver, reason:'urlaub'\|'krank'\|'vertretung'\|'sonstiges', note, by, at } }, updatedAt }` – Ausnahmen je Tag | alle | Admin |

- `id` = `M.uid('f')`; höchstens 60 Fahrer; `name` höchstens 60 Zeichen; `fee` (Softwaregebühr abziehen) Standard `true`; `uid` leer, bis verknüpft. Eine `uid` steht höchstens bei einem Fahrer.
- **Verknüpfen:** Ein Fahrer mit Schreibrecht und `caps.userId`, der in `team/fahrer` noch nicht vorkommt, sieht am Start eine Karte „Wer bist du?“ mit den aktiven Namen. Antippen schreibt `claims/<uid>`. Der Admin sieht offene Anfragen im Reiter „Fahrer“ („Konto von ‚<Name aus den Einstellungen>‘ möchte ‚Max‘ sein“) und bestätigt (setzt `uid`, löscht die Anfrage) oder lehnt ab (löscht die Anfrage). Bis dahin zeigt die Karte „Wartet auf Bestätigung“. Ohne Fahrerliste oder ohne Schreibrecht gibt es die Karte nicht.
- **Soll-Fahrer** eines Tages: Ausnahme aus `einteilung/<Datum>` vor Stammfahrer aus `config/touren`.

**Zustand:** `team` (`null` oder normalisiert), `phones` (`{}`; nur Admin), `claims` (`[]`; nur Admin), `myClaim` (`null` oder `{ fahrerId, at }`), `einteilung` (`{ [Datum]: { date, tours } }`, geladene Tage).

**Selektoren:** `me(state)` → `{ fahrer: Fahrer|null, pending: bool, canClaim: bool }` (über `caps.userId`) · `plan(state, date)` → `{ [tourKey]: { fahrerId, name, source:'stamm'|'einteilung', reason, note } }` für die Touren, die an dem Wochentag fahren · `fahrerName(state, id)`.

**Aktionen (Admin, sonst `false`):** `saveTeam({ list, phones })` → `Promise<boolean>` (ein Schreibvorgang je Dokument; `phones` getrennt nach `intern/kontakt`) · `confirmClaim(uid, fahrerId)` · `rejectClaim(uid)` · `saveTourList` nimmt zusätzlich `driver` je Tour und `autoOffer` · `setException(date, tourKey, { driver, reason, note } | null)`.
**Aktion (Fahrer):** `claimDriver(fahrerId)` → `Promise<boolean>`.

### 11.3 Zentrale Listen

| Pfad | Inhalt | lesen | schreiben |
|---|---|---|---|
| `listen/<Datum>_<tourKey>` | `{ date, tourKey, title, stops, pieces, problems:[…], tour:{ title, date, depot, km, partner, totals, stops:[ { no, address, plz, city, name, note, marks, items:[{ name, qty }] } ] }, by, at }` | Mitwirkende (`interact`) | Admin |

- Admin → Heute → „Listen hochladen“: ein oder mehrere PDFs auf einmal. Jedes PDF wird lokal gelesen (`X.readPdfLocal([datei])`, ohne Claude). Damit eine Liste mit kleinen Fehlern (z. B. Summenabweichung) trotzdem abgelegt werden kann, bekommt `App.pdfparse.parse(pages, opts)` die Option `{ lenient:true }`: Es gibt die Tour auch bei Problemen zurück, solange Stopps gefunden wurden (`ok` bleibt `false`, `problems` voll). Der Fahrer-Ablauf ruft weiter ohne Option auf und ändert sich nicht.
- Datum aus dem Listenkopf (`TT.MM.JJJJ` → ISO), sonst heute; `tourKey` = `M.normKey(title)`. Gibt es die Liste schon, wird sie ersetzt. Ergebnis je Datei: `{ name, ok, date, tourKey, title, stops, pieces, problems, replaced, reason }` (`reason`: `no_tour` | `not_pdf` | `write` | `forbidden`).
- Größe: Ein Listendokument muss unter 256 KiB bleiben; bei mehr als 200 KiB nicht ablegen (`reason:'too_big'`).
- Aufräumen wie die Tagesstände: älter als 14 Tage löschen, erst nachdem die Abrechnung die Stückzahl übernommen hat (11.6).
- Zustand `lists` (`{ [id]: Listendokument }`, geladene Tage). Aktionen (Admin): `uploadLists(files)` → `Promise<[Ergebnis]>` · `removeList(id)`.

### 11.4 Übergabe: abgeben, ausschreiben, vergeben, übernehmen

| Pfad | Inhalt | lesen | schreiben |
|---|---|---|---|
| `uebergabe/<Datum>_<tourKey>` | Übergabe (unten) | Mitwirkende | Mitwirkende |

```js
{ date, tourKey, title,
  state: 'offen' | 'ausgeschrieben' | 'vergeben',
  cause: 'abgabe' | 'admin' | 'nicht_erschienen', reason: 'krank'|'urlaub'|'verschlafen'|'sonstiges'|'', note,
  from, fromName,                 // Soll-Fahrer (fahrerId, Name zum Zeitpunkt)
  to, toName, toUid,              // Übernehmer (fahrerId oder leer, Name, Konto)
  penalty, bonus,                 // Notdienst-Pauschale beim Verursacher / Zuschlag beim Übernehmer
  auto,                           // automatisch zur Alarmzeit ausgeschrieben
  createdAt, updatedAt, takenAt, log:[ { at, by, what } ] }   // log höchstens 20 Einträge
```
- **Abgeben (Fahrer):** Menü „Tour abgeben“ → Tour (vorgewählt: die eigene Tour des Tages laut Soll-Plan), Tag (heute, morgen oder Datum), Grund, Notiz → `state:'offen'`, `cause:'abgabe'`. Zurückziehen geht, solange `offen`. Vorgaben: `penalty:false`; `bonus` = Tag ist heute.
- **Admin:** „Ausschreiben“ (`ausgeschrieben`; ohne Übergabe vorher `cause:'admin'`), „Vergeben an …“ (`vergeben`, `to`), „Zurücknehmen“ (Dokument löschen: der Soll-Fahrer fährt), Schalter „Notdienst-Pauschale“ und „Zuschlag“, Grund und Notiz.
- **Automatisch zur Alarmzeit** (`config/touren.autoOffer`, Standard an): Jedes Gerät mit Schreibrecht, auf dem heute die App offen ist (Admin oder Fahrer), prüft beim Eintreffen der Tagesdaten und dann einmal pro Minute, solange die Seite sichtbar ist: Es ist heute und nach der Alarmzeit, die Tour fährt heute laut Liste, ihr Soll-Fahrer ist mit einem Konto verknüpft (sonst meldet er nie einen Stand und die Tour würde jeden Morgen ausgeschrieben), es gibt für sie keinen Tagesstand (`status`) und keine Übergabe → Übergabe anlegen mit `state:'ausgeschrieben'`, `cause:'nicht_erschienen'`, `auto:true`, `penalty:true`, `bonus:true`, `from` = Soll-Fahrer. Eine Übergabe `offen` von heute wird zur Alarmzeit ebenso `ausgeschrieben`. Erst prüfen, wenn Tagesstand und Übergaben dieses Tages vom Server geladen sind (nicht aus dem Zwischenspeicher).
- **Nur einer legt an, nur einer übernimmt:** Anlegen und Annehmen laufen über `doc.acquire({ holder, ttlMs:10000 })` → `get()` → nur schreiben, wenn der erwartete Zustand noch gilt. `{ acquired:false }` heißt: jemand anderer ist gerade dran (beim Annehmen → `reason:'taken'`).
- **Fahrer kommt doch:** Erscheint für eine Tour mit automatischer Übergabe (`auto`, `ausgeschrieben`, noch kein `to`) ein Tagesstand, löscht das Gerät, das ihn sieht (Admin oder der Fahrer selbst beim Einlesen), die Übergabe. Ist sie schon vergeben, sieht der Fahrer am Start „Deine Tour <Name> hat heute <Übernehmer> übernommen.“
- **Pop-up beim Fahrer:** Gibt es heute eine Übergabe `ausgeschrieben`, die nicht die eigene Tour ist, und darf das Gerät schreiben, erscheint einmal ein Blatt „<Tour> ist offen – übernehmen?“ (Stopps und Stück, wenn die Liste zentral liegt; Grund ohne Namen des Verursachers). „Übernehmen“ → `acceptOffer(id)`; „Nein danke“ → `dismissOffer(id)` (nur dieses Gerät, bleibt bis zum nächsten Tag weg). Solange offen, steht am Start zusätzlich eine Zeile mit „Ansehen“.
- **Nach dem Übernehmen:** Liegt die Liste zentral, lädt `loadTakeover(id)` sie als aktuelle Tour (Bildschirm Prüfen, `tour.takeover = { id, from, fromName }`, `statusDate` = heute). Läuft gerade eine eigene echte Tour, die nicht fertig ist: `{ ok:false, reason:'busy' }`, und am Start steht „Übernommene Tour <Name> laden“, sobald die eigene fertig ist. Ohne zentrale Liste: Hinweis „Hol dir die Liste wie gewohnt als PDF und lies sie ein.“
- **Zustand:** `handovers` (`{ [id]: Übergabe }`, heute und der gewählte Tag), `offerDismissed` (`{ [id]: true }`, auf dem Gerät, ältere Tage fallen weg).
- **Selektoren:** `openOffers(state)` → Übergaben `ausgeschrieben` von heute, nicht weggedrückt, nicht die eigene · `myTakeover(state)` → heutige Übergabe an mich (`to` = mein Fahrer oder `toUid` = meine Kennung) mit `{ handover, list: bool, loaded: bool }` · `myGiveAways(state)`.
- **Aktionen:** Fahrer: `giveAwayTour({ date, tourKey, reason, note })` · `withdrawGiveAway(id)` · `acceptOffer(id)` → `Promise<{ ok, reason }>` (`taken` | `gone` | `refused` | `error`) · `dismissOffer(id)` · `loadTakeover(id)` → `Promise<{ ok, reason }>` (`busy` | `no_list` | `error`). Admin: `offerTour(date, tourKey)` · `assignTour(date, tourKey, fahrerId)` · `setHandover(id, patch)` (`penalty`, `bonus`, `reason`, `note`) · `cancelHandover(id)`.
- **Tagesstand:** `status/<Datum>_<tourKey>` bekommt zusätzlich `uid` (Kennung des Geräts, das die Tour fährt) und `pieces` (`M.tourPieces`); `takeover` (`true`, wenn übernommen).
- Grenze im Artefakt: Ausschreiben und Pop-up wirken nur auf Geräten, auf denen die App offen ist. Um 4:30 sind die anderen Fahrer in der Backstube und haben sie offen; der schlafende Fahrer und ein Springer zu Hause bekommen nichts. Push kommt mit der eigenen Website (11.8).

### 11.5 Heute (Ausbau)

- Oben „Listen hochladen“ (11.3) mit Ergebnisliste nach dem Hochladen.
- Je Tour zusätzlich: Soll-Fahrer (mit Kennzeichen „Ausnahme: Urlaub“ usw.), Knöpfe „Anrufen“ (`tel:`) und „WhatsApp“ (`https://wa.me/<Ziffern>`), sobald eine Nummer hinterlegt ist. Fährt laut Tagesstand ein anderer Fahrer (über `uid`), steht „fährt: X (statt Y)“.
- Kennzeichen „Liste liegt bereit“ bzw. „Liste fehlt“.
- Übergabe-Zeile: „abgegeben (krank)“, „ausgeschrieben seit 04:30“, „übernommen von X um 04:41“, mit „Ausschreiben“, „Vergeben an …“ (Blatt mit Fahrern: Springer und Fahrer ohne eigene Tour an dem Tag zuerst), „Zurücknehmen“ und den Schaltern Pauschale/Zuschlag.
- Fehlt eine Tour nach der Alarmzeit und ist noch nichts passiert: „Ausschreiben“ und „Vergeben an …“ direkt an der roten Zeile.

### 11.6 Reklamationen und Abrechnung

| Pfad | Inhalt | lesen | schreiben |
|---|---|---|---|
| `abrechnung/<JJJJ-MM>` | Monatsbuch (unten) | Admin | Admin |
| `auszug/<uid>` | `{ months:{ [JJJJ-MM]: Auszug } }` – abgeschlossene Abrechnungen eines Fahrers | Admin; jeder seinen eigenen (`view`) | Admin |
| `produkte/<key>` | zusätzlich `price` (Verkaufspreis je Stück, Admin) | alle | Admin |
| `config/app` | zusätzlich `billing:{ feeMonth, penalty, bonus }` | alle | Admin |

```js
// Monatsbuch
{ month:'2026-12', closed:false, closedAt:null, updatedAt, by,
  days: { '<Datum>_<tourKey>': { date, tourKey, title, driver, driverName, pieces, stops, delivered, notDelivered,
          source:'status'|'liste'|'hand', guess, edited,
          takeover: null | { from, fromName, cause, penalty, bonus } } },
  reklamationen: { [id]: { id, date, tourKey, title, driver, stop, article, qty, price, cause:'fahrer'|'baeckerei'|'sonstiges', state:'klaerung'|'abziehen'|'kein_abzug', note, at, by } },
  korrekturen: { [id]: { id, driver, amount, note, at, by } } }    // amount: + Gutschrift, − Abzug
```
- **Tage einsammeln** (`refreshLedger()`): Tagesstände, Übergaben und Listen der letzten 14 Tage (je eine Abfrage `date >= Stichtag`) werden zu Zeilen: Fahrer aus `status.uid` (verknüpfter Fahrer), sonst Name aus `status.by` (ohne Groß/Klein), sonst Soll-Fahrer mit `guess:true`; bei Übergabe `vergeben` der Übernehmer. Stück aus dem Tagesstand, sonst aus der zentralen Liste. Zeilen mit `edited:true` bleibt unberührt. Je betroffenem Monat ein Schreibvorgang, nur bei Änderung. Läuft, wenn ein Admin „Heute“ oder „Abrechnung“ öffnet (höchstens einmal pro Stunde und Besuch), und immer vor dem Aufräumen: Tagesstände, Listen und Übergaben werden erst gelöscht, wenn ihr Monat erfolgreich eingesammelt ist.
- **Fehlende Tage:** Für jeden Tag des Monats bis heute und jede Tour, die an dem Wochentag fährt, ohne Zeile → Hinweis „Tour Ost am 03.12.: keine Daten“ mit „Nachtragen“ (Fahrer, Stück).
- **Rechnung** (`M.billing(ledger, ctx)`, rein, in Node getestet), je Fahrer:
  - Touren: je Zeile mit `driver` = Fahrer: Stück × Satz, mindestens Mindestbetrag je Tour (Sätze aus `config/app.pay`).
  - Zuschlag: je Zeile mit `takeover.bonus` und `driver` = Fahrer: + `billing.bonus`.
  - Notdienst: je Zeile mit `takeover.penalty` und `takeover.from` = Fahrer: − `billing.penalty` (die Tour selbst zählt beim Übernehmer).
  - Softwaregebühr: − `billing.feeMonth`, wenn `fee` und mindestens eine Tour im Monat.
  - Reklamationen: − `qty × price` für `cause:'fahrer'` und `state:'abziehen'`, `driver` = Fahrer.
  - Korrekturen: ± `amount`.
  - Ergebnis `{ drivers:[ { fahrerId, name, tours, pieces, pay, bonus, penalties, fee, reklamationen, korrekturen, total, lines:[…] } ], sums, missing:[…], open:{ klaerung:n } }`; Beträge auf Cent gerundet; ohne Satz `known:false`.
- **Reklamation erfassen:** Datum, Tour (der Fahrer kommt aus dem Monatsbuch bzw. Soll-Plan, änderbar), Kunde/Stopp (Auswahl aus der zentralen Liste, wenn es sie noch gibt, sonst Freitext), Artikel (Auswahl aus Produkten oder frei), Menge, Preis je Stück (vorbelegt aus `price`), Verursacher, Status, Notiz. Aus einer Meldung „nicht zugestellt“ (Admin → Meldungen) gibt es „Als Reklamation erfassen“ mit vorbelegten Feldern.
- **Monat abschließen:** setzt `closed`, friert die Rechnung ein (`closedTotals`) und schreibt für jeden Fahrer mit `uid` seinen Auszug nach `auszug/<uid>`. „Wieder öffnen“ hebt das auf (Auszüge werden beim nächsten Abschluss ersetzt). Ein abgeschlossener Monat ändert sich beim Einsammeln nicht mehr.
- **Ausgabe:** je Fahrer „Abrechnung als Text“ (`sel.statementText(state, ym, fahrerId)`: Monat, Touren mit Datum und Stück, Zuschläge, Abzüge mit Grund, Summe – der Text, den der Partner heute als E-Mail schreibt) mit „Kopieren“, „Per E-Mail“ (`mailto:` mit Betreff und Text) und „Per WhatsApp“; für alle „Tabelle herunterladen“ (`sel.billingCsv(state, ym)`, Strichpunkt getrennt, Dezimalkomma, UTF-8 mit BOM) über die Fähigkeit `downloads` (`P.downloads.save`), ohne sie „Tabelle kopieren“.
- **Zustand:** `ledger` (`{ [JJJJ-MM]: Monatsbuch }`, nur Admin, geladene Monate), `billingMonth`, `statement` (eigene Auszüge des Fahrers oder `null`).
- **Aktionen (Admin):** `refreshLedger()` → `Promise<{ months, rows }>` · `setBillingMonth(ym)` · `saveLedgerRow(ym, row)` (setzt `edited`) · `removeLedgerRow(ym, id)` · `saveReklamation(ym, r)` · `removeReklamation(ym, id)` · `saveCorrection(ym, k)` · `removeCorrection(ym, id)` · `closeMonth(ym)` · `reopenMonth(ym)` · `exportCsv(ym)` → `Promise<{ ok, reason }>` · `saveCentral` nimmt `billing` · `saveProduct` nimmt `price`.

### 11.7 Fahrerseite

- Start: Karte „Wer bist du?“ (11.2), Pop-up und Zeile für offene Touren (11.4), Karte „Übernommene Tour laden“, Hinweis „Deine Tour … hat heute … übernommen“.
- Menü: „Tour abgeben“ (nur mit Schreibrecht und Tourenliste).
- Fahrtenbuch: Abschnitt „Abrechnungen“ mit den abgeschlossenen Monaten aus `auszug/<uid>` (Summe, darunter die Zeilen).
- Alle neuen Fahrertexte über `tr()`, englische Einträge in `js/lang/en.js`; `node tools/i18n-check.mjs` ohne Fehler.
- Der Fahren-Bildschirm, das Packen und die Doppeltipp-Sperren bleiben unverändert.

### 11.8 Was im Artefakt geht und was die eigene Website braucht

| | Artefakt | eigene Website |
|---|---|---|
| Fahrer, Einteilung, Listen, Reklamationen, Abrechnung (Admin-Seite) | ja | ja |
| Stand, Übernahmen und „Tour abgeben“ der Fahrer | nur von Fahrern, die zentral speichern dürfen | von allen |
| Ausschreibung | Pop-up bei offener App | dazu Push-Nachricht, auch bei geschlossener App |
| Alarm zur Alarmzeit | nur, wenn jemand die App offen hat | Server prüft und benachrichtigt (auch Anruf-/SMS-Kette denkbar) |
| Anmeldung | Claude-Konto | E-Mail oder Telefon, ohne Claude |
| Mehrere Betriebe | je Betrieb eine eigene Kopie | ein System, getrennte Betriebe, Zählung der Stopps je Betrieb |

Logik und Oberfläche sprechen nur mit `platform.js`. Beim Umzug wird die Speicherschicht getauscht, der Rest bleibt.

### 11.9 Später: Tour aufteilen

Die Liste steht in Fahrreihenfolge, also wird sie in zusammenhängende Abschnitte geteilt. Jeden Abschnitt schlägt die App dem anwesenden Fahrer vor, dessen eigene Tour die meisten gleichen Postleitzahlen und Orte hat, und fügt ihn dort bei den Stopps derselben Postleitzahl ein (sonst am Ende). Dafür braucht eine Tour Stopps aus einer fremden Tour (Herkunft `fromTour`, Anzeige mit der Stoppnummer der Herkunftstour, damit das Etikett passt); Packen und Fahren zeigen sie markiert. Übernommene Teile werden nur nach Stück bezahlt, der Mindestbetrag gilt je ganzer Tour. Echte Fahrzeiten statt Postleitzahl-Abgleich erst mit einem Kartendienst (eigener Server).

### 11.10 Für die Präsentation merken

Die Präsentation für Franchise-Partner zeigt, was die App kann, und ausdrücklich auch, was mit der eigenen Website dazukommt:
- Fahrer: Liste als PDF oder Foto einlesen, Kontrolle gegen die Summenliste, Packen (auch von hinten), Stopp für Stopp mit Navigation, Melden mit Foto, Produktbilder, Zugangshilfen mit Fotos und Videos, Fahrtenbuch mit Verdienst, Englisch.
- Partner: Live-Übersicht aller Touren, Meldungen, Kundenkartei, Produktkatalog, Fahrer und Einteilung, zentrale Listen, Notdienst mit Ausschreiben und Übernahme, Reklamationen, Monatsabrechnung auf Knopfdruck.
- Mit der eigenen Website: Push-Alarm um 4:30 auch bei geschlossener App, automatische Benachrichtigung von Springern, Anmeldung ohne Claude-Konto, Tour aufteilen mit echten Fahrzeiten, mehrere Betriebe in einem System.

### 11.11 Abnahme Runde „Admin 1“

- `node tools/test-core.mjs`: alle alten Tests grün, dazu neue für `normTeam`, `plan` (Stamm, Ausnahme), `M.billing` (Satz/Mindestbetrag, Zuschlag, Pauschale beim Verursacher, Gebühr nur bei mindestens einer Tour, Reklamation nur „fahrer“ + „abziehen“, Korrektur, Rundung), Einsammeln (Fahrer aus `uid`, aus Name, geraten; Übergabe; `edited` bleibt), automatisches Ausschreiben (vor/nach Alarmzeit, mit/ohne Tagesstand, nur einmal bei zwei Geräten über die Sperre), Annehmen (zweiter bekommt `taken`), `loadTakeover` (lädt, `busy`), `uploadLists` mit lenient, Regeln (Fahrer liest `intern` nicht, schreibt `team` nicht, liest nur den eigenen Auszug).
- `tools/mock-claude.js`: Regeln aus 11.2–11.6 (`{self}` mit `write:'admin'` für `auszug`), `acquire` mit Ablaufzeit, `downloads.save`.
- `node tools/smoke.mjs --mock`: alte Schritte grün; neue Schritte: Fahrer anlegen und Stammfahrer setzen; Liste hochladen (Beispiel-PDF aus `tools/fixtures`); Tour ausschreiben → zweite Rolle sieht Pop-up → übernimmt → Tour geladen; Reklamation erfassen; Abrechnung zeigt Summe; Monat abschließen → Fahrer sieht Auszug.
- `node tools/i18n-check.mjs`: 0 Fehler. `bash denylist-check.sh`: sauber.

### 11.12 Umsetzung Logik (Stand Admin 1)

Nur Logik, keine Oberfläche. Die Oberfläche arbeitet ausschließlich gegen `App.actions`, `App.sel` und `App.store.getState()`.

**Zustand (neu in `defaultState`):** `team` (`{list:[{id,name,role:'stamm'|'springer',active,uid,fee}],updatedAt,by}` oder `null`), `phones` (`{fahrerId:nummer}`, nur Admin), `claims` (Admin: alle offenen Anfragen `[{uid,fahrerId,name,at}]`), `myClaim` (eigene Anfrage oder `null`), `einteilung` (`{datum:{date,tours:{tourKey:{driver,reason,note,by,at}}}}`), `lists` (`{id:{date,tourKey,title,stops,pieces,by,at}}`, ohne Stopps im Detail), `handovers` (`{id:Übergabe}`, id = `datum_tourKey`), `offerDismissed` (`{id:true}`, nur Gerät, nur ab heute), `ledger` (`{ym:Monatsbuch}`), `ledgerState` (`aus|laedt|bereit|fehler`), `billingMonth` (`YYYY-MM`), `statement` (`{months:{ym:Auszug}}` oder `null`). `caps.downloads` (bool). `tourList` hat `autoOffer` (Standard `true`) und je Tour `driver:{'0'..'6':fahrerId}` (Schlüssel fehlt, wenn leer). `ADMIN_TABS` = `heute, meldungen, kartei, produkte, zentral, fahrer, abrechnung`. Tagesstand-Dokument neu: `uid`, `pieces`, `takeover`. Zentral: `billing:{feeMonth,penalty,bonus}`; Produkt: `price`.

**Selektoren (`App.sel`):** `me(state)` → `{fahrer,pending,canClaim}`; `plan(state,date)` → `{tourKey:{fahrerId,name,source:'stamm'|'einteilung',reason,note}}`; `fahrerName(state,id)`; `phoneOf(state,id)`; `openOffers(state,now?)` → Übergaben `ausgeschrieben`, heute, nicht eigene, nicht weggedrückt (nur mit Schreibrecht); `myTakeover(state,now?)` → `{handover,list,loaded}|null`; `myGiveAways(state)`; `takenFromMe(state,now?)` (Übergaben meiner Tour, `vergeben`); `billingCtx(state)`; `billing(state,ym,now?)` → `{month,known,drivers:[{fahrerId,name,tours,pieces,pay,bonus,penalties,fee,reklamationen,korrekturen,total,lines:[{kind,date,text,amount}]}],sums,missing:[{date,tourKey,name}],open:{klaerung},closed?}` (abgeschlossener Monat liefert die eingefrorenen Summen); `statementText(state,ym,fahrerId)` → Text; `billingCsv(state,ym)` → CSV (BOM, `;`, Dezimalkomma). `dayBoard`-Zeilen haben zusätzlich `plan, driverNow, phone, handover, hasList`.

**Aktionen (`App.actions`):**
- Fahrer: `saveTeam({list,phones})` → `Promise<boolean>`; `claimDriver(fahrerId)`, `confirmClaim(uid,fahrerId)`, `rejectClaim(uid)` → `Promise<boolean>`; `setException(date,tourKey,{driver,reason,note}|null)` → `Promise<boolean>`; `saveTourList` nimmt zusätzlich `driver` je Tour und `autoOffer`; `saveCentral` nimmt `billing`; `saveProduct` nimmt `price`.
- Listen: `uploadLists(files)` → `Promise<[{name,ok,date,tourKey,title,stops,pieces,problems,replaced,reason}]>` (`reason`: `no_tour|not_pdf|write|forbidden|too_big`; Listen mit Abweichungen werden mit `problems` trotzdem abgelegt); `removeList(id)` → `Promise<boolean>`.
- Übergabe (Fahrer): `giveAwayTour({date,tourKey,reason,note})` → `{ok,reason,id}`; `withdrawGiveAway(id)` → `{ok,reason}`; `acceptOffer(id)` → `{ok,reason,load}` (`taken|gone|refused|error|demo`; bei Erfolg wird `loadTakeover` aufgerufen); `dismissOffer(id)`; `loadTakeover(id)` → `{ok,reason}` (`busy|no_list|error|gone|forbidden|demo`).
- Übergabe (Admin): `offerTour(date,tourKey)`, `assignTour(date,tourKey,fahrerId)`, `setHandover(id,{penalty,bonus,reason,note})`, `cancelHandover(id)` → `{ok,reason}` (kein Admin: `forbidden`).
- Abrechnung: `refreshLedger()` → `{months,rows}`; `setBillingMonth(ym)`; `saveLedgerRow/removeLedgerRow/saveReklamation/removeReklamation/saveCorrection/removeCorrection(ym,…)` → `{ok,reason[,id]}` (abgeschlossen: `closed`); `closeMonth(ym)` → `{ok,reason,auszuege,failed}`; `reopenMonth(ym)` → `{ok,reason}`; `exportCsv(ym)` → `{ok,reason}` (`unavailable|declined|forbidden|…`); `cleanupStatus()` → Anzahl gelöschter Tagesstände (sammelt vorher ein, löscht nur Monate, deren Monatsbuch geschrieben ist).
- Im Vorführmodus (Führung) lesen und schreiben alle neuen Aktionen nichts und liefern `false`/`ok:false`.

**Plattform (`App.platform`):** `team`, `phones` (`get/onChange/init/startWatch/save/clearLocal`), `claims` (`watchAll, watchOwn, set, remove`), `einteilung` (`watch, range, setTour`), `listen` (`watchDay, get, range, save, remove, cleanup`), `handover` (`watchFrom, watchDay, get, range, mutate(id,fn,{holder,lease}), cleanup`; `mutate` = acquire, lesen, bedingt schreiben; Gründe `busy|refused|<skip>|<code>`), `ledger` (`watch, get, update(ym,fn)`), `auszug` (`watch, write(uid,ym,eintrag|null)`), `downloads` (`available(), save({filename,data})`), `status.watchToday/range/cleanup(now,months)`. Fähigkeit `downloads` wird erkannt und in `caps.downloads` gespiegelt (im Manifest zu deklarieren).

**Pfade:** `team/fahrer`, `intern/kontakt`, `claims/<uid>`, `einteilung/<datum>`, `listen/<datum>_<tourKey>` (≤ 200 KiB), `uebergabe/<datum>_<tourKey>`, `abrechnung/<YYYY-MM>`, `auszug/<uid>`, dazu bestehend `config/*`, `produkte/*`, `meldungen/*`, `status/*`.

**`db.rules` (vollständig):**
```
[
  { "path": "produkte", "write": "admin" },
  { "path": "config", "write": "admin" },
  { "path": "meldungen", "read": "admin", "write": "admin" },
  { "path": "meldungen/{self}", "read": "interact", "write": "interact" },
  { "path": "status", "read": "interact", "write": "interact" },
  { "path": "team", "read": "view", "write": "admin" },
  { "path": "intern", "read": "admin", "write": "admin" },
  { "path": "claims", "read": "admin", "write": "admin" },
  { "path": "claims/{self}", "read": "interact", "write": "interact" },
  { "path": "einteilung", "read": "view", "write": "admin" },
  { "path": "listen", "read": "interact", "write": "admin" },
  { "path": "uebergabe", "read": "interact", "write": "interact" },
  { "path": "abrechnung", "read": "admin", "write": "admin" },
  { "path": "auszug", "read": "admin", "write": "admin" },
  { "path": "auszug/{self}", "read": "view", "write": "admin" }
]
```

**Automatische Prüfung:** läuft auf Geräten mit Schreibrecht (Admin oder `canWrite`), nur wenn Tagesstände und Übergaben von heute vom Server geladen sind und `tourList.autoOffer !== false`: entfernt automatische „nicht erschienen“-Übergaben, sobald ein Tagesstand erscheint; schreibt `offen` nach der Alarmzeit als `ausgeschrieben`; legt für Touren von heute ohne Tagesstand und ohne Übergabe eine an (Sperre über `acquire`, nur ein Gerät gewinnt). Test-Hebel: `store._autoCheck(nowMs)` → `Promise<{created,offered,removed}>`; Option `createStore({autoCheck:false})` schaltet Timer und Auslöser ab, `autoInterval` (ms, Standard 60000) steuert den Takt. Der globale `App.store` läuft im Test mit echter Uhr, `tools/test-core.mjs` stellt ihn deshalb still (`_mem.autoSched`/`_mem.tick`).

### 11.13 Umsetzung Oberfläche (Stand Admin 1)

- Neue Datei `js/views-admin2.js` (deutsch, ohne `tr()`, nach `views-admin.js` geladen): Listen hochladen (`#adm-upload`), Tour-Zeile in „Heute“ mit Soll-Fahrer, Ausnahme (`[data-act=plan-edit]`), Anrufen/WhatsApp, Übergabe-Block (`.hv`: `offer`, `assign-open`, `hv-cancel`, Schalter `#adm-pen-<key>`/`#adm-bon-<key>`); Reiter „Fahrer“ (`#adm-fahrer`: Anfragen, Fahrerliste mit Blatt, Einteilung `#adm-asg-<tourKey>-<Wochentag>`); Reiter „Abrechnung“ (`#adm-abrechnung`: Monat, fehlende Tage, Fahrerkarten mit Blatt `#adm-statement` – Text kopieren, E-Mail, WhatsApp, Korrekturen –, Touren des Monats, Reklamationen mit Blatt `#adm-rekl-form`, `#adm-refresh`, `#adm-csv`/`#adm-csv-copy`, `#adm-close`/`#adm-reopen`).
- `js/views-admin.js`: sieben Reiter (Heute, Meldungen, Abrechnung, Fahrer mit Zahl offener Anfragen, Kartei, Produkte, Zentral); Meldung „nicht zugestellt“ → „Als Reklamation erfassen“; Schalter `#adm-auto-offer`; Beträge `#z-fee`, `#z-pen`, `#z-bon`.
- `js/views-produkte.js`: Verkaufspreis `#prod-price` im Produktblatt (Admin).
- Fahrerseite (`js/views.js`, `js/app.js`, englisch in `js/lang/en.js`, Abschnitt „Admin 1 (Fahrer)“): Start mit offenen Touren und Pop-up (`#drv-offer`), „Übernommene Tour laden“ (`#drv-takeover-load`), „Wer bist du?“ (`#drv-claim`), eigene Abgaben (`#drv-gives`); Menü „Tour abgeben“ (`#menu-giveaway`, Blatt `#drv-give`); Fahrtenbuch „Abrechnungen“ (`#drv-statements`).
- `tools/smoke.mjs`: Bildschirme `admin:abrechnung`, `admin:fahrer`; Ablauf Admin (Fahrer, Einteilung, Liste hochladen, Übergabe, Reklamation, Abrechnung, Monat abschließen) und Fahrer (Pop-up, Übernehmen, später laden, Tour abgeben, Abrechnung im Fahrtenbuch, „Wer bist du?“). `tools/i18n-walk.mjs` nimmt `--seed datei.json [--level] [--user]`.
- Das Pop-up springt nur bei Fahrern auf (verknüpftes Fahrerkonto oder kein Admin). Ein Admin ohne Fahrerkonto sieht offene Touren nur als Zeile mit „Ansehen“ und kann von dort trotzdem übernehmen.
- „Liste fehlt“ erscheint in „Heute“ nur, solange es für die Tour noch keinen Tagesstand gibt.
- Veröffentlicht als Version 22 mit `downloads: true` und den vollständigen `db.rules` aus 11.12.

### 11.14 Vergütung nur vom Admin

Fahrer tragen ihre Vergütung nicht mehr selbst ein. Sie kommt ausschließlich vom Admin.

- **Zentral:** `config/app.pay { perPiece, minPerTour }` (Admin → Zentral), gilt für alle.
- **Eigener Satz je Fahrer (optional):** Admin → Fahrer → Fahrer antippen → „Eigener Satz je Stück (€)“ `#adm-driver-pp` und „Eigener Mindestbetrag je Tour (€)“ `#adm-driver-min`. Leer = zentrale Vorgabe, jedes Feld fällt einzeln auf zentral zurück. Im Fahrerblatt steht der zentrale Wert als Platzhalter (`zentral: 0,50`), in der Fahrerliste zeigt ein Chip „eigener Satz“ die Fahrer mit eigenem Satz.
- **Ablage:** im Admin-Dokument `intern/kontakt` neben den Telefonnummern: `rates: { [fahrerId]: { perPiece: Zahl|null, minPerTour: Zahl|null } }`. Je Feld nur Zahlen ≥ 0, Einträge, bei denen beide Werte `null` sind, entfallen (`M.normPhones`, `M.normRate`). Zustand `state.rates` (`{}` ohne Sätze), geladen, beobachtet, lokal gemerkt und gelöscht (`clearLocal`) wie `phones`. `saveTeam({ list, phones, rates, mirror })` schreibt `phones` und `rates` immer zusammen in dasselbe Dokument (ein fehlender Teil bleibt aus dem Zustand erhalten).
- **Spiegel für den Fahrer:** `auszug/<uid>` bekommt das Feld `rate: { perPiece, minPerTour } | null` (Fahrer liest den eigenen Auszug, nur Admins schreiben). `M.normAuszug` behält `rate`; der Fahrer sieht es als `state.statement.rate`. `platform.auszug.setRate(uid, rate|null)` schreibt nur dieses Feld und lässt `months` stehen (gleiche Schreibkette und Normalisierung wie `auszug.write`, bei `null` ohne bestehendes Dokument wird nichts angelegt).
- **Wer spiegelt (Admin-Gerät):** (a) `saveTeam` für die in `mirror` genannten Fahrer mit `uid` (das Fahrerblatt nennt den gespeicherten Fahrer), (b) `confirmClaim`, wenn der Fahrer einen Satz hat, (c) „Verknüpfung lösen“ (`saveTeam` mit geänderter `uid`) setzt beim alten Konto `rate: null`. Ein fehlgeschlagener Spiegel lässt das eigentliche Speichern nicht scheitern und zeigt nichts Zusätzliches.
- **Fahrerseite:** `SEL.eff(state)` nimmt je Feld `state.statement.rate`, wenn gültig, sonst die zentrale Vorgabe. `settings.pay` gibt es nicht mehr (aus `defaultSettings`, Laden, `setSettings`, Führung entfernt; alte gespeicherte Werte werden verworfen). Einstellungen → „Vergütung“ zeigt nur Text (`#set-pay-info`): „0,50 € je Stück, mindestens 40,00 € je Tour. Die Vergütung legt der Admin fest.“ bzw. nur den zweiten Satz, solange kein Satz bekannt ist.
- **Rechnung:** `M.billing(ledger, ctx)` nimmt zusätzlich `ctx.rates` (`SEL.billingCtx` reicht `state.rates` durch). Je Tageszeile gilt `rates[r.driver]` je Feld, sonst `ctx.pay`. `known` gilt je Zeile (eine Zeile ohne Stücksatz zählt 0 €); im Ergebnis ist `known:false`, sobald eine Zeile keinen Satz hat (ohne Zeilen: ob die zentrale Vorgabe einen Stücksatz hat).

- **Fertig-Bildschirm:** Ohne bekannten Satz ist die Verdienst-Kachel nur ein Hinweis („Die Vergütung legt der Admin fest.“), kein Sprung mehr in die Einstellungen.
- **Genauigkeit:** Der Stücksatz bleibt bis auf vier Nachkommastellen genau (0,375 wird nicht gerundet), der Mindestbetrag wird auf Cent gerundet.

### 11.15 Touren in Heute bearbeiten, Bezeichnungen

- Jede Tourkarte in Admin → Heute hat (nur Admin mit Schreibrecht) den leisen Knopf „Bearbeiten“ (`data-act="tour-edit"`). Er öffnet `V.TourEditSheet` (`js/views-admin2.js`, Props `{ date, tourKey }`, liest immer frisch aus dem Zustand): Name `#te-name` (Umbenennen ändert den Schlüssel, die Tour gilt dann als neue Tour; leere und doppelte Namen werden abgelehnt), Wochentage, „Speichern“ `#te-save` und „Aus der Liste entfernen“ `#te-remove` (beide über `saveTourList`; der Stammfahrer `driver` der Tour wird ausdrücklich mitgegeben). Ist die Tour nicht in der Liste, steht dort „In die Liste aufnehmen“ (`addTourToList`).
- Gibt es für Tag und Tour einen Tagesstand, zeigt das Blatt ihn mit „Tagesstand löschen“ `#te-status-del`. Dahinter steht `App.actions.removeStatus(date, tourKey)` → `Promise<boolean>` (nur Admin mit Schreibrecht, nicht in der Führung) und `platform.status.remove(id)` → `{ ok, reason }`; die Zeile verschwindet über den Tages-Listener. Hat der Fahrer die Tour noch auf dem Handy, schreibt dessen nächster Schritt den Stand wieder.
- Neue Bezeichnungen (nur Anzeige, die Phase `'da'` im Datenmodell bleibt): „eingecheckt“ statt „da“, „beim Packen“ statt „packt“, „noch nicht eingecheckt“, „Alle N Touren eingecheckt“.

### 11.16 Tour löschen am Handy

- Auf Start steht in der Karte der aktuellen Tour unter „Tour fortsetzen“ der leise Knopf „Tour löschen“ `#tour-delete`, mit Rückfrage. Bisher ging das nur versteckt über „Neue Liste einlesen“ oder „Stopps von Hand eingeben“.
- Dahinter steht `App.actions.cancelTour()` (`js/store.js`): Ist die Tour gestartet oder die Beispiel-Tour, macht es dasselbe wie `discardTour()` (Zugestelltes kommt ins Fahrtenbuch, die Beispiel-Tour nicht). Eine nicht gestartete Tour wird ohne Fahrtenbuch und ohne `lastTour` entfernt.
- Steht die Tour nicht in der Tourenliste (z. B. „Eigene Tour“), löscht das Handy auch seinen eigenen Tagesstand, damit die Zeile in Admin → Heute verschwindet. Bei Touren der Liste bleibt der Stand, sonst würde nach der Alarmzeit fälschlich „nicht erschienen“ ausgeschrieben; den kann der Admin über „Bearbeiten → Tagesstand löschen“ entfernen (11.15).

### 11.17 Aufgeräumte Startseite

- Nach der Führung (angesehen oder „Später“, `settings.guideSeen`) zeigt Start weder „Beispiel-Tour laden“ noch „Führung ansehen“. Beides steht im Menü: „Beispiel-Tour laden“ `#menu-sample` (neu, `V.loadSample(tour)` mit Rückfrage bei laufender Tour) und „Führung“ `#menu-guide`. Neue Geräte sehen weiter die Karte „Führung starten“ und „Beispiel-Tour laden“.

### 11.18 Saubere Adresse für die Navigation

- Problem: Auf der Liste steht neben der Adresse oft eine Beschreibung oder ein Weghinweis; landet das mit in der Adresszeile, findet Google Maps die Adresse nicht oder rät einen falschen Ort.
- `M.navStreet(address)` → `{ street, base, extra, hasNumber }`: schneidet nach der ersten Hausnummer ab (mit Buchstabe, `/`- und `-`-Teilen, „Stiege/Top/Tür n“). `street` (mit Stiege/Top) wird angezeigt, `base` (nur Straße und Hausnummer, „5/2/7“ → „5“) geht mit PLZ und Ort an Google Maps, Apple Karten und Waze (`fullAddress`). Ohne erkennbare Hausnummer bleibt der Text, wie er ist.
- Die gespeicherte Adresse bleibt unverändert (der Schlüssel der Kundenkartei hängt daran). Der Zusatz steht auf der Stoppkarte und beim Prüfen in einer eigenen kleinen Zeile.
- Prüfen: Chip „Hausnummer fehlt“; Stopp bearbeiten zeigt „Navi bekommt: …“. Ein gespeicherter genauer Navigationspunkt in der Kundenkartei geht weiterhin vor.
- Claude-Auftrag: „adresse“ nur Straße und Hausnummer, Zusätze in „hinweis“.
- Ortsname: Ans Navi geht „Straße Hausnummer, PLZ, Österreich“ ohne den Ort von der Liste. Dort steht oft ein Ortsteil statt des Postorts, und Google hat dann einen gleichnamigen Betrieb angesteuert. Die PLZ ist eindeutig. Ohne vollständige PLZ (4 Ziffern) geht wie bisher der Ort mit.
