/* Frühtour – model.js
 * Datenformen, Normalisierung, Prüfungen, Beispiel-Tour. Läuft auch in Node. */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});
  function trMark(k) { return k; } // nur kennzeichnen; die Ansichten übersetzen mit tr(wert)

  // ---------- Kleinkram ----------
  var uidCounter = 0;
  function uid(prefix) {
    uidCounter += 1;
    return (prefix || 'id') + '_' + Date.now().toString(36) + uidCounter.toString(36) +
      Math.floor(Math.random() * 1296).toString(36);
  }
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function todayISO(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function toInt(v, dflt) {
    if (typeof v === 'number' && isFinite(v)) return Math.round(v);
    if (typeof v === 'string') {
      var m = v.replace(',', '.').match(/-?\d+(\.\d+)?/);
      if (m) return Math.round(parseFloat(m[0]));
    }
    return dflt === undefined ? 0 : dflt;
  }
  function str(v) { return v == null ? '' : String(v).replace(/\s+/g, ' ').trim(); }

  // ---------- Normalisierung ----------
  // klein, Umlaute und ß aufgelöst, nur a-z und 0-9
  function normKey(s) {
    return String(s == null ? '' : s)
      .normalize('NFC').toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]/g, '');
  }
  // Zugangshilfe-Schlüssel: Adresse + PLZ
  function helpKey(address, plz) {
    var k = normKey(address) + normKey(plz);
    return k.slice(0, 190);
  }
  // Artikelschlüssel für den Summenvergleich ("Salz-Stangerl" = "Salzstangerl")
  function productKey(name) { return normKey(name).slice(0, 190); }
  // Anzeigetext einer Adresse: "Straße 1, 5201 Ort"
  function helpLabel(address, plz, city) {
    var place = [str(plz), str(city)].filter(Boolean).join(' ');
    return [str(address), place].filter(Boolean).join(', ');
  }

  // ---------- Beträge ----------
  // Komma und Punkt als Dezimalzeichen; "1.234,50" und "1,234.50" gehen auch. Ungültig/leer/negativ -> null
  function parseMoney(v) {
    if (v == null || v === '') return null;
    var n;
    if (typeof v === 'number') n = v;
    else {
      var t = String(v).replace(/[€\s\u00a0]/g, '').replace(/eur(o)?$/i, '');
      if (!/^-?[\d.,]+$/.test(t)) return null;
      var lc = t.lastIndexOf(','), ld = t.lastIndexOf('.');
      if (lc >= 0 && ld >= 0) {
        if (lc > ld) t = t.replace(/\./g, '').replace(',', '.'); else t = t.replace(/,/g, '');
      } else if (lc >= 0) {
        t = t.split(',').length > 2 ? t.replace(/,/g, '') : t.replace(',', '.');
      } else if (ld >= 0 && t.split('.').length > 2) t = t.replace(/\./g, '');
      n = parseFloat(t);
    }
    if (typeof n !== 'number' || !isFinite(n) || n < 0) return null;
    return Math.round(n * 10000) / 10000;
  }
  function groupInt(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
  // 12.5 -> "12,50 €"; null -> ''
  function fmtMoney(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '';
    var neg = n < 0, c = Math.round(Math.abs(n) * 100);
    var s = Math.floor(c / 100) + '', f = c % 100;
    return (neg ? '-' : '') + groupInt(s) + ',' + pad2(f) + ' €';
  }
  // 74 -> "74 km", 74.5 -> "74,5 km"; null -> ''
  function fmtKm(km) {
    if (typeof km !== 'number' || !isFinite(km)) return '';
    var r = Math.round(km * 10) / 10;
    var s = r % 1 === 0 ? String(r) : String(r).replace('.', ',');
    var parts = s.split(',');
    return groupInt(parts[0]) + (parts[1] ? ',' + parts[1] : '') + ' km';
  }

  // ---------- Formen ----------
  function defaultSettings() {
    return {
      name: '', start: { label: '', address: '' }, home: { address: '' }, navApp: 'google',
      speak: false, theme: 'auto', deadline: { weekday: '06:30', weekend: '08:30' }, setupDone: false,
      guideSeen: false, packReverse: false,
      lang: '' // '' = Sprache des Geräts, sonst 'de', 'en', …
    };
  }
  function defaultCaps() {
    return {
      sample: false, images: false, maxImages: 0, db: false, assets: false, tts: false, user: false, ready: false,
      isAdmin: false, isOwner: false, canWrite: null, writeRefused: false, downloads: false
    };
  }
  // ---------- Vermerke (rechts neben dem Namen auf der Liste) ----------
  var MARKS = {
    PRO: { label: trMark('Probe'), note: trMark('Preisliste beilegen'), tone: 'info' },
    NEU: { label: trMark('Neukunde'), note: trMark('Morgengold Isoliertasche beifügen'), tone: 'info' },
    RKL: { label: trMark('Reklamation'), note: trMark('bitte hier besonders aufpassen'), hint: trMark('Letztes Mal ging etwas schief – besonders sorgfältig packen und zustellen.'), tone: 'warn' },
    TRG: { label: trMark('Trinkgeld'), tone: 'muted' }
  };
  var MARK_ORDER = ['PRO', 'NEU', 'RKL', 'TRG'];
  // Liste von Codes (und das alte isNew) -> eindeutig, groß, bekannte zuerst in fester Reihenfolge, unbekannte (A-Z, max. 4) danach
  function normMarks(list, isNew) {
    var seen = {}, known = [], other = [];
    var arr = Array.isArray(list) ? list.slice() : [];
    if (isNew) arr.push('NEU');
    arr.forEach(function (c) {
      c = String(c == null ? '' : c).trim().toUpperCase();
      if (!/^[A-ZÄÖÜ]{1,4}$/.test(c) || seen[c]) return;
      seen[c] = true;
      if (MARKS[c]) known.push(c); else other.push(c);
    });
    known.sort(function (a, b) { return MARK_ORDER.indexOf(a) - MARK_ORDER.indexOf(b); });
    return known.concat(other);
  }
  function hasMark(stop, code) { return !!stop && Array.isArray(stop.marks) && stop.marks.indexOf(code) >= 0; }
  // Zeilen beim Packen, eine je Vermerk mit Text, in der Reihenfolge der Vermerke
  function packNotes(stop) {
    var out = [];
    ((stop && stop.marks) || []).forEach(function (c) {
      if (MARKS[c] && MARKS[c].note) out.push({ code: c, label: MARKS[c].label, text: MARKS[c].note, tone: MARKS[c].tone });
    });
    return out;
  }
  // Beim Packen nicht abgehakte Positionen, nur wenn der Stopp teilweise abgehakt ist (sonst [])
  function notPacked(stop) {
    var its = (stop && stop.items) || [];
    var some = its.some(function (i) { return i.packed === true; });
    var rest = its.filter(function (i) { return i.packed !== true; });
    return some && rest.length ? rest : [];
  }
  function notPackedText(stop) {
    return notPacked(stop).map(function (i) { return i.qty + ' × ' + i.name; }).join(', ');
  }
  var PACK_NOUN = { PRO: [trMark('Preisliste'), trMark('Preislisten')], NEU: [trMark('Isoliertasche'), trMark('Isoliertaschen')] };
  // Für die Übersicht: was der Fahrer zusätzlich mitnehmen muss, z. B. ['5 Preislisten', '2 Isoliertaschen']
  function packSummary(tour) {
    var n = {};
    ((tour && tour.stops) || []).forEach(function (st) { ((st && st.marks) || []).forEach(function (c) { if (PACK_NOUN[c]) n[c] = (n[c] || 0) + 1; }); });
    return MARK_ORDER.filter(function (c) { return n[c]; }).map(function (c) { return App.i18n.plural(n[c], PACK_NOUN[c][0], PACK_NOUN[c][1]); });
  }
  // ---------- Meldung am Stopp (PLAN 10.1) ----------
  function cleanText(v, n) { return String(v == null ? '' : v).replace(/\r/g, '').trim().slice(0, n || 1000); }
  function normPhoto(p) {
    if (!p || !p.id) return null;
    var kind = p.kind === 'local' ? 'local' : 'asset';
    return { id: String(p.id), kind: kind, url: kind === 'asset' ? '/_blob/' + p.id : String(p.url || ''), caption: '' };
  }
  // r: gespeicherte Meldung (auch altes { id, sent }); status/problem: Stand des Stopps. Alter Stopp mit status 'problem' bekommt eine Meldung.
  function normReport(r, status, problem) {
    var derived = status === 'done' ? true : status === 'problem' ? false : null;
    if (r && r.id) {
      var d = r.delivered === true || r.delivered === false ? r.delivered : (r.delivered === null ? null : derived);
      return {
        id: String(r.id), sent: !!r.sent, kind: r.kind === 'hinweis' ? 'hinweis' : 'problem',
        reason: cleanText(r.reason != null ? r.reason : problem, 200), text: cleanText(r.text, 1000),
        photo: normPhoto(r.photo), delivered: d, at: typeof r.at === 'number' ? r.at : null
      };
    }
    if (status === 'problem') {
      return { id: uid('m'), sent: false, kind: 'problem', reason: cleanText(problem, 200), text: '', photo: null, delivered: false, at: null };
    }
    return null;
  }
  // Inhalt einer Meldung (ohne sent) gleich?
  function sameReport(a, b) {
    if (!a || !b) return a === b;
    return a.id === b.id && a.kind === b.kind && a.reason === b.reason && a.text === b.text && a.delivered === b.delivered &&
      ((a.photo && a.photo.id) || '') === ((b.photo && b.photo.id) || '');
  }
  function reportText(r) { return r ? [r.reason, r.text].filter(Boolean).join(': ') : ''; }

  // Anzahl Sackerl je Stopp: ganze Zahl 1..4, alles andere wird 1
  function normBags(v) {
    var n = toInt(v, 1);
    return n < 1 ? 1 : n > 4 ? 4 : n;
  }

  function newStop(p) {
    p = p || {};
    var marks = normMarks(p.marks, p.isNew);
    var s = {
      id: p.id || uid('s'),
      no: toInt(p.no, 0),
      address: str(p.address), plz: str(p.plz), city: str(p.city), name: str(p.name), note: str(p.note),
      marks: marks, isNew: marks.indexOf('NEU') >= 0,
      items: (p.items || []).map(function (it) {
        return { name: str(it.name), qty: toInt(it.qty, 1), packed: !!it.packed };
      }),
      unsure: str(p.unsure), cut: !!p.cut, bags: normBags(p.bags),
      status: p.status === 'done' || p.status === 'problem' ? p.status : 'open',
      doneAt: p.doneAt || null, problem: str(p.problem), helpKey: '',
      navAt: typeof p.navAt === 'number' ? p.navAt : null,
      report: null
    };
    s.report = normReport(p.report, s.status, s.problem);
    s.helpKey = helpKey(s.address, s.plz);
    return s;
  }
  function newTour(p) {
    p = p || {};
    return {
      id: p.id || uid('t'), title: str(p.title), date: p.date || todayISO(), depot: str(p.depot),
      km: toInt(p.km, 0), partner: str(p.partner), sample: !!p.sample,
      totals: (p.totals || []).map(function (t) { return { name: str(t.name), qty: toInt(t.qty, 0) }; }),
      stops: (p.stops || []).map(newStop),
      phase: 'pruefen', load: {}, startedAt: null, finishedAt: null,
      suggestion: null, readTier: p.readTier || 'default', readBy: p.readBy === 'pdf' || p.readBy === 'claude' ? p.readBy : 'hand', history: [], kmDriven: null,
      // Tagesübersicht (PLAN 10.6): Datum des Geräts beim Laden (bleibt auch nach Mitternacht), Ankunft, erstes Abhaken beim Packen
      statusDate: /^\d{4}-\d{2}-\d{2}$/.test(p.statusDate || '') ? p.statusDate : todayISO(), arrivedAt: typeof p.arrivedAt === 'number' ? p.arrivedAt : Date.now(), packAt: null
    };
  }
  function defaultState() {
    return {
      settings: defaultSettings(), screen: 'start',
      import: { pages: [], running: false, error: '', progress: '' },
      tour: null, helps: {}, caps: defaultCaps(), lastTour: null,
      products: {}, central: null, reports: [], reportsState: 'aus', history: [], adminTab: 'heute',
      tourList: null, dayDate: todayISO(), dayStatus: [], dayStatusState: 'aus',
      // Admin 1 (PLAN 11): Fahrer, Einteilung, Listen, Übergabe, Abrechnung
      team: null, phones: {}, rates: {}, claims: [], myClaim: null, einteilung: {}, lists: {}, handovers: {}, offerDismissed: {},
      ledger: {}, ledgerState: 'aus', billingMonth: todayISO().slice(0, 7), statement: null,
      adminUnlocked: false, demo: false, guide: null, guideView: null
    };
  }

  // ---------- Auswertungen ----------
  function pieces(stop) {
    var n = 0;
    ((stop && stop.items) || []).forEach(function (it) { n += toInt(it.qty, 0); });
    return n;
  }
  function tourPieces(tour) {
    var n = 0;
    ((tour && tour.stops) || []).forEach(function (s) { n += pieces(s); });
    return n;
  }
  function itemsText(stop) {
    return ((stop && stop.items) || []).filter(function (it) { return it.name; })
      .map(function (it) { return it.qty + ' × ' + it.name; }).join(', ');
  }
  // Adresse für die Navigation. Aus der Adresszeile der Liste:
  //   street = Straße, Hausnummer, Stiege/Top (zum Anzeigen), base = nur Straße und Hausnummer (an Google Maps & Co.),
  //   extra = alles danach (Beschreibung, Weghinweis). Ohne erkennbare Hausnummer bleibt alles stehen (hasNumber false).
  var HOUSE_NO = /^\d{1,4}[a-zA-Z]?(?:[\/-]\d{1,4}[a-zA-Z]?)*[,;]?$/;
  var UNIT_WORD = /^(?:stiege|stg\.?|top|tür|tuer|whg\.?|wohnung|haus|block|objekt|obj\.?)$/i;
  function navStreet(address) {
    var a = String(address == null ? '' : address).replace(/\s+/g, ' ').trim();
    if (!a) return { street: '', base: '', extra: '', hasNumber: false };
    var w = a.split(' '), n = -1, i;
    for (i = 1; i < w.length; i++) {
      if (HOUSE_NO.test(w[i]) && /[A-Za-zÄÖÜäöüß]/.test(w.slice(0, i).join(' '))) { n = i; break; }
    }
    if (n < 0) return { street: a, base: a, extra: '', hasNumber: false };
    var end = n + 1;
    while (end < w.length) {
      var t = w[end].replace(/[,;]$/, ''), nx = w[end + 1];
      if (/^[\/-]$/.test(t) && nx && HOUSE_NO.test(nx)) { end += 2; continue; }
      if (/^[\/-]\d{1,4}[a-zA-Z]?$/.test(t)) { end += 1; continue; }
      if (UNIT_WORD.test(t) && nx && HOUSE_NO.test(nx)) { end += 2; continue; }
      break;
    }
    var street = w.slice(0, end).join(' ').replace(/[,;]$/, '');
    var extra = w.slice(end).join(' ').replace(/^[\s,;:\-–]+/, '').trim();
    // "5/2/7" = Haus 5, Stiege 2, Top 7: Google Maps bekommt nur die 5
    var base = w.slice(0, n).concat([w[n].replace(/[,;]$/, '').replace(/\/.*$/, '')]).join(' ');
    return { street: street, base: base, extra: extra, hasNumber: true };
  }
  // Ziel fürs Navi: "Straße Hausnummer, PLZ, Österreich". Der Ortsname von der Liste geht nicht mit,
  // weil dort oft ein Ortsteil steht, den Google falsch deutet; die PLZ ist eindeutig. Ohne PLZ zählt der Ort.
  function fullAddress(stop) {
    if (!stop) return '';
    var plz = String(stop.plz == null ? '' : stop.plz).trim();
    var place = /^\d{4}$/.test(plz) ? plz : [plz, stop.city].filter(Boolean).join(' ');
    var parts = [navStreet(stop.address).base, place].filter(Boolean);
    if (!parts.length) return '';
    parts.push('Österreich');
    return parts.join(', ');
  }
  // Stück je Artikel gelesen gegen Summenliste
  function totalsCheck(tour) {
    var totals = (tour && tour.totals) || [];
    var hasTotals = totals.length > 0;
    var rows = [], byKey = {};
    totals.forEach(function (t) {
      var k = productKey(t.name);
      if (!k) return;
      if (!byKey[k]) { byKey[k] = { key: k, name: t.name, list: 0, read: 0, diff: 0 }; rows.push(byKey[k]); }
      byKey[k].list += toInt(t.qty, 0);
    });
    ((tour && tour.stops) || []).forEach(function (s) {
      (s.items || []).forEach(function (it) {
        var k = productKey(it.name);
        if (!k) return;
        if (!byKey[k]) { byKey[k] = { key: k, name: it.name, list: 0, read: 0, diff: 0 }; rows.push(byKey[k]); }
        byKey[k].read += toInt(it.qty, 0);
      });
    });
    var listTotal = 0, readTotal = 0, ok = hasTotals;
    rows.forEach(function (r) {
      r.diff = r.read - r.list;
      listTotal += r.list; readTotal += r.read;
      if (r.diff !== 0) ok = false;
    });
    return { hasTotals: hasTotals, ok: ok, rows: rows, listTotal: listTotal, readTotal: readTotal };
  }
  // Abstand zweier Schlüssel in Einzelschritten (ein Zeichen ersetzen, einfügen oder streichen)
  function editDist(a, b) {
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur;
    }
    return prev[b.length];
  }
  // Lesefehler in Artikelnamen angleichen (kommt beim Lesen mit Claude vor): Steht ein Artikel eines Stopps nicht in
  // der Summenliste, gibt es dort aber genau einen fast gleich geschriebenen, dem noch so viele Stück fehlen, bekommt
  // er dessen Schreibweise. Zahlen im Namen (500g, 250) müssen gleich sein. Liefert die Anzahl der Angleichungen.
  function alignItemNames(tour) {
    var totals = (tour && tour.totals) || [], stops = (tour && tour.stops) || [];
    if (!totals.length) return 0;
    var want = {}, label = {}, have = {}, n = 0;
    totals.forEach(function (t) {
      var k = productKey(t.name);
      if (!k) return;
      want[k] = (want[k] || 0) + toInt(t.qty, 0);
      if (!label[k]) label[k] = t.name;
    });
    var keys = Object.keys(want);
    var digits = function (k) { return k.replace(/[^0-9]+/g, ''); };
    stops.forEach(function (s) {
      (s.items || []).forEach(function (it) { var k = productKey(it.name); if (want[k] != null) have[k] = (have[k] || 0) + toInt(it.qty, 0); });
    });
    stops.forEach(function (s) {
      (s.items || []).forEach(function (it) {
        var k = productKey(it.name), q = toInt(it.qty, 0);
        if (!k || want[k] != null || k.length < 6) return;
        var hit = null, many = false;
        keys.forEach(function (t) {
          if (t.length < 6 || Math.abs(t.length - k.length) > 2 || digits(t) !== digits(k)) return;
          if (want[t] - (have[t] || 0) < q) return;
          if (editDist(k, t) > (Math.min(k.length, t.length) >= 10 ? 2 : 1)) return;
          if (hit) many = true;
          hit = t;
        });
        if (!hit || many) return;
        it.name = label[hit]; have[hit] = (have[hit] || 0) + q; n += 1;
      });
    });
    return n;
  }
  // fehlende Stoppnummern von 1 bis zur höchsten
  function gaps(tour) {
    var have = {}, max = 0;
    ((tour && tour.stops) || []).forEach(function (s) {
      var n = toInt(s.no, 0);
      if (n > 0) { have[n] = true; if (n > max) max = n; }
    });
    var out = [];
    for (var i = 1; i <= Math.min(max, 999); i++) if (!have[i]) out.push(i);
    return out;
  }

  // ---------- Beispiel-Tour (alles erfunden) ----------
  var SAMPLE = [
    [1, 'Bahnhofstraße 7', '5201', 'Seekirchen am Wallersee', 'Hinterleitner, Josef', '', ['PRO'], [['Semmel', 10], ['Handsemmerl', 6], ['Breze', 2]]],
    [2, 'Schulstraße 22', '5201', 'Seekirchen am Wallersee', 'Brandstätter, Elfriede', 'Vor die Eingangstüre in Schachtel', false, [['Semmel', 8], ['Mohnweckerl', 4], ['Krapfen', 2]]],
    [3, 'Gartenweg 5', '5203', 'Köstendorf', 'Pichler, Werner', 'Garageneinfahrt unten, auf Tonne mit rotem Deckel', ['RKL'], [['Steinofenbrot 500 g', 1], ['Semmel', 6], ['Buttercroissant', 2]]],
    [4, 'Lindenweg 9', '5202', 'Neumarkt am Wallersee', 'Aigner, Sabine', 'Sackerl an Tür', false, [['Kornweckerl', 4], ['Vitalweckerl', 4], ['Topfentascherl', 2]]],
    [5, 'Marktstraße 31', '5202', 'Neumarkt am Wallersee', 'Wimmer, Rupert', '', false, [['Semmel', 15], ['Salzstangerl', 10], ['Handsemmerl', 5], ['Kartoffelbrot 500 g', 1]]],
    [6, 'Birkenweg 2', '5302', 'Henndorf am Wallersee', 'Seidl, Monika', 'Sackerl am Gartentor', ['NEU', 'PRO'], [['Mohnweckerl', 6], ['Breze', 3], ['Buttercroissant', 3]]],
    [7, 'Seestraße 18', '5163', 'Mattsee', 'Kainz, Thomas', '', false, [['Semmel', 8], ['Vitalweckerl', 6], ['Krapfen', 4]]],
    [8, 'Kirchenweg 6', '5163', 'Mattsee', 'Oberhauser, Gerda', 'Sackerl an Tür', ['TRG'], [['Steinofenbrot 500 g', 2], ['Handsemmerl', 4]]],
    [9, 'Wiesenweg 12', '5162', 'Obertrum am See', 'Strasser, Markus', 'Neben der Garage in die Kiste', false, [['Semmel', 20], ['Salzstangerl', 8], ['Kornweckerl', 6], ['Breze', 4], ['Buttercroissant', 4]]],
    [10, 'Feldgasse 4', '5161', 'Elixhausen', 'Lechner, Hildegard', '', false, [['Topfentascherl', 3], ['Mohnweckerl', 4], ['Semmel', 5]]],
    [11, 'Waldweg 8', '5161', 'Elixhausen', 'Reiter, Franz', 'Sackerl an Tür', false, [['Kartoffelbrot 500 g', 2], ['Steinofenbrot 500 g', 1]]],
    [12, 'Mühlweg 15', '5101', 'Bergheim', 'Daxner, Birgit', '', false, [['Semmel', 10], ['Vitalweckerl', 4], ['Krapfen', 2], ['Salzstangerl', 4]]],
    [13, 'Dorfstraße 27', '5301', 'Eugendorf', 'Mayrhofer, Lukas', 'Vor die Eingangstüre in Schachtel', false, [['Handsemmerl', 8], ['Semmel', 6], ['Buttercroissant', 2]]],
    [14, 'Hauptstraße 40', '5300', 'Hallwang', 'Fellner, Adelheid', 'Sackerl an Tür', false, [['Kornweckerl', 3], ['Breze', 2], ['Topfentascherl', 2]]]
  ];
  var SAMPLE_ORDER = ['Semmel', 'Handsemmerl', 'Salzstangerl', 'Mohnweckerl', 'Vitalweckerl', 'Kornweckerl', 'Breze',
    'Buttercroissant', 'Krapfen', 'Steinofenbrot 500 g', 'Kartoffelbrot 500 g', 'Topfentascherl'];

  function sampleTour(date) {
    var stops = SAMPLE.map(function (r) {
      return {
        no: r[0], address: r[1], plz: r[2], city: r[3], name: r[4], note: r[5], marks: r[6],
        items: r[7].map(function (it) { return { name: it[0], qty: it[1] }; })
      };
    });
    var sums = {};
    stops.forEach(function (s) { s.items.forEach(function (it) { sums[it.name] = (sums[it.name] || 0) + it.qty; }); });
    var totals = SAMPLE_ORDER.filter(function (n) { return sums[n]; }).map(function (n) { return { name: n, qty: sums[n] }; });
    return newTour({
      title: 'Beispiel-Tour Wallersee', date: date || todayISO(), depot: 'Backstube Musterhausen', km: 74,
      partner: 'Beispiel-Logistik GmbH', sample: true, totals: totals, stops: stops
    });
  }
  function sampleHelps() {
    var now = Date.now();
    var h = {};
    h[helpKey('Gartenweg 5', '5203')] = {
      text: 'Einfahrt links vom Haus. Die Tonne mit rotem Deckel steht ganz hinten, die zweite von rechts.',
      code: '', navPoint: { lat: 47.9172, lng: 13.1136 }, photos: [], updatedAt: now, by: 'Beispiel', sample: true
    };
    h[helpKey('Wiesenweg 12', '5162')] = {
      text: 'Gartentor ist meist zu. Code am Pfosten rechts. Kiste steht neben der Garage.',
      code: '2580', navPoint: null, photos: [], updatedAt: now, by: 'Beispiel', sample: true
    };
    return h;
  }

  // ---------- Tourenliste (config/touren) und Tagesstand (status/<Datum>_<tourKey>) ----------
  var ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  var DEFAULT_ALARM = '04:30';
  function normAlarm(v) {
    var m = String(v == null ? '' : v).trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m || +m[1] > 23 || +m[2] > 59) return DEFAULT_ALARM;
    return pad2(+m[1]) + ':' + m[2];
  }
  function normDays(v) {
    if (!Array.isArray(v)) return ALL_DAYS.slice();
    var seen = {}, out = [];
    v.forEach(function (d) { d = toInt(d, -1); if (d >= 0 && d <= 6 && !seen[d]) { seen[d] = true; out.push(d); } });
    return out.sort(function (a, b) { return a - b; });
  }
  // Stammfahrer je Wochentag: { '0'..'6': fahrerId }, leere Einträge entfallen
  function normDriverDays(v) {
    var out = {};
    if (!v || typeof v !== 'object') return out;
    ALL_DAYS.forEach(function (d) {
      var id = str(v[d]).slice(0, 60);
      if (id) out[String(d)] = id;
    });
    return out;
  }
  // raw -> { list:[{ key, name, days, driver? }], alarm, autoOffer, updatedAt, by }; Schlüssel = normalisierter Name, doppelte entfallen
  function normTourList(raw) {
    raw = raw || {};
    var seen = {}, list = [];
    (Array.isArray(raw.list) ? raw.list : []).forEach(function (t) {
      var name = str(t && t.name).slice(0, 60), key = normKey(name).slice(0, 80);
      if (!name || !key || seen[key] || list.length >= 40) return;
      seen[key] = true;
      var entry = { key: key, name: name, days: normDays(t.days) }, drv = normDriverDays(t.driver);
      if (Object.keys(drv).length) entry.driver = drv; // fehlt = kein Stammfahrer
      list.push(entry);
    });
    var out = { list: list, alarm: normAlarm(raw.alarm), autoOffer: raw.autoOffer !== false, updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0, by: String(raw.by || '').slice(0, 80) };
    if (raw.unsynced) out.unsynced = true;
    return out;
  }
  var PHASES_DAY = ['da', 'packt', 'unterwegs', 'fertig'];
  function nz(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : null; }
  // Dokument aus der Datenbank -> sauberer Tagesstand (nur Text und Zahlen, nie als HTML verwenden)
  function normStatus(raw) {
    raw = raw || {};
    return {
      date: /^\d{4}-\d{2}-\d{2}$/.test(raw.date || '') ? raw.date : '', tourKey: str(raw.tourKey).slice(0, 80), title: str(raw.title).slice(0, 120), by: str(raw.by).slice(0, 80),
      phase: PHASES_DAY.indexOf(raw.phase) >= 0 ? raw.phase : 'da',
      total: Math.max(0, toInt(raw.total, 0)), done: Math.max(0, toInt(raw.done, 0)), notDelivered: Math.max(0, toInt(raw.notDelivered, 0)), curNo: Math.max(0, toInt(raw.curNo, 0)),
      arrivedAt: nz(raw.arrivedAt), packAt: nz(raw.packAt), startedAt: nz(raw.startedAt), finishedAt: nz(raw.finishedAt), updatedAt: nz(raw.updatedAt) || 0,
      uid: str(raw.uid).slice(0, 128), pieces: Math.max(0, toInt(raw.pieces, 0)), takeover: raw.takeover === true
    };
  }

  // =====================================================================
  // Admin 1 (PLAN 11): Fahrer, Einteilung, Listen, Übergabe, Abrechnung
  // =====================================================================
  // ---------- Datum ----------
  function isISO(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')); }
  function isMonth(s) { return /^\d{4}-\d{2}$/.test(String(s || '')); }
  function isoDate(y, m, d) { return y + '-' + pad2(m) + '-' + pad2(d); }
  function parseISO(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? new Date(+m[1], +m[2] - 1, +m[3], 12) : null; }
  // 'TT.MM.JJJJ' (auch zweistelliges Jahr) -> ISO, sonst ''
  function isoFromDE(v) {
    var m = String(v == null ? '' : v).match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{2,4})/);
    if (!m) return '';
    var y = parseInt(m[3], 10); if (m[3].length <= 2) y += 2000;
    var mo = parseInt(m[2], 10), d = parseInt(m[1], 10);
    return mo < 1 || mo > 12 || d < 1 || d > 31 ? '' : isoDate(y, mo, d);
  }
  function dateDE(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '.' + m[2] + '.' + m[1] : ''; }
  function monthOf(iso) { return isISO(iso) ? String(iso).slice(0, 7) : ''; }
  function addDays(iso, n) { var d = parseISO(iso); if (!d) return ''; d.setDate(d.getDate() + n); return todayISO(d); }
  function weekdayOf(iso) { var d = parseISO(iso); return d ? d.getDay() : 0; }
  function daysOfMonth(ym) {
    if (!isMonth(ym)) return [];
    var y = +ym.slice(0, 4), m = +ym.slice(5, 7), n = new Date(y, m, 0).getDate(), out = [];
    for (var d = 1; d <= n; d++) out.push(isoDate(y, m, d));
    return out;
  }
  function nextMonth(ym) { var y = +ym.slice(0, 4), m = +ym.slice(5, 7) + 1; if (m > 12) { m = 1; y += 1; } return y + '-' + pad2(m); }
  var MONTH_NAMES = ['Jänner', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  function monthLabel(ym) { return isMonth(ym) ? MONTH_NAMES[+ym.slice(5, 7) - 1] + ' ' + ym.slice(0, 4) : ''; }
  function cents(x) { return Math.round((x + (x < 0 ? -1e-9 : 1e-9)) * 100) / 100; }
  // vorzeichenbehafteter Betrag: "-5,5", "−5.50", 3 -> Zahl (Cent), sonst null
  function parseSigned(v) {
    if (typeof v === 'number') return isFinite(v) ? cents(v) : null;
    var t = String(v == null ? '' : v).trim().replace(/[−–]/g, '-');
    var neg = false;
    if (t.charAt(0) === '-') { neg = true; t = t.slice(1); } else if (t.charAt(0) === '+') t = t.slice(1);
    var n = parseMoney(t);
    return n == null ? null : cents(neg ? -n : n);
  }
  function flag(v, dflt) { return v == null ? dflt : v === true || v === 'true'; }
  function ts(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? v : null; }
  function capObj(o, n) { var k = Object.keys(o); if (k.length <= n) return o; var r = {}; k.slice(0, n).forEach(function (x) { r[x] = o[x]; }); return r; }

  // ---------- Fahrer (team/fahrer) und Telefonnummern (intern/kontakt) ----------
  var TEAM_MAX = 60;
  var ROLES = ['stamm', 'springer'];
  // raw -> { list:[{ id, name, role, active, uid, fee }], updatedAt, by }
  function normTeam(raw) {
    raw = raw || {};
    var seenId = {}, seenUid = {}, list = [];
    (Array.isArray(raw.list) ? raw.list : []).forEach(function (f) {
      if (!f || typeof f !== 'object' || list.length >= TEAM_MAX) return;
      var name = str(f.name).slice(0, 60);
      if (!name) return;
      var id = str(f.id).replace(/[^A-Za-z0-9_\-.~:@+]/g, '').slice(0, 60) || uid('f');
      if (seenId[id]) return;
      seenId[id] = true;
      var u = str(f.uid).slice(0, 128);
      if (u && seenUid[u]) u = ''; // eine Kennung steht höchstens bei einem Fahrer
      if (u) seenUid[u] = true;
      list.push({ id: id, name: name, role: ROLES.indexOf(f.role) >= 0 ? f.role : 'stamm', active: f.active !== false, uid: u, fee: f.fee !== false });
    });
    var out = { list: list, updatedAt: ts(raw.updatedAt) || 0, by: str(raw.by).slice(0, 80) };
    if (raw.unsynced) out.unsynced = true;
    return out;
  }
  function fahrerById(team, id) {
    var l = (team && team.list) || [];
    for (var i = 0; i < l.length; i++) if (id && l[i].id === id) return l[i];
    return null;
  }
  function fahrerByUid(team, u) {
    var l = (team && team.list) || [];
    for (var i = 0; i < l.length; i++) if (u && l[i].uid === u) return l[i];
    return null;
  }
  function fahrerByName(team, name) {
    var k = normKey(name), l = (team && team.list) || [];
    for (var i = 0; i < l.length; i++) if (k && normKey(l[i].name) === k) return l[i];
    return null;
  }
  function cleanPhone(v) { return String(v == null ? '' : v).replace(/[^0-9+()\/\- ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 30); }
  // eigener Satz eines Fahrers { perPiece, minPerTour } (je Feld Zahl >= 0 oder null; je Stück bis 4 Nachkommastellen wie 0,375, Mindestbetrag auf Cent); beide leer -> null
  function normRate(r) {
    if (!r || typeof r !== 'object') return null;
    var pp = validMoney(typeof r.perPiece === 'number' ? Math.round(r.perPiece * 10000) / 10000 : null), mn = validMoney(typeof r.minPerTour === 'number' ? cents(r.minPerTour) : null);
    if (pp == null && mn == null) return null;
    return { perPiece: pp, minPerTour: mn };
  }
  // raw -> { phones:{ [fahrerId]: '+43…' }, rates:{ [fahrerId]: { perPiece, minPerTour } }, updatedAt, by }
  function normPhones(raw) {
    raw = raw || {};
    var src = raw.phones && typeof raw.phones === 'object' ? raw.phones : {}, out = {}, n = 0;
    Object.keys(src).forEach(function (k) {
      var id = str(k).slice(0, 60), p = cleanPhone(src[k]);
      if (id && p && n < 80) { out[id] = p; n += 1; }
    });
    var rsrc = raw.rates && typeof raw.rates === 'object' ? raw.rates : {}, rates = {}, m = 0;
    Object.keys(rsrc).forEach(function (k) {
      var id = str(k).slice(0, 60), r = normRate(rsrc[k]);
      if (id && r && m < 80) { rates[id] = r; m += 1; }
    });
    var res = { phones: out, rates: rates, updatedAt: ts(raw.updatedAt) || 0, by: str(raw.by).slice(0, 80) };
    if (raw.unsynced) res.unsynced = true;
    return res;
  }
  // claims/<uid>: „Ich bin …“ eines Fahrers
  function normClaim(raw, docId) {
    raw = raw || {};
    return { uid: str(raw.uid || docId).slice(0, 128), fahrerId: str(raw.fahrerId).slice(0, 60), name: str(raw.name).slice(0, 80), at: ts(raw.at) || 0 };
  }

  // ---------- Einteilung (einteilung/<Datum>): Ausnahmen je Tag ----------
  var EXC_REASONS = ['urlaub', 'krank', 'vertretung', 'sonstiges'];
  function normException(x) {
    x = x || {};
    return { driver: str(x.driver).slice(0, 60), reason: EXC_REASONS.indexOf(x.reason) >= 0 ? x.reason : 'sonstiges', note: str(x.note).slice(0, 200), by: str(x.by).slice(0, 80), at: ts(x.at) || 0 };
  }
  // raw -> { date, tours:{ [tourKey]: { driver, reason, note, by, at } }, updatedAt }
  function normEinteilung(raw, dateHint) {
    raw = raw || {};
    var date = isISO(raw.date) ? raw.date : (isISO(dateHint) ? dateHint : '');
    var src = raw.tours && typeof raw.tours === 'object' ? raw.tours : {}, tours = {}, n = 0;
    Object.keys(src).forEach(function (k) {
      var key = str(k).slice(0, 80);
      if (key && n < 40) { tours[key] = normException(src[k]); n += 1; }
    });
    return { date: date, tours: tours, updatedAt: ts(raw.updatedAt) || 0 };
  }
  // Soll-Fahrer je Tour für ein Datum. tourList: normTourList-Form, ein: normEinteilung des Tages (oder null), team
  function plan(tourList, ein, team, date) {
    var out = {}, wd = weekdayOf(date), tours = (ein && ein.tours) || {};
    ((tourList && tourList.list) || []).forEach(function (t) {
      var ex = tours[t.key];
      if (ex) {
        var f = fahrerById(team, ex.driver);
        out[t.key] = { fahrerId: ex.driver || '', name: f ? f.name : '', source: 'einteilung', reason: ex.reason, note: ex.note };
      } else if (t.days.indexOf(wd) >= 0) {
        var id = (t.driver && t.driver[wd]) || '', g = fahrerById(team, id);
        out[t.key] = { fahrerId: g ? g.id : '', name: g ? g.name : '', source: 'stamm', reason: '', note: '' };
      }
    });
    return out;
  }

  // ---------- Zentrale Liste (listen/<Datum>_<tourKey>) ----------
  var LIST_MAX_STOPS = 300;
  function normListStop(s) {
    s = s || {};
    return {
      no: toInt(s.no, 0), address: str(s.address).slice(0, 120), plz: str(s.plz).slice(0, 10), city: str(s.city).slice(0, 80), name: str(s.name).slice(0, 120),
      note: str(s.note).slice(0, 300), marks: normMarks(s.marks, s.isNew),
      items: (Array.isArray(s.items) ? s.items : []).slice(0, 60).map(function (it) { return { name: str(it && it.name).slice(0, 80), qty: Math.max(0, toInt(it && it.qty, 0)) }; }).filter(function (it) { return it.name; })
    };
  }
  // Dokument -> sauber; stops/pieces werden aus dem Inhalt neu gerechnet
  function normListe(raw, docId) {
    raw = raw || {};
    var t = raw.tour || {};
    var stops = (Array.isArray(t.stops) ? t.stops : []).slice(0, LIST_MAX_STOPS).map(normListStop);
    var tour = {
      title: str(t.title || raw.title).slice(0, 120), date: isISO(t.date) ? t.date : (isISO(raw.date) ? raw.date : ''), depot: str(t.depot).slice(0, 120),
      km: Math.max(0, toInt(t.km, 0)), partner: str(t.partner).slice(0, 120),
      totals: (Array.isArray(t.totals) ? t.totals : []).slice(0, 80).map(function (x) { return { name: str(x && x.name).slice(0, 80), qty: Math.max(0, toInt(x && x.qty, 0)) }; }).filter(function (x) { return x.name; }),
      stops: stops
    };
    var pcs = 0;
    stops.forEach(function (s) { pcs += pieces(s); });
    var date = isISO(raw.date) ? raw.date : tour.date;
    var key = str(raw.tourKey).slice(0, 80) || normKey(tour.title).slice(0, 80);
    return {
      date: date, tourKey: key, title: tour.title, stops: stops.length, pieces: pcs,
      problems: (Array.isArray(raw.problems) ? raw.problems : []).slice(0, 10).map(function (p) { return str(p).slice(0, 200); }).filter(Boolean),
      tour: tour, by: str(raw.by).slice(0, 80), at: ts(raw.at) || 0
    };
  }

  // ---------- Übergabe (uebergabe/<Datum>_<tourKey>) ----------
  var HV_STATES = ['offen', 'ausgeschrieben', 'vergeben'];
  var HV_CAUSES = ['abgabe', 'admin', 'nicht_erschienen'];
  var HV_REASONS = ['krank', 'urlaub', 'verschlafen', 'sonstiges', ''];
  var HV_LOG_MAX = 20;
  function normHandover(raw) {
    raw = raw || {};
    var log = (Array.isArray(raw.log) ? raw.log : []).slice(-HV_LOG_MAX).map(function (l) { return { at: ts(l && l.at) || 0, by: str(l && l.by).slice(0, 80), what: str(l && l.what).slice(0, 120) }; });
    return {
      date: isISO(raw.date) ? raw.date : '', tourKey: str(raw.tourKey).slice(0, 80), title: str(raw.title).slice(0, 120),
      state: HV_STATES.indexOf(raw.state) >= 0 ? raw.state : 'offen',
      cause: HV_CAUSES.indexOf(raw.cause) >= 0 ? raw.cause : 'abgabe',
      reason: HV_REASONS.indexOf(raw.reason) >= 0 ? raw.reason : 'sonstiges', note: str(raw.note).slice(0, 300),
      from: str(raw.from).slice(0, 60), fromName: str(raw.fromName).slice(0, 80), fromUid: str(raw.fromUid).slice(0, 128),
      to: str(raw.to).slice(0, 60), toName: str(raw.toName).slice(0, 80), toUid: str(raw.toUid).slice(0, 128),
      penalty: raw.penalty === true, bonus: raw.bonus === true, auto: raw.auto === true,
      createdAt: ts(raw.createdAt) || 0, updatedAt: ts(raw.updatedAt) || 0, takenAt: ts(raw.takenAt), log: log
    };
  }

  // ---------- Monatsbuch (abrechnung/<JJJJ-MM>) ----------
  var ROW_SOURCES = ['status', 'liste', 'hand'];
  function normTakeover(x) {
    if (!x || typeof x !== 'object') return null;
    return { from: str(x.from).slice(0, 60), fromName: str(x.fromName).slice(0, 80), cause: HV_CAUSES.indexOf(x.cause) >= 0 ? x.cause : 'abgabe', penalty: x.penalty === true, bonus: x.bonus === true };
  }
  function normLedgerRow(raw) {
    raw = raw || {};
    var title = str(raw.title).slice(0, 120);
    return {
      date: isISO(raw.date) ? raw.date : '', tourKey: str(raw.tourKey).slice(0, 80) || normKey(title).slice(0, 80), title: title,
      driver: str(raw.driver).slice(0, 60), driverName: str(raw.driverName).slice(0, 80),
      pieces: Math.max(0, toInt(raw.pieces, 0)), stops: Math.max(0, toInt(raw.stops, 0)), delivered: Math.max(0, toInt(raw.delivered, 0)), notDelivered: Math.max(0, toInt(raw.notDelivered, 0)),
      source: ROW_SOURCES.indexOf(raw.source) >= 0 ? raw.source : 'hand', guess: raw.guess === true, edited: raw.edited === true, takeover: normTakeover(raw.takeover)
    };
  }
  var REKL_CAUSES = ['fahrer', 'baeckerei', 'sonstiges'];
  var REKL_STATES = ['klaerung', 'abziehen', 'kein_abzug'];
  function normReklamation(raw) {
    raw = raw || {};
    var price = parseMoney(raw.price);
    return {
      id: str(raw.id).slice(0, 60) || uid('r'), date: isISO(raw.date) ? raw.date : '', tourKey: str(raw.tourKey).slice(0, 80), title: str(raw.title).slice(0, 120),
      driver: str(raw.driver).slice(0, 60), stop: str(raw.stop).slice(0, 160), article: str(raw.article).slice(0, 120),
      qty: Math.max(0, toInt(raw.qty, 0)), price: price == null ? 0 : cents(price),
      cause: REKL_CAUSES.indexOf(raw.cause) >= 0 ? raw.cause : 'fahrer', state: REKL_STATES.indexOf(raw.state) >= 0 ? raw.state : 'klaerung',
      note: str(raw.note).slice(0, 300), at: ts(raw.at) || 0, by: str(raw.by).slice(0, 80)
    };
  }
  function normKorrektur(raw) {
    raw = raw || {};
    var a = parseSigned(raw.amount);
    return { id: str(raw.id).slice(0, 60) || uid('k'), driver: str(raw.driver).slice(0, 60), amount: a == null ? 0 : a, note: str(raw.note).slice(0, 300), at: ts(raw.at) || 0, by: str(raw.by).slice(0, 80) };
  }
  function rowKey(r) { return r.date + '_' + r.tourKey; }
  function mapOf(src, fn, max) {
    var out = {}, n = 0;
    if (!src || typeof src !== 'object') return out;
    Object.keys(src).forEach(function (k) { if (n >= max) return; var v = fn(src[k], k); if (v) { out[k] = v; n += 1; } });
    return out;
  }
  function normLedger(raw, ym) {
    raw = raw || {};
    var month = isMonth(raw.month) ? raw.month : (isMonth(ym) ? ym : '');
    var out = {
      month: month, closed: raw.closed === true, closedAt: ts(raw.closedAt), updatedAt: ts(raw.updatedAt) || 0, by: str(raw.by).slice(0, 80),
      days: mapOf(raw.days, function (r) { var x = normLedgerRow(r); return x.date && x.tourKey ? x : null; }, 700),
      reklamationen: mapOf(raw.reklamationen, function (r) { return normReklamation(r); }, 500),
      korrekturen: mapOf(raw.korrekturen, function (r) { return normKorrektur(r); }, 300)
    };
    if (raw.closedTotals && typeof raw.closedTotals === 'object') out.closedTotals = clone(raw.closedTotals);
    return out;
  }
  function emptyLedger(ym) { return normLedger({ month: ym }, ym); }

  // ---------- Rechnung (PLAN 11.6), rein ----------
  // ledger: Monatsbuch; ctx: { team, pay:{perPiece,minPerTour} (zentral), rates:{ [fahrerId]: {perPiece,minPerTour} }, billing:{feeMonth,penalty,bonus}, tourList, today }
  // Beträge sind positive Größen (pay, bonus, penalties, fee, reklamationen); korrekturen mit Vorzeichen;
  // total = pay + bonus − penalties − fee − reklamationen + korrekturen, alles auf Cent gerundet.
  function validMoney(v) { return typeof v === 'number' && isFinite(v) && v >= 0 ? v : null; }
  function billing(ledger, ctx) {
    ledger = ledger || emptyLedger(''); ctx = ctx || {};
    var pay = ctx.pay || {}, bl = ctx.billing || {}, team = ctx.team || null;
    var rates = ctx.rates || {}, unknownRow = false;
    var feeMonth = validMoney(bl.feeMonth) || 0, penaltyAmt = validMoney(bl.penalty) || 0, bonusAmt = validMoney(bl.bonus) || 0;
    var groups = {}, order = [];
    function grp(id, name) {
      var key = id ? id : 'n:' + normKey(name || '');
      if (!groups[key]) {
        var f = fahrerById(team, id);
        groups[key] = { fahrerId: id || '', name: f ? f.name : str(name), tours: 0, pieces: 0, pay: 0, bonus: 0, penalties: 0, fee: 0, reklamationen: 0, korrekturen: 0, total: 0, lines: [], _fee: !!(f && f.fee !== false) };
        order.push(key);
      }
      if (!groups[key].name && name) groups[key].name = str(name);
      return groups[key];
    }
    var rows = Object.keys(ledger.days || {}).map(function (k) { return ledger.days[k]; })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : a.title < b.title ? -1 : a.title > b.title ? 1 : 0; });
    rows.forEach(function (r) {
      var g = grp(r.driver, r.driverName);
      var own = rates[r.driver] || {}, perPiece = validMoney(own.perPiece), minPerTour;
      if (perPiece == null) perPiece = validMoney(pay.perPiece);
      minPerTour = validMoney(own.minPerTour);
      if (minPerTour == null) minPerTour = validMoney(pay.minPerTour) || 0;
      if (perPiece == null) unknownRow = true;
      var amount = perPiece != null ? Math.max(cents(r.pieces * perPiece), minPerTour) : 0;
      g.tours += 1; g.pieces += r.pieces; g.pay = cents(g.pay + amount);
      g.lines.push({ kind: 'tour', date: r.date, text: r.title + ' · ' + r.pieces + ' Stück' + (r.guess ? ' (Fahrer geschätzt)' : ''), amount: amount });
      var tk = r.takeover;
      if (tk && tk.bonus && bonusAmt > 0) {
        g.bonus = cents(g.bonus + bonusAmt);
        g.lines.push({ kind: 'bonus', date: r.date, text: 'Zuschlag Notdienst ' + r.title, amount: bonusAmt });
      }
      if (tk && tk.penalty && tk.from && penaltyAmt > 0) {
        var pg = grp(tk.from, tk.fromName);
        pg.penalties = cents(pg.penalties + penaltyAmt);
        pg.lines.push({ kind: 'penalty', date: r.date, text: 'Pauschale nicht erschienen ' + r.title, amount: -penaltyAmt });
      }
    });
    var klaerung = 0;
    Object.keys(ledger.reklamationen || {}).forEach(function (id) {
      var r = ledger.reklamationen[id];
      if (r.state === 'klaerung') klaerung += 1;
      if (r.cause !== 'fahrer' || r.state !== 'abziehen') return;
      var amt = cents(r.qty * r.price), g = grp(r.driver, '');
      g.reklamationen = cents(g.reklamationen + amt);
      g.lines.push({ kind: 'reklamation', date: r.date, text: 'Reklamation ' + r.qty + ' × ' + (r.article || 'Artikel') + (r.stop ? ' (' + r.stop + ')' : ''), amount: -amt });
    });
    Object.keys(ledger.korrekturen || {}).forEach(function (id) {
      var k = ledger.korrekturen[id], g = grp(k.driver, '');
      g.korrekturen = cents(g.korrekturen + k.amount);
      g.lines.push({ kind: 'korrektur', date: '', text: 'Korrektur' + (k.note ? ': ' + k.note : ''), amount: k.amount });
    });
    var drivers = order.map(function (k) {
      var g = groups[k];
      if (g._fee && g.tours > 0 && feeMonth > 0) {
        g.fee = feeMonth;
        g.lines.push({ kind: 'fee', date: '', text: 'Softwaregebühr', amount: -feeMonth });
      }
      delete g._fee;
      g.total = cents(g.pay + g.bonus - g.penalties - g.fee - g.reklamationen + g.korrekturen);
      return g;
    });
    var teamPos = {};
    ((team && team.list) || []).forEach(function (f, i) { teamPos[f.id] = i; });
    drivers.sort(function (a, b) {
      var x = a.fahrerId in teamPos ? teamPos[a.fahrerId] : 1e6, y = b.fahrerId in teamPos ? teamPos[b.fahrerId] : 1e6;
      return x - y || String(a.name).localeCompare(String(b.name), 'de');
    });
    var sums = { tours: 0, pieces: 0, pay: 0, bonus: 0, penalties: 0, fee: 0, reklamationen: 0, korrekturen: 0, total: 0 };
    drivers.forEach(function (d) { Object.keys(sums).forEach(function (k) { sums[k] = k === 'tours' || k === 'pieces' ? sums[k] + d[k] : cents(sums[k] + d[k]); }); });
    var known = rows.length ? !unknownRow : validMoney(pay.perPiece) != null;
    return { month: ledger.month, known: known, drivers: drivers, sums: sums, missing: missingDays(ledger, ctx), open: { klaerung: klaerung } };
  }
  // Tage des Monats bis heute, an denen eine Tour der Liste fährt, aber keine Zeile im Monatsbuch steht
  function missingDays(ledger, ctx) {
    var tl = ctx && ctx.tourList, today = (ctx && ctx.today) || todayISO(), out = [];
    if (!tl || !isMonth(ledger && ledger.month)) return out;
    var have = {};
    Object.keys(ledger.days || {}).forEach(function (k) { var r = ledger.days[k]; have[r.date + '_' + r.tourKey] = true; });
    daysOfMonth(ledger.month).forEach(function (d) {
      if (d > today) return;
      var wd = weekdayOf(d);
      (tl.list || []).forEach(function (t) {
        if (t.days.indexOf(wd) >= 0 && !have[d + '_' + t.key] && out.length < 100) out.push({ date: d, tourKey: t.key, name: t.name });
      });
    });
    return out;
  }

  // ---------- Einsammeln: Tagesstände, Übergaben, Listen -> Zeilen des Monatsbuchs ----------
  // c: { status:[normStatus+id], handovers:{ id: Übergabe }, lists:{ id: Liste }, team, tourList, einteilung:{ [Datum]: Einteilung } }
  // -> { [Zeilenschlüssel]: Zeile }. Ohne Fahrer-Treffer bleibt die Zeile beim Soll-Fahrer (guess:true).
  function harvestRows(c) {
    c = c || {};
    var rows = {}, team = c.team || null;
    function resolveTo(h) {
      var f = fahrerById(team, h.to) || fahrerByUid(team, h.toUid);
      return { driver: f ? f.id : '', driverName: f ? f.name : h.toName };
    }
    function driverOf(date, tourKey, st, h) {
      if (h && h.state === 'vergeben') {
        var r = resolveTo(h);
        return { driver: r.driver, driverName: r.driverName, guess: false, takeover: { from: h.from, fromName: h.fromName, cause: h.cause, penalty: h.penalty, bonus: h.bonus } };
      }
      if (st) {
        var f = fahrerByUid(team, st.uid) || fahrerByName(team, st.by);
        if (f) return { driver: f.id, driverName: f.name, guess: false, takeover: null };
      }
      var pl = plan(c.tourList, c.einteilung && c.einteilung[date], team, date)[tourKey];
      if (pl && pl.fahrerId) return { driver: pl.fahrerId, driverName: pl.name, guess: true, takeover: null };
      return { driver: '', driverName: st ? st.by : '', guess: false, takeover: null };
    }
    var seen = {};
    (c.status || []).forEach(function (st) {
      if (!st || !st.date || !st.tourKey) return;
      var id = st.date + '_' + st.tourKey, h = c.handovers && c.handovers[id], l = c.lists && c.lists[id];
      var who = driverOf(st.date, st.tourKey, st, h), fromList = !(st.pieces > 0) && !!l;
      seen[id] = true;
      rows[id] = normLedgerRow({
        date: st.date, tourKey: st.tourKey, title: st.title, driver: who.driver, driverName: who.driverName,
        pieces: st.pieces > 0 ? st.pieces : (l ? l.pieces : 0), stops: st.total, delivered: st.done, notDelivered: st.notDelivered,
        source: fromList ? 'liste' : 'status', guess: who.guess, edited: false, takeover: who.takeover
      });
    });
    Object.keys(c.handovers || {}).forEach(function (id) {
      var h = c.handovers[id];
      if (seen[id] || !h || h.state !== 'vergeben' || !h.date || !h.tourKey) return;
      var l = c.lists && c.lists[id], who = driverOf(h.date, h.tourKey, null, h);
      rows[id] = normLedgerRow({
        date: h.date, tourKey: h.tourKey, title: h.title || (l && l.title), driver: who.driver, driverName: who.driverName,
        pieces: l ? l.pieces : 0, stops: l ? l.stops : 0, delivered: 0, notDelivered: 0, source: l ? 'liste' : 'hand', guess: false, edited: false, takeover: who.takeover
      });
    });
    return rows;
  }
  // bestehendes Monatsbuch (oder null) + neue Zeilen -> { ledger, changed, rows } ; eigene Änderungen (edited) und abgeschlossene Monate bleiben
  function mergeRows(cur, ym, rows, by, now) {
    var book = cur ? normLedger(cur, ym) : emptyLedger(ym);
    if (book.closed) return { ledger: book, changed: false, rows: 0 };
    var n = 0;
    Object.keys(rows).forEach(function (id) {
      var r = rows[id];
      if (monthOf(r.date) !== ym) return;
      var old = book.days[id];
      if (old && old.edited) return;
      if (old && JSON.stringify(old) === JSON.stringify(r)) return;
      book.days[id] = r; n += 1;
    });
    if (n || !cur) { book.updatedAt = now || Date.now(); book.by = by || book.by; }
    return { ledger: book, changed: n > 0, rows: n };
  }

  // ---------- Auszug (auszug/<uid>): abgeschlossene Abrechnungen eines Fahrers ----------
  function normAuszugMonth(raw, ym) {
    raw = raw || {};
    return {
      month: isMonth(raw.month) ? raw.month : (isMonth(ym) ? ym : ''),
      total: cents(Number(raw.total) || 0), tours: Math.max(0, toInt(raw.tours, 0)), pieces: Math.max(0, toInt(raw.pieces, 0)),
      pay: cents(Number(raw.pay) || 0), bonus: cents(Number(raw.bonus) || 0), penalties: cents(Number(raw.penalties) || 0),
      fee: cents(Number(raw.fee) || 0), reklamationen: cents(Number(raw.reklamationen) || 0), korrekturen: cents(Number(raw.korrekturen) || 0),
      lines: (Array.isArray(raw.lines) ? raw.lines : []).slice(0, 200).map(function (l) {
        return { kind: str(l && l.kind).slice(0, 20), date: isISO(l && l.date) ? l.date : '', text: str(l && l.text).slice(0, 200), amount: cents(Number(l && l.amount) || 0) };
      }),
      closedAt: ts(raw.closedAt)
    };
  }
  // raw -> { months:{ [JJJJ-MM]: Auszug }, rate:{perPiece,minPerTour}|null } (höchstens 24 Monate; rate = eigener Satz, vom Admin gespiegelt)
  function normAuszug(raw) {
    var src = raw && raw.months && typeof raw.months === 'object' ? raw.months : {}, months = {};
    Object.keys(src).filter(isMonth).sort().reverse().slice(0, 24).forEach(function (ym) { months[ym] = normAuszugMonth(src[ym], ym); });
    return { months: months, rate: normRate(raw && raw.rate) };
  }
  // Rechnung eines Fahrers -> Auszug
  function auszugFrom(driver, ym, closedAt) {
    return normAuszugMonth({ month: ym, total: driver.total, tours: driver.tours, pieces: driver.pieces, pay: driver.pay, bonus: driver.bonus, penalties: driver.penalties, fee: driver.fee, reklamationen: driver.reklamationen, korrekturen: driver.korrekturen, lines: driver.lines, closedAt: closedAt }, ym);
  }

  // ---------- Ausgabe: Text und Tabelle ----------
  function statementText(bill, fahrerId, ym) {
    var d = null;
    ((bill && bill.drivers) || []).forEach(function (x) { if (x.fahrerId === fahrerId && !d) d = x; });
    if (!d) return '';
    var out = ['Hallo ' + d.name + ',', '', 'hier deine Abrechnung für ' + monthLabel(ym || bill.month) + ':'];
    var groups = [['Touren', ['tour']], ['Zuschläge', ['bonus']], ['Abzüge', ['penalty', 'fee', 'reklamation']], ['Korrekturen', ['korrektur']]];
    groups.forEach(function (g) {
      var ls = d.lines.filter(function (l) { return g[1].indexOf(l.kind) >= 0; });
      if (!ls.length) return;
      out.push('', g[0]);
      ls.forEach(function (l) {
        var dt = l.date ? dateDE(l.date).slice(0, 6) + ' ' : '';
        out.push(dt + l.text + ' · ' + fmtMoney(l.amount));
      });
    });
    out.push('', 'Summe: ' + fmtMoney(d.total));
    return out.join('\n');
  }
  function csvNum(n) { return (Math.round(n * 100) / 100).toFixed(2).replace('.', ','); }
  function csvText(v) {
    var t = String(v == null ? '' : v).replace(/[\r\n]+/g, ' ');
    if (/^[=+\-@\t]/.test(t)) t = "'" + t; // keine Formel einschleusen
    return /[;"]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  }
  // Strichpunkt getrennt, Dezimalkomma, UTF-8 mit BOM
  function billingCsv(bill) {
    var head = ['Fahrer', 'Touren', 'Stück', 'Vergütung', 'Zuschläge', 'Pauschalen', 'Softwaregebühr', 'Reklamationen', 'Korrekturen', 'Summe'];
    var lines = [head.join(';')];
    ((bill && bill.drivers) || []).forEach(function (d) {
      lines.push([csvText(d.name), d.tours, d.pieces, csvNum(d.pay), csvNum(d.bonus), csvNum(-d.penalties), csvNum(-d.fee), csvNum(-d.reklamationen), csvNum(d.korrekturen), csvNum(d.total)].join(';'));
    });
    var s = (bill && bill.sums) || { tours: 0, pieces: 0, pay: 0, bonus: 0, penalties: 0, fee: 0, reklamationen: 0, korrekturen: 0, total: 0 };
    lines.push(['Summe', s.tours, s.pieces, csvNum(s.pay), csvNum(s.bonus), csvNum(-s.penalties), csvNum(-s.fee), csvNum(-s.reklamationen), csvNum(s.korrekturen), csvNum(s.total)].join(';'));
    return '﻿' + lines.join('\r\n') + '\r\n';
  }

  App.model = {
    uid: uid, clone: clone, todayISO: todayISO, toInt: toInt, str: str,
    normKey: normKey, helpKey: helpKey, productKey: productKey, helpLabel: helpLabel,
    parseMoney: parseMoney, fmtMoney: fmtMoney, fmtKm: fmtKm, pad2: pad2,
    defaultSettings: defaultSettings, defaultCaps: defaultCaps, defaultState: defaultState,
    normReport: normReport, sameReport: sameReport, reportText: reportText, cleanText: cleanText, newStop: newStop, normBags: normBags, newTour: newTour, MARKS: MARKS, normMarks: normMarks, hasMark: hasMark, packNotes: packNotes, notPacked: notPacked, notPackedText: notPackedText, packSummary: packSummary,
    pieces: pieces, tourPieces: tourPieces, itemsText: itemsText, fullAddress: fullAddress, navStreet: navStreet,
    totalsCheck: totalsCheck, alignItemNames: alignItemNames, editDist: editDist, gaps: gaps, sampleTour: sampleTour, sampleHelps: sampleHelps,
    normTourList: normTourList, normStatus: normStatus, normAlarm: normAlarm, DEFAULT_ALARM: DEFAULT_ALARM,
    // Admin 1
    isISO: isISO, isMonth: isMonth, isoFromDE: isoFromDE, dateDE: dateDE, monthOf: monthOf, addDays: addDays, weekdayOf: weekdayOf, daysOfMonth: daysOfMonth, nextMonth: nextMonth, monthLabel: monthLabel, cents: cents, parseSigned: parseSigned,
    normTeam: normTeam, normPhones: normPhones, normRate: normRate, normClaim: normClaim, normException: normException, normEinteilung: normEinteilung, normListe: normListe, normHandover: normHandover,
    normLedgerRow: normLedgerRow, normReklamation: normReklamation, normKorrektur: normKorrektur, normLedger: normLedger, emptyLedger: emptyLedger, rowKey: rowKey,
    normAuszug: normAuszug, normAuszugMonth: normAuszugMonth, auszugFrom: auszugFrom,
    fahrerById: fahrerById, fahrerByUid: fahrerByUid, fahrerByName: fahrerByName, plan: plan, billing: billing, missingDays: missingDays,
    harvestRows: harvestRows, mergeRows: mergeRows, statementText: statementText, billingCsv: billingCsv
  };
})();
