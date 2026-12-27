import assert from "node:assert/strict";
import { after, test } from "node:test";
import { datenbank, schliesseAlle } from "../kern/datenbank.ts";
import { legeLeadAn } from "../kern/leads.ts";
import { leseProtokoll } from "../kern/protokoll.ts";
import {
  aenderePartner,
  datumAus,
  euroZuCent,
  legePartnerAn,
  lesePartnerListe,
  letzteMonate,
  loeschePartner,
  loescheVerkauf,
  rechneVerkauf,
  trageVerkaufEin,
  werteVerkaeufeAus,
} from "../kern/verkauf.ts";
import { importiereVerkaufsCsv } from "../kern/verkaufImport.ts";
import { fehlerCode, testUmgebung } from "./hilfe.ts";

testUmgebung(["erste", "zweite"]);
after(() => schliesseAlle());

const mensch = { agent: "dashboard" };

test("Geldbeträge: deutsche und englische Schreibweise, immer in Cent", () => {
  const faelle: [unknown, number][] = [
    ["7", 700],
    ["7,5", 750],
    ["7,50", 750],
    ["7.50", 750],
    ["0,25", 25],
    ["1.234,56", 123456],
    ["1,234.56", 123456],
    ["1.234", 123400],
    ["12.345.678", 1234567800],
    ["1,234,567", 123456700],
    ["1.234,5", 123450],
    ["29,00 €", 2900],
    ["€ 160", 16000],
    ["EUR 7,00", 700],
    ["", 0],
    [7, 700],
    [0.1 + 0.2, 30],
    [19.99, 1999],
  ];
  for (const [eingabe, cent] of faelle) assert.equal(euroZuCent(eingabe), cent, String(eingabe));
  for (const unsinn of ["abc", "-5", "7,123", "1,2,3", "7..5", "7,5,", "12.34.56", "1.2345,00", -1, Number.NaN]) {
    assert.throws(() => euroZuCent(unsinn), fehlerCode("eingabe"), String(unsinn));
  }
});

test("Datum: deutsch, technisch, mit Zeitstempel; Unsinn wird abgelehnt", () => {
  assert.equal(datumAus("27.12.2026"), "2026-12-27");
  assert.equal(datumAus("1.2.26"), "2026-02-01");
  assert.equal(datumAus("2026-12-27"), "2026-12-27");
  assert.equal(datumAus("2026-12-27T08:15:00Z"), "2026-12-27");
  assert.equal(datumAus("", "Start", ""), "");
  assert.throws(() => datumAus("31.02.2026"), fehlerCode("eingabe"));
  assert.throws(() => datumAus("morgen"), fehlerCode("eingabe"));
  assert.throws(() => datumAus(""), fehlerCode("eingabe"));
  assert.deepEqual(letzteMonate("2026-02-14", 4), ["2025-11", "2025-12", "2026-01", "2026-02"]);
  assert.equal(letzteMonate("2026-12-27").length, 12);
});

test("Umsatzteilung: netto ist brutto minus Gebühr, der Rest nach dem Partneranteil", () => {
  assert.deepEqual(rechneVerkauf({ brutto: "7,00", gebuehr: "0,40" }, "Kauf", 50), {
    brutto_cent: 700,
    gebuehr_cent: 40,
    netto_cent: 660,
    anteil_partner_cent: 330,
    unser_anteil_cent: 330,
  });
  // Ungerade Beträge: Partner gerundet, bei uns bleibt der Rest, nichts geht verloren.
  const ungerade = rechneVerkauf({ brutto: "7,00", gebuehr: "0,35" }, "Verlängerung", 33.3);
  assert.equal(ungerade.anteil_partner_cent + ungerade.unser_anteil_cent, ungerade.netto_cent);
  assert.equal(ungerade.anteil_partner_cent, 221);
  // Werte vom Zahlungsanbieter gehen vor.
  assert.deepEqual(rechneVerkauf({ brutto: "30", gebuehr: "1", netto: "29", anteil_partner: "20", unser_anteil: "9" }, "Kauf", 50), {
    brutto_cent: 3000,
    gebuehr_cent: 100,
    netto_cent: 2900,
    anteil_partner_cent: 2000,
    unser_anteil_cent: 900,
  });
  assert.deepEqual(rechneVerkauf({ brutto: "30", gebuehr: "1" }, "Kündigung", 50), {
    brutto_cent: 0,
    gebuehr_cent: 0,
    netto_cent: 0,
    anteil_partner_cent: 0,
    unser_anteil_cent: 0,
  });
  assert.throws(() => rechneVerkauf({ brutto: "1", gebuehr: "2" }, "Kauf", 50), fehlerCode("eingabe"));
  assert.throws(() => rechneVerkauf({ brutto: "10", netto: "9", anteil_partner: "8", unser_anteil: "8" }, "Kauf", 50), fehlerCode("eingabe"));
});

