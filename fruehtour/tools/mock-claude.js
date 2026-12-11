/* Frühtour – mock-claude.js
 * Ersatz für window.claude NUR FÜR TESTS. Wird vom Test-Werkzeug vor den Seitenskripten eingespielt,
 * nie von index.html geladen. Alle Daten sind erfunden.
 *
 * Browser: Skript einbinden -> globalThis.claude ist gesetzt. Vorher optional:
 *   globalThis.__mockClaudeConfig = { off:['db','tts'], failNext:'rate_limited', delay:8,
 *     level:'owner'|'admin'|'interact'|'view', seed:{ 'produkte/kornspitz':{...}, 'config/app':{...}, 'meldungen/u_test':{...} },
 *     userId:'u_mock', can:true|false|null (überschreibt can('data.write')) }
 * Stufen: owner (Besitzer), admin (Bearbeiter), interact (Mitwirkende), view (von außen / nur lesen).
 * Regeln wie in PLAN 8.1: hilfen schreiben ab interact; produkte und config nur ab admin; status (Tagesstand der Touren) lesen und schreiben ab interact;
 * meldungen lesen/schreiben ab admin, das eigene Dokument meldungen/<userId> ab interact.
 * Admin 1 (PLAN 11): team und einteilung lesen alle (view), schreiben ab admin; intern, abrechnung nur admin; claims: admin, das eigene
 * Dokument claims/<userId> ab interact; listen lesen ab interact, schreiben ab admin; uebergabe lesen/schreiben ab interact;
 * auszug: admin, das eigene Dokument auszug/<userId> lesen alle (view), schreiben nur admin.
 * Weitere Einstellungen: failWrite:'abrechnung/' (Schreiben unter diesem Pfad scheitert vorübergehend), downloadError:'declined' (save lehnt mit diesem Code ab), off:['downloads'] schaltet die Fähigkeit ab.
 * acquire({ holder, ttlMs }) -> { acquired, expiresAt, holder } mit Ablauf (ttl 1 s bis 10 min); __mockClaude.clockSkew (ms) verschiebt die Uhr der Sperren.
 * Abgelehntes Schreiben: { code:'invalid_argument' }; nicht lesbare Dokumente erscheinen als nicht vorhanden.
 * Test-Hebel danach: globalThis.__mockClaude = { calls, spoken, db, rejected, writes, reset(), config, snapshots, downloads, leases, clockSkew }
 * Node: const m = require('./mock-claude.js') -> { DATA, pageAnswer(n), install(config) }
 */
