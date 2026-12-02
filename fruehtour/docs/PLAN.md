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