test("Partner anlegen, ändern, löschen; Agenten dürfen das nicht", () => {
  const lead = legeLeadAn(datenbank("erste"), { name: "Firma Lead", quelle_url: "https://firma.example/impressum" }, { agent: "dashboard" });
  const partner = legePartnerAn("erste", { name: "Partner Eins", variante: "A", lead_id: lead.id, start: "1.11.2026", anteil_partner_prozent: "50 %" }, mensch);
  assert.equal(partner.branche, "erste");
  assert.equal(partner.variante, "A");
  assert.equal(partner.start, "2026-11-01");
  assert.equal(partner.status, "aktiv");
  assert.equal(partner.lead_name, "Firma Lead");

  assert.throws(() => legePartnerAn("erste", { name: "partner eins", variante: "B" }, mensch), fehlerCode("doppelt"));
  assert.throws(() => legePartnerAn("erste", { name: "Ohne Variante" }, mensch), fehlerCode("eingabe"));
  assert.throws(() => legePartnerAn("erste", { name: "", variante: "A" }, mensch), fehlerCode("eingabe"));
  assert.throws(() => legePartnerAn("erste", { name: "Zu viel", variante: "A", anteil_partner_prozent: 120 }, mensch), fehlerCode("eingabe"));
  assert.throws(() => legePartnerAn("erste", { name: "Falscher Lead", variante: "A", lead_id: 999 }, mensch), fehlerCode("nicht_gefunden"));
  assert.throws(() => legePartnerAn("gibtsnicht", { name: "X", variante: "A" }, mensch), fehlerCode("paket_unbekannt"));
  for (const agent of ["recherche", "vertrieb", "geschaeftsfuehrung"]) {
    assert.throws(() => legePartnerAn("erste", { name: "Vom Agenten", variante: "A" }, { agent }), fehlerCode("nur_mensch"));
  }

  const geaendert = aenderePartner("erste", partner.id, { status: "pausiert", anteil_partner_prozent: "40,5" }, mensch);
  assert.equal(geaendert.status, "pausiert");
  assert.equal(geaendert.anteil_partner_prozent, 40.5);
  assert.equal(geaendert.name, "Partner Eins");
  aenderePartner("erste", partner.id, { status: "aktiv", anteil_partner_prozent: 50 }, mensch);

  const kurz = legePartnerAn("erste", { name: "Kurz da", variante: "Variante B" }, mensch);
  assert.equal(kurz.variante, "B");
  assert.equal(kurz.anteil_partner_prozent, 50, "Vorgabe aus dem Paket");
  loeschePartner("erste", kurz.id, mensch);
  assert.equal(lesePartnerListe("erste").length, 1);
  assert.ok(leseProtokoll(datenbank("erste")).some((zeile) => zeile.aktion === "Partner gelöscht"));
});

