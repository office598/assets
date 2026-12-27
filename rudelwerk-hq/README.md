# Rudelwerk HQ

Ein branchenneutrales Grundgerüst, in dem später KI-Agenten Leadsuche und Vertrieb für ein
Partnerprogramm vorbereiten. Du gibst alles frei, nichts geht von selbst hinaus.

Stand: **Bauphase 1** – Datenbank, Werkzeuge, Dashboard und der Bereich Verkäufe. Die sechs
Agenten sind als Platzhalter angelegt und noch nicht aktiv.

Der Code weiß nichts über eine bestimmte Branche. Alles Branchenspezifische steckt in einem
Branchenpaket unter `branchen/`. Das erste Paket heißt `hunde`.

## Starten

Du brauchst **Node.js ab Version 22.18** (nachsehen mit `node --version`). Sonst muss nichts
installiert werden.

```sh
cd rudelwerk-hq
npm start
```

Dann im Browser **http://localhost:4321** öffnen. Beenden mit Strg+C.

## Kontaktliste importieren

Entweder im Dashboard unter **Mehr → Kontaktliste importieren** die CSV-Datei auswählen, oder in
der Befehlszeile:

```sh
npm run import -- pfad/zur/08_Kontaktliste_Trainer.csv
```

- Erwartete Spalten: Name, Marke, Priorität, Status, Land, Kanal & Reichweite, Online-Angebot,
  Website, Kontaktweg, Notiz. Die Reihenfolge ist egal, „Marke / Angebot“ wird als Marke erkannt.
- Steht im Feld **Kontaktweg** eine E-Mail-Adresse, kommt sie ins Feld E-Mail. Ein Zusatz in
  Klammern („laut Impressum“) bleibt als Hinweis erhalten. Steht dort keine Adresse, bleibt der
  ganze Text als Hinweis stehen.
- Der Status „Offen“ aus der Liste wird zu **Neu**.
- Dieselbe Datei zweimal einlesen legt nichts doppelt an.
- Wer auf der Sperrliste steht, wird übersprungen.

Lege die Datei **nicht** in diesen Ordner, wenn er in einem öffentlichen Repository liegt. Der
Ordner `daten/` ist dafür gedacht: Er bleibt auf deinem Rechner und wird nicht mit hochgeladen.

## Das Dashboard

| Bereich | Was du dort tust |
| --- | --- |
| **Leads** | Spalten nach Status. Karten lassen sich verschieben (am Handy: Karte antippen und Status wählen). Ein Tipp auf eine Karte öffnet das Lead mit allen Nachrichten. |
| **Freigaben** | Warteschlange mit **Freigeben** und **Verwerfen**. Freigeben verschickt nichts. |
| **Verkäufe** | Partner und Verkäufe über alle Branchen, siehe unten. |
| **Kennzahlen** | Neue Leads diese Woche, Antwortquote, Gespräche, Partner. |
| **Protokoll** | Wer hat wann was getan. Am Handy unter „Mehr“. |
| **Mehr** | Branchenpaket umschalten, Kontaktliste importieren, Sperrliste, Agenten. |

Status eines Leads: Neu, Freigegeben, Entwurf bereit, Angeschrieben, Antwort, Interessiert,
Gespräch, Partner, Absage.

### Am Handy nutzen

Das Dashboard läuft auf deinem Rechner. Damit das Handy im selben WLAN es erreicht:

1. `.env.beispiel` nach `.env` kopieren.
2. Darin `HQ_PASSWORT=…` (ein langes eigenes Passwort) und `HQ_HOST=0.0.0.0` eintragen.
3. `npm start`. Im Fenster steht dann „Am Handy im selben WLAN: http://…:4321“. Diese Adresse am
   Handy öffnen und anmelden. Fragt der Rechner, ob Node.js Verbindungen annehmen darf: für
   private Netze erlauben.
4. Im Browser „Zum Home-Bildschirm“ wählen. Dann startet es wie eine App.

Ohne Passwort startet das Dashboard nur für den eigenen Rechner. Auf Android verlangt das
Installieren als App eine verschlüsselte Adresse (https); als Lesezeichen auf dem
Home-Bildschirm geht es auch ohne. Für den Zugriff von unterwegs braucht es einen eigenen kleinen
Server – das ist bewusst noch nicht Teil dieser Phase.

## Verkäufe über alle Branchen

Oben stehen fünf Zahlen: **Partner**, **aktive Abos**, **Umsatz diesen Monat**, **unser Anteil**
nach Umsatzteilung und Zahlungsgebühren, **Kündigungen**. Darunter die Filter nach Zeitraum,
Branche, Partner und Stufe, dann der Verlauf der letzten zwölf Monate (umschaltbar: Umsatz, unser
Anteil, neue Abos, Kündigungen), eine Aufstellung nach Partner, Stufe und Branche und die
einzelnen Einträge.

