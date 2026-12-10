/* Frühtour – store.js
 * Zustand, Aktionen, Selektoren, Persistenz (localStorage 'fruehtour-v1'). Läuft auch in Node. */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});
  var M = App.model, P = App.platform, X = App.extract, MAPS = App.maps;
  var I18N = App.i18n;
  function tr(k, v) { return App.i18n.t(k, v); }
  function trMark(k) { return k; }

  var LS_KEY = 'fruehtour-v1';
  var SCREENS = ['start', 'einlesen', 'pruefen', 'packen', 'fahren', 'fertig', 'hilfen', 'einstellungen', 'admin', 'produkte', 'fahrtenbuch'];
  var ADMIN_TABS = ['heute', 'meldungen', 'kartei', 'produkte', 'zentral'];
  var TOUR_SCREENS = ['pruefen', 'packen', 'fahren', 'fertig'];
  var PHASES = ['pruefen', 'packen', 'fahren', 'fertig'];
  // Vorläufige Anmeldung für den Admin-Bereich. Das ist nur eine provisorische Bildschirmsperre, kein echter Schutz:
  // Die Daten schützen allein die Zugriffsregeln der Plattform (state.caps.isAdmin).
  var ADMIN_LOGIN = { user: 'test', pass: 'test' };
  var HISTORY_MAX = 20;
  var LOGBOOK_MAX = 120;
  var PRODUCT_PHOTOS_MAX = 3;
  var HELP_VIDEOS_MAX = 3;
  var MAX_PAGES = 20;
  var BLOCK = 10;

  // =====================================================================
  // Selektoren (rein)
  // =====================================================================
  function isOpen(s) { return s.status === 'open'; }
  function currentStop(tour) { return tour && tour.stops ? tour.stops.filter(isOpen)[0] || null : null; }
  function nextStop(tour) { return tour && tour.stops ? tour.stops.filter(isOpen)[1] || null : null; }
  function progress(tour) {
    var st = (tour && tour.stops) || [];
    var done = st.filter(function (s) { return s.status === 'done'; }).length;
    var problems = st.filter(function (s) { return s.status === 'problem'; }).length;
    return { total: st.length, done: done, problems: problems, open: st.length - done - problems };
  }
  function helpFor(state, stop) { return (stop && state && state.helps && state.helps[stop.helpKey]) || null; }
  function navUrl(state, stop) {
    return MAPS.navUrl(state.settings.navApp, stop, helpFor(state, stop));
  }
  function validMoney(v) { return typeof v === 'number' && isFinite(v) && v >= 0 ? v : null; }
  // eigene Einstellung gewinnt, sonst zentrale Vorgabe, sonst leer/null
  function eff(state) {
    var s = (state && state.settings) || M.defaultSettings();
    var c = (state && state.central) || null;
    var own = s.start || {}, cs = (c && c.start) || {};
    var start = own.address ? { label: own.label || '', address: own.address } : { label: cs.label || '', address: cs.address || '' };
    var pay = s.pay || {}, cp = (c && c.pay) || {};
    var perPiece = validMoney(pay.perPiece);
    if (perPiece == null) perPiece = validMoney(cp.perPiece);
    var minPerTour = validMoney(pay.minPerTour);
    if (minPerTour == null) minPerTour = validMoney(cp.minPerTour);
    return { start: start, perPiece: perPiece, minPerTour: minPerTour, whatsapp: String((c && c.contact && c.contact.whatsapp) || '') };
  }
  function navUrlTo(state, which) {
    var s = state.settings;
    var addr = which === 'home' ? (s.home && s.home.address) : eff(state).start.address;
    return MAPS.navUrlAddress(s.navApp, addr);
  }
  function mayWrite(state) {
    var c = (state && state.caps) || {};
    return !!c.db && c.canWrite !== false && !c.writeRefused;
  }
  function etappe(state) {
    var t = state && state.tour;
    if (!t || !t.stops.length) return null;
    var n = t.stops.length, count = Math.ceil(n / BLOCK);
    var fo = -1;
    t.stops.some(function (s, i) { if (isOpen(s)) { fo = i; return true; } return false; });
    var base = t.etappeStart != null ? t.etappeStart : (fo >= 0 ? fo : n - 1);
    base = Math.max(0, Math.min(n - 1, base));
    var index = Math.floor(base / BLOCK), from0 = index * BLOCK, to0 = Math.min(n, from0 + BLOCK);
    var stops = t.stops.slice(from0, to0), open = stops.filter(isOpen);
    // Position (1-basiert) des ersten und letzten offenen Stopps der Etappe – nur diese gehen an Maps
    var openFrom = null, openTo = null;
    stops.forEach(function (s, i) { if (isOpen(s)) { if (openFrom == null) openFrom = from0 + i + 1; openTo = from0 + i + 1; } });
    var helpOf = function (s) { return helpFor(state, s); };
    // Etappe, die startEtappe() jetzt beginnen würde (nur wenn die laufende fertig ist)
    var nextUrl = '';
    if (!open.length && fo >= 0) {
      var nf = Math.floor(fo / BLOCK) * BLOCK;
      var nopen = t.stops.slice(nf, Math.min(n, nf + BLOCK)).filter(isOpen);
      nextUrl = nopen.length ? MAPS.etappeUrl(nopen, helpOf) : '';
    }
    return {
      index: index, count: count, from: from0 + 1, to: to0, stops: stops,
      url: open.length ? MAPS.etappeUrl(open, helpOf) : '',
      done: stops.filter(function (s) { return s.status !== 'open'; }).length,
      nextFrom: to0 < n ? to0 + 1 : null, total: stops.length, finished: open.length === 0,
      openCount: open.length, openFrom: openFrom, openTo: openTo,
      opened: !!t.etappeNav && t.etappeNav === stops[0].id, nextUrl: nextUrl
    };
  }
  // Link, den „Tour starten“ öffnet: erster offener Stopp bzw. die Etappe; '' ohne Ziel
  function startUrl(state) {
    var t = state && state.tour;
    if (!t) return '';
    if (t.mode === 'etappen') { var e = etappe(state); return e ? e.url : ''; }
    var cur = currentStop(t);
    return cur ? navUrl(state, cur) : '';
  }
  function deadlineFor(state, now) {
    var t = state.tour, d = null;
    if (t && /^\d{4}-\d{2}-\d{2}$/.test(t.date || '')) {
      var p = t.date.split('-'); d = new Date(+p[0], +p[1] - 1, +p[2]);
    } else d = new Date(t && t.startedAt ? t.startedAt : now);
    var weekend = d.getDay() === 0 || d.getDay() === 6;
    var dl = state.settings.deadline || {};
    var hm = String(weekend ? dl.weekend : dl.weekday || '').match(/^(\d{1,2}):(\d{2})$/);
    if (!hm) return null;
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), +hm[1], +hm[2]).getTime();
  }
  // ab 3 erledigten Stopps, sonst null
  function eta(state, now) {
    now = now == null ? Date.now() : now;
    var t = state && state.tour;
    if (!t || !t.startedAt) return null;
    var done = t.stops.filter(function (s) { return s.status === 'done' && s.doneAt; });
    if (done.length < 3) return null;
    var last = Math.max.apply(null, done.map(function (s) { return s.doneAt; }));
    var avgMin = (last - t.startedAt) / 60000 / done.length;
    if (!(avgMin > 0)) return null;
    var remaining = progress(t).open;
    var finishAt = now + avgMin * remaining * 60000;
    var deadline = deadlineFor(state, now);
    return { avgMin: avgMin, finishAt: finishAt, deadline: deadline, late: deadline != null && finishAt > deadline, remaining: remaining };
  }
  function flipName(n) {
    var m = String(n || '').match(/^([^,]+),\s*(.+)$/);
    return m ? m[2] + ' ' + m[1] : String(n || '');
  }
  function speakText(state, stop) {
    if (!stop) return '';
    var parts = ['Stopp ' + stop.no + '.'];
    parts.push([stop.address, stop.city].filter(Boolean).join(', ') + '.');
    if (stop.name) parts.push(flipName(stop.name) + '.');
    if (M.hasMark(stop, 'NEU')) parts.push('Neu auf der Liste.');
    if (M.hasMark(stop, 'RKL')) parts.push('Reklamation, bitte sorgfältig.');
    if (stop.note) parts.push('Hinweis: ' + stop.note + '.');
    var h = helpFor(state, stop);
    if (h && h.text) parts.push('Zugang: ' + h.text + '.');
    var items = (stop.items || []).filter(function (i) { return i.name; })
      .map(function (i) { return i.qty + ' ' + i.name; }).join(', ');
    if (items) parts.push(items + '.');
    return parts.join(' ');
  }
  function packProgress(tour) {
    var lines = 0, packed = 0, stopsPacked = 0, stops = 0;
    ((tour && tour.stops) || []).forEach(function (s) {
      var its = s.items || [], all = its.length > 0;
      stops += 1;
      its.forEach(function (i) { lines += 1; if (i.packed) packed += 1; else all = false; });
      if (all) stopsPacked += 1;
    });
    return {
      packed: packed, done: packed, total: lines, pct: lines ? Math.round(packed / lines * 100) : 0,
      stops: stops, stopsPacked: stopsPacked
    };
  }
  function loadList(tour) {
    if (!tour) return [];
    var rows = {}, order = [];
    function add(name, qty, fromList) {
      var k = M.productKey(name);
      if (!k) return;
      if (!rows[k]) { rows[k] = { key: k, name: name, qty: 0, listed: false }; order.push(k); }
      if (fromList) { rows[k].qty += qty; rows[k].listed = true; } else if (!rows[k].listed) rows[k].qty += qty;
    }
    (tour.totals || []).forEach(function (t) { add(t.name, M.toInt(t.qty, 0), true); });
    var read = {};
    (tour.stops || []).forEach(function (s) {
      (s.items || []).forEach(function (i) {
        var k = M.productKey(i.name);
        if (!k) return;
        read[k] = read[k] || { name: i.name, qty: 0 };
        read[k].qty += M.toInt(i.qty, 0);
      });
    });
    Object.keys(read).forEach(function (k) { if (!rows[k]) add(read[k].name, read[k].qty, false); });
    var hasTotals = (tour.totals || []).length > 0;
    return order.map(function (k) {
      var r = rows[k];
      return { key: k, name: r.name, qty: !hasTotals && read[k] ? read[k].qty : r.qty, checked: !!(tour.load && tour.load[k]) };
    });
  }

  // ---------- Produkte ----------
  function productInfo(state, name) {
    var key = M.productKey(name);
    var p = (state && state.products && state.products[key]) || null;
    var photos = p && Array.isArray(p.photos) ? p.photos : [];
    var info = {
      key: key, name: (p && p.name) || M.str(name), text: (p && p.text) || '', thumb: (p && p.thumb) || '', photos: photos, has: false
    };
    info.has = !!(photos.length || info.text || info.thumb);
    return info;
  }
  function byName(a, b) { return String(a.name).localeCompare(String(b.name), 'de'); }
  function productList(state) {
    var out = {}, order = [];
    Object.keys((state && state.products) || {}).forEach(function (k) {
      var info = productInfo(state, state.products[k].name || k);
      info.key = k; info.inTour = false; info.qty = 0;
      out[k] = info; order.push(k);
    });
    var t = state && state.tour;
    ((t && t.stops) || []).forEach(function (s) {
      (s.items || []).forEach(function (it) {
        var k = M.productKey(it.name);
        if (!k) return;
        if (!out[k]) { out[k] = productInfo(state, it.name); out[k].inTour = false; out[k].qty = 0; order.push(k); }
        out[k].inTour = true; out[k].qty += M.toInt(it.qty, 0);
      });
    });
    return order.map(function (k) { return out[k]; }).sort(byName);
  }

  // ---------- Kundenkartei ----------
  function stopLabel(s) { return M.helpLabel(s.address, s.plz, s.city); }
  function kartei(state, query) {
    var helps = (state && state.helps) || {};
    var inTour = {};
    ((state && state.tour && state.tour.stops) || []).forEach(function (s) { if (s.helpKey && !inTour[s.helpKey]) inTour[s.helpKey] = s; });
    var q = M.normKey(query || '');
    var rows = Object.keys(helps).map(function (k) {
      var h = helps[k], st = inTour[k] || null;
      return {
        key: k, help: h, inTour: !!st, stopNo: st ? st.no : null,
        name: h.name || '', label: h.label || M.helpLabel(h.address, h.plz, h.city) || (st ? stopLabel(st) : '') || k
      };
    });
    if (q) rows = rows.filter(function (r) {
      var h = r.help;
      return M.normKey([r.label, h.address, h.plz, h.city, r.name, h.text].join(' ')).indexOf(q) >= 0;
    });
    return rows.sort(function (a, b) { return String(a.label).localeCompare(String(b.label), 'de'); });
  }
  function tourAddresses(state) {
    var helps = (state && state.helps) || {};
    return ((state && state.tour && state.tour.stops) || []).map(function (s) {
      return { key: s.helpKey, label: stopLabel(s), no: s.no, has: !!helps[s.helpKey] };
    });
  }

  // ---------- Kilometer, Verdienst, Fahrtenbuch ----------
  function earnings(state, tour) {
    tour = tour || (state && state.tour);
    var e = eff(state);
    var pieces = M.tourPieces(tour);
    var known = e.perPiece != null;
    var raw = known ? Math.round(pieces * e.perPiece * 100) / 100 : 0;
    var min = e.minPerTour == null ? 0 : e.minPerTour;
    var total = Math.max(raw, min);
    return { pieces: pieces, perPiece: e.perPiece, raw: raw, min: min, total: total, minApplied: known && raw < min, known: known };
  }
  function distance(tour) {
    if (tour && typeof tour.kmDriven === 'number' && isFinite(tour.kmDriven)) return { km: tour.kmDriven, source: 'eingabe' };
    if (tour && tour.km > 0) return { km: tour.km, source: 'liste' };
    return { km: null, source: null };
  }
  // Minuten von Tourstart bis Ende (fertig-Zeit, sonst letzter Stopp) oder null
  function duration(tour) {
    if (!tour || !tour.startedAt) return null;
    var end = tour.finishedAt || 0;
    if (!end) (tour.stops || []).forEach(function (s) { if (s.doneAt && s.doneAt > end) end = s.doneAt; });
    if (!end || end < tour.startedAt) return null;
    return Math.round((end - tour.startedAt) / 60000);
  }
  function monthOf(h) {
    if (/^\d{4}-\d{2}/.test(h.date || '')) return h.date.slice(0, 7);
    var ts = h.finishedAt || h.startedAt;
    return ts ? M.todayISO(new Date(ts)).slice(0, 7) : '';
  }
  function months(state) {
    var seen = {}, out = [];
    ((state && state.history) || []).forEach(function (h) { var m = monthOf(h); if (m && !seen[m]) { seen[m] = true; out.push(m); } });
    return out.sort().reverse();
  }
  function monthStats(state, ym) {
    var r = { tours: 0, stops: 0, pieces: 0, km: 0, minutes: 0, earned: 0 };
    ((state && state.history) || []).forEach(function (h) {
      if (monthOf(h) !== ym) return;
      r.tours += 1; r.stops += M.toInt(h.stops, 0); r.pieces += M.toInt(h.pieces, 0);
      r.km += typeof h.km === 'number' ? h.km : 0;
      r.minutes += typeof h.minutes === 'number' ? h.minutes : 0;
      r.earned += typeof h.earned === 'number' ? h.earned : 0;
    });
    r.earned = Math.round(r.earned * 100) / 100;
    r.km = Math.round(r.km * 10) / 10;
    return r;
  }

  // ---------- Meldungen ----------
  function openReports(state) {
    return ((state && state.reports) || []).filter(function (r) { return r.status !== 'erledigt'; }).length;
  }
  function tourReports(tour) {
    return ((tour && tour.stops) || []).filter(function (s) { return !!s.report; });
  }
  function unsentReports(tour) {
    return tourReports(tour).filter(function (s) { return !s.report.sent; });
  }
  function dateDE(iso) {
    var m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? m[3] + '.' + m[2] + '.' + m[1] : '';
  }
  function problemShare(state) {
    var t = state && state.tour;
    var probs = tourReports(t);
    if (!probs.length) return { text: '', url: '' };
    var head = ['Meldungen', t.title, dateDE(t.date)].filter(Boolean).join(' · ');
    var lines = [head];
    probs.forEach(function (s) {
      var d = s.report.delivered === true ? 'zugestellt' : s.report.delivered === false ? 'nicht zugestellt' : '';
      lines.push(['Stopp ' + s.no, stopLabel(s), s.name, M.reportText(s.report), d].filter(Boolean).join(' · '));
    });
    var by = M.str(state.settings && state.settings.name);
    if (by) lines.push('Fahrer: ' + by);
    var text = lines.join('\n');
    var digits = eff(state).whatsapp.replace(/\D/g, '');
    return { text: text, url: 'https://wa.me/' + digits + '?text=' + encodeURIComponent(text) };
  }

  // ---------- Tagesübersicht (PLAN 10.6) ----------
  function isoParts(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    return m ? { y: +m[1], m: +m[2], d: +m[3] } : null;
  }
  function weekdayOf(iso) { var p = isoParts(iso); return p ? new Date(p.y, p.m - 1, p.d).getDay() : 0; }
  function alarmMinutes(alarm) { var m = /^(\d{1,2}):(\d{2})$/.exec(alarm || ''); return m ? +m[1] * 60 + +m[2] : null; }
  // Eine Zeile je Tour des gewählten Tages: erwartete Touren der Liste zuerst (in Listenreihenfolge), dann Touren der Liste,
  // die an diesem Wochentag nicht fahren, aber gemeldet sind, dann gemeldete Touren, die nicht in der Liste stehen.
  function dayBoard(state, now) {
    now = now == null ? Date.now() : now;
    var nowD = new Date(now), today = M.todayISO(nowD);
    var date = isoParts(state && state.dayDate) ? state.dayDate : today;
    var tl = (state && state.tourList) || null;
    var list = (tl && tl.list) || [];
    var alarm = (tl && tl.alarm) || M.DEFAULT_ALARM;
    var wd = weekdayOf(date);
    var am = alarmMinutes(alarm);
    var afterAlarm = date === today && am != null && nowD.getHours() * 60 + nowD.getMinutes() >= am;
    var byKey = {};
    ((state && state.dayStatus) || []).forEach(function (st) { if (st && st.tourKey && (!st.date || st.date === date)) byKey[st.tourKey] = st; });
    var rows = [], used = {};
    function row(key, name, listed, expected, st) {
      used[key] = true;
      var phase = st ? (st.phase === 'packt' || st.phase === 'unterwegs' || st.phase === 'fertig' ? st.phase : 'da') : 'fehlt';
      return { key: key, name: name, listed: listed, expected: expected, status: st || null, phase: phase, late: expected && !st && afterAlarm };
    }
    list.forEach(function (t) { if (t.days.indexOf(wd) >= 0) rows.push(row(t.key, t.name, true, true, byKey[t.key])); });
    list.forEach(function (t) { if (t.days.indexOf(wd) < 0 && byKey[t.key]) rows.push(row(t.key, t.name, true, false, byKey[t.key])); });
    Object.keys(byKey).filter(function (k) { return !used[k]; })
      .sort(function (a, b) { return String(byKey[a].title).localeCompare(String(byKey[b].title), 'de'); })
      .forEach(function (k) { rows.push(row(k, byKey[k].title || k, false, false, byKey[k])); });
    var expected = rows.filter(function (r) { return r.expected; });
    var missing = expected.filter(function (r) { return !r.status; }).length;
    return { date: date, alarm: alarm, afterAlarm: afterAlarm, isToday: date === today, hasList: list.length > 0, rows: rows, missing: missing, expected: expected.length, present: expected.length - missing, weekday: wd };
  }

  App.sel = {
    currentStop: currentStop, nextStop: nextStop, progress: progress,
    pieces: M.pieces, tourPieces: M.tourPieces, totalsCheck: M.totalsCheck, gaps: M.gaps,
    fullAddress: M.fullAddress, navUrl: navUrl, navUrlTo: navUrlTo, etappe: etappe, eta: eta,
    helpFor: helpFor, speakText: speakText, packProgress: packProgress, loadList: loadList, itemsText: M.itemsText,
    eff: eff, mayWrite: mayWrite, startUrl: startUrl, productInfo: productInfo, productList: productList,
    kartei: kartei, tourAddresses: tourAddresses, earnings: earnings, distance: distance, duration: duration,
    months: months, monthStats: monthStats, dayBoard: dayBoard, openReports: openReports, tourReports: tourReports, unsentReports: unsentReports, problemShare: problemShare
  };

  // =====================================================================
  // Store
  // =====================================================================
  function createStore(opts) {
    opts = opts || {};
    var storage = opts.storage || P.ls;
    var listeners = [];
    var persistTimer = null;
    var mem = { blobs: {}, results: {}, pdfFiles: [], pdfDirty: false, ctl: null, token: 0, retriedOnReady: false, inflight: {}, retrying: false, demo: false, saved: null, statusSig: {}, dayWatch: { date: null, unsub: null }, dayOpened: false, cleanAt: 0 };

    // ---------- Wiederherstellen ----------
    function restore() {
      var s = M.defaultState();
      var raw = null;
      try { raw = storage.get(LS_KEY); } catch (e) { raw = null; }
      if (!raw) return s;
      var o;
      try { o = JSON.parse(raw); } catch (e) { return s; }
      if (!o || o.v !== 1) return s;
      var d = M.defaultSettings();
      var st = o.settings || {};
      s.settings = Object.assign(d, st, {
        start: Object.assign(d.start, st.start), home: Object.assign(d.home, st.home), deadline: Object.assign(d.deadline, st.deadline),
        pay: { perPiece: M.parseMoney(st.pay && st.pay.perPiece), minPerTour: M.parseMoney(st.pay && st.pay.minPerTour) }
      });
      if (['google', 'apple', 'waze'].indexOf(s.settings.navApp) < 0) s.settings.navApp = 'google';
      s.settings.lang = normLang(s.settings.lang);
      if (o.tour && Array.isArray(o.tour.stops)) {
        var t = o.tour;
        t.history = Array.isArray(t.history) ? t.history : [];
        t.load = t.load && typeof t.load === 'object' ? t.load : {};
        t.totals = Array.isArray(t.totals) ? t.totals : [];
        t.suggesting = false; t.suggestError = '';
        t.mode = t.mode === 'etappen' ? 'etappen' : 'einzeln';
        if (PHASES.indexOf(t.phase) < 0) t.phase = 'pruefen';
        t.kmDriven = typeof t.kmDriven === 'number' && isFinite(t.kmDriven) ? t.kmDriven : null;
        t.etappeNav = t.etappeNav || null;
        // Tagesübersicht: alte Touren ohne die Felder bekommen das heutige Datum und die Ladezeit
        t.statusDate = /^\d{4}-\d{2}-\d{2}$/.test(t.statusDate || '') ? t.statusDate : M.todayISO();
        t.arrivedAt = typeof t.arrivedAt === 'number' ? t.arrivedAt : Date.now();
        t.packAt = typeof t.packAt === 'number' ? t.packAt : null;
        t.stops.forEach(function (x) {
          x.navAt = typeof x.navAt === 'number' ? x.navAt : null;
          x.bags = M.normBags(x.bags);
          x.marks = M.normMarks(x.marks, x.isNew);
          x.isNew = x.marks.indexOf('NEU') >= 0;
          x.report = M.normReport(x.report, x.status, x.problem);
        });
        s.tour = t;
      }
      s.lastTour = o.lastTour || null;
      if (Array.isArray(o.history)) s.history = o.history.filter(function (h) { return h && h.id; }).slice(0, LOGBOOK_MAX);
      else if (s.lastTour) s.history = [historyFromLast(s.lastTour)];
      s.settings.guideSeen = !!s.settings.guideSeen;
      s.settings.packReverse = !!s.settings.packReverse;
      if (ADMIN_TABS.indexOf(o.adminTab) >= 0) s.adminTab = o.adminTab;
      s.screen = SCREENS.indexOf(o.screen) >= 0 && o.screen !== 'hilfen' && o.screen !== 'produkte' ? o.screen : 'start';
      if (TOUR_SCREENS.indexOf(s.screen) >= 0 && !s.tour) s.screen = 'start';
      // der Admin-Bereich ist nach dem Laden immer gesperrt: zurück zum Start, Anmeldung nötig
      if (s.screen === 'admin') s.screen = 'start';
      s.adminUnlocked = false;
      return s;
    }

    function historyFromLast(l) {
      var mins = l.startedAt && l.finishedAt ? Math.max(0, Math.round((l.finishedAt - l.startedAt) / 60000)) : null;
      return {
        id: M.uid('h'), date: l.date || '', title: l.title || '', stops: l.stops || 0, done: l.done || 0, problems: l.problems || 0,
        pieces: 0, km: null, minutes: mins, earned: null, startedAt: l.startedAt || null, finishedAt: l.finishedAt || null
      };
    }

    var state = restore();
    applyLang();
    if (opts.platform !== false) {
      try { P.helps.init(); } catch (e) { /* egal */ }
    }
    state.helps = P.helps.get();
    if (opts.platform !== false) {
      try { P.products.init(); P.central.init(); } catch (e) { /* egal */ }
    }
    state.products = P.products.get();
    state.central = P.central.get();
    if (opts.platform !== false) { try { P.touren.init(); } catch (e) { /* egal */ } }
    state.tourList = P.touren.get();
    state.caps = Object.assign(M.defaultCaps(), P.caps());

    // ---------- Grundfunktionen ----------
    // Folgen geänderter Fähigkeiten: Admin-Bereich nur für Admins, nicht gesendete Meldungen einmal nachreichen
    function applyCaps(c) {
      if (state.screen === 'admin' && !state.caps.isAdmin) go('start');
      if (c.ready && !mem.retriedOnReady) { mem.retriedOnReady = true; retryReports(); }
      statusCheck(); syncDayWatch();
    }
    function getState() { return state; }
    function notify() { listeners.slice().forEach(function (fn) { try { fn(state); } catch (e) { /* egal */ } }); }
    function subscribe(fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    }
    function serialize() {
      var t = state.tour ? M.clone(state.tour) : null;
      if (t) { delete t.suggesting; delete t.suggestError; }
      return JSON.stringify({
        v: 1, settings: state.settings, screen: state.screen, tour: t, lastTour: state.lastTour,
        history: state.history, adminTab: state.adminTab, savedAt: Date.now()
      });
    }
    function flush() {
      if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
      if (mem.demo) return; // Vorführmodus: nichts verlässt den Arbeitsspeicher
      try { storage.set(LS_KEY, serialize()); } catch (e) { /* egal */ }
    }
    function schedulePersist() {
      if (mem.demo) return;
      if (opts.sync) return flush();
      if (persistTimer) return;
      persistTimer = setTimeout(flush, 250);
    }
    // touch: Teile, die tief kopiert werden, bevor mut sie ändert
    function commit(touch, mut, noPersist) {
      var s = Object.assign({}, state);
      (touch || []).forEach(function (k) { if (s[k] != null) s[k] = M.clone(s[k]); });
      mut(s);
      state = s;
      notify();
      if (!noPersist) schedulePersist();
      if (state.tour) statusCheck();
    }
    function setState(patch) {
      commit([], function (s) { Object.assign(s, typeof patch === 'function' ? patch(s) : patch); });
    }
    function tourCommit(mut) {
      if (!state.tour) return;
      commit(['tour'], function (s) { mut(s.tour, s); });
    }
    function findStop(t, id) { return t.stops.filter(function (s) { return s.id === id; })[0] || null; }
    function firstOpenIndex(t) {
      for (var i = 0; i < t.stops.length; i++) if (isOpen(t.stops[i])) return i;
      return null;
    }
    function resetImport(s) {
      (s.import.pages || []).forEach(function (p) { revoke(p.thumbUrl); });
      s.import = { pages: [], running: false, error: '', progress: '' };
      mem.blobs = {}; mem.results = {}; mem.pdfFiles = []; mem.pdfDirty = false;
    }
    function revoke(u) { try { if (u && typeof URL !== 'undefined' && u.indexOf('blob:') === 0) URL.revokeObjectURL(u); } catch (e) { /* egal */ } }

    // ---------- Einstellungen / Navigation ----------
    // Sprache: '' = wie das Gerät. Die Texte holt sich jede Ansicht beim Zeichnen über App.i18n.t
    function normLang(v) { return I18N && I18N.known(v) ? v : ''; }
    function applyLang() { if (I18N) I18N.set(I18N.resolve(state.settings.lang)); }
    function setSettings(patch) {
      patch = patch || {};
      commit(['settings'], function (s) {
        var cur = s.settings;
        Object.keys(patch).forEach(function (k) {
          var v = patch[k];
          if ((k === 'start' || k === 'home' || k === 'deadline') && v && typeof v === 'object') cur[k] = Object.assign({}, cur[k], v);
          else if (k === 'pay' && v && typeof v === 'object') {
            var pay = Object.assign({ perPiece: null, minPerTour: null }, cur.pay);
            if ('perPiece' in v) pay.perPiece = M.parseMoney(v.perPiece);
            if ('minPerTour' in v) pay.minPerTour = M.parseMoney(v.minPerTour);
            cur.pay = pay;
          } else cur[k] = v;
        });
        if (['google', 'apple', 'waze'].indexOf(cur.navApp) < 0) cur.navApp = 'google';
        if (['auto', 'light', 'dark'].indexOf(cur.theme) < 0) cur.theme = 'auto';
        cur.packReverse = !!cur.packReverse;
        cur.lang = normLang(cur.lang);
      });
      applyLang();
    }
    function go(screen) {
      if (SCREENS.indexOf(screen) < 0) return;
      if (TOUR_SCREENS.indexOf(screen) >= 0 && !state.tour) screen = 'start';
      if (screen === 'admin' && !(state.caps.isAdmin && (state.adminUnlocked || mem.demo))) screen = 'start';
      commit([], function (s) { s.screen = screen; });
      if (screen === 'admin') dayEntered();
    }
    // vorläufige Anmeldung (Benutzer/Passwort ohne Groß-/Kleinschreibung, Leerzeichen am Rand egal); Nicht-Admins nie
    function adminLogin(user, pass) {
      if (!state.caps.isAdmin) return false;
      var ok = String(user == null ? '' : user).trim().toLowerCase() === ADMIN_LOGIN.user &&
        String(pass == null ? '' : pass).trim().toLowerCase() === ADMIN_LOGIN.pass;
      if (ok) commit([], function (s) { s.adminUnlocked = true; }, true);
      return ok;
    }
    function adminLock() {
      commit([], function (s) { s.adminUnlocked = false; if (s.screen === 'admin') s.screen = 'start'; }, true);
    }
    function setAdminTab(tab) {
      if (ADMIN_TABS.indexOf(tab) < 0) return;
      commit([], function (s) { s.adminTab = tab; });
      if (state.screen === 'admin' && tab === 'heute') dayEntered();
    }

    // ---------- Einlesen ----------
    function setImport(patch) { commit(['import'], function (s) { Object.assign(s.import, patch); }, true); }
    function setPage(id, patch) {
      commit(['import'], function (s) {
        s.import.pages.forEach(function (p) { if (p.id === id) Object.assign(p, patch); });
      }, true);
    }
    function addPage(kind, name, blob) {
      var id = M.uid('pg');
      mem.blobs[id] = blob;
      var thumb = '';
      try { if (typeof URL !== 'undefined' && URL.createObjectURL) thumb = URL.createObjectURL(blob); } catch (e) { thumb = ''; }
      commit(['import'], function (s) {
        s.import.pages.push({ id: id, kind: kind, name: name, thumbUrl: thumb, status: 'wartet', found: 0, error: '' });
        s.import.error = '';
      }, true);
      return id;
    }
    async function importAdd(fileList) {
      var files = Array.prototype.slice.call(fileList || []);
      var added = 0, skipped = 0, problem = '';
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        var name = f.name || '';
        var isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(name);
        var isImg = /^image\//.test(f.type || '') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(name);
        if (state.import.pages.length >= MAX_PAGES) { skipped += 1; problem = tr('Mehr als {n} Seiten gehen nicht auf einmal.', { n: MAX_PAGES }); continue; }
        if (isPdf) {
          setImport({ progress: tr('PDF wird geöffnet …') });
          try {
            var r = await X.renderPdf(f);
            mem.pdfFiles.push(f);
            r.pages.forEach(function (pg) {
              if (state.import.pages.length >= MAX_PAGES) { skipped += 1; return; }
              addPage('pdf-page', pg.name, pg.blob); added += 1;
            });
            if (r.total > r.pages.length) problem = tr('Mehr als {n} Seiten gehen nicht auf einmal.', { n: MAX_PAGES });
          } catch (e) { skipped += 1; problem = tr('Das PDF konnte nicht geöffnet werden.'); }
          setImport({ progress: '' });
        } else if (isImg) {
          addPage('image', name || tr('Foto'), f); added += 1;
        } else { skipped += 1; problem = problem || tr('Nur Fotos, Bilder und PDF gehen.'); }
      }
      if (problem) setImport({ error: problem });
      return { added: added, skipped: skipped };
    }
    function importRemove(pageId) {
      var pg = state.import.pages.filter(function (p) { return p.id === pageId; })[0];
      if (!pg) return;
      revoke(pg.thumbUrl);
      if (pg.kind === 'pdf-page') mem.pdfDirty = true; // nicht mehr das ganze PDF: die lokale Lesung passt nicht mehr
      delete mem.blobs[pageId]; delete mem.results[pageId];
      commit(['import'], function (s) { s.import.pages = s.import.pages.filter(function (p) { return p.id !== pageId; }); }, true);
    }
    function importCancel() {
      mem.token += 1;
      try { if (mem.ctl) mem.ctl.abort(); } catch (e) { /* egal */ }
      mem.ctl = null;
      commit(['import'], function (s) {
        s.import.running = false; s.import.progress = '';
        s.import.pages.forEach(function (p) { if (p.status === 'liest') { p.status = 'wartet'; p.found = 0; } });
      }, true);
    }
    // Nur PDFs und alle Seiten noch da: die Textebene lässt sich ohne Claude lesen
    function localPdfReady() {
      var pg = state.import.pages;
      return !mem.pdfDirty && mem.pdfFiles.length > 0 && pg.length > 0 && pg.every(function (p) { return p.kind === 'pdf-page'; });
    }
    async function runImport(tier, reset) {
      if (state.import.running) return;
      var pages = state.import.pages.slice();
      if (!pages.length) return;
      if (!reset && localPdfReady()) {
        var lt = (mem.token += 1);
        setImport({ running: true, error: '', progress: tr('PDF wird gelesen …') });
        var local;
        try { local = await X.readPdfLocal(mem.pdfFiles.slice()); }
        catch (e) { local = { ok: false, tour: null, noText: false, problems: [tr('Das PDF konnte nicht gelesen werden.')] }; }
        if (lt !== mem.token) return;
        if (local.ok && local.tour) {
          commit(['import'], function (s) {
            s.tour = local.tour; s.screen = 'pruefen';
            s.import.running = false; s.import.progress = ''; s.import.error = '';
          });
          return;
        }
        if (!P.ask.available()) { setImport({ running: false, progress: '', error: X.localErrorText(local) }); return; }
        setImport({ running: false, progress: '' });
      }
      if (!P.ask.available()) { setImport({ error: X.errorText('not_granted') }); return; }
      if (reset) {
        mem.results = {};
        commit(['import'], function (s) { s.import.pages.forEach(function (p) { p.status = 'wartet'; p.found = 0; p.error = ''; }); }, true);
      }
      var token = (mem.token += 1);
      var ctl = new AbortController(); mem.ctl = ctl;
      var split = state.caps.maxImages >= 2;
      setImport({ running: true, error: '', progress: tr('Seite {n} von {total}', { n: 1, total: pages.length }) });
      var before = 0;
      for (var i = 0; i < pages.length; i++) {
        var pg = pages[i];
        if (mem.results[pg.id]) { before += mem.results[pg.id].stopps.length; setPage(pg.id, { status: 'fertig', found: mem.results[pg.id].stopps.length, error: '' }); continue; }
        if (token !== mem.token) return;
        var label = tr('Seite {n} von {total}', { n: i + 1, total: pages.length });
        setPage(pg.id, { status: 'liest', found: 0, error: '' });
        setImport({ progress: label });
        try {
          var blob = mem.blobs[pg.id];
          if (!blob) throw { code: 'gone', message: 'Bild nicht mehr im Speicher' };
          var prepared;
          try { prepared = await X.preparePage(blob, { split: split }); } catch (e) { throw { code: 'unreadable', message: String(e && e.message) }; }
          var res = await X.readPage(prepared, {
            tier: tier, signal: ctl.signal,
            onCount: function (c) {
              if (token !== mem.token) return;
              setPage(pg.id, { found: c });
              setImport({ progress: tr('{label} · {n} Stopps erkannt', { label: label, n: before + c }) });
            }
          });
          if (token !== mem.token) return;
          mem.results[pg.id] = res;
          before += res.stopps.length;
          setPage(pg.id, { status: 'fertig', found: res.stopps.length, error: '' });
        } catch (e) {
          if (token !== mem.token || (e && e.code === 'cancelled')) {
            setPage(pg.id, { status: 'wartet', found: 0 });
            setImport({ running: false, progress: '' });
            return;
          }
          var text = e && e.code === 'gone' ? tr('Das Foto ist nicht mehr im Speicher. Füge die Seite neu hinzu.')
            : e && e.code === 'unreadable' ? tr('Das Bild konnte nicht geöffnet werden. Nimm die Seite neu auf oder wähle ein anderes Bild.')
              : X.errorText(e);
          setPage(pg.id, { status: 'fehler', error: text });
          setImport({ running: false, error: text, progress: '' });
          mem.ctl = null;
          return;
        }
      }
      mem.ctl = null;
      var merged = X.mergePages(pages.map(function (p) { return mem.results[p.id]; }));
      if (!merged.stops.length) {
        setImport({ running: false, progress: '', error: tr('Auf den Seiten habe ich keine Stopps erkannt. Nimm die Liste näher und gerade auf, oder gib die Stopps von Hand ein.') });
        return;
      }
      var tour = X.toTour(merged, { tier: tier, readBy: 'claude' });
      commit(['import'], function (s) {
        s.tour = tour; s.screen = 'pruefen';
        s.import.running = false; s.import.progress = ''; s.import.error = '';
      });
    }
    function importRun() { return runImport(state.tour ? state.tour.readTier : 'default', false); }
    function reread(tier) {
      tier = tier === 'complex' ? 'complex' : 'default';
      var missing = state.import.pages.length === 0 || state.import.pages.some(function (p) { return !mem.blobs[p.id]; });
      if (missing) {
        setImport({ error: tr('Die Fotos sind nicht mehr auf dem Gerät. Füge die Seiten nochmal hinzu, dann kann Claude genauer lesen.') });
        go('einlesen');
        return Promise.resolve();
      }
      return runImport(tier, true);
    }

    function loadSampleTour() {
      P.helps.putSample(M.sampleHelps());
      commit(['import'], function (s) { resetImport(s); s.tour = M.sampleTour(); s.screen = 'pruefen'; });
    }
    function newEmptyTour() {
      commit(['import'], function (s) { resetImport(s); s.tour = M.newTour({ title: tr('Eigene Tour') }); s.screen = 'pruefen'; });
    }

    // ---------- Prüfen ----------
    var STOP_FIELDS = { no: 'int', address: 's', plz: 's', city: 's', name: 's', note: 's', isNew: 'b', marks: 'l', unsure: 's', cut: 'b' };
    function clearSuggestion(t) { t.suggestion = null; }
    function updateStop(id, patch) {
      patch = patch || {};
      tourCommit(function (t) {
        var s = findStop(t, id);
        if (!s) return;
        Object.keys(patch).forEach(function (k) {
          var kind = STOP_FIELDS[k];
          if (!kind) return;
          if (k === 'marks') { s.marks = M.normMarks(patch[k]); s.isNew = s.marks.indexOf('NEU') >= 0; return; }
          s[k] = kind === 'int' ? M.toInt(patch[k], 0) : kind === 'b' ? !!patch[k] : M.str(patch[k]);
          if (k === 'isNew') s.marks = M.normMarks(s.marks.filter(function (c) { return c !== 'NEU'; }), s.isNew);
        });
        if ('address' in patch || 'plz' in patch) s.helpKey = M.helpKey(s.address, s.plz);
      });
    }
    function addStop(afterId) {
      var created = M.newStop({});
      tourCommit(function (t) {
        var max = t.stops.reduce(function (m, s) { return Math.max(m, s.no || 0); }, 0);
        created.no = max + 1;
        var idx = t.stops.findIndex(function (s) { return s.id === afterId; });
        t.stops.splice(idx >= 0 ? idx + 1 : t.stops.length, 0, created);
        clearSuggestion(t);
      });
      return created.id;
    }
    function removeStop(id) {
      tourCommit(function (t) { t.stops = t.stops.filter(function (s) { return s.id !== id; }); clearSuggestion(t); });
    }
    function moveStop(id, dir) {
      tourCommit(function (t) {
        var i = t.stops.findIndex(function (s) { return s.id === id; }), j = i + (dir < 0 ? -1 : 1);
        if (i < 0 || j < 0 || j >= t.stops.length) return;
        var x = t.stops[i]; t.stops[i] = t.stops[j]; t.stops[j] = x;
        clearSuggestion(t);
      });
    }
    function setItem(stopId, index, patch) {
      patch = patch || {};
      tourCommit(function (t) {
        var s = findStop(t, stopId), it = s && s.items[index];
        if (!it) return;
        if ('name' in patch) it.name = M.str(patch.name);
        if ('qty' in patch) it.qty = Math.max(0, M.toInt(patch.qty, 0));
      });
    }
    function addItem(stopId) {
      var idx = -1;
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s) return;
        s.items.push({ name: '', qty: 1, packed: false });
        idx = s.items.length - 1;
      });
      return idx;
    }
    function removeItem(stopId, index) {
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (s && s.items[index]) s.items.splice(index, 1);
      });
    }
    async function suggestOrder() {
      var t0 = state.tour;
      if (!t0 || t0.suggesting) return;
      if (!P.ask.available()) { tourCommit(function (t) { t.suggestError = X.errorText('not_granted'); }); return; }
      tourCommit(function (t) { t.suggesting = true; t.suggestError = ''; t.suggestion = null; });
      var id = t0.id;
      try {
        var res = await X.suggestOrder(state.tour, state.settings, {});
        if (state.tour && state.tour.id === id) tourCommit(function (t) { t.suggesting = false; t.suggestion = res; });
      } catch (e) {
        if (state.tour && state.tour.id === id) tourCommit(function (t) { t.suggesting = false; t.suggestError = X.errorText(e); });
      }
    }
    function applySuggestion() {
      tourCommit(function (t) {
        var sg = t.suggestion;
        if (!sg) return;
        var byId = {};
        t.stops.forEach(function (s) { byId[s.id] = s; });
        var ok = sg.order.length === t.stops.length && sg.order.every(function (i) { return byId[i]; });
        if (ok) t.stops = sg.order.map(function (i) { return byId[i]; });
        t.suggestion = null;
      });
    }
    function dismissSuggestion() { tourCommit(function (t) { t.suggestion = null; }); }
    function resetOrder() {
      tourCommit(function (t) {
        var idx = {};
        t.stops.forEach(function (s, i) { idx[s.id] = i; });
        t.stops.sort(function (a, b) {
          var an = a.no > 0 ? a.no : 1e9, bn = b.no > 0 ? b.no : 1e9;
          return an - bn || idx[a.id] - idx[b.id];
        });
        t.suggestion = null;
      });
    }

    // ---------- Packen ----------
    function enterPhase(t, s, phase) {
      t.phase = phase;
      s.screen = phase;
      if (phase === 'fahren') {
        if (!t.startedAt) t.startedAt = Date.now();
        if (t.mode === 'etappen' && t.etappeStart == null) t.etappeStart = firstOpenIndex(t);
      }
    }
    function setPhase(phase) {
      if (PHASES.indexOf(phase) < 0) return;
      tourCommit(function (t, s) { enterPhase(t, s, phase); });
    }
    // Vom Fahren zurück zum Packen (z. B. versehentlich gestartet). Ist noch kein Stopp erledigt oder gemeldet,
    // gilt die Tour wieder als nicht gestartet: Dauer und Navigation beginnen erst mit dem nächsten „Tour starten“.
    function backToPacking() {
      tourCommit(function (t, s) {
        t.phase = 'packen'; s.screen = 'packen';
        var touched = t.stops.some(function (x) { return !isOpen(x) || !!x.report; });
        if (touched) return;
        t.startedAt = null; t.etappeStart = null; t.etappeNav = null;
        t.stops.forEach(function (x) { x.navAt = null; });
      });
    }
    // erster Stopp der Etappe, in der gerade gefahren wird
    function etappeFirstId(t) {
      if (!t.stops.length) return null;
      var fo = firstOpenIndex(t);
      var base = t.etappeStart != null ? t.etappeStart : (fo != null ? fo : t.stops.length - 1);
      base = Math.max(0, Math.min(t.stops.length - 1, base));
      return t.stops[Math.floor(base / BLOCK) * BLOCK].id;
    }
    // „Tour starten“: Phase und Bildschirm fahren; die Navigation zum ersten Stopp bzw. der ersten Etappe läuft schon
    function startDriving(now) {
      tourCommit(function (t, s) {
        enterPhase(t, s, 'fahren');
        now = now || Date.now();
        if (t.mode === 'etappen') { t.etappeNav = etappeFirstId(t); return; }
        var i = firstOpenIndex(t);
        if (i != null && !t.stops[i].navAt) t.stops[i].navAt = now;
      });
    }

    function togglePacked(stopId, index) {
      tourCommit(function (t) {
        var s = findStop(t, stopId), it = s && s.items[index];
        if (it) { it.packed = !it.packed; if (it.packed && !t.packAt) t.packAt = Date.now(); }
      });
    }
    // Anzahl Sackerl (1..4): kein Rückgängig-Eintrag, Gepackt-Stand bleibt unberührt
    function setBags(stopId, n) {
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (s) s.bags = M.normBags(n);
      });
    }
    function packAll(stopId, value) {
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (s) { s.items.forEach(function (it) { it.packed = value !== false; }); if (value !== false && !t.packAt) t.packAt = Date.now(); }
      });
    }
    function toggleLoad(key) {
      tourCommit(function (t) { if (t.load[key]) delete t.load[key]; else { t.load[key] = true; if (!t.packAt) t.packAt = Date.now(); } });
    }

    // ---------- Fahren ----------
    function pushHistory(t, s, extra) {
      t.history.push(Object.assign({
        stopId: s.id, status: s.status, doneAt: s.doneAt, problem: s.problem, etappeStart: t.etappeStart,
        navAt: s.navAt == null ? null : s.navAt, report: s.report ? M.clone(s.report) : null
      }, extra || {}));
      if (t.history.length > HISTORY_MAX) t.history.splice(0, t.history.length - HISTORY_MAX);
    }
    function markNav(stopId, now) {
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (s && isOpen(s)) s.navAt = now || Date.now();
      });
    }
    function reportPatch(r) {
      return { kind: r.kind, reason: r.reason, text: r.text, delivered: r.delivered, photo: r.photo && r.photo.kind === 'asset' ? { id: r.photo.id } : null };
    }
    // eine gesendete Meldung wird mit genau einem Schreibvorgang nachgeführt; geht er schief, gilt sie wieder als nicht gesendet
    async function syncReport(stopId) {
      if (mem.demo) return;
      var st = state.tour && findStop(state.tour, stopId);
      if (!st || !st.report || !st.report.sent || mem.inflight[st.report.id]) return;
      var rid = st.report.id, patch = reportPatch(st.report);
      var res;
      try { res = await P.reports.update(rid, patch); } catch (e) { res = { ok: false }; }
      if (res.ok) return;
      tourCommit(function (t) { var x = findStop(t, stopId); if (x && x.report && x.report.id === rid) x.report.sent = false; });
    }
    function doMarkDone(stopId, now, nav) {
      var sync = false;
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s || s.status === 'done') return;
        var started = !t.startedAt;
        var extra = { startedAtSet: started };
        pushHistory(t, s, extra);
        s.status = 'done'; s.doneAt = now || Date.now(); s.problem = '';
        if (s.report) { s.report.delivered = true; sync = s.report.sent; }
        if (started) t.startedAt = s.doneAt;
        if (nav) {
          var i = firstOpenIndex(t), nx = i == null ? null : t.stops[i];
          if (nx && !nx.navAt) { nx.navAt = s.doneAt; t.history[t.history.length - 1].navStop = nx.id; }
        }
      });
      if (sync) syncReport(stopId);
    }
    function markDone(stopId, now) { doMarkDone(stopId, now, false); }
    // wie markDone, dazu läuft die Navigation zum dann nächsten Stopp
    function markDoneNav(stopId, now) { doMarkDone(stopId, now, true); }
    function markEtappeNav() {
      tourCommit(function (t) { t.etappeNav = etappeFirstId(t); });
    }
    // „nicht zugestellt“ wird „zugestellt“, die Meldung bleibt
    function markDelivered(stopId, now) {
      var sync = false;
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s || s.status !== 'problem') return;
        pushHistory(t, s, {});
        s.status = 'done'; s.doneAt = s.doneAt || now || Date.now(); s.problem = '';
        if (s.report) { s.report.delivered = true; sync = s.report.sent; }
      });
      if (sync) syncReport(stopId);
    }
    // Meldung anlegen oder die bestehende des Stopps ersetzen. Ohne notDelivered bleibt der Status, wie er ist.
    // o: { kind, reason, text, file, removePhoto, notDelivered, now } -> Promise<{ sent }>
    function reportStop(stopId, o) {
      o = o || {};
      var file = o.file || null;
      if (file && !(state.caps && state.caps.assets) && !mem.demo) file = null;
      if (file && !mem.demo) {
        return P.photos.add(file, '').then(function (r) { return r && r.ok ? r.photo : null; }, function () { return null; })
          .then(function (photo) { return doReport(stopId, o, photo); });
      }
      return doReport(stopId, o, null);
    }
    function doReport(stopId, o, newPhoto) {
      var rid = null, dropPhoto = null, tourId = null;
      var reason = M.cleanText(o.reason, 200), text = M.cleanText(o.text, 1000);
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s) return;
        var old = s.report;
        var photo = newPhoto ? M.normReport({ id: 'x', photo: newPhoto }).photo : (o.removePhoto ? null : (old ? old.photo : null));
        if (!reason && !text && !photo && !o.notDelivered) return;
        if (old && old.photo && (!photo || photo.id !== old.photo.id) && (old.photo.kind === 'local' || !old.sent)) dropPhoto = old.photo;
        pushHistory(t, s, {});
        var notDel = !!o.notDelivered;
        if (notDel) { s.status = 'problem'; s.doneAt = o.now || Date.now(); s.problem = reason || text; }
        var kind = o.kind === 'hinweis' || o.kind === 'problem' ? o.kind : (notDel || reason ? 'problem' : 'hinweis');
        rid = old ? old.id : M.uid('m');
        tourId = t.id;
        s.report = {
          id: rid, sent: false, kind: kind, reason: reason, text: text, photo: photo,
          delivered: s.status === 'done' ? true : s.status === 'problem' ? false : null, at: Date.now()
        };
      });
      if (dropPhoto) P.photos.remove(dropPhoto).catch(function () { /* egal */ });
      if (!rid) { if (newPhoto) P.photos.remove(newPhoto).catch(function () { /* egal */ }); return Promise.resolve({ sent: false }); }
      return sendReport(tourId, stopId, rid);
    }
    function markProblem(stopId, reason, now) {
      return reportStop(stopId, { reason: reason, notDelivered: true, now: now });
    }
    // Meldung ausdrücklich zurückziehen (Status des Stopps bleibt)
    function withdrawReport(stopId) {
      var rid = null, photo = null, wasSent = false;
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s || !s.report) return;
        pushHistory(t, s, {});
        rid = s.report.id; wasSent = s.report.sent;
        if (s.report.photo && !wasSent) photo = s.report.photo;
        s.report = null;
      });
      if (photo) P.photos.remove(photo).catch(function () { /* egal */ });
      if (rid) return removeCentral(rid).then(function () { return true; });
      return Promise.resolve(false);
    }
    // „wieder öffnen“ löscht keine Meldung mehr
    function reopen(stopId) {
      var sync = false;
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s || s.status === 'open') return;
        pushHistory(t, s, {});
        s.status = 'open'; s.doneAt = null; s.problem = ''; s.navAt = null;
        if (s.report) { s.report.delivered = null; sync = s.report.sent; }
      });
      if (sync) syncReport(stopId);
    }
    function undo() {
      var restored = null, removeId = null, resend = null, tourId = null;
      tourCommit(function (t) {
        var h = t.history.pop();
        if (!h) return;
        var s = findStop(t, h.stopId);
        if (!s) return;
        var cur = s.report;
        var hr = h.report ? M.normReport(h.report, h.status, h.problem) : null;
        if (cur && !(hr && hr.id === cur.id)) removeId = cur.id;
        s.status = h.status; s.doneAt = h.doneAt; s.problem = h.problem;
        s.navAt = h.navAt == null ? null : h.navAt;
        // eine zurückgezogene oder geänderte Meldung wird wieder aufgenommen und einmal neu gesendet
        if (hr) {
          hr.sent = !!(cur && M.sameReport(cur, hr) && cur.sent);
          if (!hr.sent) { resend = hr.id; tourId = t.id; }
        }
        s.report = hr;
        if (h.navStop) { var nx = findStop(t, h.navStop); if (nx && nx.id !== s.id) nx.navAt = null; }
        t.etappeStart = h.etappeStart;
        if (h.startedAtSet) t.startedAt = null;
        restored = s.id;
      });
      if (removeId) removeCentral(removeId);
      if (resend) sendReport(tourId, restored, resend);
      return restored;
    }
    function setMode(mode) {
      if (mode !== 'einzeln' && mode !== 'etappen') return;
      tourCommit(function (t) {
        t.mode = mode;
        if (mode === 'etappen' && t.etappeStart == null) t.etappeStart = firstOpenIndex(t);
      });
    }
    function startEtappe() { tourCommit(function (t) { t.etappeStart = firstOpenIndex(t); }); }
    function finishTour() {
      tourCommit(function (t, s) { t.phase = 'fertig'; t.finishedAt = Date.now(); s.screen = 'fertig'; });
      retryReports();
    }
    function setKm(km) {
      var v = km == null || km === '' ? null : M.parseMoney(km);
      tourCommit(function (t) { t.kmDriven = v == null ? null : Math.round(v * 10) / 10; });
    }
    function discardTour() {
      var t = state.tour;
      var snapState = state;
      commit(['import'], function (s) {
        if (t && !t.sample) {
          var p = progress(t);
          s.lastTour = { date: t.date, title: t.title, stops: p.total, done: p.done, problems: p.problems, startedAt: t.startedAt, finishedAt: t.finishedAt || Date.now() };
        }
        if (t && !t.sample && t.startedAt) {
          var p2 = progress(t), fin = t.finishedAt || Date.now();
          var tt = Object.assign({}, t, { finishedAt: fin });
          var er = earnings(snapState, tt);
          var entry = {
            id: M.uid('h'), date: t.date, title: t.title, stops: p2.total, done: p2.done, problems: p2.problems,
            pieces: M.tourPieces(t), km: distance(t).km, minutes: duration(tt),
            earned: er.known ? er.total : null, startedAt: t.startedAt, finishedAt: fin
          };
          s.history = [entry].concat(s.history || []).slice(0, LOGBOOK_MAX);
        }
        s.tour = null; s.screen = 'start';
        resetImport(s);
      });
      if (t && t.sample) P.helps.dropSample();
    }
    function removeHistory(id) {
      commit([], function (s) {
        s.history = (s.history || []).filter(function (h) { return h.id !== id; });
        var h0 = s.history[0];
        s.lastTour = h0 ? { date: h0.date, title: h0.title, stops: h0.stops, done: h0.done, problems: h0.problems, startedAt: h0.startedAt, finishedAt: h0.finishedAt } : null;
      });
    }

    // ---------- Meldungen ----------
    function reportItem(t, st) {
      var r = st.report;
      return {
        id: r.id, at: r.at || st.doneAt || Date.now(), date: t.date, tour: t.title, no: st.no, label: stopLabel(st), name: st.name,
        helpKey: st.helpKey, reason: r.reason, kind: r.kind, text: r.text, delivered: r.delivered,
        photo: r.photo && r.photo.kind === 'asset' ? { id: r.photo.id } : null, by: M.str(state.settings.name), sample: !!t.sample
      };
    }
    function reportSig(r) { return JSON.stringify([r.kind, r.reason, r.text, r.delivered, r.photo && r.photo.id]); }
    // ein Versuch; Ergebnis setzt report.sent. Wurde die Meldung inzwischen zurückgezogen, wird sie auch zentral entfernt.
    async function sendReport(tourId, stopId, rid) {
      if (mem.demo) return { sent: false };
      var t = state.tour, st = t && t.id === tourId ? findStop(t, stopId) : null;
      if (!st || !st.report || st.report.id !== rid) return { sent: false };
      if (mem.inflight[rid]) return { sent: false };
      mem.inflight[rid] = true;
      var sig = reportSig(st.report);
      var res;
      try { res = await P.reports.add(reportItem(t, st)); } catch (e) { res = { ok: false }; }
      delete mem.inflight[rid];
      var t2 = state.tour, st2 = t2 && t2.id === tourId ? findStop(t2, stopId) : null;
      if (!st2 || !st2.report || st2.report.id !== rid) {
        if (res.ok) P.reports.remove(rid).catch(function () { /* egal */ });
        return { sent: false };
      }
      // inzwischen geändert: bleibt „nicht gesendet“, der nächste Versuch schickt den neuen Stand
      if (res.ok && reportSig(st2.report) === sig) tourCommit(function (tt) { var x = findStop(tt, stopId); if (x && x.report && x.report.id === rid) x.report.sent = true; });
      return { sent: !!res.ok && reportSig(st2.report) === sig };
    }
    function removeCentral(rid) {
      if (mem.demo || mem.inflight[rid]) return Promise.resolve(); // sendReport zieht selbst zurück
      return P.reports.remove(rid).catch(function () { /* egal */ });
    }
    // ein weiterer Versuch für alle nicht gesendeten Meldungen der Tour
    async function retryReports() {
      var out = { sent: 0, failed: 0 };
      var t = state.tour;
      if (!t || mem.retrying || mem.demo) return out;
      mem.retrying = true;
      try {
        var todo = unsentReports(t);
        for (var i = 0; i < todo.length; i++) {
          var cur = state.tour && state.tour.id === t.id ? findStop(state.tour, todo[i].id) : null;
          if (!cur || !cur.report || cur.report.sent) continue;
          var r = await sendReport(t.id, todo[i].id, cur.report.id);
          if (r.sent) out.sent += 1; else out.failed += 1;
        }
      } finally { mem.retrying = false; }
      return out;
    }
    function resolveReport(owner, id, done) {
      if (mem.demo || !state.caps.isAdmin) return Promise.resolve(false);
      return P.reports.setStatus(owner, id, !!done).then(function (r) { return !!r.ok; }, function () { return false; });
    }
    function removeReport(owner, id) {
      if (mem.demo || !state.caps.isAdmin) return Promise.resolve(false);
      return P.reports.removeAs(owner, id).then(function (r) { return !!r.ok; }, function () { return false; });
    }

    // Admin: Meldung in die Kundenkartei übernehmen -> helpKey ('' wenn es nicht ging)
    async function adoptReport(owner, id) {
      if (mem.demo || !state.caps.isAdmin) return '';
      var r = (state.reports || []).filter(function (x) { return x.owner === owner && x.id === id; })[0];
      if (!r || !r.helpKey) return '';
      var key = r.helpKey, cur = state.helps[key] || null;
      var add = r.kind === 'hinweis' ? M.cleanText(r.text, 1000) : M.reportText(r);
      var patch = {};
      var text = cur ? cur.text || '' : '';
      if (add && text.indexOf(add) < 0) text = text ? text + '\n' + add : add;
      patch.text = text;
      if (!cur) { patch.label = r.label; if (r.name) patch.name = r.name; }
      if (r.photo && r.photo.id) {
        var have = cur ? cur.photos || [] : [];
        if (have.length < 4 && !have.some(function (p) { return p.id === r.photo.id; })) {
          patch.photos = have.concat([{ id: r.photo.id, caption: '', kind: 'asset', url: '/_blob/' + r.photo.id }]);
        }
      }
      await saveHelp(key, patch);
      await resolveReport(owner, id, true);
      return key;
    }

    // ---------- Zugangshilfen ----------
    function cleanNavPoint(np) {
      if (!np || typeof np !== 'object') return null;
      var lat = typeof np.lat === 'string' ? parseFloat(np.lat.replace(',', '.')) : np.lat;
      var lng = typeof np.lng === 'string' ? parseFloat(np.lng.replace(',', '.')) : np.lng;
      return typeof lat === 'number' && typeof lng === 'number' && isFinite(lat) && isFinite(lng) &&
        Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat: lat, lng: lng } : null;
    }
    function saveHelp(key, patch) {
      if (!key || mem.demo) return Promise.resolve(false);
      patch = patch || {};
      var cur = state.helps[key] || { text: '', code: '', navPoint: null, photos: [], videos: [] };
      var next = Object.assign({}, cur);
      if ('text' in patch) next.text = String(patch.text == null ? '' : patch.text);
      if ('code' in patch) next.code = String(patch.code == null ? '' : patch.code);
      if ('navPoint' in patch) next.navPoint = cleanNavPoint(patch.navPoint);
      if (Array.isArray(patch.photos)) next.photos = patch.photos;
      if (Array.isArray(patch.videos)) next.videos = patch.videos;
      ['address', 'plz', 'city'].forEach(function (f) { if (f in patch) next[f] = M.str(patch[f]).slice(0, 120); });
      // der Name des Kunden kommt nur von einem Admin
      if ('name' in patch && state.caps.isAdmin) next.name = M.str(patch.name).slice(0, 120);
      if ('label' in patch && patch.label) next.label = String(patch.label).slice(0, 120);
      else if (('address' in patch || 'plz' in patch || 'city' in patch) && !patch.label) {
        var lb = M.helpLabel(next.address, next.plz, next.city);
        if (lb) next.label = lb.slice(0, 120);
      }
      next.updatedAt = Date.now();
      next.by = state.settings.name || '';
      return P.helps.save(key, next);
    }
    // neuer Karteieintrag (Admin-Ansicht) -> { ok, key, existed }
    function createHelp(p) {
      p = p || {};
      if (mem.demo) return { ok: false, key: '', existed: false, reason: 'demo' };
      var address = M.str(p.address), plz = M.str(p.plz), city = M.str(p.city), name = M.str(p.name);
      var key = M.helpKey(address, plz);
      if (!address || !key) return { ok: false, key: '', existed: false, reason: 'empty' };
      if (state.helps[key]) return { ok: true, key: key, existed: true };
      saveHelp(key, { address: address, plz: plz, city: city, name: name, text: '', code: '' });
      return { ok: true, key: key, existed: false };
    }
    async function addHelpPhoto(key, file, caption) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      var cur = state.helps[key];
      if (cur && cur.photos.length >= 4) return { ok: false, reason: 'max' };
      var r = await P.photos.add(file, caption);
      if (!r.ok) return { ok: false, reason: r.reason || 'unreadable' };
      var again = state.helps[key];
      if (again && again.photos.length >= 4) { P.photos.remove(r.photo); return { ok: false, reason: 'max' }; }
      await saveHelp(key, { photos: ((again && again.photos) || []).concat([r.photo]) });
      return { ok: true };
    }
    async function removeHelpPhoto(key, photoId) {
      if (mem.demo) return;
      var cur = state.helps[key];
      if (!cur) return;
      var photo = cur.photos.filter(function (p) { return p.id === photoId; })[0];
      if (!photo) return;
      await saveHelp(key, { photos: cur.photos.filter(function (p) { return p.id !== photoId; }) });
      await P.photos.remove(photo);
    }
    // Video (nur Admin, höchstens 3 je Adresse) -> { ok, reason, sizeMB? }
    function mb(n) { return Math.round((n || 0) / 1048576 * 10) / 10; }
    async function addHelpVideo(key, file, opts) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!state.caps.isAdmin) return { ok: false, reason: 'forbidden' };
      if (!key) return { ok: false, reason: 'empty' };
      var cur = state.helps[key];
      if (cur && (cur.videos || []).length >= HELP_VIDEOS_MAX) return { ok: false, reason: 'max' };
      var r = await P.videos.add(file, opts);
      if (!r.ok) return { ok: false, reason: r.reason, detail: r.detail, sizeMB: r.size != null ? mb(r.size) : undefined, seconds: r.seconds };
      var again = state.helps[key];
      if (again && (again.videos || []).length >= HELP_VIDEOS_MAX) { P.videos.remove(r.video); return { ok: false, reason: 'max' }; }
      await saveHelp(key, { videos: ((again && again.videos) || []).concat([r.video]) });
      return { ok: true, sizeMB: mb(r.video.size) };
    }
    async function removeHelpVideo(key, videoId) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!state.caps.isAdmin) return { ok: false, reason: 'forbidden' };
      var cur = state.helps[key];
      var video = cur && (cur.videos || []).filter(function (v) { return v.id === videoId; })[0];
      if (!video) return { ok: false, reason: 'missing' };
      await saveHelp(key, { videos: cur.videos.filter(function (v) { return v.id !== videoId; }) });
      await P.videos.remove(video);
      return { ok: true };
    }
    async function removeHelp(key) {
      if (mem.demo) return;
      var cur = state.helps[key];
      if (!cur) return;
      var ps = cur.photos.slice(), vs = (cur.videos || []).slice();
      await P.helps.remove(key);
      for (var i = 0; i < ps.length; i++) await P.photos.remove(ps[i]);
      for (var j = 0; j < vs.length; j++) await P.videos.remove(vs[j]);
    }

    // ---------- Produktkatalog (nur Admin) ----------
    function forbidden() { return Promise.resolve({ ok: false, reason: 'forbidden' }); }
    function productName(key) {
      var found = '';
      ((state.tour && state.tour.stops) || []).some(function (s) {
        return (s.items || []).some(function (it) { if (M.productKey(it.name) === key) { found = it.name; return true; } return false; });
      });
      return found;
    }
    function writeProduct(key, entry) {
      entry.updatedAt = Date.now();
      entry.by = state.settings.name || '';
      entry.thumb = entry.thumb || '';
      return P.products.save(key, entry);
    }
    function firstThumb(photos) { return (photos[0] && photos[0].thumb) || ''; }
    async function saveProduct(key, patch) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!state.caps.isAdmin) return forbidden();
      patch = patch || {};
      var cur = state.products[key] || null;
      var name = 'name' in patch ? M.str(patch.name) : (cur ? cur.name : productName(key));
      key = key || M.productKey(name);
      if (!key || !name) return { ok: false, reason: 'empty' };
      cur = state.products[key] || null;
      var next = Object.assign({ photos: [], thumb: '', text: '' }, cur);
      next.name = name.slice(0, 120);
      if ('text' in patch) next.text = String(patch.text == null ? '' : patch.text).slice(0, 2000);
      await writeProduct(key, next);
      return { ok: true };
    }
    // file: Foto (lange Kante höchstens 1000 px); name nur nötig, wenn es den Eintrag noch nicht gibt und der Artikel nicht in der Tour steht
    async function addProductPhoto(key, file, name) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!state.caps.isAdmin) return { ok: false, reason: 'forbidden' };
      if (!key) return { ok: false, reason: 'empty' };
      var cur = state.products[key];
      if (cur && cur.photos.length >= PRODUCT_PHOTOS_MAX) return { ok: false, reason: 'max' };
      var r = await P.photos.add(file, '', { maxSide: P.PRODUCT_PHOTO_MAX_SIDE || 1000 });
      if (!r.ok) return { ok: false, reason: r.reason || 'unreadable' };
      var thumb = '';
      try { thumb = (await P.photos.thumb(file)) || ''; } catch (e) { thumb = ''; }
      var again = state.products[key];
      if (again && again.photos.length >= PRODUCT_PHOTOS_MAX) { P.photos.remove(r.photo); return { ok: false, reason: 'max' }; }
      var next = Object.assign({ name: M.str(name) || productName(key) || key, text: '', thumb: '', photos: [] }, again);
      var photo = Object.assign({}, r.photo); if (thumb) photo.thumb = thumb;
      next.photos = next.photos.concat([photo]);
      next.thumb = firstThumb(next.photos) || next.thumb;
      await writeProduct(key, next);
      return { ok: true };
    }
    async function removeProductPhoto(key, photoId) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!state.caps.isAdmin) return { ok: false, reason: 'forbidden' };
      var cur = state.products[key];
      if (!cur) return { ok: false, reason: 'missing' };
      var photo = cur.photos.filter(function (p) { return p.id === photoId; })[0];
      if (!photo) return { ok: false, reason: 'missing' };
      var next = Object.assign({}, cur);
      next.photos = cur.photos.filter(function (p) { return p.id !== photoId; });
      next.thumb = firstThumb(next.photos);
      await writeProduct(key, next);
      await P.photos.remove(photo);
      return { ok: true };
    }
    async function removeProduct(key) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!state.caps.isAdmin) return { ok: false, reason: 'forbidden' };
      var cur = state.products[key];
      if (!cur) return { ok: false, reason: 'missing' };
      var ps = cur.photos.slice();
      await P.products.remove(key);
      for (var i = 0; i < ps.length; i++) await P.photos.remove(ps[i]);
      return { ok: true };
    }

    // ---------- Zentrale Vorgaben (nur Admin) ----------
    // patch: { start:{label,address}, pay:{perPiece,minPerTour}, contact:{whatsapp} } -> Promise<boolean> (true = in der Datenbank)
    async function saveCentral(patch) {
      if (mem.demo || !state.caps.isAdmin) return false;
      patch = patch || {};
      var cur = state.central || { start: { label: '', address: '' }, pay: { perPiece: null, minPerTour: null }, contact: { whatsapp: '' } };
      var next = {
        start: Object.assign({}, cur.start), pay: Object.assign({}, cur.pay), contact: Object.assign({}, cur.contact),
        updatedAt: Date.now(), by: state.settings.name || ''
      };
      if (patch.start && typeof patch.start === 'object') {
        if ('label' in patch.start) next.start.label = M.str(patch.start.label);
        if ('address' in patch.start) next.start.address = M.str(patch.start.address);
      }
      if (patch.pay && typeof patch.pay === 'object') {
        if ('perPiece' in patch.pay) next.pay.perPiece = M.parseMoney(patch.pay.perPiece);
        if ('minPerTour' in patch.pay) next.pay.minPerTour = M.parseMoney(patch.pay.minPerTour);
      }
      if (patch.contact && typeof patch.contact === 'object' && 'whatsapp' in patch.contact) next.contact.whatsapp = M.str(patch.contact.whatsapp);
      return P.central.save(next);
    }

    function speak(text) { return P.speak(text); }
    function stopSpeaking() { return P.stopSpeaking(); }

    // alles lokal löschen (Einstellungen)
    function resetAll() {
      if (mem.demo) return;
      mem.token += 1;
      commit(['import'], function (s) { resetImport(s); });
      try { storage.del && storage.del(LS_KEY); } catch (e) { /* egal */ }
      P.helps.clearLocal(); P.products.clearLocal(); P.central.clearLocal(); P.touren.clearLocal(); mem.statusSig = {};
      try { if (typeof indexedDB !== 'undefined') indexedDB.deleteDatabase('fruehtour'); } catch (e) { /* egal */ }
      if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
      var fresh = M.defaultState();
      fresh.caps = Object.assign(M.defaultCaps(), P.caps());
      state = fresh;
      notify();
    }


    // ---------- Tagesstand der eigenen Tour (status/<Datum>_<tourKey>) ----------
    // Jede Änderung des Stands (Tour angelegt, erstes Abhaken, Tour starten, Stopp erledigt/nicht zugestellt/rückgängig, Ende)
    // läuft über commit() und führt zu höchstens einem Schreibvorgang; unveränderte Stände werden nie nochmal geschrieben.
    function statusPhase(t) {
      if (t.phase === 'fertig' || t.finishedAt) return 'fertig';
      if (t.phase === 'fahren') return 'unterwegs';
      return t.packAt ? 'packt' : 'da';
    }
    function statusId(t) {
      var key = M.normKey(t && t.title).slice(0, 80);
      return t && key && /^\d{4}-\d{2}-\d{2}$/.test(t.statusDate || '') ? { key: key, id: t.statusDate + '_' + key } : null;
    }
    function buildStatus(t, key) {
      var p = progress(t), cur = currentStop(t);
      return {
        date: t.statusDate, tourKey: key, title: M.str(t.title).slice(0, 120), by: M.str(state.settings.name).slice(0, 80), phase: statusPhase(t),
        total: p.total, done: p.done, notDelivered: p.problems, curNo: cur ? M.toInt(cur.no, 0) : 0,
        arrivedAt: t.arrivedAt || null, packAt: t.packAt || null, startedAt: t.startedAt || null, finishedAt: t.finishedAt || null, updatedAt: Date.now()
      };
    }
    function statusSig(d) { return JSON.stringify([d.date, d.tourKey, d.title, d.by, d.phase, d.total, d.done, d.notDelivered, d.curNo]); }
    function statusCheck() {
      var t = state.tour;
      if (mem.demo || !t || t.sample || !mayWrite(state)) return;
      var ids = statusId(t);
      if (!ids) return;
      var doc = buildStatus(t, ids.key), sig = statusSig(doc);
      if (mem.statusSig[ids.id] === sig) return;
      mem.statusSig[ids.id] = sig;
      var res;
      try { res = P.status.write(ids.id, doc); } catch (e) { res = Promise.resolve({ ok: false }); }
      // Fehlschlag: beim nächsten echten Zustandswechsel wird es nochmal versucht, nie in einer Schleife
      Promise.resolve(res).then(function (r) { if (!r || !r.ok) { if (mem.statusSig[ids.id] === sig) delete mem.statusSig[ids.id]; } }, function () { if (mem.statusSig[ids.id] === sig) delete mem.statusSig[ids.id]; });
    }
    // der gespeicherte Stand gilt als schon gemeldet (nach dem Neuladen wird nichts unverändert nochmal geschrieben)
    function seedStatusSig() {
      var t = state.tour, ids = t && !t.sample ? statusId(t) : null;
      if (ids) mem.statusSig[ids.id] = statusSig(buildStatus(t, ids.key));
    }
    seedStatusSig();

    // ---------- Tagesübersicht für Admins ----------
    // Genau ein Listener auf den gewählten Tag; neu abonniert wird nur, wenn sich der Tag ändert. Nur für Admins, solange der
    // Reiter „Heute“ offen ist oder einmal geöffnet war. Nie aus dem Rendern.
    function wantDayWatch() {
      if (mem.demo || opts.platform === false || !state.caps.isAdmin || !state.caps.db) return false;
      return mem.dayOpened || (state.screen === 'admin' && state.adminTab === 'heute');
    }
    function syncDayWatch() {
      if (mem.demo || opts.platform === false) return;
      var want = wantDayWatch() ? state.dayDate : null;
      if (want === mem.dayWatch.date) return;
      if (mem.dayWatch.unsub) { try { mem.dayWatch.unsub(); } catch (e) { /* egal */ } mem.dayWatch.unsub = null; }
      mem.dayWatch.date = want;
      if (!want) { commit([], function (s) { s.dayStatus = []; s.dayStatusState = 'aus'; }, true); return; }
      mem.dayOpened = true;
      commit([], function (s) { s.dayStatus = []; s.dayStatusState = 'laedt'; }, true);
      mem.dayWatch.unsub = P.status.watchDay(want, function (r) {
        if (mem.demo || mem.dayWatch.date !== want) return;
        commit([], function (s) { s.dayStatus = r.list; s.dayStatusState = r.state; }, true);
      });
    }
    // Admin öffnet „Heute“: alte Stände wegräumen, höchstens einmal pro Stunde und Besuch
    function maybeCleanup() {
      if (mem.demo || !state.caps.isAdmin || !mayWrite(state) || state.screen !== 'admin' || state.adminTab !== 'heute') return;
      if (Date.now() - mem.cleanAt < 3600000) return;
      mem.cleanAt = Date.now();
      P.status.cleanup().catch(function () { /* egal */ });
    }
    function dayEntered() { syncDayWatch(); maybeCleanup(); }
    function setDay(dateISO) {
      if (mem.demo || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO || '') || dateISO === state.dayDate) return;
      commit([], function (s) { s.dayDate = dateISO; }, true);
      syncDayWatch();
    }
    function cleanupStatus() {
      if (mem.demo || !state.caps.isAdmin || !mayWrite(state)) return Promise.resolve(0);
      mem.cleanAt = Date.now();
      return P.status.cleanup();
    }

    // ---------- Tourenliste (nur Admin) ----------
    // patch: { list:[{ name, days }], alarm:'HH:MM' } -> Promise<boolean> (true = in der Datenbank). Ein Schreibvorgang je Aufruf.
    async function saveTourList(patch) {
      if (mem.demo || !state.caps.isAdmin) return false;
      patch = patch || {};
      var cur = state.tourList || { list: [], alarm: M.DEFAULT_ALARM };
      var next = M.normTourList({
        list: Array.isArray(patch.list) ? patch.list : cur.list,
        alarm: 'alarm' in patch ? patch.alarm : cur.alarm
      });
      next.updatedAt = Date.now(); next.by = state.settings.name || '';
      return P.touren.save(next);
    }
    // Tour mit diesem Namen an die Liste hängen (fährt an allen Tagen); gibt es sie schon, bleibt alles
    async function addTourToList(name) {
      if (mem.demo || !state.caps.isAdmin) return false;
      var nm = M.str(name), key = M.normKey(nm);
      if (!nm || !key) return false;
      var list = ((state.tourList && state.tourList.list) || []).slice();
      if (list.some(function (t) { return t.key === key; })) return true;
      list.push({ key: key, name: nm, days: [0, 1, 2, 3, 4, 5, 6] });
      return saveTourList({ list: list });
    }

    // ---------- Führung (Vorführmodus) ----------
    // Während der Führung ändert sich nur der Arbeitsspeicher. Der echte Zustand wird gemerkt und beim Beenden
    // unverändert zurückgegeben; nur was von der Plattform kommt, wird frisch gelesen.
    var GUIDE_KEYS = ['screen', 'tour', 'adminTab', 'helps', 'products', 'central', 'reports', 'reportsState', 'history', 'guideView', 'lastTour', 'import', 'settings', 'caps', 'tourList', 'dayDate', 'dayStatus', 'dayStatusState'];
    var GUIDE_CAPS = ['sample', 'images', 'maxImages', 'db', 'canWrite', 'writeRefused', 'isAdmin', 'isOwner', 'tts'];
    function guideStart() {
      if (mem.demo || state.import.running) return false;
      flush();
      mem.saved = state;
      mem.demo = true;
      P.setDemo(true);
      commit([], function (s) { s.demo = true; s.guide = { i: 0 }; s.guideView = null; }, true);
      return true;
    }
    function guideSet(patch) {
      if (!mem.demo || !patch || typeof patch !== 'object') return false;
      commit([], function (s) {
        Object.keys(patch).forEach(function (k) {
          if (GUIDE_KEYS.indexOf(k) < 0) return;
          var v = patch[k];
          if (k === 'screen') { if (SCREENS.indexOf(v) >= 0) s.screen = v; }
          else if (k === 'adminTab') { if (ADMIN_TABS.indexOf(v) >= 0) s.adminTab = v; }
          else if (k === 'caps') {
            var c = Object.assign({}, s.caps);
            Object.keys(v || {}).forEach(function (ck) { if (GUIDE_CAPS.indexOf(ck) >= 0) c[ck] = v[ck]; });
            s.caps = c;
          } else if (k === 'settings') s.settings = Object.assign({}, s.settings, M.clone(v));
          else if (k === 'dayDate') { if (/^\d{4}-\d{2}-\d{2}$/.test(v || '')) s.dayDate = v; }
          else if (k === 'guideView') s.guideView = v ? { packTab: v.packTab === 'sack' ? 'sack' : 'lade' } : null;
          else s[k] = v == null ? v : M.clone(v);
        });
      }, true);
      return true;
    }
    function guideGo(i) {
      if (!mem.demo || !(i >= 0) || i !== Math.floor(i)) return false;
      commit([], function (s) { s.guide = { i: i }; }, true);
      return true;
    }
    // Kopie der echten Fähigkeiten und Vorgaben, wie sie beim Start der Führung waren
    function guideReal() {
      var sv = mem.saved;
      return sv ? { caps: M.clone(sv.caps), central: M.clone(sv.central) } : null;
    }
    function guideEnd() {
      if (!mem.demo) return false;
      var saved = mem.saved;
      mem.saved = null; mem.demo = false;
      P.setDemo(false);
      var next = Object.assign({}, saved);
      next.settings = Object.assign({}, saved.settings, { guideSeen: true });
      if (opts.platform !== false) {
        next.helps = P.helps.get(); next.products = P.products.get(); next.central = P.central.get();
        next.caps = Object.assign(M.defaultCaps(), P.caps());
        next.reports = P.reports.list(); next.reportsState = P.reports.state();
        next.tourList = P.touren.get();
        var dw = P.status.day();
        next.dayStatus = mem.dayWatch.date && dw.date === mem.dayWatch.date ? dw.list : []; next.dayStatusState = mem.dayWatch.date ? dw.state : 'aus';
      }
      next.dayDate = saved.dayDate;
      next.demo = false; next.guide = null; next.guideView = null;
      state = next;
      applyCaps(state.caps);
      flush();
      notify();
      if (state.screen === 'admin') dayEntered();
      return true;
    }

    var actions = {
      setSettings: setSettings, go: go,
      guideStart: guideStart, guideSet: guideSet, guideGo: guideGo, guideEnd: guideEnd,
      importAdd: importAdd, importRemove: importRemove, importRun: importRun, importCancel: importCancel,
      reread: reread, loadSampleTour: loadSampleTour, newEmptyTour: newEmptyTour,
      updateStop: updateStop, addStop: addStop, removeStop: removeStop, moveStop: moveStop,
      setItem: setItem, addItem: addItem, removeItem: removeItem,
      suggestOrder: suggestOrder, applySuggestion: applySuggestion, dismissSuggestion: dismissSuggestion, resetOrder: resetOrder,
      setPhase: setPhase, backToPacking: backToPacking, togglePacked: togglePacked, setBags: setBags, packAll: packAll, toggleLoad: toggleLoad,
      markDone: markDone, markProblem: markProblem, reportStop: reportStop, withdrawReport: withdrawReport, markDelivered: markDelivered, adoptReport: adoptReport, reopen: reopen, undo: undo, setMode: setMode,
      startEtappe: startEtappe, finishTour: finishTour, discardTour: discardTour,
      markNav: markNav, startDriving: startDriving, markDoneNav: markDoneNav, markEtappeNav: markEtappeNav,
      retryReports: retryReports, resolveReport: resolveReport, removeReport: removeReport,
      setKm: setKm, removeHistory: removeHistory, setAdminTab: setAdminTab, adminLogin: adminLogin, adminLock: adminLock,
      saveHelp: saveHelp, createHelp: createHelp, addHelpPhoto: addHelpPhoto, removeHelpPhoto: removeHelpPhoto, addHelpVideo: addHelpVideo, removeHelpVideo: removeHelpVideo, removeHelp: removeHelp,
      saveProduct: saveProduct, addProductPhoto: addProductPhoto, removeProductPhoto: removeProductPhoto, removeProduct: removeProduct,
      saveCentral: saveCentral, saveTourList: saveTourList, addTourToList: addTourToList, setDay: setDay, cleanupStatus: cleanupStatus,
      speak: speak, stopSpeaking: stopSpeaking, resetAll: resetAll
    };

    // ---------- Plattform anbinden ----------
    if (opts.platform !== false) {
      // Änderungen der Plattform kommen während der Führung nicht in den Zustand (erst beim Beenden)
      P.onCaps(function (c) {
        if (mem.demo) return;
        commit([], function (s) { s.caps = Object.assign({}, M.defaultCaps(), c); }, true);
        applyCaps(c);
      });
      P.helps.onChange(function (map) { if (!mem.demo) commit([], function (s) { s.helps = map; }, true); });
      P.products.onChange(function (map) { if (!mem.demo) commit([], function (s) { s.products = map; }, true); });
      P.central.onChange(function (c) { if (!mem.demo) commit([], function (s) { s.central = c; }, true); });
      P.touren.onChange(function (c) { if (!mem.demo) commit([], function (s) { s.tourList = c; }, true); });
      P.reports.watch(function (r) { if (!mem.demo) commit([], function (s) { s.reports = r.list; s.reportsState = r.state; }, true); });
      Promise.resolve().then(function () { return P.probe(); }).catch(function () { /* egal */ });
    }
    if (opts.listeners !== false && typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
      if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pagehide', flush);
    }

    return { getState: getState, setState: setState, subscribe: subscribe, actions: actions, flush: flush, guideReal: guideReal, _mem: mem };
  }

  // useStore: liefert den Zustand, rendert bei jeder Änderung neu (Hooks erst hier)
  function useStore() {
    var lib = App.lib;
    var st = lib.useState(0), force = st[1];
    var seen = App.store.getState();
    lib.useEffect(function () {
      var timer = null, alive = true;
      var bump = function () { force(function (n) { return n + 1; }); };
      // Neu gezeichnet wird erst in einer eigenen Aufgabe, nie mitten in einem Klick: Viele Knöpfe sind echte
      // Navigations-Links, die beim Antippen zugleich den Zustand ändern. Würde sich ihr href noch während des
      // Klicks ändern, folgte der Browser der neuen Adresse (dem übernächsten statt dem nächsten Stopp).
      var unsub = App.store.subscribe(function () {
        if (timer) return;
        timer = setTimeout(function () { timer = null; if (alive) bump(); }, 0);
      });
      if (App.store.getState() !== seen) bump();
      return function () { alive = false; if (timer) { clearTimeout(timer); timer = null; } unsub(); };
    }, []);
    return App.store.getState();
  }

  App.createStore = createStore;
  App.store = createStore({});
  App.actions = App.store.actions;
  App.useStore = useStore;
})();