test("Verkäufe eintragen und über zwei Branchen auswerten", () => {
  const eins = lesePartnerListe("erste")[0];
  const zwei = legePartnerAn("erste", { name: "Partner Zwei", variante: "B", anteil_partner_prozent: 30 }, mensch);
  const fern = legePartnerAn("zweite", { name: "Partner Fern", variante: "A", anteil_partner_prozent: 60 }, mensch);
  legePartnerAn("zweite", { name: "Noch nicht live", variante: "B", status: "in Vorbereitung", anteil_partner_prozent: 45 }, mensch);
  // Die zweite Branche hat keine Vorgabe: ohne Prozentangabe geht es dort nicht.
  assert.throws(() => legePartnerAn("zweite", { name: "Ohne Anteil", variante: "B" }, mensch), fehlerCode("eingabe"));

  const trage = (branche: string, partner_id: number, stufe: string, ereignis: string, datum: string, anzahl = 1, brutto = "0", gebuehr = "0") =>
    trageVerkaufEin(branche, { partner_id, stufe, ereignis, datum, anzahl, brutto, gebuehr, zahlungsanbieter: "Anbieter" }, mensch);

  // November: 10 Käufe Basis bei Partner Eins, 2 Käufe Club bei Partner Zwei
  const erste = trage("erste", eins.id, "Basis", "Kauf", "2026-11-10", 10, "70,00", "4,00");
  assert.equal(erste.netto_cent, 6600);
  assert.equal(erste.anteil_partner_cent, 3300);
  assert.equal(erste.unser_anteil_cent, 3300);
  assert.equal(erste.branche, "erste");
  trage("erste", zwei.id, "Club", "Kauf", "2026-11-20", 2, "60,00", "2,00");
  // Dezember: 9 Verlängerungen und 1 Kündigung Basis, 1 Erstattung Club, 3 neue Käufe in der zweiten Branche
  trage("erste", eins.id, "Basis", "Verlängerung", "2026-12-10", 9, "63,00", "3,60");
  trage("erste", eins.id, "Basis", "Kündigung", "2026-12-11", 1, "99", "9");
  trage("erste", zwei.id, "Club", "Erstattung", "2026-12-05", 1, "30,00");
  trage("erste", zwei.id, "Club", "Kündigung", "2026-12-05", 1);
  trage("zweite", fern.id, "Gold", "Kauf", "2026-12-15", 3, "300,00", "10,00");

  const alles = werteVerkaeufeAus({ heute: "2026-12-27" });
  assert.equal(alles.gesamt.partner_aktiv, 3);
  assert.equal(alles.gesamt.partner_a, 2);
  assert.equal(alles.gesamt.partner_b, 1);
  assert.equal(alles.gesamt.aktive_abos, 9 + 1 + 3);
  assert.equal(alles.gesamt.umsatz_cent, 7000 + 6000 + 6300 - 3000 + 30000);
  assert.equal(alles.gesamt.kaeufe, 15);
  assert.equal(alles.gesamt.verlaengerungen, 9);
  assert.equal(alles.gesamt.kuendigungen, 2);
  assert.equal(alles.gesamt.erstattungen, 1);
  // Jeder Cent ist verteilt: Umsatz = Gebühren + Anteil Partner + unser Anteil (die Erstattung hatte keine Gebühr)
  assert.equal(alles.gesamt.umsatz_cent, alles.gesamt.gebuehr_cent + alles.gesamt.anteil_partner_cent + alles.gesamt.unser_anteil_cent);
  assert.deepEqual(
    alles.nach_branche.map((zeile) => [zeile.branche, zeile.partner_aktiv, zeile.aktive_abos, zeile.umsatz_cent]),
    [
      ["erste", 2, 10, 16300],
      ["zweite", 1, 3, 30000],
    ],
  );
  assert.deepEqual(alles.auswahl.stufen, ["Basis", "Club", "Gold"], "erst die Stufen aus den Paketen, dann weitere benutzte");
  assert.deepEqual(
    alles.nach_stufe.map((zeile) => [zeile.stufe, zeile.aktive_abos, zeile.umsatz_cent]),
    [
      ["Basis", 9, 13300],
      ["Club", 1, 3000],
      ["Gold", 3, 30000],
    ],
  );
  assert.equal(alles.nach_partner.length, 4, "auch Partner ohne Verkäufe stehen in der Liste");
  assert.equal(alles.nach_partner.find((zeile) => zeile.name === "Noch nicht live")?.umsatz_cent, 0);

  // Verlauf: zwölf Monate, die letzten beiden gefüllt
  assert.equal(alles.verlauf.length, 12);
  assert.deepEqual(alles.verlauf.at(-2), { monat: "2026-11", umsatz_cent: 13000, unser_anteil_cent: 3300 + 4060, neue_abos: 12, kuendigungen: 0 });
  assert.equal(alles.verlauf.at(-1)?.monat, "2026-12");
  assert.equal(alles.verlauf.at(-1)?.umsatz_cent, 6300 - 3000 + 30000);
  assert.equal(alles.verlauf.at(-1)?.kuendigungen, 2);
  assert.equal(alles.verlauf[0].umsatz_cent, 0);

  // Zeitraum: nur Dezember. Aktive Abos zählen trotzdem alles bis zum Ende des Zeitraums.
  const dezember = werteVerkaeufeAus({ von: "2026-12-01", bis: "2026-12-31", heute: "2026-12-27" });
  assert.equal(dezember.gesamt.umsatz_cent, 6300 - 3000 + 30000);
  assert.equal(dezember.gesamt.kuendigungen, 2);
  assert.equal(dezember.gesamt.aktive_abos, 13);
  const november = werteVerkaeufeAus({ von: "2026-11-01", bis: "2026-11-30", heute: "2026-12-27" });
  assert.equal(november.gesamt.aktive_abos, 12, "Stand Ende November: vor den Kündigungen");
  assert.equal(november.gesamt.umsatz_cent, 13000);
  assert.equal(november.verkaeufe.length, 2);

  // Filter nach Branche, Partner und Stufe
  const nurZweite = werteVerkaeufeAus({ branche: "zweite", heute: "2026-12-27" });
  assert.equal(nurZweite.gesamt.umsatz_cent, 30000);
  assert.equal(nurZweite.gesamt.unser_anteil_cent, Math.round(29000 * 0.4));
  assert.equal(nurZweite.gesamt.partner_aktiv, 1);
  assert.equal(nurZweite.nach_partner.length, 2);
  assert.equal(nurZweite.partner.length, 4, "die Partnerliste für die Formulare bleibt vollständig");
  assert.equal(nurZweite.auswahl.branchen.length, 2, "die Auswahl bleibt vollständig");
  const nurEins = werteVerkaeufeAus({ branche: "erste", partner_id: eins.id, heute: "2026-12-27" });
  assert.equal(nurEins.gesamt.umsatz_cent, 13300);
  assert.equal(nurEins.gesamt.aktive_abos, 9);
  assert.equal(nurEins.gesamt.partner_aktiv, 1);
  const nurClub = werteVerkaeufeAus({ stufe: "Club", heute: "2026-12-27" });
  assert.equal(nurClub.gesamt.umsatz_cent, 3000);
  assert.equal(nurClub.gesamt.aktive_abos, 1);
  assert.throws(() => werteVerkaeufeAus({ branche: "gibtsnicht" }), fehlerCode("paket_unbekannt"));

  // Mehr Kündigungen als Käufe ergeben nie negative Abos.
  trage("zweite", fern.id, "Silber", "Kündigung", "2026-12-20", 5);
  assert.equal(werteVerkaeufeAus({ stufe: "Silber", heute: "2026-12-27" }).gesamt.aktive_abos, 0);
});