### Eintragen

Solange die App noch nicht live ist, trägst du von Hand oder per CSV ein:

1. **Partner anlegen**: Name, Variante (A = eigene App, B = Bereich in der gemeinsamen App),
   verknüpftes Lead, Start, Umsatzanteil des Partners in Prozent, Status.
2. **Verkauf eintragen**: Partner, Stufe, Ereignis (Kauf, Verlängerung, Kündigung, Erstattung),
   Anzahl, Datum, Betrag brutto, Zahlungsgebühr. Das Formular rechnet vor, was beim Partner und
   was bei uns bleibt.

Für CSV gibt es im Dashboard zwei leere Vorlagen zum Herunterladen. Welche Art Datei es ist,
erkennt der Import an den Spalten:

- **Partner**: Name; Branche; Variante; Lead; Start; Umsatzanteil Partner in Prozent; Status; Notiz
- **Verkäufe**: Partner; Branche; Stufe; Zahlungsanbieter; Ereignis; Anzahl; Betrag brutto;
  Zahlungsgebühr; Netto; Anteil Partner; Unser Anteil; Datum; Externe ID; Notiz

Die Spalte Branche darf fehlen, dann gilt das aktive Paket. Ein Partner muss angelegt sein, bevor
Verkäufe für ihn eingelesen werden. In der Befehlszeile: `./hq verkauf-import datei.csv`.

### So wird gerechnet

- Netto = Betrag brutto − Zahlungsgebühr.
- Anteil Partner = Netto × Umsatzanteil des Partners. Unser Anteil = der Rest.
- Stehen Netto oder die Anteile schon in der CSV, gelten diese Werte.
- **Umsatz** = Käufe + Verlängerungen − Erstattungen (brutto).
- **Aktive Abos** = Käufe − Kündigungen je Partner und Stufe, zum Ende des gewählten Zeitraums.
- Eine Kündigung trägt kein Geld. Eine Erstattung zieht Umsatz und Anteile ab.
- Jeder Eintrag trägt die Kennzeichen Branche, Partner und Stufe. Eine neue Branche bringt nur
  ein neues Kennzeichen mit.

### Was noch nicht berücksichtigt ist

- **Umsatzsteuer**: „Netto“ heißt hier nur „nach Zahlungsgebühr“. Die Steuer ist nicht
  herausgerechnet.
- **KI-Kosten**: Sie werden vor der Teilung nicht abgezogen.
- **Zahlungsgebühren** trägst du selbst ein; sie werden nicht aus einem Tarif berechnet.
- Zeilen **ohne Externe ID** kann der Import nicht als doppelt erkennen. Mit Externer ID wird
  jede Zahlung nur einmal eingetragen.
- Die Anbindung an den Zahlungsanbieter und die monatliche Abrechnung je Partner (als Entwurf
  zur Freigabe) kommen in Bauphase 5.

## Branchenpakete

```
branchen/
  hunde/      branche.json   vertriebs-paket.md (legst du selbst hinein)
  vorlage/    leere Schablone
```

`branche.json` enthält Markenname, Farben, Zielgruppe, Länder, Suchbegriffe, Regeln für Priorität
A/B/C, Absender-Adresse und Termin-Link. Wahlweise dazu:

- `stufen`: die Abo-Stufen als Vorschlag in den Formularen, z. B. `["Basis", "Club"]`.
- `umsatzanteil_partner_prozent`: der Anteil, der bei einem neuen Partner vorausgefüllt wird.
  Fehlt die Angabe, muss der Anteil bei jedem Partner eingetragen werden.

`vertriebs-paket.md` (Leitfaden, Einwände, Vorlagen) füllst du selbst. Die Datei ist vertraulich
und wird nicht ins Repository hochgeladen; nur die leere Schablone unter `vorlage/` gehört dazu.

**Aktives Paket** umschalten: im Dashboard unter „Mehr“ oder mit `./hq paket-waehlen <name>`.
Jedes Paket hat seine eigene Datenbank (`daten/<name>.sqlite`); Leads, Nachrichten und Protokoll
bleiben getrennt. Nur der Bereich Verkäufe zeigt alle Branchen zusammen.

**Neues Paket** – ohne Code-Änderung:

1. Ordner `branchen/vorlage` kopieren, z. B. nach `branchen/reiten`.
2. `branche.json` ausfüllen, `vertriebs-paket.md` schreiben.
3. Dashboard neu laden und das Paket unter „Mehr“ wählen.

