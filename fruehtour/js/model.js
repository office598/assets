/* Frühtour – model.js
 * Datenformen, Normalisierung, Prüfungen, Beispiel-Tour. Läuft auch in Node. */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});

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
  function productKey(name) { return normKey(name); }

  // ---------- Formen ----------
  function defaultSettings() {
    return {
      name: '', start: { label: '', address: '' }, home: { address: '' }, navApp: 'google',
      speak: false, theme: 'auto', deadline: { weekday: '06:30', weekend: '08:30' }, setupDone: false
    };
  }
  function defaultCaps() {
    return { sample: false, images: false, maxImages: 0, db: false, assets: false, tts: false, user: false, ready: false };
  }
  function newStop(p) {
    p = p || {};
    var s = {
      id: p.id || uid('s'),
      no: toInt(p.no, 0),
      address: str(p.address), plz: str(p.plz), city: str(p.city), name: str(p.name), note: str(p.note),
      isNew: !!p.isNew,
      items: (p.items || []).map(function (it) {
        return { name: str(it.name), qty: toInt(it.qty, 1), packed: !!it.packed };
      }),
      unsure: str(p.unsure), cut: !!p.cut,
      status: p.status === 'done' || p.status === 'problem' ? p.status : 'open',
      doneAt: p.doneAt || null, problem: str(p.problem), helpKey: ''
    };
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
      suggestion: null, readTier: p.readTier || 'default', history: []
    };
  }
  function defaultState() {
    return {
      settings: defaultSettings(), screen: 'start',
      import: { pages: [], running: false, error: '', progress: '' },
      tour: null, helps: {}, caps: defaultCaps(), lastTour: null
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
    [1, 'Bahnhofstraße 7', '5201', 'Seekirchen am Wallersee', 'Hinterleitner, Josef', '', false, [['Semmel', 10], ['Handsemmerl', 6], ['Breze', 2]]],
    [2, 'Schulstraße 22', '5201', 'Seekirchen am Wallersee', 'Brandstätter, Elfriede', 'Vor die Eingangstüre in Schachtel', false, [['Semmel', 8], ['Mohnweckerl', 4], ['Krapfen', 2]]],
    [3, 'Gartenweg 5', '5203', 'Köstendorf', 'Pichler, Werner', 'Garageneinfahrt unten, auf Tonne mit rotem Deckel', false, [['Steinofenbrot 500 g', 1], ['Semmel', 6], ['Buttercroissant', 2]]],
    [4, 'Lindenweg 9', '5202', 'Neumarkt am Wallersee', 'Aigner, Sabine', 'Sackerl an Tür', false, [['Kornweckerl', 4], ['Vitalweckerl', 4], ['Topfentascherl', 2]]],
    [5, 'Marktstraße 31', '5202', 'Neumarkt am Wallersee', 'Wimmer, Rupert', '', false, [['Semmel', 15], ['Salzstangerl', 10], ['Handsemmerl', 5], ['Kartoffelbrot 500 g', 1]]],
    [6, 'Birkenweg 2', '5302', 'Henndorf am Wallersee', 'Seidl, Monika', 'Sackerl am Gartentor', true, [['Mohnweckerl', 6], ['Breze', 3], ['Buttercroissant', 3]]],
    [7, 'Seestraße 18', '5163', 'Mattsee', 'Kainz, Thomas', '', false, [['Semmel', 8], ['Vitalweckerl', 6], ['Krapfen', 4]]],
    [8, 'Kirchenweg 6', '5163', 'Mattsee', 'Oberhauser, Gerda', 'Sackerl an Tür', false, [['Steinofenbrot 500 g', 2], ['Handsemmerl', 4]]],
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
        no: r[0], address: r[1], plz: r[2], city: r[3], name: r[4], note: r[5], isNew: r[6],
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

  App.model = {
    uid: uid, clone: clone, todayISO: todayISO, toInt: toInt, str: str,
    normKey: normKey, helpKey: helpKey, productKey: productKey,
    defaultSettings: defaultSettings, defaultCaps: defaultCaps, defaultState: defaultState,
    newStop: newStop, newTour: newTour,
    pieces: pieces, tourPieces: tourPieces, itemsText: itemsText, fullAddress: fullAddress,
    totalsCheck: totalsCheck, gaps: gaps, sampleTour: sampleTour, sampleHelps: sampleHelps
  };
})();
