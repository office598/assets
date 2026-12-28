import assert from "node:assert/strict";
import { test } from "node:test";
import { leseCsv } from "../kern/csv.ts";

test("Kommas, Anführungszeichen und verdoppelte Anführungszeichen", () => {
  const zeilen = leseCsv('Name,Notiz\nAnna,"Sagt ""Hallo"", kommt wieder"\n');
  assert.deepEqual(zeilen, [
    ["Name", "Notiz"],
    ["Anna", 'Sagt "Hallo", kommt wieder'],
  ]);
});

test("Strichpunkt als Trenner, Windows-Zeilenenden und Zeichen am Dateianfang", () => {
  const zeilen = leseCsv("\uFEFFName;Land\r\nAnna;AT\r\nBen;DE\r\n");
  assert.deepEqual(zeilen, [
    ["Name", "Land"],
    ["Anna", "AT"],
    ["Ben", "DE"],
  ]);
});

test("Zeilenumbruch im Feld, leere Zeilen und Leerzeichen am Rand", () => {
  const zeilen = leseCsv('Name,Notiz\n\nAnna ,"erste Zeile\nzweite Zeile"  \n\n');
  assert.equal(zeilen.length, 2);
  assert.deepEqual(zeilen[1], ["Anna", "erste Zeile\nzweite Zeile"]);
});

test("Komma im Feld zählt nicht als Trenner", () => {
  const zeilen = leseCsv('Name,Kanal\nAnna,"YouTube, Podcast"\n');
  assert.deepEqual(zeilen[1], ["Anna", "YouTube, Podcast"]);
});