`./hq pakete` zeigt alle Pakete und ob sie gültig sind. `./hq paket` nennt, was im aktiven Paket
noch fehlt (zum Beispiel Absender-Adresse, Termin-Link oder das Vertriebs-Paket).

## Agenten und Werkzeuge

Unter `agents/` liegt für jeden der sechs Agenten (recherche, vertrieb, posteingang, nachfassen,
geschaeftsfuehrung, marketing) eine Datei `AUFTRAG.md`. Sie sind Platzhalter, die du später
füllst.

Agenten lesen und schreiben **nur über die Werkzeuge**, nie direkt in die Datenbank:

```sh
./hq hilfe
./hq leads --status Neu
./hq lead-anlegen --agent recherche --name "…" --quelle "https://…/impressum" --email "…"
./hq entwurf-speichern --agent vertrieb --lead 3 --art Erstnachricht --betreff "…" --text-datei entwurf.txt
./hq freigabe-anfordern --agent vertrieb --was "Erstnachricht an …" --lead 3
./hq sperrliste-pruefen --email "…"
./hq verkaeufe --von 2026-12-01 --bis 2026-12-31
```

Unter Windows statt `./hq …` bitte `npm run hq -- …` schreiben. Jede Antwort ist JSON mit
`"ok": true` oder `"ok": false` samt Meldung.

### Regeln, die im Kern stecken

- **Es gibt keinen Befehl zum Senden.** Agenten legen Entwürfe an. Freigeben und Senden macht ein
  Mensch.
- Ein Lead braucht eine **Quelle** (Adresse der Seite, von der die Kontaktdaten stammen).
- Wer auf der **Sperrliste** steht, wird nicht gespeichert und bekommt keinen Entwurf.
- Pro Tag höchstens **20 neue Leads** und **10 Entwürfe**. Nie zwei Nachrichten an dieselbe
  Person ohne Antwort, außer der einen Erinnerung.
- Bestimmte Schritte darf nur ein Mensch setzen (zum Beispiel „gesendet“, Partner und Verkäufe).
- Alles landet im **Protokoll**.

Die importierte Kontaktliste hat keine Spalte für die Quelle. Diese Leads tragen deshalb noch
keine Quelle; sie lässt sich im Dashboard beim Lead nachtragen.

## Daten und Sicherung

Alles liegt im Ordner `daten/`: eine Datei je Paket (`hunde.sqlite`) und `einstellungen.json`.
Zum Sichern den Ordner kopieren, während das Dashboard beendet ist. Der Ordner und die Datei
`.env` werden nicht ins Repository hochgeladen.

## Einstellungen

In der Datei `.env` (Vorlage: `.env.beispiel`) oder beim Aufruf:

| Name | Bedeutung | Ohne Angabe |
| --- | --- | --- |
| `HQ_PASSWORT` | Passwort fürs Dashboard | keines, nur eigener Rechner |
| `HQ_HOST` | `0.0.0.0` = auch andere Geräte im Netz | `127.0.0.1` |
| `HQ_PORT` | Adresse im Browser | `4321` |
| `HQ_DATEN` | Ordner für die Datenbanken | `daten/` |
| `HQ_BRANCHEN` | Ordner mit den Branchenpaketen | `branchen/` |
| `HQ_PAKET` | Paket für einen einzelnen Aufruf | das aktive Paket |

## Für die Weiterentwicklung

```sh
npm install      # nur für die Typprüfung nötig
npm test         # alle Tests
npm run typecheck
npm run dev      # Dashboard, startet bei Änderungen neu
```

| Ordner | Inhalt |
| --- | --- |
| `kern/` | Datenbank und alle Regeln, branchenneutral |
| `werkzeuge/` | Befehlszeile für die Agenten (`./hq`) |
| `dashboard/` | Server und Oberfläche |
| `agents/` | Aufträge der sechs Agenten |
| `branchen/` | Branchenpakete |
| `vorschau/` | Baut das Dashboard als eine Seite mit erfundenen Daten, ohne Server (`cd vorschau && npm install && npm run bauen`) |
| `tests/` | Tests, darunter einer, der prüft, dass im Kern kein Branchenwort steht |

Gebaut mit TypeScript, Node und SQLite, ohne zusätzliche Pakete zur Laufzeit.

## Bauphasen

1. **Grundgerüst und Dashboard** (dieser Stand)
2. Recherche und Vertrieb
3. Posteingang, Nachfassen, Morgenbericht
4. Marketing
5. Verkäufe live anbinden, sobald die App verkauft

Die nächste Phase beginnt erst, wenn die vorige läuft.