test("Regeln beim Eintragen: Pflichtangaben, externe ID nur einmal, Löschen", () => {
  const eins = lesePartnerListe("erste").find((partner) => partner.name === "Partner Eins")!;
  const basis = { partner_id: eins.id, stufe: "Basis", ereignis: "Kauf", brutto: "7", datum: "2026-12-01" };
  assert.throws(() => trageVerkaufEin("erste", { ...basis, stufe: "" }, mensch), fehlerCode("eingabe"));
  assert.throws(() => trageVerkaufEin("erste", { ...basis, ereignis: "Geschenk" }, mensch), fehlerCode("eingabe"));
  assert.throws(() => trageVerkaufEin("erste", { ...basis, anzahl: 0 }, mensch), fehlerCode("eingabe"));
  assert.throws(() => trageVerkaufEin("erste", { ...basis, anzahl: "1,5" }, mensch), fehlerCode("eingabe"));
  assert.throws(() => trageVerkaufEin("erste", { ...basis, partner_id: 999 }, mensch), fehlerCode("nicht_gefunden"));
  assert.throws(() => trageVerkaufEin("erste", { ...basis, datum: "32.13.2026" }, mensch), fehlerCode("eingabe"));
  assert.throws(() => trageVerkaufEin("erste", basis, { agent: "geschaeftsfuehrung" }), fehlerCode("nur_mensch"));

  const mitId = trageVerkaufEin("erste", { ...basis, ereignis: "Verlaengerung", externe_id: "ev_1" }, mensch);
  assert.equal(mitId.ereignis, "Verlängerung");
  assert.throws(() => trageVerkaufEin("erste", { ...basis, externe_id: "ev_1" }, mensch), fehlerCode("doppelt"));

  assert.throws(() => loeschePartner("erste", eins.id, mensch), fehlerCode("hat_verkaeufe"));
  const vorher = werteVerkaeufeAus({ branche: "erste" }).gesamt.umsatz_cent;
  loescheVerkauf("erste", mitId.id, mensch);
  assert.equal(werteVerkaeufeAus({ branche: "erste" }).gesamt.umsatz_cent, vorher - 700);
  assert.throws(() => loescheVerkauf("erste", mitId.id, mensch), fehlerCode("nicht_gefunden"));
});

