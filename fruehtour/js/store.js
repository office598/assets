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
  var ADMIN_TABS = ['heute', 'meldungen', 'kartei', 'produkte', 'zentral', 'fahrer', 'abrechnung'];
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
    // Vergütung nur vom Admin: eigener Satz (statement.rate) je Feld vor der zentralen Vorgabe
    var rate = (state && state.statement && state.statement.rate) || {}, cp = (c && c.pay) || {};
    var perPiece = validMoney(rate.perPiece);
    if (perPiece == null) perPiece = validMoney(cp.perPiece);
    var minPerTour = validMoney(rate.minPerTour);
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
  // Link, den „Tour starten“ öffnet: erster offener Stopp; '' ohne Ziel
  function startUrl(state) {
    var t = state && state.tour;
    if (!t) return '';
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
    var pl = plan(state, date), hvs = (state && state.handovers) || {}, lst = (state && state.lists) || {};
    function row(key, name, listed, expected, st) {
      used[key] = true;
      var phase = st ? (st.phase === 'packt' || st.phase === 'unterwegs' || st.phase === 'fertig' ? st.phase : 'da') : 'fehlt';
      var id = date + '_' + key, p = pl[key] || null;
      // wer fährt laut Tagesstand (Kennung oder Name)? plan: Soll-Fahrer, handover/hasList: Übergabe und zentrale Liste des Tages
      var f = st ? (M.fahrerByUid(state.team, st.uid) || M.fahrerByName(state.team, st.by)) : null;
      return {
        key: key, name: name, listed: listed, expected: expected, status: st || null, phase: phase, late: expected && !st && afterAlarm,
        plan: p, driverNow: f ? { fahrerId: f.id, name: f.name } : null, phone: p && p.fahrerId ? phoneOf(state, p.fahrerId) : '',
        handover: hvs[id] ? Object.assign({ id: id }, hvs[id]) : null, hasList: !!lst[id]
      };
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

  // ---------- Admin 1 (PLAN 11): Fahrer, Übergabe, Abrechnung ----------
  function todayOf(now) { return M.todayISO(now == null ? new Date() : new Date(now)); }
  // wer bin ich? { fahrer, pending, canClaim }
  function me(state) {
    var c = (state && state.caps) || {}, uid = c.userId || '', team = state && state.team;
    var f = uid ? M.fahrerByUid(team, uid) : null;
    var pending = !f && !!(state && state.myClaim);
    var free = !!team && team.list.some(function (x) { return x.active && !x.uid; });
    return { fahrer: f, pending: pending, canClaim: !f && !pending && !!uid && mayWrite(state) && free };
  }
  function plan(state, date) {
    return M.plan(state && state.tourList, state && state.einteilung && state.einteilung[date], state && state.team, date);
  }
  function fahrerName(state, id) { var f = M.fahrerById(state && state.team, id); return f ? f.name : ''; }
  function phoneOf(state, fahrerId) { return (state && state.phones && state.phones[fahrerId]) || ''; }
  function handoverList(state) {
    var h = (state && state.handovers) || {};
    return Object.keys(h).map(function (id) { return Object.assign({ id: id }, h[id]); });
  }
  function myTourKey(state) {
    var t = state && state.tour;
    return t && !t.sample ? M.normKey(t.title).slice(0, 80) : '';
  }
  function isMine(state, h) {
    var m = me(state), uid = (state.caps && state.caps.userId) || '';
    return (!!m.fahrer && h.from === m.fahrer.id) || (!!uid && h.fromUid === uid);
  }
  // heute ausgeschriebene Touren, nicht weggedrückt, nicht die eigene (Gerät muss schreiben dürfen)
  function openOffers(state, now) {
    if (!mayWrite(state)) return [];
    var today = todayOf(now), dis = state.offerDismissed || {}, own = myTourKey(state);
    return handoverList(state).filter(function (h) {
      return h.date === today && h.state === 'ausgeschrieben' && !h.to && !dis[h.id] && !isMine(state, h) && !(own && h.tourKey === own);
    }).sort(function (a, b) { return (a.createdAt || 0) - (b.createdAt || 0); });
  }
  // heutige Übergabe an mich: { handover, list, loaded } oder null
  function myTakeover(state, now) {
    var today = todayOf(now), m = me(state), uid = (state.caps && state.caps.userId) || '';
    var h = handoverList(state).filter(function (x) {
      return x.date === today && x.state === 'vergeben' && ((!!m.fahrer && x.to === m.fahrer.id) || (!!uid && x.toUid === uid));
    })[0];
    if (!h) return null;
    var t = state.tour;
    return { handover: h, list: !!(state.lists && state.lists[h.id]), loaded: !!(t && t.takeover && t.takeover.id === h.id) };
  }
  // Touren, die ich abgegeben habe (alle Stände), nach Datum
  function myGiveAways(state) {
    return handoverList(state).filter(function (h) { return h.cause === 'abgabe' && isMine(state, h); })
      .sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  }
  // meine Tour von heute wurde von jemand anderem übernommen
  function takenFromMe(state, now) {
    var today = todayOf(now), uid = (state.caps && state.caps.userId) || '';
    return handoverList(state).filter(function (h) { return h.date === today && h.state === 'vergeben' && isMine(state, h) && !(uid && h.toUid === uid); });
  }
  function billingCtx(state, now) {
    var c = (state && state.central) || {};
    return { team: (state && state.team) || null, pay: c.pay || {}, rates: (state && state.rates) || {}, billing: c.billing || {}, tourList: (state && state.tourList) || null, today: todayOf(now) };
  }
  // Rechnung eines Monats; abgeschlossene Monate liefern den eingefrorenen Stand
  function billing(state, ym, now) {
    var book = (state && state.ledger && state.ledger[ym]) || null;
    if (book && book.closed && book.closedTotals) return Object.assign({}, book.closedTotals, { closed: true });
    return Object.assign({ closed: !!(book && book.closed) }, M.billing(book || M.emptyLedger(ym), billingCtx(state, now)));
  }
  function statementText(state, ym, fahrerId) { return M.statementText(billing(state, ym), fahrerId, ym); }
  function billingCsv(state, ym) { return M.billingCsv(billing(state, ym)); }

  App.sel = {
    currentStop: currentStop, nextStop: nextStop, progress: progress,
    pieces: M.pieces, tourPieces: M.tourPieces, totalsCheck: M.totalsCheck, gaps: M.gaps,
    fullAddress: M.fullAddress, navUrl: navUrl, navUrlTo: navUrlTo, eta: eta,
    helpFor: helpFor, speakText: speakText, packProgress: packProgress, loadList: loadList, itemsText: M.itemsText,
    eff: eff, mayWrite: mayWrite, startUrl: startUrl, productInfo: productInfo, productList: productList,
    kartei: kartei, tourAddresses: tourAddresses, earnings: earnings, distance: distance, duration: duration,
    months: months, monthStats: monthStats, dayBoard: dayBoard, openReports: openReports, tourReports: tourReports, unsentReports: unsentReports, problemShare: problemShare,
    me: me, plan: plan, fahrerName: fahrerName, phoneOf: phoneOf, openOffers: openOffers, myTakeover: myTakeover, myGiveAways: myGiveAways, takenFromMe: takenFromMe,
    billingCtx: billingCtx, billing: billing, statementText: statementText, billingCsv: billingCsv
  };

  // =====================================================================
  // Store
  // =====================================================================
  function createStore(opts) {
    opts = opts || {};
    var storage = opts.storage || P.ls;
    var listeners = [];
    var persistTimer = null;
    var mem = { blobs: {}, results: {}, pdfFiles: [], pdfDirty: false, ctl: null, token: 0, retriedOnReady: false, inflight: {}, retrying: false, demo: false, saved: null, statusSig: {}, dayWatch: { date: null, unsub: null }, dayOpened: false, cleanAt: 0,
      // Admin 1: Kennung dieses Geräts für Sperren, zuletzt gelieferte Daten der Abonnements (auch während der Führung), Gerätabos, Prüfung zur Alarmzeit
      holder: M.uid('dev'), live: { claims: [], myClaim: null, ein: {}, handDev: {}, handDay: {}, listsFetched: {}, listsDay: {}, statement: null, ledger: {} },
      loaded: { status: '', hand: '' }, todayStatus: [], dev: { key: '', unsubs: [] }, ledgerWatch: { ym: null, unsub: null }, ledgerBusy: null,
      auto: { running: false, done: {} }, autoSched: null, tick: null, listFetch: {}, listTried: {} };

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
        start: Object.assign(d.start, st.start), home: Object.assign(d.home, st.home), deadline: Object.assign(d.deadline, st.deadline)
      });
      delete s.settings.pay; // alte Werte: Vergütung kommt nur noch vom Admin
      if (['google', 'apple', 'waze'].indexOf(s.settings.navApp) < 0) s.settings.navApp = 'google';
      s.settings.lang = normLang(s.settings.lang);
      if (o.tour && Array.isArray(o.tour.stops)) {
        var t = o.tour;
        t.history = Array.isArray(t.history) ? t.history : [];
        t.load = t.load && typeof t.load === 'object' ? t.load : {};
        t.totals = Array.isArray(t.totals) ? t.totals : [];
        t.suggesting = false; t.suggestError = '';
        // 10er-Etappen gibt es nicht mehr: alte gespeicherte Touren fahren einzeln weiter
        delete t.mode; delete t.etappeStart; delete t.etappeNav;
        if (PHASES.indexOf(t.phase) < 0) t.phase = 'pruefen';
        t.kmDriven = typeof t.kmDriven === 'number' && isFinite(t.kmDriven) ? t.kmDriven : null;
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
      // „Nein danke“ zu einer Ausschreibung gilt nur an dem Tag (Schlüssel beginnt mit dem Datum)
      if (o.offerDismissed && typeof o.offerDismissed === 'object') {
        var today0 = M.todayISO();
        Object.keys(o.offerDismissed).forEach(function (k) { if (o.offerDismissed[k] === true && /^\d{4}-\d{2}-\d{2}_/.test(k) && k.slice(0, 10) >= today0) s.offerDismissed[k] = true; });
      }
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
      try { P.products.init(); P.central.init(); P.team.init(); P.phones.init(); } catch (e) { /* egal */ }
    }
    state.products = P.products.get();
    state.central = P.central.get();
    if (opts.platform !== false) { try { P.touren.init(); } catch (e) { /* egal */ } }
    state.tourList = P.touren.get();
    state.team = P.team.get();
    state.phones = (P.phones.get() || {}).phones || {}; state.rates = (P.phones.get() || {}).rates || {};
    state.caps = Object.assign(M.defaultCaps(), P.caps());

    // ---------- Grundfunktionen ----------
    // Folgen geänderter Fähigkeiten: Admin-Bereich nur für Admins, nicht gesendete Meldungen einmal nachreichen
    function applyCaps(c) {
      if (state.screen === 'admin' && !state.caps.isAdmin) go('start');
      if (c.ready && !mem.retriedOnReady) { mem.retriedOnReady = true; retryReports(); }
      statusCheck(); syncDayWatch(); syncDeviceWatch(); syncLedgerWatch();
      if (c.ready) startTick();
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
        history: state.history, adminTab: state.adminTab, offerDismissed: state.offerDismissed, savedAt: Date.now()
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
          else if (k === 'pay') { /* Vergütung gibt es in den Einstellungen nicht mehr */ }
          else cur[k] = v;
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
      if (screen === 'admin') dayEntered(); else syncLedgerWatch();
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
      if (state.screen !== 'admin' || (tab !== 'heute' && tab !== 'abrechnung')) syncLedgerWatch();
      if (state.screen === 'admin' && (tab === 'heute' || tab === 'abrechnung')) dayEntered();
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
      if (phase === 'fahren' && !t.startedAt) t.startedAt = Date.now();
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
        t.startedAt = null;
        t.stops.forEach(function (x) { x.navAt = null; });
      });
    }
    // „Tour starten“: Phase und Bildschirm fahren; die Navigation zum ersten Stopp läuft schon
    function startDriving(now) {
      tourCommit(function (t, s) {
        enterPhase(t, s, 'fahren');
        now = now || Date.now();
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
        stopId: s.id, status: s.status, doneAt: s.doneAt, problem: s.problem,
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
        if (h.startedAtSet) t.startedAt = null;
        restored = s.id;
      });
      if (removeId) removeCentral(removeId);
      if (resend) sendReport(tourId, restored, resend);
      return restored;
    }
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
    // „Tour löschen“ am Start (PLAN 11.16). Gestartete Touren enden wie bei discardTour (Fahrtenbuch).
    // Nicht gestartet: nur vom Gerät, ohne „Letzte Tour“. Steht die Tour nicht in der Tourenliste (z. B. „Eigene Tour“),
    // verschwindet auch der eigene Tagesstand; Touren der Liste behalten ihn, sonst gälten sie zur Alarmzeit als fehlend.
    async function cancelTour() {
      var t = state.tour;
      if (!t) return;
      if (t.sample || t.startedAt) { discardTour(); return; }
      var ids = statusId(t), listed = false;
      if (ids && state.tourList) state.tourList.list.forEach(function (x) { if (x.key === ids.key) listed = true; });
      commit(['import'], function (s) { s.tour = null; s.screen = 'start'; resetImport(s); });
      if (!ids || listed || mem.demo) return;
      delete mem.statusSig[ids.id];
      try { await P.status.remove(ids.id); } catch (e) { /* egal: der Admin kann den Eintrag in „Heute“ löschen */ }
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
      if ('price' in patch) next.price = M.parseMoney(patch.price); // Verkaufspreis je Stück (für Reklamationen)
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
        billing: Object.assign({ feeMonth: null, penalty: null, bonus: null }, cur.billing),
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
      // Abrechnung: Softwaregebühr je Monat, Pauschale „nicht erschienen“, Zuschlag Notdienst
      if (patch.billing && typeof patch.billing === 'object') {
        ['feeMonth', 'penalty', 'bonus'].forEach(function (k) { if (k in patch.billing) next.billing[k] = M.parseMoney(patch.billing[k]); });
      }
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
      P.helps.clearLocal(); P.products.clearLocal(); P.central.clearLocal(); P.touren.clearLocal(); P.team.clearLocal(); P.phones.clearLocal(); mem.statusSig = {};
      try { if (typeof indexedDB !== 'undefined') indexedDB.deleteDatabase('fruehtour'); } catch (e) { /* egal */ }
      if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
      var fresh = M.defaultState();
      fresh.caps = Object.assign(M.defaultCaps(), P.caps());
      fresh.claims = mem.live.claims; fresh.myClaim = mem.live.myClaim; fresh.einteilung = Object.assign({}, mem.live.ein);
      fresh.handovers = liveHandovers(); fresh.lists = liveLists(); fresh.statement = mem.live.statement; fresh.ledger = Object.assign({}, mem.live.ledger);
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
      var d = {
        date: t.statusDate, tourKey: key, title: M.str(t.title).slice(0, 120), by: M.str(state.settings.name).slice(0, 80), phase: statusPhase(t),
        total: p.total, done: p.done, notDelivered: p.problems, curNo: cur ? M.toInt(cur.no, 0) : 0,
        arrivedAt: t.arrivedAt || null, packAt: t.packAt || null, startedAt: t.startedAt || null, finishedAt: t.finishedAt || null, updatedAt: Date.now(),
        uid: state.caps.userId || '', pieces: M.tourPieces(t)
      };
      if (t.takeover) d.takeover = true; // von jemand anderem übernommen
      return d;
    }
    function statusSig(d) { return JSON.stringify([d.date, d.tourKey, d.title, d.by, d.phase, d.total, d.done, d.notDelivered, d.curNo, d.pieces, !!d.takeover]); } // uid fehlt mit Absicht: sie ändert sich nicht und ist beim Neuladen noch nicht bekannt
    function statusCheck() {
      var t = state.tour;
      if (mem.demo || !t || t.sample || !mayWrite(state) || !state.caps.ready) return;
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
      mem.live.handDay = {}; mem.live.listsDay = {};
      if (!want) { commit([], function (s) { s.dayStatus = []; s.dayStatusState = 'aus'; s.handovers = liveHandovers(); s.lists = liveLists(); }, true); return; }
      mem.dayOpened = true;
      commit([], function (s) { s.dayStatus = []; s.dayStatusState = 'laedt'; s.handovers = liveHandovers(); s.lists = liveLists(); }, true);
      var unsubs = [];
      unsubs.push(P.status.watchDay(want, function (r) {
        if (mem.demo || mem.dayWatch.date !== want) return;
        commit([], function (s) { s.dayStatus = r.list; s.dayStatusState = r.state; }, true);
      }));
      // dazu für den gewählten Tag: Übergaben, zentrale Listen und Einteilung
      unsubs.push(P.handover.watchDay(want, function (r) {
        if (r.state !== 'bereit' || mem.dayWatch.date !== want) return;
        mem.live.handDay = byMap(r.list);
        if (!mem.demo) pushHandovers();
      }));
      unsubs.push(P.listen.watchDay(want, function (r) {
        if (r.state !== 'bereit' || mem.dayWatch.date !== want) return;
        mem.live.listsDay = byMap(r.list);
        if (!mem.demo) pushLists();
      }));
      unsubs.push(P.einteilung.watch(want, function (r) {
        if (r.state !== 'bereit' || mem.dayWatch.date !== want) return;
        if (r.doc) mem.live.ein[want] = r.doc; else delete mem.live.ein[want];
        pushEin();
      }));
      mem.dayWatch.unsub = function () { unsubs.forEach(function (u) { try { u(); } catch (e) { /* egal */ } }); };
    }
    // Admin öffnet „Heute“ oder „Abrechnung“: einsammeln, dann alte Stände wegräumen; höchstens einmal pro Stunde und Besuch
    function maybeCleanup() {
      if (mem.demo || !state.caps.isAdmin || !mayWrite(state) || state.screen !== 'admin' || (state.adminTab !== 'heute' && state.adminTab !== 'abrechnung')) return;
      if (Date.now() - mem.cleanAt < 3600000) return;
      mem.cleanAt = Date.now();
      refreshLedger().then(function () { return cleanupOld(); }).catch(function () { /* egal */ });
    }
    function dayEntered() { syncDayWatch(); syncLedgerWatch(); maybeCleanup(); }
    function setDay(dateISO) {
      if (mem.demo || !/^\d{4}-\d{2}-\d{2}$/.test(dateISO || '') || dateISO === state.dayDate) return;
      commit([], function (s) { s.dayDate = dateISO; }, true);
      syncDayWatch();
    }
    // Admin: einsammeln und alte Stände (Tagesstände, Übergaben, Listen) löschen -> Anzahl gelöschter Tagesstände
    function cleanupStatus() {
      if (mem.demo || !state.caps.isAdmin || !mayWrite(state)) return Promise.resolve(0);
      mem.cleanAt = Date.now();
      return cleanupOld();
    }

    // Admin: den Tagesstand einer Tour löschen -> Promise<boolean>. Die Zeile verschwindet über den Tages-Listener.
    async function removeStatus(date, tourKey) {
      if (mem.demo || !state.caps.isAdmin || !mayWrite(state) || !date || !tourKey) return false;
      var r = await P.status.remove(date + '_' + tourKey);
      return !!(r && r.ok);
    }

    // ---------- Tourenliste (nur Admin) ----------
    // patch: { list:[{ name, days, driver:{ '0'..'6': fahrerId } }], alarm:'HH:MM', autoOffer:bool } -> Promise<boolean> (true = in der Datenbank).
    // Ein Schreibvorgang je Aufruf. Fehlt bei einer Tour `driver`, bleibt der bisherige Stammfahrer.
    async function saveTourList(patch) {
      if (mem.demo || !state.caps.isAdmin) return false;
      patch = patch || {};
      var cur = state.tourList || { list: [], alarm: M.DEFAULT_ALARM, autoOffer: true };
      var curBy = {};
      cur.list.forEach(function (t) { curBy[t.key] = t; });
      var list = (Array.isArray(patch.list) ? patch.list : cur.list).map(function (t) {
        if (!t || t.driver !== undefined) return t;
        var old = curBy[M.normKey(t.name).slice(0, 80)];
        return old && old.driver ? Object.assign({}, t, { driver: old.driver }) : t;
      });
      var next = M.normTourList({
        list: list,
        alarm: 'alarm' in patch ? patch.alarm : cur.alarm,
        autoOffer: 'autoOffer' in patch ? !!patch.autoOffer : cur.autoOffer !== false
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

    // =====================================================================
    // Admin 1 (PLAN 11): Fahrer, Einteilung, Listen, Übergabe, Abrechnung
    // =====================================================================
    function byMap(list) { var o = {}; (list || []).forEach(function (x) { o[x.id] = x; }); return o; }
    function adminOk() { return !mem.demo && opts.platform !== false && !!state.caps.isAdmin && mayWrite(state); }
    function creatorName() { var f = me_().fahrer; return f ? f.name : M.str(state.settings.name); }
    function me_() { return App.sel.me(state); }
    function reasonOf(r) { return r && r.reason ? r.reason : 'error'; }
    // Ergebnis einer Übergabe-Änderung -> { ok, reason }
    function hvResult(r) {
      if (r.ok) return { ok: true, reason: '' };
      var x = r.reason;
      return { ok: false, reason: x === 'busy' ? 'busy' : x === 'refused' || x === 'not_allowed' ? 'refused' : x === 'demo' ? 'demo' : (x === 'gone' || x === 'taken' || x === 'state' || x === 'exists') ? x : 'error' };
    }
    function liveHandovers() { return Object.assign({}, mem.live.handDay, mem.live.handDev); }
    function liveLists() { return Object.assign({}, mem.live.listsFetched, mem.live.listsDay); }
    function pushHandovers() { if (!mem.demo) commit([], function (s) { s.handovers = liveHandovers(); }, true); }
    function pushLists() { if (!mem.demo) commit([], function (s) { s.lists = liveLists(); }, true); }
    function pushEin() { if (!mem.demo) commit([], function (s) { s.einteilung = Object.assign({}, mem.live.ein); }, true); }
    // lokal sofort sichtbar, bevor der Snapshot kommt
    function localHandover(id, doc) {
      if (doc) { var d = Object.assign({ id: id }, doc); mem.live.handDev[id] = d; if (mem.live.handDay[id]) mem.live.handDay[id] = d; }
      else { delete mem.live.handDev[id]; delete mem.live.handDay[id]; }
      pushHandovers();
    }
    function handoverId(date, tourKey) { return date + '_' + tourKey; }
    function tourOfList(tourKey) {
      var l = (state.tourList && state.tourList.list) || [];
      return l.filter(function (t) { return t.key === tourKey; })[0] || null;
    }
    function logEntry(what, now) { return { at: now || Date.now(), by: creatorName() || 'Admin', what: what }; }
    function addLog(cur, what, now) { return (cur.log || []).concat([logEntry(what, now)]).slice(-20); }
    function statusFor(date, tourKey) {
      var list = date === M.todayISO() ? mem.todayStatus : [];
      return list.filter(function (x) { return x.tourKey === tourKey; })[0] || null;
    }
    // neue Übergabe für eine Tour; cause/penalty/bonus nach der Lage
    function blankHandover(date, tourKey, st, now, extra) {
      var t = tourOfList(tourKey), pl = App.sel.plan(state, date)[tourKey] || { fahrerId: '', name: '' };
      var tl = state.tourList, today = M.todayISO(new Date(now)), late = date === today && alarmReached(tl, now) && !statusFor(date, tourKey);
      var h = {
        date: date, tourKey: tourKey, title: t ? t.name : tourKey, state: st, cause: late ? 'nicht_erschienen' : 'admin', reason: '', note: '',
        from: pl.fahrerId, fromName: pl.name, fromUid: '', to: '', toName: '', toUid: '', penalty: late, bonus: date === today, auto: false,
        createdAt: now, updatedAt: now, takenAt: null, log: [logEntry(st === 'vergeben' ? 'vergeben' : 'ausgeschrieben', now)]
      };
      return Object.assign(h, extra || {});
    }
    function alarmReached(tl, now) {
      var am = alarmMinutes(tl && tl.alarm), d = new Date(now);
      return am != null && d.getHours() * 60 + d.getMinutes() >= am;
    }

    // ---------- Fahrer ----------
    // Spiegel des eigenen Satzes nach auszug/<uid>; ein Fehler hier lässt das Speichern nicht scheitern
    async function mirrorRate(uid, rate) {
      try { var r = await P.auszug.setRate(uid, rate || null); return !!(r && r.ok); } catch (e) { return false; }
    }
    // p: { list, phones, rates, mirror:[fahrerId] } ; rates: { [fahrerId]: {perPiece,minPerTour}|null }
    async function saveTeam(p) {
      if (!adminOk()) return false;
      p = p || {};
      var ok = true, cur = state.team || { list: [] }, by = state.settings.name || '';
      var next = M.normTeam({ list: Array.isArray(p.list) ? p.list : cur.list, updatedAt: Date.now(), by: by });
      var rates = Object.assign({}, state.rates || {});
      if (Array.isArray(p.list)) ok = (await P.team.save(next)) && ok;
      var hasPhones = p.phones && typeof p.phones === 'object', hasRates = p.rates && typeof p.rates === 'object';
      if (hasPhones || hasRates) {
        var ids = {}, src = {}, rsrc = {};
        next.list.forEach(function (f) { ids[f.id] = true; });
        var pho = hasPhones ? p.phones : (state.phones || {});
        Object.keys(pho).forEach(function (k) { if (ids[k]) src[k] = pho[k]; });
        if (hasRates) rates = Object.assign({}, rates, p.rates);
        Object.keys(rates).forEach(function (k) { if (ids[k]) rsrc[k] = rates[k]; });
        var saved = M.normPhones({ phones: src, rates: rsrc, updatedAt: Date.now(), by: by });
        rates = saved.rates;
        ok = (await P.phones.save(saved)) && ok;
      }
      if (ok && Array.isArray(p.list)) {
        // gespiegelt wird, was sich geändert hat: neue Verknüpfung, gelöste Verknüpfung, ausdrücklich genannte Fahrer
        var mir = Array.isArray(p.mirror) ? p.mirror : [], uids = {}, todo = [];
        cur.list.concat(next.list).forEach(function (f) { if (f.uid) uids[f.uid] = true; });
        Object.keys(uids).forEach(function (uid) {
          var f = M.fahrerByUid(next, uid), old = M.fahrerByUid(cur, uid);
          if (!f) todo.push([uid, null]);
          else if (mir.indexOf(f.id) >= 0 || !old || old.id !== f.id) todo.push([uid, rates[f.id] || null]);
        });
        for (var i = 0; i < todo.length; i++) await mirrorRate(todo[i][0], todo[i][1]);
      }
      return !!ok;
    }
    async function confirmClaim(uid, fahrerId) {
      if (!adminOk() || !uid) return false;
      var cur = state.team;
      if (!cur || !M.fahrerById(cur, fahrerId)) return false;
      var list = cur.list.map(function (f) {
        var x = Object.assign({}, f);
        if (x.uid === uid) x.uid = '';
        if (x.id === fahrerId) x.uid = uid;
        return x;
      });
      var ok = await P.team.save(M.normTeam({ list: list, updatedAt: Date.now(), by: state.settings.name || '' }));
      if (!ok) return false;
      var rt = (state.rates || {})[fahrerId];
      if (rt) await mirrorRate(uid, rt);
      var r = await P.claims.remove(uid);
      return !!r.ok;
    }
    async function rejectClaim(uid) {
      if (!adminOk() || !uid) return false;
      var r = await P.claims.remove(uid);
      return !!r.ok;
    }
    // Fahrer: „Ich bin …“ -> Promise<boolean>
    async function claimDriver(fahrerId) {
      if (mem.demo || opts.platform === false) return false;
      var m = me_(), uid = state.caps.userId || '', f = M.fahrerById(state.team, fahrerId);
      if (!m.canClaim || !f || !f.active || f.uid) return false;
      var r = await P.claims.set(uid, { fahrerId: f.id, name: M.str(state.settings.name), at: Date.now() });
      if (r.ok) { mem.live.myClaim = { fahrerId: f.id, at: Date.now() }; if (!mem.demo) commit([], function (s) { s.myClaim = mem.live.myClaim; }, true); }
      return !!r.ok;
    }
    // Ausnahme für einen Tag: { driver, reason, note } oder null (entfernen) -> Promise<boolean>
    async function setException(date, tourKey, ex) {
      if (!adminOk() || !M.isISO(date) || !tourKey) return false;
      if (ex && ex.driver && !M.fahrerById(state.team, ex.driver)) return false;
      var r = await P.einteilung.setTour(date, tourKey, ex ? M.normException(ex) : null, state.settings.name || '');
      return !!r.ok;
    }

    // ---------- Zentrale Listen ----------
    function listDoc(tour, date, tourKey, problems) {
      return {
        date: date, tourKey: tourKey, title: M.str(tour.title), problems: problems || [], by: M.str(state.settings.name), at: Date.now(),
        tour: {
          title: tour.title, date: date, depot: tour.depot, km: tour.km, partner: tour.partner,
          totals: (tour.totals || []).map(function (t) { return { name: t.name, qty: t.qty }; }),
          stops: tour.stops.map(function (x) {
            return { no: x.no, address: x.address, plz: x.plz, city: x.city, name: x.name, note: x.note, marks: x.marks, items: x.items.map(function (i) { return { name: i.name, qty: i.qty }; }) };
          })
        }
      };
    }
    // PDFs lokal lesen (ohne Claude, lenient) und ablegen -> Promise<[{ name, ok, date, tourKey, title, stops, pieces, problems, replaced, reason }]>
    async function uploadLists(files) {
      if (mem.demo) return [];
      var out = [], arr = Array.prototype.slice.call(files || []);
      for (var i = 0; i < arr.length; i++) {
        var f = arr[i], name = f.name || '';
        var r = { name: name, ok: false, date: '', tourKey: '', title: '', stops: 0, pieces: 0, problems: [], replaced: false, reason: '' };
        out.push(r);
        if (!adminOk()) { r.reason = 'forbidden'; continue; }
        if (!(f.type === 'application/pdf' || /\.pdf$/i.test(name))) { r.reason = 'not_pdf'; continue; }
        var local;
        try { local = await X.readPdfLocal([f], { lenient: true }); } catch (e) { local = { ok: false, tour: null, problems: [] }; }
        r.problems = ((local && local.problems) || []).slice(0, 10);
        if (!local || !local.tour || !local.tour.stops.length) { r.reason = 'no_tour'; continue; }
        var tour = local.tour, date = M.isISO(tour.date) ? tour.date : M.todayISO(), key = M.normKey(tour.title).slice(0, 80);
        if (!key) { r.reason = 'no_tour'; continue; }
        var doc = listDoc(tour, date, key, r.problems), id = handoverId(date, key);
        r.date = date; r.tourKey = key; r.title = M.str(tour.title); r.stops = tour.stops.length; r.pieces = M.tourPieces(tour);
        var w = await P.listen.save(id, doc);
        if (w.ok) {
          r.ok = true; r.replaced = !!w.replaced;
          mem.live.listsFetched[id] = Object.assign({ id: id }, M.normListe(doc, id)); pushLists();
        } else r.reason = w.reason === 'too_big' ? 'too_big' : (w.reason === 'refused' || w.reason === 'not_allowed') ? 'forbidden' : 'write';
      }
      return out;
    }
    async function removeList(id) {
      if (!adminOk() || !id) return false;
      var r = await P.listen.remove(id);
      if (r.ok) { delete mem.live.listsFetched[id]; delete mem.live.listsDay[id]; pushLists(); }
      return !!r.ok;
    }
    // eine zentrale Liste einmal holen (für Pop-up und Übernahme) -> { list: Liste|null, error }
    function fetchList(id) {
      if (state.lists[id]) return Promise.resolve({ list: state.lists[id], error: false });
      if (mem.listFetch[id]) return mem.listFetch[id];
      mem.listFetch[id] = P.listen.get(id).then(function (r) {
        delete mem.listFetch[id];
        if (r.ok && r.doc) { mem.live.listsFetched[id] = Object.assign({ id: id }, r.doc); pushLists(); return { list: mem.live.listsFetched[id], error: false }; }
        return { list: null, error: !r.ok };
      }, function () { delete mem.listFetch[id]; return { list: null, error: true }; });
      return mem.listFetch[id];
    }
    // Pop-up und Übernahme zeigen Stopps und Stück: die Liste je Übergabe einmal im Hintergrund holen
    function wantListFor(list) {
      if (mem.demo || opts.platform === false || !mayWrite(state)) return;
      list.forEach(function (h) { if (!state.lists[h.id] && !mem.listTried[h.id]) { mem.listTried[h.id] = true; fetchList(h.id); } });
    }

    // ---------- Übergabe ----------
    // Fahrer gibt eine Tour ab: { date, tourKey, reason, note } -> Promise<{ ok, reason, id }>
    async function giveAwayTour(p) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (opts.platform === false || !mayWrite(state)) return { ok: false, reason: 'forbidden' };
      p = p || {};
      var now = Date.now(), today = M.todayISO(new Date(now)), date = M.isISO(p.date) ? p.date : today;
      if (date < today || !tourOfList(p.tourKey)) return { ok: false, reason: date < today ? 'invalid' : 'no_tour' };
      var f = me_().fahrer, id = handoverId(date, p.tourKey), t = tourOfList(p.tourKey);
      var doc = {
        date: date, tourKey: p.tourKey, title: t.name, state: 'offen', cause: 'abgabe', reason: p.reason, note: p.note,
        from: f ? f.id : '', fromName: f ? f.name : M.str(state.settings.name), fromUid: state.caps.userId || '',
        penalty: false, bonus: date === today, auto: false, createdAt: now, updatedAt: now, takenAt: null, log: [logEntry('abgegeben', now)]
      };
      var r = await P.handover.mutate(id, function (cur) { return cur ? { skip: 'exists' } : { doc: doc }; }, { holder: mem.holder });
      if (r.ok && r.doc) localHandover(id, r.doc);
      var res = hvResult(r); res.id = id;
      return res;
    }
    // Zurückziehen, solange die Übergabe noch „offen“ ist
    async function withdrawGiveAway(id) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (opts.platform === false || !mayWrite(state)) return { ok: false, reason: 'forbidden' };
      var r = await P.handover.mutate(id, function (cur) {
        if (!cur) return { skip: 'gone' };
        return cur.state === 'offen' && cur.cause === 'abgabe' && isMineHv(cur) ? { del: true } : { skip: 'state' };
      }, { holder: mem.holder });
      if (r.ok) localHandover(id, null);
      return hvResult(r);
    }
    function isMineHv(h) { var f = me_().fahrer, uid = state.caps.userId || ''; return (!!f && h.from === f.id) || (!!uid && h.fromUid === uid); }
    // Fahrer übernimmt eine ausgeschriebene Tour. Bei Erfolg wird die Liste (falls zentral) gleich geladen: { ok, reason, load }
    async function acceptOffer(id) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (opts.platform === false || !mayWrite(state)) return { ok: false, reason: 'refused' };
      var f = me_().fahrer, uid = state.caps.userId || '', name = f ? f.name : M.str(state.settings.name), now = Date.now();
      var r = await P.handover.mutate(id, function (cur) {
        if (!cur) return { skip: 'gone' };
        if (cur.state !== 'ausgeschrieben' || cur.to || cur.toUid) return { skip: 'taken' };
        return { doc: Object.assign({}, cur, { state: 'vergeben', to: f ? f.id : '', toName: name, toUid: uid, takenAt: now, updatedAt: now, log: addLog(cur, 'übernommen von ' + name, now) }) };
      }, { holder: mem.holder });
      if (!r.ok) {
        var x = r.reason === 'busy' || r.reason === 'taken' ? 'taken' : r.reason === 'gone' ? 'gone' : (r.reason === 'refused' || r.reason === 'not_allowed') ? 'refused' : 'error';
        return { ok: false, reason: x };
      }
      localHandover(id, r.doc);
      var load = await loadTakeover(id);
      return { ok: true, reason: '', load: load };
    }
    // dieses Gerät merkt sich: nicht mehr fragen (bis zum nächsten Tag)
    function dismissOffer(id) {
      if (!id) return;
      commit([], function (s) { s.offerDismissed = Object.assign({}, s.offerDismissed, (function () { var o = {}; o[id] = true; return o; })()); });
    }
    // Liste der übernommenen Tour als aktuelle Tour laden (Bildschirm Prüfen) -> Promise<{ ok, reason }>
    async function loadTakeover(id) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      var h = state.handovers[id];
      var mine = App.sel.myTakeover(state);
      if (!h || h.state !== 'vergeben') return { ok: false, reason: 'gone' };
      if (!mine || mine.handover.id !== id) return { ok: false, reason: 'forbidden' };
      var t = state.tour;
      if (t && t.takeover && t.takeover.id === id) return { ok: true, reason: '' };
      if (t && !t.sample && t.phase !== 'fertig' && !t.finishedAt) return { ok: false, reason: 'busy' };
      var fl = await fetchList(id);
      if (!fl.list) return { ok: false, reason: fl.error ? 'error' : 'no_list' };
      var list = fl.list;
      if (state.tour && !state.tour.sample && state.tour.phase !== 'fertig' && !state.tour.finishedAt) return { ok: false, reason: 'busy' };
      var L = list.tour, tour = M.newTour({
        title: L.title, date: L.date || M.todayISO(), depot: L.depot, km: L.km, partner: L.partner, totals: L.totals, stops: L.stops,
        readBy: 'pdf', statusDate: M.todayISO()
      });
      tour.takeover = { id: id, from: h.from, fromName: h.fromName };
      if (state.tour) discardTour(); // beendete Tour (oder Beispiel-Tour) zuerst ins Fahrtenbuch
      commit(['import'], function (s) { resetImport(s); s.tour = tour; s.screen = 'pruefen'; });
      return { ok: true, reason: '' };
    }
    // ---- Admin ----
    function adminHv(fn) {
      if (mem.demo) return Promise.resolve({ ok: false, reason: 'demo' });
      if (!adminOk()) return Promise.resolve({ ok: false, reason: 'forbidden' });
      return fn();
    }
    async function runHv(id, fn) {
      var r = await P.handover.mutate(id, fn, { holder: mem.holder });
      if (r.ok) localHandover(id, r.deleted ? null : r.doc);
      return r;
    }
    function offerTour(date, tourKey) {
      return adminHv(async function () {
        if (!M.isISO(date) || !tourKey) return { ok: false, reason: 'invalid' };
        var now = Date.now(), id = handoverId(date, tourKey);
        var r = await runHv(id, function (cur) {
          if (!cur) return { doc: blankHandover(date, tourKey, 'ausgeschrieben', now) };
          if (cur.state === 'ausgeschrieben') return { skip: 'already' };
          if (cur.state === 'vergeben') return { skip: 'state' };
          return { doc: Object.assign({}, cur, { state: 'ausgeschrieben', updatedAt: now, log: addLog(cur, 'ausgeschrieben', now) }) };
        });
        return r.reason === 'already' ? { ok: true, reason: '' } : hvResult(r);
      });
    }
    function assignTour(date, tourKey, fahrerId) {
      return adminHv(async function () {
        var f = M.fahrerById(state.team, fahrerId);
        if (!M.isISO(date) || !tourKey) return { ok: false, reason: 'invalid' };
        if (!f || !f.active) return { ok: false, reason: 'no_fahrer' };
        var now = Date.now(), id = handoverId(date, tourKey);
        var to = { state: 'vergeben', to: f.id, toName: f.name, toUid: f.uid, takenAt: now, updatedAt: now };
        var r = await runHv(id, function (cur) {
          if (!cur) return { doc: blankHandover(date, tourKey, 'vergeben', now, to) };
          return { doc: Object.assign({}, cur, to, { log: addLog(cur, 'vergeben an ' + f.name, now) }) };
        });
        return hvResult(r);
      });
    }
    // patch: { penalty, bonus, reason, note }
    function setHandover(id, patch) {
      return adminHv(async function () {
        patch = patch || {};
        var r = await runHv(id, function (cur) {
          if (!cur) return { skip: 'gone' };
          var next = Object.assign({}, cur, { updatedAt: Date.now() });
          if ('penalty' in patch) next.penalty = !!patch.penalty;
          if ('bonus' in patch) next.bonus = !!patch.bonus;
          if ('reason' in patch) next.reason = patch.reason;
          if ('note' in patch) next.note = patch.note;
          next.log = addLog(cur, 'geändert');
          return { doc: next };
        });
        return hvResult(r);
      });
    }
    // Übergabe löschen: der Soll-Fahrer fährt
    function cancelHandover(id) {
      return adminHv(async function () {
        var r = await runHv(id, function (cur) { return cur ? { del: true } : { skip: 'gone' }; });
        return r.reason === 'gone' ? { ok: true, reason: '' } : hvResult(r);
      });
    }

    // ---------- Automatisches Ausschreiben (PLAN 11.4) ----------
    function autoWritable() { return !mem.demo && opts.platform !== false && mayWrite(state) && (!!state.caps.isAdmin || state.caps.canWrite === true); }
    // Prüfung zur Alarmzeit; nowMs ist für Tests einstellbar. -> Promise<{ created:[id], offered:[id], removed:[id] }>
    async function autoCheck(nowMs) {
      var out = { created: [], offered: [], removed: [] };
      var now = nowMs == null ? Date.now() : nowMs, today = M.todayISO(new Date(now));
      if (!autoWritable() || mem.auto.running) return out;
      if (mem.loaded.status !== today || mem.loaded.hand !== today) return out; // erst, wenn der Server geantwortet hat
      var tl = state.tourList;
      if (!tl) return out;
      mem.auto.running = true;
      try {
        var hvs = liveHandovers(), stats = mem.todayStatus, own = myTourKey_();
        var present = {};
        stats.forEach(function (x) { present[x.tourKey] = true; });
        // Fahrer kommt doch: automatische, noch nicht vergebene Übergabe verschwindet
        var ids = Object.keys(hvs);
        for (var i = 0; i < ids.length; i++) {
          var h = hvs[ids[i]];
          if (h.date !== today || !h.auto || h.cause !== 'nicht_erschienen' || h.state !== 'ausgeschrieben' || h.to || !present[h.tourKey]) continue;
          if (!state.caps.isAdmin && h.tourKey !== own) continue;
          var rm = await P.handover.mutate(h.id || ids[i], function (cur) {
            return cur && cur.auto && cur.cause === 'nicht_erschienen' && cur.state === 'ausgeschrieben' && !cur.to ? { del: true } : { skip: 'changed' };
          }, { holder: mem.holder });
          if (rm.ok) { out.removed.push(ids[i]); localHandover(ids[i], null); }
        }
        if (tl.autoOffer === false || !alarmReached(tl, now)) return out;
        hvs = liveHandovers();
        // offene Abgaben von heute werden ausgeschrieben
        ids = Object.keys(hvs);
        for (var j = 0; j < ids.length; j++) {
          var o = hvs[ids[j]];
          if (o.date !== today || o.state !== 'offen') continue;
          var of = await P.handover.mutate(ids[j], function (cur) {
            return cur && cur.state === 'offen' ? { doc: Object.assign({}, cur, { state: 'ausgeschrieben', auto: true, updatedAt: now, log: addLog(cur, 'automatisch ausgeschrieben', now) }) } : { skip: 'changed' };
          }, { holder: mem.holder });
          if (of.ok) { out.offered.push(ids[j]); localHandover(ids[j], of.doc); }
        }
        // Touren, die heute fahren sollen, aber weder einen Tagesstand noch eine Übergabe haben
        var pl = App.sel.plan(state, today), wd = M.weekdayOf(today);
        for (var k = 0; k < tl.list.length; k++) {
          var t = tl.list[k], id = handoverId(today, t.key);
          if (t.days.indexOf(wd) < 0 || present[t.key] || hvs[id] || mem.auto.done[id]) continue;
          var p = pl[t.key] || { fahrerId: '', name: '' };
          // Nur Touren, deren Soll-Fahrer mit einem Konto verknüpft ist: Nur dann heißt „kein Tagesstand“ wirklich „nicht da“.
          // Fahrer ohne Konto oder ohne Schreibrecht melden nie einen Stand und würden sonst jeden Morgen ausgeschrieben.
          var pf = p.fahrerId ? M.fahrerById(state.team, p.fahrerId) : null;
          if (!pf || !pf.uid) continue;
          var doc = {
            date: today, tourKey: t.key, title: t.name, state: 'ausgeschrieben', cause: 'nicht_erschienen', reason: '', note: '',
            from: p.fahrerId, fromName: p.name, fromUid: '', to: '', toName: '', toUid: '', penalty: true, bonus: true, auto: true,
            createdAt: now, updatedAt: now, takenAt: null, log: [{ at: now, by: 'automatisch', what: 'ausgeschrieben (nicht erschienen)' }]
          };
          var cr = await P.handover.mutate(id, function (cur) { return cur ? { skip: 'exists' } : { doc: doc }; }, { holder: mem.holder });
          if (cr.ok) { out.created.push(id); mem.auto.done[id] = true; localHandover(id, cr.doc); }
          else if (cr.reason === 'exists') mem.auto.done[id] = true;
          else if (cr.reason === 'refused' || cr.reason === 'not_allowed') mem.auto.done[id] = true;
        }
      } finally { mem.auto.running = false; }
      return out;
    }
    function myTourKey_() { return M.normKey(state.tour && !state.tour.sample ? state.tour.title : '').slice(0, 80); }
    function scheduleAuto() {
      if (opts.autoCheck === false || mem.autoSched || mem.demo) return;
      mem.autoSched = setTimeout(function () { mem.autoSched = null; autoCheck(); }, 0);
      if (mem.autoSched && mem.autoSched.unref) mem.autoSched.unref();
    }
    function startTick() {
      if (mem.tick || opts.autoCheck === false || opts.platform === false || typeof setInterval !== 'function') return;
      mem.tick = setInterval(function () {
        if (typeof document !== 'undefined' && document.visibilityState && document.visibilityState !== 'visible') return;
        syncDeviceWatch(); autoCheck();
      }, opts.autoInterval || 60000);
      if (mem.tick && mem.tick.unref) mem.tick.unref();
    }

    // ---------- Abonnements je Gerät (nur aus dem Zustand heraus, nie aus dem Rendern) ----------
    function stopDevice() { mem.dev.unsubs.forEach(function (u) { try { u(); } catch (e) { /* egal */ } }); mem.dev = { key: '', unsubs: [] }; }
    function syncDeviceWatch() {
      if (mem.demo || opts.platform === false) return;
      var c = state.caps;
      if (!(c.ready && c.db)) return;
      var today = M.todayISO(), uid = c.userId || '', writer = mayWrite(state);
      var key = [today, uid, writer ? 'w' : '-', c.isAdmin ? 'a' : '-'].join('|');
      if (key === mem.dev.key) return;
      stopDevice(); mem.dev.key = key;
      var subs = mem.dev.unsubs;
      // eigene Abrechnungen: auch Leser ohne Schreibrecht
      if (uid) subs.push(P.auszug.watch(uid, function (r) {
        if (r.state !== 'bereit') return;
        mem.live.statement = r.doc && (Object.keys(r.doc.months).length || r.doc.rate) ? r.doc : null;
        if (!mem.demo) commit([], function (s) { s.statement = mem.live.statement; }, true);
      }));
      if (!writer) return;
      if (uid) subs.push(P.claims.watchOwn(uid, function (r) {
        if (r.state !== 'bereit') return;
        mem.live.myClaim = r.doc ? { fahrerId: r.doc.fahrerId, at: r.doc.at } : null;
        if (!mem.demo) commit([], function (s) { s.myClaim = mem.live.myClaim; }, true);
      }));
      if (c.isAdmin) subs.push(P.claims.watchAll(function (r) {
        if (r.state !== 'bereit') return;
        mem.live.claims = r.list.slice().sort(function (a, b) { return a.at - b.at; });
        if (!mem.demo) commit([], function (s) { s.claims = mem.live.claims; }, true);
      }));
      subs.push(P.handover.watchFrom(today, function (r) {
        if (r.state !== 'bereit') return;
        mem.live.handDev = byMap(r.list);
        if (!r.fromCache) mem.loaded.hand = today;
        pushHandovers(); wantListFor(openOffersNow()); scheduleAuto();
      }));
      subs.push(P.status.watchToday(today, function (r) {
        if (r.state !== 'bereit') return;
        mem.todayStatus = r.list;
        if (!r.fromCache) mem.loaded.status = today;
        scheduleAuto();
      }));
      subs.push(P.einteilung.watch(today, function (r) {
        if (r.state !== 'bereit') return;
        if (r.doc) mem.live.ein[today] = r.doc; else delete mem.live.ein[today];
        pushEin();
      }));
    }
    function openOffersNow() {
      return App.sel.openOffers(state).concat(App.sel.myTakeover(state) ? [App.sel.myTakeover(state).handover] : []);
    }

    // ---------- Abrechnung ----------
    // Tagesstände, Übergaben und Listen eines Zeitraums holen -> { rows, status, handovers, lists, months } oder null (bei Lesefehler)
    async function collect(from, to) {
      var rs = await Promise.all([P.status.range(from, to), P.handover.range(from, to), P.einteilung.range(from)]);
      if (!rs[0].ok || !rs[1].ok) return null;
      var hv = {}; rs[1].list.forEach(function (h) { hv[h.id] = h; });
      var ein = Object.assign({}, state.einteilung);
      if (rs[2].ok) rs[2].list.forEach(function (e) { if (e.date) ein[e.date] = e; });
      var lists = Object.assign({}, state.lists), need = {};
      rs[0].list.forEach(function (x) { if (!(x.pieces > 0)) need[x.date + '_' + x.tourKey] = true; });
      var seen = {}; rs[0].list.forEach(function (x) { seen[x.date + '_' + x.tourKey] = true; });
      Object.keys(hv).forEach(function (id) { if (hv[id].state === 'vergeben' && !seen[id]) need[id] = true; });
      var ids = Object.keys(need).filter(function (id) { return !lists[id]; });
      for (var i = 0; i < ids.length; i++) {
        var g = await P.listen.get(ids[i]);
        if (!g.ok) return null;
        if (g.doc) lists[ids[i]] = g.doc;
      }
      var rows = M.harvestRows({ status: rs[0].list, handovers: hv, lists: lists, team: state.team, tourList: state.tourList, einteilung: ein });
      return { rows: rows, status: rs[0].list, handovers: hv };
    }
    // Zeilen je Monat ins Monatsbuch schreiben (ein Schreibvorgang je Monat, nur bei Änderung) -> { ok:{ 'JJJJ-MM':true }, months, rows }
    async function writeRows(rows, monthsWanted) {
      var byMonth = {}, res = { ok: {}, months: 0, rows: 0 };
      Object.keys(rows).forEach(function (id) { var m = M.monthOf(rows[id].date); if (m) { (byMonth[m] = byMonth[m] || {})[id] = rows[id]; } });
      Object.keys(monthsWanted || {}).forEach(function (m) { if (!byMonth[m]) byMonth[m] = {}; });
      var ms = Object.keys(byMonth).sort();
      for (var i = 0; i < ms.length; i++) {
        var ym = ms[i], n = 0;
        if (!Object.keys(byMonth[ym]).length) { res.ok[ym] = true; continue; }
        var r = await P.ledger.update(ym, function (cur) {
          var m = M.mergeRows(cur, ym, byMonth[ym], state.settings.name || '', Date.now());
          n = m.rows;
          return m.changed || !cur ? m.ledger : null;
        });
        if (r.ok) {
          res.ok[ym] = true;
          if (r.changed) { res.months += 1; res.rows += n; setLedger(ym, r.doc); }
        }
      }
      return res;
    }
    function setLedger(ym, doc) {
      if (doc) mem.live.ledger[ym] = doc; else delete mem.live.ledger[ym];
      if (!mem.demo) commit([], function (s) { s.ledger = Object.assign({}, mem.live.ledger); }, true);
    }
    // Admin: letzte 14 Tage einsammeln -> Promise<{ months, rows }>
    function refreshLedger() {
      if (!adminOk()) return Promise.resolve({ months: 0, rows: 0 });
      if (mem.ledgerBusy) return mem.ledgerBusy;
      mem.ledgerBusy = (async function () {
        try {
          var since = M.addDays(M.todayISO(), -14);
          var c = await collect(since, '');
          if (!c) return { months: 0, rows: 0 };
          var w = await writeRows(c.rows, null);
          return { months: w.months, rows: w.rows };
        } catch (e) { return { months: 0, rows: 0 }; }
        finally { mem.ledgerBusy = null; }
      })();
      return mem.ledgerBusy;
    }
    // Admin: Tagesstände, Übergaben und Listen älter als 14 Tage löschen, erst nachdem ihr Monat eingesammelt ist -> Anzahl gelöschter Tagesstände
    async function cleanupOld() {
      if (!adminOk()) return 0;
      var cutoff = M.addDays(M.todayISO(), -P.status.STATUS_KEEP_DAYS);
      try {
        var c = await collect('', cutoff);
        if (!c) return 0;
        var lists = await P.listen.range('', cutoff);
        var wanted = {};
        c.status.forEach(function (x) { wanted[M.monthOf(x.date)] = true; });
        Object.keys(c.handovers).forEach(function (id) { wanted[M.monthOf(c.handovers[id].date)] = true; });
        if (lists.ok) lists.list.forEach(function (l) { wanted[M.monthOf(l.date)] = true; });
        var w = await writeRows(c.rows, wanted);
        var ok = {};
        Object.keys(w.ok).forEach(function (m) { if (wanted[m]) ok[m] = true; });
        var n = await P.status.cleanup(Date.now(), ok);
        await P.handover.cleanup(Date.now(), ok);
        await P.listen.cleanup(Date.now(), ok);
        return n;
      } catch (e) { return 0; }
    }
    function setBillingMonth(ym) {
      if (!M.isMonth(ym) || ym === state.billingMonth) return;
      commit([], function (s) { s.billingMonth = ym; }, true);
      syncLedgerWatch();
    }
    // ein Monatsbuch ändern: fn(book) ändert es. -> { ok, reason }; abgeschlossene Monate sind gesperrt
    async function ledgerEdit(ym, fn) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!adminOk()) return { ok: false, reason: 'forbidden' };
      if (!M.isMonth(ym)) return { ok: false, reason: 'invalid' };
      var closed = false, bad = '';
      var r = await P.ledger.update(ym, function (cur) {
        var book = cur || M.emptyLedger(ym);
        if (book.closed) { closed = true; return null; }
        var why = fn(book);
        if (why) { bad = why; return null; }
        book.updatedAt = Date.now(); book.by = state.settings.name || '';
        return book;
      });
      if (closed) return { ok: false, reason: 'closed' };
      if (bad) return { ok: false, reason: bad };
      if (!r.ok) return { ok: false, reason: r.reason === 'refused' ? 'refused' : r.reason === 'too_big' ? 'too_big' : 'error' };
      if (r.doc) setLedger(ym, r.doc);
      return { ok: true, reason: '' };
    }
    // row: { id?, date, tourKey|title, driver, pieces, stops, delivered, notDelivered, takeover } -> { ok, reason, id }
    async function saveLedgerRow(ym, row) {
      var n = M.normLedgerRow(Object.assign({}, row, { edited: true, guess: false }));
      if (!n.date || !n.tourKey || M.monthOf(n.date) !== ym) return { ok: false, reason: 'invalid', id: '' };
      var f = M.fahrerById(state.team, n.driver);
      if (f && !n.driverName) n.driverName = f.name;
      var id = (row && row.id) || M.rowKey(n);
      var r = await ledgerEdit(ym, function (book) {
        var old = book.days[id];
        if (old && !(row && row.source)) n.source = old.source;
        book.days[id] = n;
      });
      r.id = id;
      return r;
    }
    function removeLedgerRow(ym, id) { return ledgerEdit(ym, function (book) { delete book.days[id]; }); }
    function saveReklamation(ym, r) {
      var n = M.normReklamation(Object.assign({ at: Date.now(), by: state.settings.name || '' }, r));
      return ledgerEdit(ym, function (book) { book.reklamationen[n.id] = n; }).then(function (res) { res.id = n.id; return res; });
    }
    function removeReklamation(ym, id) { return ledgerEdit(ym, function (book) { delete book.reklamationen[id]; }); }
    function saveCorrection(ym, k) {
      var n = M.normKorrektur(Object.assign({ at: Date.now(), by: state.settings.name || '' }, k));
      return ledgerEdit(ym, function (book) { book.korrekturen[n.id] = n; }).then(function (res) { res.id = n.id; return res; });
    }
    function removeCorrection(ym, id) { return ledgerEdit(ym, function (book) { delete book.korrekturen[id]; }); }
    // Monat abschließen: Rechnung einfrieren und Auszüge der Fahrer mit Kennung schreiben -> { ok, reason, auszuege, failed }
    async function closeMonth(ym) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!adminOk()) return { ok: false, reason: 'forbidden' };
      if (!M.isMonth(ym)) return { ok: false, reason: 'invalid' };
      var bill = null, closed = false, now = Date.now(), ctx = App.sel.billingCtx(state, now);
      var r = await P.ledger.update(ym, function (cur) {
        var book = cur || M.emptyLedger(ym);
        if (book.closed) { closed = true; return null; }
        bill = M.billing(book, ctx);
        book.closed = true; book.closedAt = now; book.closedTotals = bill; book.updatedAt = now; book.by = state.settings.name || '';
        return book;
      });
      if (closed) return { ok: false, reason: 'closed' };
      if (!r.ok || !bill) return { ok: false, reason: r.reason === 'refused' ? 'refused' : 'error' };
      setLedger(ym, r.doc);
      var done = 0, failed = 0;
      for (var i = 0; i < bill.drivers.length; i++) {
        var d = bill.drivers[i], f = M.fahrerById(state.team, d.fahrerId);
        if (!f || !f.uid) continue;
        var w = await P.auszug.write(f.uid, ym, M.auszugFrom(d, ym, now));
        if (w.ok) done += 1; else failed += 1;
      }
      return { ok: true, reason: '', auszuege: done, failed: failed };
    }
    async function reopenMonth(ym) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!adminOk()) return { ok: false, reason: 'forbidden' };
      var r = await P.ledger.update(ym, function (cur) {
        if (!cur || !cur.closed) return null;
        var book = Object.assign({}, cur, { closed: false, closedAt: null, updatedAt: Date.now(), by: state.settings.name || '' });
        delete book.closedTotals;
        return book;
      });
      if (!r.ok) return { ok: false, reason: r.reason === 'refused' ? 'refused' : 'error' };
      if (r.doc) setLedger(ym, r.doc);
      return { ok: true, reason: '' };
    }
    // Tabelle über die Fähigkeit downloads anbieten -> { ok, reason } (reason 'unavailable': Oberfläche bietet „Tabelle kopieren“ an)
    async function exportCsv(ym) {
      if (mem.demo) return { ok: false, reason: 'demo' };
      if (!state.caps.isAdmin) return { ok: false, reason: 'forbidden' };
      if (!P.downloads.available()) return { ok: false, reason: 'unavailable' };
      return P.downloads.save({ filename: 'abrechnung-' + ym + '.csv', data: App.sel.billingCsv(state, ym) });
    }

    // ---------- Abonnement des Monatsbuchs (nur Admin, solange „Abrechnung“ offen ist) ----------
    function syncLedgerWatch() {
      if (mem.demo || opts.platform === false) return;
      var want = state.caps.isAdmin && state.caps.db && state.screen === 'admin' && state.adminTab === 'abrechnung' ? state.billingMonth : null;
      if (want === mem.ledgerWatch.ym) return;
      if (mem.ledgerWatch.unsub) { try { mem.ledgerWatch.unsub(); } catch (e) { /* egal */ } mem.ledgerWatch.unsub = null; }
      mem.ledgerWatch.ym = want;
      if (!want) { commit([], function (s) { s.ledgerState = 'aus'; }, true); return; }
      commit([], function (s) { s.ledgerState = 'laedt'; }, true);
      mem.ledgerWatch.unsub = P.ledger.watch(want, function (r) {
        if (mem.demo || mem.ledgerWatch.ym !== want) return;
        if (r.state === 'bereit') { if (r.doc) mem.live.ledger[want] = r.doc; else delete mem.live.ledger[want]; }
        commit([], function (s) { s.ledger = Object.assign({}, mem.live.ledger); s.ledgerState = r.state; }, true);
      });
    }

    // ---------- Führung (Vorführmodus) ----------
    // Während der Führung ändert sich nur der Arbeitsspeicher. Der echte Zustand wird gemerkt und beim Beenden
    // unverändert zurückgegeben; nur was von der Plattform kommt, wird frisch gelesen.
    var GUIDE_KEYS = ['screen', 'tour', 'adminTab', 'helps', 'products', 'central', 'reports', 'reportsState', 'history', 'guideView', 'lastTour', 'import', 'settings', 'caps', 'tourList', 'dayDate', 'dayStatus', 'dayStatusState',
    'team', 'phones', 'rates', 'claims', 'myClaim', 'einteilung', 'lists', 'handovers', 'offerDismissed', 'ledger', 'ledgerState', 'billingMonth', 'statement'];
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
          else if (k === 'billingMonth') { if (M.isMonth(v)) s.billingMonth = v; }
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
        next.team = P.team.get(); next.phones = (P.phones.get() || {}).phones || {}; next.rates = (P.phones.get() || {}).rates || {};
        next.claims = mem.live.claims; next.myClaim = mem.live.myClaim; next.einteilung = Object.assign({}, mem.live.ein);
        next.handovers = liveHandovers(); next.lists = liveLists(); next.statement = mem.live.statement; next.ledger = Object.assign({}, mem.live.ledger);
        var dw = P.status.day();
        next.dayStatus = mem.dayWatch.date && dw.date === mem.dayWatch.date ? dw.list : []; next.dayStatusState = mem.dayWatch.date ? dw.state : 'aus';
      }
      next.dayDate = saved.dayDate; next.billingMonth = saved.billingMonth; next.ledgerState = saved.ledgerState; next.offerDismissed = saved.offerDismissed;
      next.demo = false; next.guide = null; next.guideView = null;
      state = next;
      applyCaps(state.caps);
      flush();
      notify();
      if (state.screen === 'admin') dayEntered();
      scheduleAuto();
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
      markDone: markDone, markProblem: markProblem, reportStop: reportStop, withdrawReport: withdrawReport, markDelivered: markDelivered, adoptReport: adoptReport, reopen: reopen, undo: undo,
      finishTour: finishTour, discardTour: discardTour, cancelTour: cancelTour,
      markNav: markNav, startDriving: startDriving, markDoneNav: markDoneNav,
      retryReports: retryReports, resolveReport: resolveReport, removeReport: removeReport,
      setKm: setKm, removeHistory: removeHistory, setAdminTab: setAdminTab, adminLogin: adminLogin, adminLock: adminLock,
      saveHelp: saveHelp, createHelp: createHelp, addHelpPhoto: addHelpPhoto, removeHelpPhoto: removeHelpPhoto, addHelpVideo: addHelpVideo, removeHelpVideo: removeHelpVideo, removeHelp: removeHelp,
      saveProduct: saveProduct, addProductPhoto: addProductPhoto, removeProductPhoto: removeProductPhoto, removeProduct: removeProduct,
      saveCentral: saveCentral, saveTourList: saveTourList, addTourToList: addTourToList, setDay: setDay, cleanupStatus: cleanupStatus, removeStatus: removeStatus,
      // Admin 1 (PLAN 11)
      saveTeam: saveTeam, confirmClaim: confirmClaim, rejectClaim: rejectClaim, claimDriver: claimDriver, setException: setException,
      uploadLists: uploadLists, removeList: removeList,
      giveAwayTour: giveAwayTour, withdrawGiveAway: withdrawGiveAway, acceptOffer: acceptOffer, dismissOffer: dismissOffer, loadTakeover: loadTakeover,
      offerTour: offerTour, assignTour: assignTour, setHandover: setHandover, cancelHandover: cancelHandover,
      refreshLedger: refreshLedger, setBillingMonth: setBillingMonth, saveLedgerRow: saveLedgerRow, removeLedgerRow: removeLedgerRow,
      saveReklamation: saveReklamation, removeReklamation: removeReklamation, saveCorrection: saveCorrection, removeCorrection: removeCorrection,
      closeMonth: closeMonth, reopenMonth: reopenMonth, exportCsv: exportCsv,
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
      P.team.onChange(function (c) { if (!mem.demo) commit([], function (s) { s.team = c; }, true); });
      P.phones.onChange(function (c) { if (!mem.demo) commit([], function (s) { s.phones = (c && c.phones) || {}; s.rates = (c && c.rates) || {}; }, true); });
      P.reports.watch(function (r) { if (!mem.demo) commit([], function (s) { s.reports = r.list; s.reportsState = r.state; }, true); });
      // ein Speicher, der erst nach dem Erkunden entsteht, startet seine Abonnements sofort
      if (state.caps.ready) { syncDeviceWatch(); syncLedgerWatch(); startTick(); }
      Promise.resolve().then(function () { return P.probe(); }).catch(function () { /* egal */ });
    }
    if (opts.listeners !== false && typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
      if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pagehide', flush);
    }

    // _autoCheck(now?) für Tests: die Prüfung zur Alarmzeit ohne Timer -> Promise<{ created, offered, removed }>
    return { getState: getState, setState: setState, subscribe: subscribe, actions: actions, flush: flush, guideReal: guideReal, _mem: mem, _autoCheck: autoCheck };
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