(function () {
  'use strict';

  // ---------- erfundene Test-Liste (so, wie Claude sie aus den Bildern lesen soll) ----------
  var HEAD = { tour: '4412 Nordrunde Wallersee', datum: '04.12.26', partner: 'Mustermann Zustellservice', depot: 'Backstube Eugendorf Zone 2', km: 63 };
  // [nr, adresse, hinweis, name, plz, ort, neu, [[menge, artikel], ...]]
  var STOPS = [
    [1, 'Birkenstraße 4', 'Sackerl an Tür', 'Hofer, Maria', '5201', 'Seekirchen am Wallersee', false, [[9, 'Semmel'], [4, 'Salzstangerl'], [2, 'Breze']]],
    [2, 'Gartengasse 11a', 'Vor die Eingangstüre in Schachtel stellen, nicht klingeln', 'Winkler-Obermoser, Ingrid', '5201', 'Seekirchen am Wallersee', true, [[12, 'Semmel'], [6, 'Handsemmerl'], [4, 'Mohnweckerl'], [3, 'Vitalweckerl']]],
    [3, 'Römerweg 9', '', 'Eder, Johann', '5202', 'Neumarkt am Wallersee', false, [[2, 'Steinofenbrot 500 g'], [5, 'Kornweckerl'], [6, 'Salzstangerl']]],
    [4, 'Bachweg 3', 'Garageneinfahrt unten, auf Tonne mit rotem Deckel', 'Schwaiger, Anna Maria', '5203', 'Köstendorf', false, [[3, 'Buttercroissant'], [2, 'Krapfen'], [6, 'Semmel']]],
    [5, 'Pfarrgasse 15', '', 'Leitner, Franz', '5303', 'Thalgau', false, [[1, 'Kartoffelbrot 500 g'], [8, 'Semmel'], [2, 'Topfentascherl']]],
    [6, 'Ortsstraße 8', 'Sackerl an Tür', 'Kreuzberger, Veronika', '5303', 'Thalgau', false, [[14, 'Semmel'], [3, 'Breze'], [4, 'Handsemmerl'], [2, 'Mohnweckerl'], [3, 'Krapfen']]],
    [7, 'Haslacher Straße 30', '', 'Steiner, Peter', '5303', 'Thalgau', false, [[4, 'Kornweckerl'], [7, 'Semmel'], [2, 'Buttercroissant']]],
    [8, 'Sonnenweg 6', 'Sackerl an Tür', 'Buchner, Ludwig', '5321', 'Koppl', false, [[10, 'Semmel'], [5, 'Salzstangerl'], [4, 'Vitalweckerl']]],
    [9, 'Almweg 14', '', 'Schober, Renate', '5321', 'Koppl', false, [[1, 'Steinofenbrot 500 g'], [6, 'Handsemmerl']]],
    [10, 'Alte Poststraße 2', 'Hinter dem Haus links an der Hecke abstellen', 'Kofler, Gabriele', '5102', 'Anthering', false, [[6, 'Semmel'], [4, 'Breze'], [2, 'Krapfen'], [4, 'Mohnweckerl']]],
    [11, 'Weidenweg 21', '', 'Ruttensteiner, Georg', '5102', 'Anthering', false, [[6, 'Vitalweckerl'], [1, 'Kartoffelbrot 500 g']]]
  ];
  var ORDER = ['Semmel', 'Handsemmerl', 'Salzstangerl', 'Mohnweckerl', 'Vitalweckerl', 'Kornweckerl', 'Breze',
    'Buttercroissant', 'Krapfen', 'Steinofenbrot 500 g', 'Kartoffelbrot 500 g', 'Topfentascherl'];

  function stopObj(r, cut) {
    return {
      nr: r[0], adresse: r[1], hinweis: r[2], name: r[3], plz: r[4], ort: r[5], neu: r[6],
      artikel: cut ? [] : r[7].map(function (a) { return { menge: a[0], artikel: a[1] }; }),
      unsicher: '', abgeschnitten: !!cut
    };
  }
  function summen() {
    var sums = {};
    STOPS.forEach(function (r) { r[7].forEach(function (a) { sums[a[1]] = (sums[a[1]] || 0) + a[0]; }); });
    return ORDER.filter(function (n) { return sums[n]; }).map(function (n) { return { menge: sums[n], artikel: n }; });
  }
  // Seite 1: Stopps 1-7 (7 unten abgeschnitten) + Summenliste; Seite 2: Stopps 7-11
  function pageAnswer(n) {
    var a = { seite: n, tour: HEAD.tour, datum: HEAD.datum, partner: HEAD.partner, depot: HEAD.depot, km: HEAD.km };
    if (n === 1) {
      a.summen = summen();
      a.stopps = STOPS.slice(0, 7).map(function (r) { return stopObj(r, r[0] === 7); });
    } else {
      a.summen = [];
      a.stopps = STOPS.slice(6).map(function (r) { return stopObj(r, false); });
    }
    return a;
  }

  // ---------- Hilfsfunktionen ----------
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function hex32() { var s = ''; while (s.length < 32) s += Math.floor(Math.random() * 16).toString(16); return s; }

  var RANK = { view: 1, interact: 2, admin: 3, owner: 4 };
  function deepMerge(base, patch) {
    var out = Object.assign({}, base);
    Object.keys(patch).forEach(function (k) {
      var v = patch[k];
      if (v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) out[k] = deepMerge(out[k], v);
      else out[k] = v;
    });
    return out;
  }

  function makeDb(state) {
    var config = state.config;
    var docs = new Map();
    var listeners = [];
    function colOf(p) { return p.split('/').slice(0, -1).join('/'); }
    function idOf(p) { return p.split('/').pop(); }
    function level() { return RANK[config.level] ? config.level : 'owner'; }
    function me() { return config.userId == null ? 'u_mock' : config.userId; }
    // Regeln aus PLAN 8.1: { read, write } als Mindeststufe
    function rule(path) {
      var seg = path.split('/');
      var top = seg[0];
      if (top === 'produkte' || top === 'config') return { read: 1, write: 3 };
      if (top === 'status') return { read: 2, write: 2 }; // Tagesstand: lesen und schreiben ab Mitwirkende
      if (top === 'team' || top === 'einteilung') return { read: 1, write: 3 };
      if (top === 'intern' || top === 'abrechnung') return { read: 3, write: 3 };
      if (top === 'listen') return { read: 2, write: 3 };
      if (top === 'uebergabe') return { read: 2, write: 2 };
      if (top === 'claims') return seg[1] && seg[1] === me() ? { read: 2, write: 2 } : { read: 3, write: 3 };
      if (top === 'auszug') return seg[1] && seg[1] === me() ? { read: 1, write: 3 } : { read: 3, write: 3 };
      if (top === 'meldungen') {
        if (seg[1] && seg[1] === me()) return { read: 2, write: 2 };
        return { read: 3, write: 3 };
      }
      return { read: 1, write: 2 };
    }
    // wie auf der echten Plattform: Admins (Besitzer, Bearbeiter) lesen und schreiben alle Meldungen,
    // Mitwirkende nur das eigene Dokument (Regel meldungen/{self})
    function mayRead(path) { return RANK[level()] >= rule(path).read; }
    function mayWrite(path) { return RANK[level()] >= rule(path).write; }
    function reject(kind, path) {
      state.rejected.push({ kind: kind, path: path });
      return { code: 'invalid_argument', message: 'abgelehnt: ' + path };
    }
    // config.failWrite:'abrechnung/' lässt Schreibvorgänge unter diesem Pfad mit { code:'unavailable' } scheitern
    function failing(path) { return !!config.failWrite && path.indexOf(config.failWrite) === 0; }
    function accepted(kind, path) { state.writes.push({ kind: kind, path: path }); }
    function dataOf(path) { return mayRead(path) ? docs.get(path) : undefined; }
    function snapDoc(path) {
      var data = dataOf(path);
      var frozen = data ? Object.freeze(clone(data)) : undefined;
      return { id: idOf(path), exists: !!data, data: function () { return frozen; }, metadata: { fromCache: false, hasPendingWrites: false } };
    }
    function colSnap(col, last) {
      var paths = Array.from(docs.keys()).filter(function (p) { return colOf(p) === col && mayRead(p); }).sort();
      var ds = paths.map(snapDoc);
      var changes = [];
      var seen = {};
      ds.forEach(function (d, i) {
        seen[d.id] = true;
        var old = last && last[d.id];
        var now = JSON.stringify(d.data());
        if (!old) changes.push({ type: 'added', doc: d, oldIndex: -1, newIndex: i });
        else if (old !== now) changes.push({ type: 'modified', doc: d, oldIndex: i, newIndex: i });
      });
      if (last) Object.keys(last).forEach(function (id) {
        if (!seen[id]) changes.push({ type: 'removed', doc: { id: id, exists: true, data: function () { return {}; }, metadata: {} }, oldIndex: 0, newIndex: -1 });
      });
      var map = {};
      ds.forEach(function (d) { map[d.id] = JSON.stringify(d.data()); });
      return { snap: { docs: ds, size: ds.length, empty: !ds.length, docChanges: function () { return changes; }, metadata: { fromCache: false, hasPendingWrites: false } }, map: map };
    }
    function notify(path) {
      listeners.forEach(function (l) {
        if (l.type === 'doc' && l.path === path) setTimeout(function () { if (!l.dead) l.next(snapDoc(path)); }, 0);
        if (l.type === 'col' && l.col === colOf(path)) setTimeout(function () {
          if (l.dead) return;
          var r = colSnap(l.col, l.last); l.last = r.map; l.next(r.snap);
        }, 0);
      });
    }
    function count(path) { state.snapshots[path] = (state.snapshots[path] || 0) + 1; state.snapshotCount += 1; }
    function docRef(path) {
      return {
        id: idOf(path), path: path,
        get: function () { return Promise.resolve(snapDoc(path)); },
        set: function (data) {
          return wait(2).then(function () {
            if (failing(path)) throw { code: 'unavailable', message: 'Test: nicht erreichbar' };
            if (!mayWrite(path)) throw reject('set', path);
            docs.set(path, clone(data)); accepted('set', path); notify(path);
          });
        },
        update: function (data) {
          return wait(2).then(function () {
            if (!mayWrite(path) || !docs.has(path)) throw reject('update', path);
            docs.set(path, deepMerge(docs.get(path), clone(data))); accepted('update', path); notify(path);
          });
        },
        delete: function () {
          return wait(2).then(function () {
            if (!mayWrite(path)) throw reject('delete', path);
            docs.delete(path); accepted('delete', path); notify(path);
          });
        },
        // Sperre mit Ablauf: wer sie hält (anderer holder), bekommt { acquired:false }; Ablauf nach ttlMs (1 s bis 10 min, Standard 30 s)
        acquire: function (o) {
          return wait(1).then(function () {
            if (!mayWrite(path)) throw reject('acquire', path);
            o = o || {};
            var ttl = Math.min(600000, Math.max(1000, o.ttlMs || 30000)), now = Date.now() + (state.clockSkew || 0);
            var cur = state.leases.get(path);
            if (cur && cur.expires > now && cur.holder !== o.holder) return { acquired: false, expiresAt: new Date(cur.expires).toISOString() };
            var expires = now + ttl;
            state.leases.set(path, { holder: o.holder, expires: expires });
            state.acquired.push({ path: path, holder: o.holder });
            if (o.data && typeof o.data === 'object') { docs.set(path, Object.assign({}, docs.get(path) || {}, clone(o.data))); notify(path); }
            return { acquired: true, version: (cur && cur.version || 0) + 1, expiresAt: new Date(expires).toISOString(), holder: o.holder };
          });
        },
        onSnapshot: function (next) {
          count(path);
          var l = { type: 'doc', path: path, next: next };
          listeners.push(l); setTimeout(function () { if (!l.dead) next(snapDoc(path)); }, 0);
          return function () { l.dead = true; };
        },
        collection: function (p) { return colRef(path + '/' + p); }
      };
    }
    // Abfrage: where (==, !=, <, <=, >, >=, in), orderBy, limit – gefiltert wird beim Lesen
    function matches(data, f) {
      var v = data[f.field], x = f.value;
      switch (f.op) {
        case '==': return v === x; case '!=': return v !== x;
        case '<': return v != null && v < x; case '<=': return v != null && v <= x;
        case '>': return v != null && v > x; case '>=': return v != null && v >= x;
        case 'in': return Array.isArray(x) && x.indexOf(v) >= 0;
        default: return true;
      }
    }
    function applyQuery(snap, q) {
      var ds = snap.docs.filter(function (d) { var dd = d.data(); return dd && q.filters.every(function (f) { return matches(dd, f); }); });
      if (q.order) {
        var o = q.order, dir = o.dir === 'desc' ? -1 : 1;
        ds = ds.slice().sort(function (a, b) { var x = a.data()[o.field], y = b.data()[o.field]; return x === y ? 0 : (x < y ? -dir : dir); });
      }
      if (q.max) ds = ds.slice(0, q.max);
      return Object.assign({}, snap, { docs: ds, size: ds.length, empty: !ds.length });
    }
    function makeQuery(col, q) {
      function more(patch) { return makeQuery(col, Object.assign({ filters: q.filters.slice(), order: q.order, max: q.max }, patch)); }
      var self = {
        where: function (field, op, value) { return more({ filters: q.filters.concat([{ field: field, op: op, value: value }]) }); },
        orderBy: function (field, dir) { return more({ order: { field: field, dir: dir } }); },
        limit: function (n) { return more({ max: n }); },
        get: function () { return Promise.resolve(applyQuery(colSnap(col, null).snap, q)); },
        onSnapshot: function (next, err) {
          count(col);
          var l = { type: 'col', col: col, next: function (snap) { next(applyQuery(snap, q)); }, last: null };
          listeners.push(l);
          setTimeout(function () { if (l.dead) return; var r = colSnap(col, null); l.last = r.map; l.next(r.snap); }, 0);
          return function () { l.dead = true; };
        }
      };
      return self;
    }
    function colRef(col) {
      var ref = makeQuery(col, { filters: [], order: null, max: 0 });
      ref.path = col;
      ref.doc = function (id) { return docRef(col + '/' + (id || hex32())); };
      ref.add = function (data) { var d = ref.doc(); return d.set(data).then(function () { return d; }); };
      return ref;
    }
    // Vorbefüllen, ohne Regeln
    Object.keys(config.seed || {}).forEach(function (p) { docs.set(p, clone(config.seed[p])); });
    return { doc: docRef, collection: colRef, _docs: docs };
  }

  // ---------- Ersatz bauen ----------
  function install(config) {
    config = config || globalThis.__mockClaudeConfig || {};
    var delay = config.delay == null ? 6 : config.delay;
    var state = { calls: [], spoken: [], uploads: [], deleted: [], imageCalls: 0, config: config, snapshotCount: 0, snapshots: {}, rejected: [], writes: [], downloads: [], leases: new Map(), acquired: [], clockSkew: 0 };

    function off(name) { return (config.off || []).indexOf(name) >= 0; }

    function replyFor(prompt, opts) {
      var images = opts && opts.images ? [].concat(opts.images) : [];
      if (images.length) {
        state.imageCalls += 1;
        return pageAnswer(Math.min(state.imageCalls, 2));
      }
      // Reihenfolge-Vorschlag: Stopps nach PLZ gruppieren
      var re = /^(\d+) \| (.*) \| (\d{4}) \| (.*)$/gm, m, rows = [];
      while ((m = re.exec(prompt))) rows.push({ nr: +m[1], plz: m[3], ort: m[4] });
      var groups = [];
      rows.forEach(function (r) {
        var g = groups.filter(function (x) { return x.ort === r.ort; })[0];
        if (!g) { g = { ort: r.ort, plz: r.plz, nrs: [] }; groups.push(g); }
        g.nrs.push(r.nr);
      });
      groups.sort(function (a, b) { return a.plz < b.plz ? -1 : a.plz > b.plz ? 1 : 0; });
      var order = []; groups.forEach(function (g) { order = order.concat(g.nrs); });
      return { reihenfolge: order, grund: 'Orte zusammengefasst, nach Postleitzahl geordnet.' };
    }

    function call(kind, prompt, opts) {
      opts = opts || {};
      state.calls.push({ kind: kind, prompt: typeof prompt === 'string' ? prompt : JSON.stringify(prompt), options: opts, imageCount: opts.images ? [].concat(opts.images).length : 0 });
      var signal = opts.signal;
      return new Promise(function (resolve, reject) {
        function fail(e) { reject(e); }
        if (signal && signal.aborted) return fail({ code: 'cancelled', message: 'abgebrochen' });
        if (config.failNext) {
          var code = config.failNext; config.failNext = null;
          return setTimeout(function () { fail({ code: code, message: 'Test: ' + code }); }, delay);
        }
        var answer = replyFor(String(prompt), opts);
        var text = JSON.stringify(answer);
        var pos = 0, step = Math.max(40, Math.ceil(text.length / 12));
        function tick() {
          if (signal && signal.aborted) return fail({ code: 'cancelled', message: 'abgebrochen', text: text.slice(0, pos) });
          if (pos >= text.length) return resolve(kind === 'json' ? JSON.parse(text) : { text: text, truncated: false, modelTierApplied: 'default' });
          var d = text.slice(pos, pos + step); pos += step;
          if (opts.onText) { try { opts.onText({ text: text.slice(0, pos), delta: d }); } catch (e) { /* egal */ } }
          setTimeout(tick, delay);
        }
        setTimeout(tick, delay);
      });
    }
    function sample(input, opts) { return call('text', input, opts); }
    sample.json = function (input, opts) { return call('json', input, opts); };
    sample.limits = function () {
      return Promise.resolve({
        maxPromptBytes: 262144, modelTiers: ['default', 'complex', 'quick'],
        images: config.noImages ? undefined : { maxCount: config.maxImages || 4, maxInputBytes: 20971520, mediaTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] }
      });
    };

    var db = makeDb(state);
    var assetsNs = {
      upload: function (blob, o) {
        var ty = (o && o.type) || (blob && blob.type) || '';
        if (blob && blob.size > 20971520) return Promise.reject({ code: 'too_large', message: 'Datei zu groß' });
        if (ty.indexOf('video/') === 0 && ty !== 'video/mp4' && ty !== 'video/webm') return Promise.reject({ code: 'unsupported_type', message: 'Typ nicht erlaubt' });
        var id = hex32();
        var url = typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(blob) : '/_blob/' + id;
        state.uploads.push({ id: id, size: blob && blob.size, type: (o && o.type) || (blob && blob.type) });
        return Promise.resolve({ id: id, url: url, sizeBytes: blob && blob.size || 0, contentType: (o && o.type) || (blob && blob.type) || 'image/jpeg' });
      },
      list: function () { return Promise.resolve({ assets: [], usage: { files: 0, bytes: 0, maxFiles: 100, maxBytes: 1e9 } }); },
      delete: function (ref) { state.deleted.push(ref); return Promise.resolve({ deleted: true }); }
    };
    var ttsNs = {
      speak: function (what) { state.spoken.push(typeof what === 'string' ? what : JSON.stringify(what)); return wait(delay).then(function () { return { playedMs: 100 }; }); },
      stop: function () { return Promise.resolve(); }, pause: function () { return Promise.resolve(); }, resume: function () { return Promise.resolve(); },
      active: function () { return false; }
    };
    function lvl() { return RANK[config.level] ? config.level : 'owner'; }
    function myId() { return config.userId == null ? 'u_mock' : config.userId; }
    function isOwnerNow() { return lvl() === 'owner'; }
    function canEditNow() { return RANK[lvl()] >= RANK.admin; }
    function canNow(name) {
      if (name !== 'data.write') return null;
      if (config.can !== undefined) return config.can;
      return lvl() === 'view' ? null : true; // von außen: die Plattform sagt nichts
    }
    var userNs = {
      isOwner: function () { return Promise.resolve(isOwnerNow()); }, canEdit: function () { return Promise.resolve(canEditNow()); },
      can: function (n) { return Promise.resolve(canNow(n)); }, id: function () { return Promise.resolve(myId()); },
      me: function () { return Promise.resolve({ id: myId(), name: '', avatarUrl: '', color: '#888', email: null, isOwner: isOwnerNow(), canEdit: canEditNow() }); },
      name: function () { return Promise.resolve(''); }, email: function () { return Promise.resolve(null); },
      profiles: function (ids) { var o = {}; [].concat(ids).forEach(function (i) { o[i] = { id: i, name: '', avatarUrl: '', color: '#888', email: null, isMe: i === myId(), guest: false, roles: null }; }); return Promise.resolve(o); },
      search: function () { return Promise.resolve([]); }
    };
    var downloadsNs = {
      save: function (req) {
        return wait(1).then(function () {
          req = req || {};
          if (config.downloadError) throw { code: config.downloadError, message: 'Test: ' + config.downloadError };
          if (typeof req.filename !== 'string' || !/\.[A-Za-z0-9]{2,5}$/.test(req.filename)) throw { code: 'rejected_extension', message: 'Endung fehlt' };
          if (req.data == null || req.data === '') throw { code: 'bad_request', message: 'leer' };
          state.downloads.push({ filename: req.filename, data: typeof req.data === 'string' ? req.data : '[binär]' });
          return { status: 'saved' };
        });
      }
    };
    var namespaces = { sample: sample, db: db, assets: assetsNs, tts: ttsNs, user: userNs, downloads: downloadsNs };

    var api = {
      use: function (name) {
        // nie synchron, wie die echte Plattform
        return wait(config.useDelay == null ? 4 : config.useDelay).then(function () {
          return off(name) ? null : (namespaces[name] || null);
        });
      }
    };
    state.reset = function () {
      state.calls.length = 0; state.spoken.length = 0; state.uploads.length = 0; state.deleted.length = 0; state.imageCalls = 0;
      state.rejected.length = 0; state.writes.length = 0; state.downloads.length = 0; state.acquired.length = 0; state.leases.clear(); state.clockSkew = 0;
    };
    state.db = db;
    globalThis.__mockClaude = state;
    if (!config.noGlobal) globalThis.claude = api;
    return api;
  }

  var exported = { DATA: { HEAD: HEAD, STOPS: STOPS, ORDER: ORDER }, pageAnswer: pageAnswer, summen: summen, install: install };
  if (typeof module !== 'undefined' && module.exports) module.exports = exported;
  if (!globalThis.__mockClaudeNoInstall && (typeof window !== 'undefined' || globalThis.__mockClaudeAutoInstall)) install();
  globalThis.__mockClaudeApi = exported;
})();