test("CSV: Partnerliste und Verkaufsliste, auch mit Strichpunkt und deutscher Schreibweise", () => {
  const partnerCsv = [
    "Name;Branche;Variante;Lead;Start;Umsatzanteil Partner in Prozent;Status",
    "Import Partner;erste;A;Firma Lead;01.12.2026;50;aktiv",
    "Import Bereich;Marke zweite;B;Gibt es nicht;;35,5 %;in Vorbereitung",
    "Partner Eins;erste;A;;;50;aktiv",
    "Ohne Branche;;B;;;;",
    "Falsche Branche;fitness;A;;;;",
    "Falsche Variante;erste;C;;;;",
  ].join("\n");
  const partner = importiereVerkaufsCsv(partnerCsv, "erste");
  assert.equal(partner.art, "partner");
  assert.equal(partner.gelesen, 6);
  assert.equal(partner.angelegt, 3);
  assert.deepEqual(partner.doppelt.map((eintrag) => eintrag.name), ["Partner Eins"]);
  assert.equal(partner.fehler.length, 2);
  assert.equal(partner.warnungen.length, 1, "unbekannter Lead ist nur eine Warnung");
  assert.equal(lesePartnerListe("erste").find((eintrag) => eintrag.name === "Import Partner")?.lead_name, "Firma Lead");
  const bereich = lesePartnerListe("zweite").find((eintrag) => eintrag.name === "Import Bereich")!;
  assert.equal(bereich.anteil_partner_prozent, 35.5);
  assert.equal(bereich.status, "in Vorbereitung");
  assert.equal(lesePartnerListe("erste").find((eintrag) => eintrag.name === "Ohne Branche")?.branche, "erste");

  const vorher = werteVerkaeufeAus({ heute: "2026-12-27" }).gesamt.umsatz_cent;
  const verkaufCsv = [
    "Partner,Branche,Stufe,Zahlungsanbieter,Ereignis,Anzahl,Betrag brutto,Zahlungsgebühr,Netto,Anteil Partner,Unser Anteil,Datum,Externe ID",
    'Import Partner,erste,Basis,Anbieter,Kauf,4,"28,00","1,60",,,,02.12.2026,imp_1',
    "Import Partner,erste,Basis,Anbieter,Kauf,4,28.00,1.60,,,,2026-12-02,imp_1",
    "Import Bereich,zweite,Gold,Anbieter,Verlängerung,1,100,5,95,40,55,2026-12-03,imp_2",
    "Unbekannt,erste,Basis,Anbieter,Kauf,1,7,0,,,,2026-12-03,imp_3",
    "Import Partner,erste,Basis,Anbieter,Kuendigung,1,,,,,,2026-12-04,",
    "Import Partner,erste,Basis,Anbieter,Kauf,1,sieben,,,,,2026-12-04,",
  ].join("\n");
  const verkaeufe = importiereVerkaufsCsv(verkaufCsv, "erste");
  assert.equal(verkaeufe.art, "verkaeufe");
  assert.equal(verkaeufe.gelesen, 6);
  assert.equal(verkaeufe.angelegt, 3);
  assert.equal(verkaeufe.doppelt.length, 1);
  assert.equal(verkaeufe.fehler.length, 2);
  assert.match(verkaeufe.fehler[0].grund, /Lege ihn zuerst an/);
  assert.equal(werteVerkaeufeAus({ heute: "2026-12-27" }).gesamt.umsatz_cent, vorher + 2800 + 10000);
  const gold = werteVerkaeufeAus({ branche: "zweite", stufe: "Gold", von: "2026-12-03", bis: "2026-12-03" }).verkaeufe[0];
  assert.equal(gold.anteil_partner_cent, 4000, "Werte aus der Datei gehen vor");
  assert.equal(gold.unser_anteil_cent, 5500);
  assert.equal(gold.herkunft, "import");

  // Noch einmal dieselbe Datei: Zeilen mit externer ID kommen kein zweites Mal hinein.
  const nochmal = importiereVerkaufsCsv(verkaufCsv, "erste");
  assert.equal(nochmal.doppelt.length, 3);
  assert.equal(nochmal.angelegt, 1, "nur die Zeile ohne externe ID ist nicht wiederzuerkennen");
  assert.ok(leseProtokoll(datenbank("erste")).some((zeile) => zeile.aktion === "Verkäufe importiert"));

  assert.throws(() => importiereVerkaufsCsv("Name,Ort\nA,B\n", "erste"), fehlerCode("eingabe"));
  assert.throws(() => importiereVerkaufsCsv("", "erste"), fehlerCode("eingabe"));
});
