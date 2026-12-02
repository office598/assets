/* Frühtour – store.js
 * Zustand, Aktionen, Selektoren, Persistenz (localStorage 'fruehtour-v1'). Läuft auch in Node. */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});
  var M = App.model, P = App.platform, X = App.extract, MAPS = App.maps;

  var LS_KEY = 'fruehtour-v1';
  var SCREENS = ['start', 'einlesen', 'pruefen', 'packen', 'fahren', 'fertig', 'hilfen', 'einstellungen'];
  var TOUR_SCREENS = ['pruefen', 'packen', 'fahren', 'fertig'];
  var PHASES = ['pruefen', 'packen', 'fahren', 'fertig'];
  var HISTORY_MAX = 20;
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
  function navUrlTo(state, which) {
    var s = state.settings;
    var addr = which === 'home' ? (s.home && s.home.address) : (s.start && s.start.address);
    return MAPS.navUrlAddress(s.navApp, addr);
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
    return {
      index: index, count: count, from: from0 + 1, to: to0, stops: stops,
      url: open.length ? MAPS.etappeUrl(open, function (s) { return helpFor(state, s); }) : '',
      done: stops.filter(function (s) { return s.status !== 'open'; }).length,
      nextFrom: to0 < n ? to0 + 1 : null, total: stops.length, finished: open.length === 0
    };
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
    if (stop.isNew) parts.push('Neu auf der Liste.');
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
    var ll = loadList(tour), lc = ll.filter(function (r) { return r.checked; }).length;
    return {
      packed: packed, done: packed, total: lines, pct: lines ? Math.round(packed / lines * 100) : 0,
      stops: stops, stopsPacked: stopsPacked, loadTotal: ll.length, loadChecked: lc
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

  App.sel = {
    currentStop: currentStop, nextStop: nextStop, progress: progress,
    pieces: M.pieces, tourPieces: M.tourPieces, totalsCheck: M.totalsCheck, gaps: M.gaps,
    fullAddress: M.fullAddress, navUrl: navUrl, navUrlTo: navUrlTo, etappe: etappe, eta: eta,
    helpFor: helpFor, speakText: speakText, packProgress: packProgress, loadList: loadList, itemsText: M.itemsText
  };

  // =====================================================================
  // Store
  // =====================================================================
  function createStore(opts) {
    opts = opts || {};
    var storage = opts.storage || P.ls;
    var listeners = [];
    var persistTimer = null;
    var mem = { blobs: {}, results: {}, ctl: null, token: 0 };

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
      if (['google', 'apple', 'waze'].indexOf(s.settings.navApp) < 0) s.settings.navApp = 'google';
      if (o.tour && Array.isArray(o.tour.stops)) {
        var t = o.tour;
        t.history = Array.isArray(t.history) ? t.history : [];
        t.load = t.load && typeof t.load === 'object' ? t.load : {};
        t.totals = Array.isArray(t.totals) ? t.totals : [];
        t.suggesting = false; t.suggestError = '';
        t.mode = t.mode === 'etappen' ? 'etappen' : 'einzeln';
        if (PHASES.indexOf(t.phase) < 0) t.phase = 'pruefen';
        s.tour = t;
      }
      s.lastTour = o.lastTour || null;
      s.screen = SCREENS.indexOf(o.screen) >= 0 ? o.screen : 'start';
      if (TOUR_SCREENS.indexOf(s.screen) >= 0 && !s.tour) s.screen = 'start';
      return s;
    }

    var state = restore();
    if (opts.platform !== false) {
      try { P.helps.init(); } catch (e) { /* egal */ }
    }
    state.helps = P.helps.get();
    state.caps = Object.assign(M.defaultCaps(), P.caps());

    // ---------- Grundfunktionen ----------
    function getState() { return state; }
    function notify() { listeners.slice().forEach(function (fn) { try { fn(state); } catch (e) { /* egal */ } }); }
    function subscribe(fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    }
    function serialize() {
      var t = state.tour ? M.clone(state.tour) : null;
      if (t) { delete t.suggesting; delete t.suggestError; }
      return JSON.stringify({ v: 1, settings: state.settings, screen: state.screen, tour: t, lastTour: state.lastTour, savedAt: Date.now() });
    }
    function flush() {
      if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
      try { storage.set(LS_KEY, serialize()); } catch (e) { /* egal */ }
    }
    function schedulePersist() {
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
      mem.blobs = {}; mem.results = {};
    }
    function revoke(u) { try { if (u && typeof URL !== 'undefined' && u.indexOf('blob:') === 0) URL.revokeObjectURL(u); } catch (e) { /* egal */ } }

    // ---------- Einstellungen / Navigation ----------
    function setSettings(patch) {
      patch = patch || {};
      commit(['settings'], function (s) {
        var cur = s.settings;
        Object.keys(patch).forEach(function (k) {
          var v = patch[k];
          if ((k === 'start' || k === 'home' || k === 'deadline') && v && typeof v === 'object') cur[k] = Object.assign({}, cur[k], v);
          else cur[k] = v;
        });
        if (['google', 'apple', 'waze'].indexOf(cur.navApp) < 0) cur.navApp = 'google';
        if (['auto', 'light', 'dark'].indexOf(cur.theme) < 0) cur.theme = 'auto';
      });
    }
    function go(screen) {
      if (SCREENS.indexOf(screen) < 0) return;
      if (TOUR_SCREENS.indexOf(screen) >= 0 && !state.tour) screen = 'start';
      commit([], function (s) { s.screen = screen; });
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
        if (state.import.pages.length >= MAX_PAGES) { skipped += 1; problem = 'Mehr als ' + MAX_PAGES + ' Seiten gehen nicht auf einmal.'; continue; }
        if (isPdf) {
          setImport({ progress: 'PDF wird geöffnet …' });
          try {
            var r = await X.renderPdf(f);
            r.pages.forEach(function (pg) {
              if (state.import.pages.length >= MAX_PAGES) { skipped += 1; return; }
              addPage('pdf-page', pg.name, pg.blob); added += 1;
            });
            if (r.total > r.pages.length) problem = 'Mehr als ' + MAX_PAGES + ' Seiten gehen nicht auf einmal.';
          } catch (e) { skipped += 1; problem = 'Das PDF konnte nicht geöffnet werden.'; }
          setImport({ progress: '' });
        } else if (isImg) {
          addPage('image', name || 'Foto', f); added += 1;
        } else { skipped += 1; problem = problem || 'Nur Fotos, Bilder und PDF gehen.'; }
      }
      if (problem) setImport({ error: problem });
      return { added: added, skipped: skipped };
    }
    function importRemove(pageId) {
      var pg = state.import.pages.filter(function (p) { return p.id === pageId; })[0];
      if (!pg) return;
      revoke(pg.thumbUrl);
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
    async function runImport(tier, reset) {
      if (state.import.running) return;
      var pages = state.import.pages.slice();
      if (!pages.length) return;
      if (!P.ask.available()) { setImport({ error: X.errorText('not_granted') }); return; }
      if (reset) {
        mem.results = {};
        commit(['import'], function (s) { s.import.pages.forEach(function (p) { p.status = 'wartet'; p.found = 0; p.error = ''; }); }, true);
      }
      var token = (mem.token += 1);
      var ctl = new AbortController(); mem.ctl = ctl;
      var split = state.caps.maxImages >= 2;
      setImport({ running: true, error: '', progress: 'Seite 1 von ' + pages.length });
      var before = 0;
      for (var i = 0; i < pages.length; i++) {
        var pg = pages[i];
        if (mem.results[pg.id]) { before += mem.results[pg.id].stopps.length; setPage(pg.id, { status: 'fertig', found: mem.results[pg.id].stopps.length, error: '' }); continue; }
        if (token !== mem.token) return;
        var label = 'Seite ' + (i + 1) + ' von ' + pages.length;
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
              setImport({ progress: label + ' · ' + (before + c) + ' Stopps erkannt' });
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
          var text = e && e.code === 'gone' ? 'Das Foto ist nicht mehr im Speicher. Füge die Seite neu hinzu.'
            : e && e.code === 'unreadable' ? 'Das Bild konnte nicht geöffnet werden. Nimm die Seite neu auf oder wähle ein anderes Bild.'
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
        setImport({ running: false, progress: '', error: 'Auf den Seiten habe ich keine Stopps erkannt. Nimm die Liste näher und gerade auf, oder gib die Stopps von Hand ein.' });
        return;
      }
      var tour = X.toTour(merged, { tier: tier });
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
        setImport({ error: 'Die Fotos sind nicht mehr auf dem Gerät. Füge die Seiten nochmal hinzu, dann kann Claude genauer lesen.' });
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
      commit(['import'], function (s) { resetImport(s); s.tour = M.newTour({ title: 'Eigene Tour' }); s.screen = 'pruefen'; });
    }

    // ---------- Prüfen ----------
    var STOP_FIELDS = { no: 'int', address: 's', plz: 's', city: 's', name: 's', note: 's', isNew: 'b', unsure: 's', cut: 'b' };
    function clearSuggestion(t) { t.suggestion = null; }
    function updateStop(id, patch) {
      patch = patch || {};
      tourCommit(function (t) {
        var s = findStop(t, id);
        if (!s) return;
        Object.keys(patch).forEach(function (k) {
          var kind = STOP_FIELDS[k];
          if (!kind) return;
          s[k] = kind === 'int' ? M.toInt(patch[k], 0) : kind === 'b' ? !!patch[k] : M.str(patch[k]);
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
    function setPhase(phase) {
      if (PHASES.indexOf(phase) < 0) return;
      tourCommit(function (t, s) {
        t.phase = phase;
        s.screen = phase;
        if (phase === 'fahren') {
          if (!t.startedAt) t.startedAt = Date.now();
          if (t.mode === 'etappen' && t.etappeStart == null) t.etappeStart = firstOpenIndex(t);
        }
      });
    }
    function togglePacked(stopId, index) {
      tourCommit(function (t) {
        var s = findStop(t, stopId), it = s && s.items[index];
        if (it) it.packed = !it.packed;
      });
    }
    function packAll(stopId, value) {
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (s) s.items.forEach(function (it) { it.packed = value !== false; });
      });
    }
    function toggleLoad(key) {
      tourCommit(function (t) { if (t.load[key]) delete t.load[key]; else t.load[key] = true; });
    }

    // ---------- Fahren ----------
    function pushHistory(t, s, extra) {
      t.history.push(Object.assign({ stopId: s.id, status: s.status, doneAt: s.doneAt, problem: s.problem, etappeStart: t.etappeStart }, extra || {}));
      if (t.history.length > HISTORY_MAX) t.history.splice(0, t.history.length - HISTORY_MAX);
    }
    function markDone(stopId, now) {
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s || s.status === 'done') return;
        var started = !t.startedAt;
        pushHistory(t, s, { startedAtSet: started });
        s.status = 'done'; s.doneAt = now || Date.now(); s.problem = '';
        if (started) t.startedAt = s.doneAt;
      });
    }
    function markProblem(stopId, reason, now) {
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s) return;
        pushHistory(t, s, {});
        s.status = 'problem'; s.doneAt = now || Date.now(); s.problem = M.str(reason);
      });
    }
    function reopen(stopId) {
      tourCommit(function (t) {
        var s = findStop(t, stopId);
        if (!s || s.status === 'open') return;
        pushHistory(t, s, {});
        s.status = 'open'; s.doneAt = null; s.problem = '';
      });
    }
    function undo() {
      var restored = null;
      tourCommit(function (t) {
        var h = t.history.pop();
        if (!h) return;
        var s = findStop(t, h.stopId);
        if (!s) return;
        s.status = h.status; s.doneAt = h.doneAt; s.problem = h.problem;
        t.etappeStart = h.etappeStart;
        if (h.startedAtSet) t.startedAt = null;
        restored = s.id;
      });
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
    }
    function discardTour() {
      var t = state.tour;
      commit(['import'], function (s) {
        if (t && !t.sample) {
          var p = progress(t);
          s.lastTour = { date: t.date, title: t.title, stops: p.total, done: p.done, problems: p.problems, startedAt: t.startedAt, finishedAt: t.finishedAt || Date.now() };
        }
        s.tour = null; s.screen = 'start';
        resetImport(s);
      });
      if (t && t.sample) P.helps.dropSample();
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
      if (!key) return Promise.resolve(false);
      patch = patch || {};
      var cur = state.helps[key] || { text: '', code: '', navPoint: null, photos: [] };
      var next = Object.assign({}, cur);
      if ('text' in patch) next.text = String(patch.text == null ? '' : patch.text);
      if ('code' in patch) next.code = String(patch.code == null ? '' : patch.code);
      if ('navPoint' in patch) next.navPoint = cleanNavPoint(patch.navPoint);
      if (Array.isArray(patch.photos)) next.photos = patch.photos;
      if ('label' in patch && patch.label) next.label = String(patch.label).slice(0, 120);
      next.updatedAt = Date.now();
      next.by = state.settings.name || '';
      return P.helps.save(key, next);
    }
    async function addHelpPhoto(key, file, caption) {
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
      var cur = state.helps[key];
      if (!cur) return;
      var photo = cur.photos.filter(function (p) { return p.id === photoId; })[0];
      if (!photo) return;
      await saveHelp(key, { photos: cur.photos.filter(function (p) { return p.id !== photoId; }) });
      await P.photos.remove(photo);
    }
    async function removeHelp(key) {
      var cur = state.helps[key];
      if (!cur) return;
      var ps = cur.photos.slice();
      await P.helps.remove(key);
      for (var i = 0; i < ps.length; i++) await P.photos.remove(ps[i]);
    }

    function speak(text) { return P.speak(text); }
    function stopSpeaking() { return P.stopSpeaking(); }

    // alles lokal löschen (Einstellungen)
    function resetAll() {
      mem.token += 1;
      commit(['import'], function (s) { resetImport(s); });
      try { storage.del && storage.del(LS_KEY); } catch (e) { /* egal */ }
      P.helps.clearLocal();
      try { if (typeof indexedDB !== 'undefined') indexedDB.deleteDatabase('fruehtour'); } catch (e) { /* egal */ }
      if (persistTimer) { clearTimeout(persistTimer); persistTimer = null; }
      var fresh = M.defaultState();
      fresh.caps = Object.assign(M.defaultCaps(), P.caps());
      state = fresh;
      notify();
    }

    var actions = {
      setSettings: setSettings, go: go,
      importAdd: importAdd, importRemove: importRemove, importRun: importRun, importCancel: importCancel,
      reread: reread, loadSampleTour: loadSampleTour, newEmptyTour: newEmptyTour,
      updateStop: updateStop, addStop: addStop, removeStop: removeStop, moveStop: moveStop,
      setItem: setItem, addItem: addItem, removeItem: removeItem,
      suggestOrder: suggestOrder, applySuggestion: applySuggestion, dismissSuggestion: dismissSuggestion, resetOrder: resetOrder,
      setPhase: setPhase, togglePacked: togglePacked, packAll: packAll, toggleLoad: toggleLoad,
      markDone: markDone, markProblem: markProblem, reopen: reopen, undo: undo, setMode: setMode,
      startEtappe: startEtappe, finishTour: finishTour, discardTour: discardTour,
      saveHelp: saveHelp, addHelpPhoto: addHelpPhoto, removeHelpPhoto: removeHelpPhoto, removeHelp: removeHelp,
      speak: speak, stopSpeaking: stopSpeaking, resetAll: resetAll
    };

    // ---------- Plattform anbinden ----------
    if (opts.platform !== false) {
      P.onCaps(function (c) { commit([], function (s) { s.caps = Object.assign({}, M.defaultCaps(), c); }, true); });
      P.helps.onChange(function (map) { commit([], function (s) { s.helps = map; }, true); });
      Promise.resolve().then(function () { return P.probe(); }).catch(function () { /* egal */ });
    }
    if (opts.listeners !== false && typeof document !== 'undefined' && document.addEventListener) {
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); });
      if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('pagehide', flush);
    }

    return { getState: getState, setState: setState, subscribe: subscribe, actions: actions, flush: flush, _mem: mem };
  }

  // useStore: liefert den Zustand, rendert bei jeder Änderung neu (Hooks erst hier)
  function useStore() {
    var lib = App.lib;
    var st = lib.useState(0), force = st[1];
    var seen = App.store.getState();
    lib.useEffect(function () {
      var unsub = App.store.subscribe(function () { force(function (n) { return n + 1; }); });
      if (App.store.getState() !== seen) force(function (n) { return n + 1; });
      return unsub;
    }, []);
    return App.store.getState();
  }

  App.createStore = createStore;
  App.store = createStore({});
  App.actions = App.store.actions;
  App.useStore = useStore;
})();
