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
      pay: { perPiece: null, minPerTour: null }, guideSeen: false, packReverse: false,
      lang: '' // '' = Sprache des Geräts, sonst 'de', 'en', …
    };
  }
  function defaultCaps() {
    return {
      sample: false, images: false, maxImages: 0, db: false, assets: false, tts: false, user: false, ready: false,
      isAdmin: false, isOwner: false, canWrite: null, writeRefused: false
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
      phase: 'pruefen', mode: 'einzeln', etappeStart: null, load: {}, startedAt: null, finishedAt: null,
      suggestion: null, readTier: p.readTier || 'default', readBy: p.readBy === 'pdf' || p.readBy === 'claude' ? p.readBy : 'hand', history: [], kmDriven: null, etappeNav: null,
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
  function fullAddress(stop) {
    if (!stop) return '';
    var place = [stop.plz, stop.city].filter(Boolean).join(' ');
    var parts = [stop.address, place].filter(Boolean);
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
  // raw -> { list:[{ key, name, days }], alarm, updatedAt, by }; Schlüssel = normalisierter Name, doppelte entfallen
  function normTourList(raw) {
    raw = raw || {};
    var seen = {}, list = [];
    (Array.isArray(raw.list) ? raw.list : []).forEach(function (t) {
      var name = str(t && t.name).slice(0, 60), key = normKey(name).slice(0, 80);
      if (!name || !key || seen[key] || list.length >= 40) return;
      seen[key] = true;
      list.push({ key: key, name: name, days: normDays(t.days) });
    });
    var out = { list: list, alarm: normAlarm(raw.alarm), updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : 0, by: String(raw.by || '').slice(0, 80) };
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
      arrivedAt: nz(raw.arrivedAt), packAt: nz(raw.packAt), startedAt: nz(raw.startedAt), finishedAt: nz(raw.finishedAt), updatedAt: nz(raw.updatedAt) || 0
    };
  }

  App.model = {
    uid: uid, clone: clone, todayISO: todayISO, toInt: toInt, str: str,
    normKey: normKey, helpKey: helpKey, productKey: productKey, helpLabel: helpLabel,
    parseMoney: parseMoney, fmtMoney: fmtMoney, fmtKm: fmtKm, pad2: pad2,
    defaultSettings: defaultSettings, defaultCaps: defaultCaps, defaultState: defaultState,
    normReport: normReport, sameReport: sameReport, reportText: reportText, cleanText: cleanText, newStop: newStop, normBags: normBags, newTour: newTour, MARKS: MARKS, normMarks: normMarks, hasMark: hasMark, packNotes: packNotes, notPacked: notPacked, notPackedText: notPackedText, packSummary: packSummary,
    pieces: pieces, tourPieces: tourPieces, itemsText: itemsText, fullAddress: fullAddress,
    totalsCheck: totalsCheck, alignItemNames: alignItemNames, editDist: editDist, gaps: gaps, sampleTour: sampleTour, sampleHelps: sampleHelps,
    normTourList: normTourList, normStatus: normStatus, normAlarm: normAlarm, DEFAULT_ALARM: DEFAULT_ALARM
  };
})();
