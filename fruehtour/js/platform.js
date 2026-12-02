/* Frühtour – platform.js
 * Claude-Fähigkeiten (sample, db, user, assets, tts) mit Rückfallebenen.
 * Alles bleibt ohne window.claude brauchbar. Läuft auch in Node (ohne Browser-APIs). */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});
  var M = App.model;

  var HELP_LS = 'fruehtour-hilfen-v1';
  var PHOTO_MAX_SIDE = 1280;

  // ---------- sicherer Speicher ----------
  var ls = {
    get: function (k) { try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null; } catch (e) { return null; } },
    set: function (k, v) { try { if (typeof localStorage !== 'undefined') { localStorage.setItem(k, v); return true; } } catch (e) { /* voll oder gesperrt */ } return false; },
    del: function (k) { try { if (typeof localStorage !== 'undefined') localStorage.removeItem(k); } catch (e) { /* egal */ } }
  };

  // ---------- Fähigkeiten ----------
  var caps = M.defaultCaps();
  var ns = { sample: null, db: null, user: null, assets: null, tts: null };
  var capListeners = [];
  var probing = null;

  function emitCaps() {
    var c = Object.assign({}, caps);
    capListeners.slice().forEach(function (fn) { try { fn(c); } catch (e) { /* egal */ } });
  }
  function onCaps(fn) {
    capListeners.push(fn);
    return function () { capListeners = capListeners.filter(function (f) { return f !== fn; }); };
  }
  function getCaps() { return Object.assign({}, caps); }

  async function afterUse(name) {
    var v = ns[name];
    if (!v) return;
    try {
      if (name === 'sample') {
        caps.sample = true;
        var lim = null;
        try { lim = typeof v.limits === 'function' ? await v.limits() : null; } catch (e) { lim = null; }
        if (lim && lim.images) { caps.images = true; caps.maxImages = lim.images.maxCount || 1; }
        caps.tiers = (lim && lim.modelTiers) || ['default', 'complex', 'quick'];
      } else if (name === 'db') {
        caps.db = true;
        helps.startWatch();
      } else if (name === 'assets') {
        caps.assets = true;
      } else if (name === 'tts') {
        caps.tts = true;
      } else if (name === 'user') {
        caps.user = true;
        try { caps.userId = (await v.id()) || ''; } catch (e) { caps.userId = ''; }
        try { caps.canWrite = await v.can('data.write'); } catch (e) { caps.canWrite = null; }
      }
    } catch (e) { /* Fähigkeit unbrauchbar: bleibt aus */ }
  }

  // einmaliges, nicht blockierendes Erkunden
  function probe() {
    if (probing) return probing;
    probing = (async function () {
      var c = globalThis.claude;
      if (!c || typeof c.use !== 'function') { caps.ready = true; emitCaps(); return getCaps(); }
      var timer = setTimeout(function () { if (!caps.ready) { caps.ready = true; emitCaps(); } }, 10500);
      await Promise.all(['sample', 'db', 'user', 'assets', 'tts'].map(async function (name) {
        var v = null;
        try { v = await c.use(name); } catch (e) { v = null; }
        ns[name] = v || null;
        await afterUse(name);
        emitCaps();
      }));
      clearTimeout(timer);
      caps.ready = true;
      emitCaps();
      return getCaps();
    })();
    return probing;
  }

  // ---------- Claude fragen ----------
  var ERR_CODES = ['invalid_request', 'prompt_too_large', 'images_unavailable', 'tools_unavailable', 'image_rejected',
    'cancelled', 'not_granted', 'session_expired', 'sampling_disabled', 'not_declared', 'rate_limited', 'refused',
    'empty_completion', 'invalid_json', 'upstream_error', 'capability_disabled', 'capability_removed',
    'transform_error', 'queue_overflow'];
  function normErr(e) {
    if (e && typeof e === 'object' && typeof e.code === 'string') {
      var out = { code: ERR_CODES.indexOf(e.code) >= 0 ? e.code : 'upstream_error', message: String(e.message || '') };
      if (typeof e.text === 'string') out.text = e.text;
      if (e.reason) out.reason = e.reason;
      return out;
    }
    return { code: 'upstream_error', message: String((e && e.message) || e || 'Fehler') };
  }

  var ask = {
    available: function () { return !!(ns.sample && typeof ns.sample.json === 'function'); },
    // prompt: String; opts: { images:[Blob], tier:'default'|'complex'|'quick', signal, onText(text) }
    json: function (prompt, opts) {
      opts = opts || {};
      var s = ns.sample;
      if (!s || typeof s.json !== 'function') {
        return Promise.reject({ code: 'not_granted', message: 'sample nicht verfügbar' });
      }
      var ctl = new AbortController();
      if (opts.signal) {
        if (opts.signal.aborted) ctl.abort();
        else opts.signal.addEventListener('abort', function () { ctl.abort(); }, { once: true });
      }
      var o = { cache: false, signal: ctl.signal };
      if (opts.images && opts.images.length) o.images = opts.images;
      if (opts.tier === 'complex' || opts.tier === 'quick') o.modelTier = opts.tier;
      if (typeof opts.onText === 'function') {
        o.onText = function (u) { try { opts.onText(u.text, u); } catch (e) { /* egal */ } };
      }
      var p;
      try { p = s.json(String(prompt), o); } catch (e) { return Promise.reject(normErr(e)); }
      return Promise.resolve(p).catch(function (e) { throw normErr(e); });
    }
  };

  // ---------- Vorlesen ----------
  function pickGermanVoice() {
    try {
      var vs = globalThis.speechSynthesis.getVoices() || [];
      return vs.find(function (v) { return /^de[-_]AT/i.test(v.lang); }) ||
        vs.find(function (v) { return /^de/i.test(v.lang); }) || null;
    } catch (e) { return null; }
  }
  function speak(text) {
    text = String(text || '').trim();
    if (!text) return Promise.resolve();
    if (ns.tts && typeof ns.tts.speak === 'function') {
      // not_granted: Nutzer hat Vorlesen abgeschaltet – nichts anderes dafür nehmen
      return Promise.resolve().then(function () { return ns.tts.speak(text.slice(0, 1900), { language: 'de' }); })
        .then(function () { /* fertig */ }, function () { /* still */ });
    }
    return new Promise(function (resolve) {
      try {
        var ss = globalThis.speechSynthesis;
        if (!ss || typeof globalThis.SpeechSynthesisUtterance === 'undefined') return resolve();
        ss.cancel();
        var u = new globalThis.SpeechSynthesisUtterance(text);
        var v = pickGermanVoice();
        if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'de-AT';
        u.onend = u.onerror = function () { resolve(); };
        ss.speak(u);
      } catch (e) { resolve(); }
    });
  }
  function stopSpeaking() {
    try { if (ns.tts && typeof ns.tts.stop === 'function') Promise.resolve(ns.tts.stop()).catch(function () { }); } catch (e) { /* egal */ }
    try { if (globalThis.speechSynthesis) globalThis.speechSynthesis.cancel(); } catch (e) { /* egal */ }
  }

  // ---------- Bildschirm wachhalten ----------
  var wake = { want: false, sentinel: null };
  async function wakeAcquire() {
    try {
      if (typeof navigator === 'undefined' || !navigator.wakeLock || wake.sentinel) return;
      var s = await navigator.wakeLock.request('screen');
      wake.sentinel = s;
      s.addEventListener('release', function () { if (wake.sentinel === s) wake.sentinel = null; });
    } catch (e) { /* abgelehnt: hinnehmen */ }
  }
  var wakeLock = {
    request: function () { wake.want = true; return wakeAcquire(); },
    release: function () {
      wake.want = false;
      var s = wake.sentinel; wake.sentinel = null;
      try { if (s) s.release(); } catch (e) { /* egal */ }
    }
  };
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && wake.want && !wake.sentinel) wakeAcquire();
    });
  }

  // ---------- Bilder ----------
  async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
      try {
        var bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
        return { src: bmp, w: bmp.width, h: bmp.height, close: function () { try { bmp.close(); } catch (e) { /* egal */ } } };
      } catch (e) {
        try {
          var bmp2 = await createImageBitmap(file);
          return { src: bmp2, w: bmp2.width, h: bmp2.height, close: function () { try { bmp2.close(); } catch (e2) { /* egal */ } } };
        } catch (e3) { /* weiter mit <img> */ }
      }
    }
    if (typeof document === 'undefined' || typeof URL === 'undefined') throw new Error('Kein Bild-Decoder');
    var url = URL.createObjectURL(file);
    try {
      var img = await new Promise(function (res, rej) {
        var im = new Image();
        im.onload = function () { res(im); };
        im.onerror = function () { rej(new Error('Bild nicht lesbar')); };
        im.src = url;
      });
      return { src: img, w: img.naturalWidth, h: img.naturalHeight, close: function () { } };
    } finally { URL.revokeObjectURL(url); }
  }
  function makeCanvas(w, h) {
    if (typeof document !== 'undefined') {
      var c = document.createElement('canvas'); c.width = w; c.height = h; return c;
    }
    throw new Error('Kein Canvas');
  }
  function canvasToBlob(canvas, type, q) {
    return new Promise(function (res, rej) {
      canvas.toBlob(function (b) { b ? res(b) : rej(new Error('Bild nicht erzeugt')); }, type || 'image/jpeg', q || 0.85);
    });
  }
  // verkleinern auf lange Kante <= maxSide, JPEG, EXIF-Drehung angewendet
  async function resizeImage(file, maxSide, quality) {
    var d = await decodeImage(file);
    try {
      var scale = Math.min(1, maxSide / Math.max(d.w, d.h));
      var w = Math.max(1, Math.round(d.w * scale)), h = Math.max(1, Math.round(d.h * scale));
      var c = makeCanvas(w, h);
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(d.src, 0, 0, w, h);
      var blob = await canvasToBlob(c, 'image/jpeg', quality || 0.85);
      return { blob: blob, width: w, height: h };
    } finally { d.close(); }
  }

  // ---------- IndexedDB für Fotos ohne assets ----------
  var idbPromise = null;
  function idbOpen() {
    if (typeof indexedDB === 'undefined') return Promise.reject(new Error('kein IndexedDB'));
    if (!idbPromise) {
      idbPromise = new Promise(function (res, rej) {
        try {
          var rq = indexedDB.open('fruehtour', 1);
          rq.onupgradeneeded = function () { rq.result.createObjectStore('photos'); };
          rq.onsuccess = function () { res(rq.result); };
          rq.onerror = function () { rej(rq.error); };
        } catch (e) { rej(e); }
      });
      idbPromise.catch(function () { idbPromise = null; });
    }
    return idbPromise;
  }
  function idbDo(mode, fn) {
    return idbOpen().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('photos', mode);
        var rq = fn(tx.objectStore('photos'));
        tx.oncomplete = function () { res(rq ? rq.result : undefined); };
        tx.onerror = tx.onabort = function () { rej(tx.error); };
      });
    });
  }
  var objectUrls = {};
  function objUrl(id, blob) {
    if (objectUrls[id]) return objectUrls[id];
    try { objectUrls[id] = URL.createObjectURL(blob); } catch (e) { objectUrls[id] = ''; }
    return objectUrls[id];
  }

  var photos = {
    // Foto verkleinern und ablegen -> { ok, photo, reason }
    add: async function (file, caption) {
      var rz;
      try { rz = await resizeImage(file, PHOTO_MAX_SIDE, 0.82); } catch (e) { return { ok: false, reason: 'unreadable' }; }
      if (ns.assets && typeof ns.assets.upload === 'function') {
        try {
          var r = await ns.assets.upload(rz.blob, { type: 'image/jpeg' });
          return { ok: true, photo: { id: r.id, url: r.url, caption: caption || '', kind: 'asset' } };
        } catch (e) { /* weiter mit lokaler Ablage */ }
      }
      var id = M.uid('p');
      try {
        await idbDo('readwrite', function (st) { return st.put(rz.blob, id); });
      } catch (e) { return { ok: false, reason: 'storage' }; }
      return { ok: true, photo: { id: id, url: objUrl(id, rz.blob), caption: caption || '', kind: 'local' } };
    },
    remove: async function (photo) {
      if (!photo) return;
      if (photo.kind === 'local') {
        try { await idbDo('readwrite', function (st) { return st.delete(photo.id); }); } catch (e) { /* egal */ }
        try { if (objectUrls[photo.id]) URL.revokeObjectURL(objectUrls[photo.id]); } catch (e) { /* egal */ }
        delete objectUrls[photo.id];
      } else if (ns.assets && typeof ns.assets.delete === 'function') {
        try { await ns.assets.delete(photo.id); } catch (e) { /* egal (z. B. not_uploader) */ }
      }
    },
    restoreUrl: async function (photo) {
      try {
        var blob = await idbDo('readonly', function (st) { return st.get(photo.id); });
        if (blob) return objUrl(photo.id, blob);
      } catch (e) { /* egal */ }
      return '';
    }
  };

  // ---------- Zugangshilfen ----------
  var helpMap = {};
  var helpListeners = [];
  var pending = {};
  var chains = {};
  var watching = false;

  function emitHelps() {
    var snap = Object.assign({}, helpMap);
    helpListeners.slice().forEach(function (fn) { try { fn(snap); } catch (e) { /* egal */ } });
  }
  function persistHelps() {
    var out = {};
    Object.keys(helpMap).forEach(function (k) {
      var h = helpMap[k];
      out[k] = Object.assign({}, h, {
        photos: (h.photos || []).map(function (p) {
          return p.kind === 'local' ? { id: p.id, caption: p.caption, kind: 'local' } : { id: p.id, caption: p.caption, kind: 'asset' };
        })
      });
    });
    ls.set(HELP_LS, JSON.stringify(out));
  }
  function cleanHelp(h) {
    h = h || {};
    var np = h.navPoint && typeof h.navPoint.lat === 'number' && typeof h.navPoint.lng === 'number'
      ? { lat: h.navPoint.lat, lng: h.navPoint.lng } : null;
    var out = {
      text: String(h.text == null ? '' : h.text), code: String(h.code == null ? '' : h.code), navPoint: np,
      photos: (Array.isArray(h.photos) ? h.photos : []).filter(function (p) { return p && typeof p.id === 'string'; })
        .slice(0, 4).map(function (p) {
          var kind = p.kind === 'local' ? 'local' : 'asset';
          return { id: p.id, caption: String(p.caption || ''), kind: kind, url: kind === 'asset' ? '/_blob/' + p.id : (p.url || '') };
        }),
      updatedAt: typeof h.updatedAt === 'number' ? h.updatedAt : 0, by: String(h.by || ''),
      label: String(h.label || '').slice(0, 120)
    };
    if (h.sample) out.sample = true;
    if (h.unsynced) out.unsynced = true;
    return out;
  }
  function loadLocalHelps() {
    try {
      var raw = ls.get(HELP_LS);
      var o = raw ? JSON.parse(raw) : {};
      helpMap = {};
      Object.keys(o || {}).forEach(function (k) { helpMap[k] = cleanHelp(o[k]); });
    } catch (e) { helpMap = {}; }
  }
  async function restoreLocalUrls() {
    var changed = false;
    var keys = Object.keys(helpMap);
    for (var i = 0; i < keys.length; i++) {
      var h = helpMap[keys[i]];
      for (var j = 0; j < h.photos.length; j++) {
        var p = h.photos[j];
        if (p.kind === 'local' && !p.url) {
          var u = await photos.restoreUrl(p);
          if (u) { p.url = u; changed = true; }
        }
      }
    }
    if (changed) emitHelps();
  }
  function toDoc(h) {
    return {
      text: h.text, code: h.code, navPoint: h.navPoint,
      photos: h.photos.filter(function (p) { return p.kind !== 'local'; }).map(function (p) { return { id: p.id, caption: p.caption }; }),
      updatedAt: h.updatedAt, by: h.by, label: h.label || ''
    };
  }
  function writeRemote(key, fn) {
    var prev = chains[key] || Promise.resolve();
    var next = prev.then(fn).then(function () { return true; }, function () { return false; });
    chains[key] = next;
    return next;
  }
  function applySnapshot(snap) {
    if (snap.metadata && snap.metadata.fromCache && snap.empty) return;
    var next = {};
    snap.docs.forEach(function (d) {
      var v = d.data();
      if (!v) return;
      var h = cleanHelp(Object.assign({}, v, { photos: (v.photos || []).map(function (p) { return { id: p && p.id, caption: p && p.caption, kind: 'asset' }; }) }));
      var local = helpMap[d.id];
      if (local && local.unsynced && (local.updatedAt || 0) > (h.updatedAt || 0)) h = local; // lokale Änderung ist neuer
      else if (local) h.photos = h.photos.concat(local.photos.filter(function (p) { return p.kind === 'local'; })).slice(0, 4);
      next[d.id] = h;
    });
    Object.keys(helpMap).forEach(function (k) {
      var h = helpMap[k];
      if (!next[k] && (h.sample || h.unsynced || pending[k])) next[k] = h;
    });
    helpMap = next;
    persistHelps();
    emitHelps();
    var db = ns.db;
    if (db) Object.keys(helpMap).forEach(function (k) {
      var h = helpMap[k];
      if (h.unsynced && !h.sample && !pending[k]) pushRemote(k);
    });
  }
  function pushRemote(key) {
    var db = ns.db;
    var h = helpMap[key];
    if (!db || !h || h.sample) return Promise.resolve(false);
    pending[key] = true;
    return writeRemote(key, function () { return db.doc('hilfen/' + key).set(toDoc(helpMap[key] || h)); }).then(function (ok) {
      delete pending[key];
      if (helpMap[key]) {
        if (ok) delete helpMap[key].unsynced; else helpMap[key].unsynced = true;
        persistHelps();
      }
      return ok;
    });
  }
  var helps = {
    get: function () { return Object.assign({}, helpMap); },
    onChange: function (fn) {
      helpListeners.push(fn);
      return function () { helpListeners = helpListeners.filter(function (f) { return f !== fn; }); };
    },
    init: function () { loadLocalHelps(); restoreLocalUrls(); return helps.get(); },
    // genau ein onSnapshot
    startWatch: function () {
      if (watching || !ns.db) return;
      watching = true;
      try {
        ns.db.collection('hilfen').onSnapshot(applySnapshot, function () { /* Fehler: lokal weiter */ });
      } catch (e) { watching = false; }
    },
    save: function (key, help) {
      if (!key) return Promise.resolve(false);
      var h = cleanHelp(help);
      var old = helpMap[key];
      if (old && old.sample) h.sample = true;
      if (!h.sample && ns.db) h.unsynced = true;
      if (!h.sample && !ns.db) h.unsynced = true;
      helpMap[key] = h;
      persistHelps();
      emitHelps();
      return h.sample ? Promise.resolve(true) : pushRemote(key);
    },
    remove: function (key) {
      var old = helpMap[key];
      delete helpMap[key];
      persistHelps();
      emitHelps();
      var db = ns.db;
      if (old && !old.sample && db) {
        return writeRemote(key, function () { return db.doc('hilfen/' + key).delete(); });
      }
      return Promise.resolve(true);
    },
    // Beispiel-Hilfen lokal anlegen (nie nach db)
    putSample: function (map) {
      Object.keys(map || {}).forEach(function (k) {
        if (!helpMap[k] || helpMap[k].sample) helpMap[k] = cleanHelp(Object.assign({}, map[k], { sample: true }));
      });
      persistHelps(); emitHelps();
    },
    dropSample: function () {
      Object.keys(helpMap).forEach(function (k) { if (helpMap[k].sample) delete helpMap[k]; });
      persistHelps(); emitHelps();
    },
    clearLocal: function () { helpMap = {}; ls.del(HELP_LS); emitHelps(); }
  };

  App.platform = {
    ls: ls, probe: probe, caps: getCaps, onCaps: onCaps, ask: ask,
    speak: speak, stopSpeaking: stopSpeaking, wakeLock: wakeLock,
    helps: helps, photos: photos, resizeImage: resizeImage, decodeImage: decodeImage,
    makeCanvas: makeCanvas, canvasToBlob: canvasToBlob,
    PHOTO_MAX_SIDE: PHOTO_MAX_SIDE,
    // nur für Tests: Zustand zurücksetzen
    _reset: function () {
      probing = null; caps = M.defaultCaps();
      ns = { sample: null, db: null, user: null, assets: null, tts: null };
      watching = false; helpMap = {}; pending = {}; chains = {};
    }
  };
})();
