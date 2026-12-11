/* Frühtour – platform.js
 * Claude-Fähigkeiten (sample, db, user, assets, tts) mit Rückfallebenen.
 * Alles bleibt ohne window.claude brauchbar. Läuft auch in Node (ohne Browser-APIs). */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});
  var M = App.model;

  var HELP_LS = 'fruehtour-hilfen-v1';
  var PRODUCT_LS = 'fruehtour-produkte-v1';
  var CENTRAL_LS = 'fruehtour-central-v1';
  var TOUREN_LS = 'fruehtour-touren-v1';
  var TEAM_LS = 'fruehtour-team-v1';
  var PHONES_LS = 'fruehtour-phones-v1';
  var DEVICE_LS = 'fruehtour-device';
  var PHOTO_MAX_SIDE = 1280;
  var PRODUCT_PHOTO_MAX_SIDE = 1000;
  var THUMB_SIDE = 128;
  var REPORT_MAX_ITEMS = 150;

  // Vorführmodus (Führung): nichts Zentrales schreiben, nicht Claude fragen, keine Fotos ablegen
  var demo = false;
  function setDemo(v) { demo = !!v; if (demo) stopSpeaking(); }

  // ---------- sicherer Speicher ----------
  var ls = {
    get: function (k) { try { return typeof localStorage !== 'undefined' ? localStorage.getItem(k) : null; } catch (e) { return null; } },
    set: function (k, v) { try { if (typeof localStorage !== 'undefined') { localStorage.setItem(k, v); return true; } } catch (e) { /* voll oder gesperrt */ } return false; },
    del: function (k) { try { if (typeof localStorage !== 'undefined') localStorage.removeItem(k); } catch (e) { /* egal */ } }
  };

  // ---------- Fähigkeiten ----------
  var caps = M.defaultCaps();
  var ns = { sample: null, db: null, user: null, assets: null, tts: null, downloads: null };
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

  // db und user müssen beide geklärt sein, bevor zentrale Daten gelesen werden
  var settled = { db: false, user: false };
  // Wer nicht angemeldet ist, bekommt von der Plattform gar kein db (null). Eine fehlende Nutzerkennung
  // heißt dagegen nicht "abgemeldet": Gäste und von außen Eingeladene haben oft keine und lesen trotzdem.
  function maybeStartWatches() {
    if (!settled.db || !settled.user || !ns.db) return;
    helps.startWatch(); products.startWatch(); central.startWatch(); touren.startWatch(); team.startWatch();
    if (caps.isAdmin) { reports.startWatch(); phones.startWatch(); }
  }
  async function afterUse(name) {
    var v = ns[name];
    try {
      if (!v) return;
      if (name === 'sample') {
        caps.sample = true;
        var lim = null;
        try { lim = typeof v.limits === 'function' ? await v.limits() : null; } catch (e) { lim = null; }
        if (lim && lim.images) { caps.images = true; caps.maxImages = lim.images.maxCount || 1; }
        caps.tiers = (lim && lim.modelTiers) || ['default', 'complex', 'quick'];
      } else if (name === 'db') {
        caps.db = true;
      } else if (name === 'assets') {
        caps.assets = true;
      } else if (name === 'tts') {
        caps.tts = true;
      } else if (name === 'downloads') {
        caps.downloads = typeof v.save === 'function';
      } else if (name === 'user') {
        caps.user = true;
        try { caps.userId = (await v.id()) || ''; } catch (e) { caps.userId = ''; }
        var owner = false, edit = false;
        try { owner = !!(await v.isOwner()); } catch (e) { owner = false; }
        try { edit = !!(await v.canEdit()); } catch (e) { edit = false; }
        caps.isOwner = owner; caps.isAdmin = owner || edit;
        try { var cw = await v.can('data.write'); caps.canWrite = cw === true || cw === false ? cw : null; } catch (e) { caps.canWrite = null; }
      }
    } catch (e) { /* Fähigkeit unbrauchbar: bleibt aus */ }
    finally {
      if (name === 'db' || name === 'user') { settled[name] = true; try { maybeStartWatches(); } catch (e2) { /* egal */ } }
    }
  }

  // einmaliges, nicht blockierendes Erkunden
  function probe() {
    if (probing) return probing;
    probing = (async function () {
      var c = globalThis.claude;
      if (!c || typeof c.use !== 'function') { caps.ready = true; emitCaps(); return getCaps(); }
      var timer = setTimeout(function () { if (!caps.ready) { caps.ready = true; emitCaps(); } }, 10500);
      await Promise.all(['sample', 'db', 'user', 'assets', 'tts', 'downloads'].map(async function (name) {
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
    available: function () { return !demo && !!(ns.sample && typeof ns.sample.json === 'function'); },
    // prompt: String; opts: { images:[Blob], tier:'default'|'complex'|'quick', signal, onText(text) }
    json: function (prompt, opts) {
      opts = opts || {};
      var s = ns.sample;
      if (demo) return Promise.reject({ code: 'not_granted', message: 'Vorführmodus' });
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
    // opts: { maxSide } (Standard 1280)
    add: async function (file, caption, opts) {
      if (demo) return { ok: false, reason: 'demo' };
      var rz;
      try { rz = await resizeImage(file, (opts && opts.maxSide) || PHOTO_MAX_SIDE, 0.82); } catch (e) { return { ok: false, reason: 'unreadable' }; }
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
      if (!photo || demo) return;
      if (photo.kind === 'local') {
        try { await idbDo('readwrite', function (st) { return st.delete(photo.id); }); } catch (e) { /* egal */ }
        try { if (objectUrls[photo.id]) URL.revokeObjectURL(objectUrls[photo.id]); } catch (e) { /* egal */ }
        delete objectUrls[photo.id];
      } else if (ns.assets && typeof ns.assets.delete === 'function') {
        try { await ns.assets.delete(photo.id); } catch (e) { /* egal (z. B. not_uploader) */ }
      }
    },
    // kleines Vorschaubild als data:-URL (ca. 128 px, JPEG); '' wenn es nicht geht (z. B. ohne Canvas)
    thumb: async function (file) {
      try {
        var rz = await resizeImage(file, THUMB_SIDE, 0.7);
        if (typeof FileReader === 'undefined') return '';
        return await new Promise(function (res) {
          var fr = new FileReader();
          fr.onload = function () { res(typeof fr.result === 'string' ? fr.result : ''); };
          fr.onerror = function () { res(''); };
          fr.readAsDataURL(rz.blob);
        });
      } catch (e) { return ''; }
    },
    restoreUrl: async function (photo) {
      try {
        var blob = await idbDo('readonly', function (st) { return st.get(photo.id); });
        if (blob) return objUrl(photo.id, blob);
      } catch (e) { /* egal */ }
      return '';
    }
  };

  // ---------- Videos (nur über assets, kein lokaler Ersatz) ----------
  // Die Plattform nimmt bei Video nur mp4 und webm (assets.d.ts); QuickTime/.mov ist nicht dabei.
  var VIDEO_TYPES = ['video/mp4', 'video/webm'];
  var VIDEO_MAX_BYTES = 20 * 1024 * 1024;
  var VIDEO_MAX_SECONDS = 180;
  function evenInt(n) { n = Math.max(2, Math.round(n)); return n % 2 ? n - 1 : n; }
  function baseType(t) { return String(t || '').split(';')[0].trim().toLowerCase(); }
  // Video im Browser verkleinern: abspielen, auf eine Zeichenfläche malen, mit MediaRecorder aufnehmen
  async function convertVideo(file, o, maxBytes) {
    if (typeof document === 'undefined' || typeof MediaRecorder === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return { ok: false, reason: 'no_convert' };
    var canvas = document.createElement('canvas');
    if (typeof canvas.captureStream !== 'function') return { ok: false, reason: 'no_convert' };
    var signal = o.signal;
    if (signal && signal.aborted) return { ok: false, reason: 'cancelled' };
    var video = document.createElement('video');
    var url = '', timer = 0, stream = null, rec = null, cancelled = false, onAbort = null;
    video.muted = true; video.playsInline = true; video.setAttribute('playsinline', ''); video.setAttribute('muted', ''); video.preload = 'auto';
    video.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
    function cleanup() {
      try { if (timer) clearInterval(timer); } catch (e) { /* egal */ }
      try { if (signal && onAbort) signal.removeEventListener('abort', onAbort); } catch (e) { /* egal */ }
      try { if (rec && rec.state !== 'inactive') rec.stop(); } catch (e) { /* egal */ }
      try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { /* egal */ }
      try { video.pause(); video.removeAttribute('src'); video.load(); } catch (e) { /* egal */ }
      try { if (video.parentNode) video.parentNode.removeChild(video); } catch (e) { /* egal */ }
      try { if (url) URL.revokeObjectURL(url); } catch (e) { /* egal */ }
    }
    try {
      url = URL.createObjectURL(file);
      document.body.appendChild(video);
      var meta = await new Promise(function (res) {
        var t = setTimeout(function () { res(false); }, 10000);
        video.addEventListener('loadedmetadata', function () { clearTimeout(t); res(true); }, { once: true });
        video.addEventListener('error', function () { clearTimeout(t); res(false); }, { once: true });
        video.src = url;
      });
      var dur = video.duration;
      if (!meta || !isFinite(dur) || !(dur > 0) || !video.videoWidth || !video.videoHeight) return { ok: false, reason: 'undecodable' };
      if (dur > VIDEO_MAX_SECONDS) return { ok: false, reason: 'too_long', seconds: Math.round(dur) };
      var bps = Math.max(600000, Math.min(1600000, (18 * 1048576 * 8) / dur));
      var edge = bps >= 1000000 ? 1280 : 960;
      var k = Math.min(1, edge / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = evenInt(video.videoWidth * k); canvas.height = evenInt(video.videoHeight * k);
      var ctx = canvas.getContext('2d');
      var mime = '';
      var prefs = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
      for (var q = 0; q < prefs.length; q++) {
        try { if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(prefs[q])) { mime = prefs[q]; break; } } catch (e) { /* weiter */ }
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      stream = canvas.captureStream(30);
      var ropts = { videoBitsPerSecond: Math.round(bps) };
      if (mime) ropts.mimeType = mime;
      rec = new MediaRecorder(stream, ropts);
      var chunks = [];
      rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
      var stopped = new Promise(function (res) { rec.onstop = function () { res(); }; });
      var ended = new Promise(function (res) {
        video.addEventListener('ended', function () { res('ended'); }, { once: true });
        video.addEventListener('error', function () { res('error'); }, { once: true });
        onAbort = function () { cancelled = true; res('cancelled'); };
        if (signal) signal.addEventListener('abort', onAbort);
        // hängt das Video, geben wir auf
        var last = -1, lastAt = Date.now();
        timer = setInterval(function () {
          var ct = video.currentTime;
          if (ct !== last) { last = ct; lastAt = Date.now(); }
          else if (Date.now() - lastAt > 20000) res('stalled');
          try { if (o.onProgress) o.onProgress(Math.max(0, Math.min(1, ct / dur))); } catch (e) { /* egal */ }
        }, 250);
      });
      var live = true;
      function frame() {
        if (!live) return;
        try { ctx.drawImage(video, 0, 0, canvas.width, canvas.height); } catch (e) { /* egal */ }
        if (typeof video.requestVideoFrameCallback === 'function') video.requestVideoFrameCallback(frame);
        else requestAnimationFrame(frame);
      }
      rec.start(1000);
      try { await video.play(); } catch (e) { live = false; return { ok: false, reason: 'undecodable' }; }
      frame();
      var why = await ended;
      live = false;
      if (why === 'cancelled' || cancelled) return { ok: false, reason: 'cancelled' };
      if (why !== 'ended') return { ok: false, reason: why === 'error' ? 'undecodable' : 'convert' };
      try { ctx.drawImage(video, 0, 0, canvas.width, canvas.height); } catch (e) { /* egal */ }
      await new Promise(function (r) { setTimeout(r, 150); });
      try { rec.requestData(); } catch (e) { /* egal */ }
      if (rec.state !== 'inactive') rec.stop();
      await stopped;
      try { if (o.onProgress) o.onProgress(1); } catch (e) { /* egal */ }
      var type = baseType(rec.mimeType || mime) === 'video/mp4' || baseType(mime) === 'video/mp4' ? 'video/mp4' : 'video/webm';
      var blob = new Blob(chunks, { type: type });
      if (!blob.size) return { ok: false, reason: 'convert' };
      if (blob.size > maxBytes) return { ok: false, reason: 'too_big', size: blob.size };
      return { ok: true, blob: blob, type: type, converted: true, seconds: dur };
    } catch (e) {
      return { ok: false, reason: cancelled ? 'cancelled' : 'convert' };
    } finally { cleanup(); }
  }
  var videos = {
    // Testhaken: { maxBytes, forceConvert }
    _limits: {},
    // Direkt weiter, wenn schon mp4/webm und klein genug; sonst verkleinern.
    // -> { ok, blob, type, converted } | { ok:false, reason: 'no_convert'|'undecodable'|'too_long'|'too_big'|'convert'|'cancelled', seconds?, size? }
    prepare: async function (file, o) {
      o = o || {};
      var maxBytes = videos._limits.maxBytes || VIDEO_MAX_BYTES;
      var type = file && typeof file.type === 'string' ? file.type : '';
      if (!videos._limits.forceConvert && VIDEO_TYPES.indexOf(type) >= 0 && file.size <= maxBytes) return { ok: true, blob: file, type: type, converted: false };
      try { return await convertVideo(file, o, maxBytes); } catch (e) { return { ok: false, reason: 'convert' }; }
    },
    // -> { ok, video } | { ok:false, reason: 'demo'|'no_upload'|'type'|<Gründe von prepare>|'upload', detail? }
    // o: { onProgress({ step:'verkleinern'|'hochladen', ratio }), signal }
    add: async function (file, o) {
      o = o || {};
      if (demo) return { ok: false, reason: 'demo' };
      if (!ns.assets || typeof ns.assets.upload !== 'function') return { ok: false, reason: 'no_upload' };
      var type = file && typeof file.type === 'string' ? file.type : '';
      if (type.indexOf('video/') !== 0) return { ok: false, reason: 'type' };
      var pr = await videos.prepare(file, { signal: o.signal, onProgress: function (r) { if (o.onProgress) o.onProgress({ step: 'verkleinern', ratio: r }); } });
      if (!pr.ok) return pr;
      if (o.onProgress) o.onProgress({ step: 'hochladen', ratio: 0 });
      try {
        var r = await ns.assets.upload(pr.blob, { type: pr.type });
        return { ok: true, video: { id: r.id, url: '/_blob/' + r.id, kind: 'asset', size: r.sizeBytes || pr.blob.size, type: r.contentType || pr.type }, converted: pr.converted };
      } catch (e) { return { ok: false, reason: 'upload', detail: e && e.code ? String(e.code) : '' }; }
    },
    remove: async function (video) {
      if (!video || demo) return;
      if (ns.assets && typeof ns.assets.delete === 'function') {
        try { await ns.assets.delete(video.id); } catch (e) { /* egal (z. B. not_uploader) */ }
      }
    }
  };

  // ---------- Schreiben nur, wenn es Sinn hat ----------
  function canPush() { return !demo && !!ns.db && caps.canWrite !== false && !caps.writeRefused; }
  // Die Plattform hat ein korrektes Schreiben abgelehnt: in diesem Besuch nicht mehr versuchen
  function noteWriteError(e) {
    if (e && e.code === 'invalid_argument' && !caps.writeRefused) { caps.writeRefused = true; emitCaps(); }
  }
  var wchains = {};
  // je Dokument ein Schreibvorgang nach dem anderen; Ergebnis { ok, error }
  function writeChain(path, fn) {
    var prev = wchains[path] || Promise.resolve();
    var next = prev.then(fn).then(function (v) { return { ok: true, value: v }; }, function (e) { noteWriteError(e); return { ok: false, error: e }; });
    wchains[path] = next;
    return next;
  }

  // ---------- Abgleich einer Sammlung mit lokalem Zwischenspeicher (Hilfen, Produkte, Vorgaben) ----------
  // cfg: { name, lsKey, docPath (statt Sammlung: ein Dokument, Schlüssel 'app'), clean(raw), toDoc(entry), photoMax }
  function makeSynced(cfg) {
    var map = {}, listeners = [], pending = {}, watching = false;

    function emit() {
      var snap = Object.assign({}, map);
      listeners.slice().forEach(function (fn) { try { fn(snap); } catch (e) { /* egal */ } });
    }
    function persist() {
      var out = {};
      Object.keys(map).forEach(function (k) {
        var h = map[k];
        out[k] = Object.assign({}, h);
        if (Array.isArray(h.photos)) {
          out[k].photos = h.photos.map(function (p) {
            var o = { id: p.id, caption: p.caption, kind: p.kind === 'local' ? 'local' : 'asset' };
            if (p.thumb) o.thumb = p.thumb;
            return o;
          });
        }
      });
      ls.set(cfg.lsKey, JSON.stringify(out));
    }
    function loadLocal() {
      try {
        var raw = ls.get(cfg.lsKey);
        var o = raw ? JSON.parse(raw) : {};
        map = {};
        Object.keys(o || {}).forEach(function (k) { map[k] = cfg.clean(o[k]); });
      } catch (e) { map = {}; }
    }
    async function restoreLocalUrls() {
      var changed = false;
      var keys = Object.keys(map);
      for (var i = 0; i < keys.length; i++) {
        var photosOf = map[keys[i]].photos || [];
        for (var j = 0; j < photosOf.length; j++) {
          var p = photosOf[j];
          if (p.kind === 'local' && !p.url) {
            var u = await photos.restoreUrl(p);
            if (u) { p.url = u; changed = true; }
          }
        }
      }
      if (changed) emit();
    }
    function applySnapshot(snap) {
      if (snap.metadata && snap.metadata.fromCache && snap.empty) return;
      var next = {};
      snap.docs.forEach(function (d) {
        var v = d.data();
        if (!v) return;
        var raw = Object.assign({}, v);
        if (cfg.photoMax) {
          raw.photos = (Array.isArray(v.photos) ? v.photos : []).map(function (p) {
            return { id: p && p.id, caption: p && p.caption, kind: 'asset', thumb: p && p.thumb };
          });
        }
        var h = cfg.clean(raw);
        var local = map[d.id];
        if (local && local.unsynced && (local.updatedAt || 0) > (h.updatedAt || 0)) h = local; // lokale Änderung ist neuer
        else if (local && cfg.photoMax) {
          h.photos = h.photos.concat((local.photos || []).filter(function (p) { return p.kind === 'local'; })).slice(0, cfg.photoMax);
        }
        next[d.id] = h;
      });
      // nur auf dem Gerät: bleibt auch dann erhalten, wenn die Sammlung es nicht (mehr) kennt
      Object.keys(map).forEach(function (k) {
        var h = map[k];
        if (!next[k] && (h.sample || h.unsynced || pending[k])) next[k] = h;
      });
      map = next;
      persist();
      emit();
      // noch nicht gesendete Einträge einmal nachreichen; abgelehnt (writeRefused) -> bleiben auf dem Gerät
      if (canPush()) Object.keys(map).forEach(function (k) {
        var h = map[k];
        if (h.unsynced && !h.sample && !pending[k]) pushRemote(k);
      });
    }
    function docPathOf(key) { return cfg.docPath || (cfg.name + '/' + key); }
    function pushRemote(key) {
      var db = ns.db;
      var h = map[key];
      if (!db || !h || h.sample || !canPush()) return Promise.resolve(false);
      pending[key] = true;
      return writeChain(docPathOf(key), function () { return db.doc(docPathOf(key)).set(cfg.toDoc(map[key] || h)); }).then(function (r) {
        delete pending[key];
        if (map[key]) {
          if (r.ok) delete map[key].unsynced; else map[key].unsynced = true;
          persist();
          if (r.ok) emit();
        }
        return r.ok;
      });
    }
    var api = {
      get: function () { return Object.assign({}, map); },
      onChange: function (fn) {
        listeners.push(fn);
        return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
      },
      init: function () { loadLocal(); restoreLocalUrls(); return api.get(); },
      // genau ein onSnapshot
      startWatch: function () {
        if (watching || !ns.db) return;
        watching = true;
        try {
          var onErr = function () { /* Fehler: lokal weiter */ };
          if (cfg.docPath) {
            ns.db.doc(cfg.docPath).onSnapshot(function (d) {
              var ok = d && d.exists !== false && d.data();
              applySnapshot({ docs: ok ? [{ id: 'app', data: function () { return d.data(); } }] : [], empty: !ok, metadata: d && d.metadata });
            }, onErr);
          } else {
            ns.db.collection(cfg.name).onSnapshot(applySnapshot, onErr);
          }
        } catch (e) { watching = false; }
      },
      save: function (key, entry) {
        if (!key || demo) return Promise.resolve(false);
        var h = cfg.clean(entry);
        var old = map[key];
        if (old && old.sample) h.sample = true;
        if (!h.sample) h.unsynced = true;
        map[key] = h;
        persist();
        emit();
        return h.sample ? Promise.resolve(true) : pushRemote(key);
      },
      remove: function (key) {
        if (demo) return Promise.resolve(false);
        var old = map[key];
        delete map[key];
        persist();
        emit();
        var db = ns.db;
        if (old && !old.sample && db && canPush()) {
          return writeChain(docPathOf(key), function () { return db.doc(docPathOf(key)).delete(); }).then(function (r) { return r.ok; });
        }
        return Promise.resolve(true);
      },
      // Beispiel-Einträge lokal anlegen (nie nach db)
      putSample: function (m) {
        if (demo) return;
        Object.keys(m || {}).forEach(function (k) {
          if (!map[k] || map[k].sample) map[k] = cfg.clean(Object.assign({}, m[k], { sample: true }));
        });
        persist(); emit();
      },
      dropSample: function () {
        if (demo) return;
        Object.keys(map).forEach(function (k) { if (map[k].sample) delete map[k]; });
        persist(); emit();
      },
      clearLocal: function () { if (demo) return; map = {}; ls.del(cfg.lsKey); emit(); },
      _reset: function () { map = {}; pending = {}; watching = false; }
    };
    return api;
  }

  function cleanPhotos(list, max) {
    return (Array.isArray(list) ? list : []).filter(function (p) { return p && typeof p.id === 'string'; })
      .slice(0, max).map(function (p) {
        var kind = p.kind === 'local' ? 'local' : 'asset';
        var o = { id: p.id, caption: String(p.caption || ''), kind: kind, url: kind === 'asset' ? '/_blob/' + p.id : (p.url || '') };
        if (typeof p.thumb === 'string' && p.thumb.indexOf('data:image/') === 0 && p.thumb.length < 30000) o.thumb = p.thumb;
        return o;
      });
  }
  function cleanVideos(list, max) {
    return (Array.isArray(list) ? list : []).filter(function (v) { return v && typeof v.id === 'string' && v.id; })
      .slice(0, max).map(function (v) {
        return { id: v.id, url: '/_blob/' + v.id, kind: 'asset', size: typeof v.size === 'number' && v.size >= 0 ? v.size : 0, type: typeof v.type === 'string' ? v.type : 'video/mp4' };
      });
  }
  function sstr(v, n) { return String(v == null ? '' : v).slice(0, n); }

  // ----- Kundenkartei (Sammlung hilfen) -----
  function cleanHelp(h) {
    h = h || {};
    var np = h.navPoint && typeof h.navPoint.lat === 'number' && typeof h.navPoint.lng === 'number'
      ? { lat: h.navPoint.lat, lng: h.navPoint.lng } : null;
    var out = {
      text: String(h.text == null ? '' : h.text), code: String(h.code == null ? '' : h.code), navPoint: np,
      photos: cleanPhotos(h.photos, 4), videos: cleanVideos(h.videos, 3),
      updatedAt: typeof h.updatedAt === 'number' ? h.updatedAt : 0, by: String(h.by || ''),
      label: sstr(h.label, 120), address: sstr(h.address, 120), plz: sstr(h.plz, 10), city: sstr(h.city, 80), name: sstr(h.name, 120)
    };
    if (h.sample) out.sample = true;
    if (h.unsynced) out.unsynced = true;
    return out;
  }
  function helpDoc(h) {
    var d = {
      text: h.text, code: h.code, navPoint: h.navPoint,
      photos: h.photos.filter(function (p) { return p.kind !== 'local'; }).map(function (p) { return { id: p.id, caption: p.caption }; }),
      updatedAt: h.updatedAt, by: h.by, label: h.label || '',
      address: h.address || '', plz: h.plz || '', city: h.city || '', name: h.name || ''
    };
    if ((h.videos || []).length) d.videos = h.videos.map(function (v) { return { id: v.id, size: v.size, type: v.type }; });
    return d;
  }
  var helps = makeSynced({ name: 'hilfen', lsKey: HELP_LS, clean: cleanHelp, toDoc: helpDoc, photoMax: 4 });

  // ----- Produktkatalog (Sammlung produkte, nur Admin schreibt) -----
  function cleanProduct(h) {
    h = h || {};
    var th = typeof h.thumb === 'string' && h.thumb.indexOf('data:image/') === 0 && h.thumb.length < 30000 ? h.thumb : '';
    var out = {
      name: sstr(h.name, 120), text: sstr(h.text, 2000), thumb: th, photos: cleanPhotos(h.photos, 3), price: M.parseMoney(h.price),
      updatedAt: typeof h.updatedAt === 'number' ? h.updatedAt : 0, by: String(h.by || '')
    };
    if (h.unsynced) out.unsynced = true;
    return out;
  }
  function productDoc(h) {
    var d = {
      name: h.name, text: h.text, thumb: h.thumb || '',
      photos: h.photos.filter(function (p) { return p.kind !== 'local'; }).map(function (p) {
        var o = { id: p.id, caption: p.caption }; if (p.thumb) o.thumb = p.thumb; return o;
      }),
      updatedAt: h.updatedAt, by: h.by
    };
    if (h.price != null) d.price = h.price; // Verkaufspreis je Stück (Reklamationen)
    return d;
  }
  var products = makeSynced({ name: 'produkte', lsKey: PRODUCT_LS, clean: cleanProduct, toDoc: productDoc, photoMax: 3 });

  // ----- Zentrale Vorgaben (Dokument config/app, nur Admin schreibt) -----
  function cleanCentral(h) {
    h = h || {};
    function money(v) { return M.parseMoney(v); }
    var st = h.start || {}, py = h.pay || {}, ct = h.contact || {}, bl = h.billing || {};
    var out = {
      start: { label: sstr(st.label, 120), address: sstr(st.address, 200) },
      pay: { perPiece: money(py.perPiece), minPerTour: money(py.minPerTour) },
      contact: { whatsapp: sstr(ct.whatsapp, 40) },
      billing: { feeMonth: money(bl.feeMonth), penalty: money(bl.penalty), bonus: money(bl.bonus) },
      updatedAt: typeof h.updatedAt === 'number' ? h.updatedAt : 0, by: String(h.by || '')
    };
    if (h.unsynced) out.unsynced = true;
    return out;
  }
  var centralSync = makeSynced({
    name: 'config', docPath: 'config/app', lsKey: CENTRAL_LS, clean: cleanCentral,
    toDoc: function (h) { return { start: h.start, pay: h.pay, contact: h.contact, billing: h.billing, updatedAt: h.updatedAt, by: h.by }; }, photoMax: 0
  });
  // persist() der Sammlung schreibt { app: {...} }; für die Vorgaben genügt das
  var central = {
    get: function () { return centralSync.get().app || null; },
    onChange: function (fn) { return centralSync.onChange(function (m) { fn(m.app || null); }); },
    init: function () { centralSync.init(); return central.get(); },
    startWatch: centralSync.startWatch,
    save: function (doc) { return centralSync.save('app', doc); },
    clearLocal: centralSync.clearLocal
  };

  // ----- Tourenliste (Dokument config/touren, nur Admin schreibt) -----
  var tourenSync = makeSynced({
    name: 'config', docPath: 'config/touren', lsKey: TOUREN_LS, clean: function (h) { return M.normTourList(h); },
    toDoc: function (h) { return { list: h.list, alarm: h.alarm, autoOffer: h.autoOffer, updatedAt: h.updatedAt, by: h.by }; }, photoMax: 0
  });
  var touren = {
    get: function () { return tourenSync.get().app || null; },
    onChange: function (fn) { return tourenSync.onChange(function (m) { fn(m.app || null); }); },
    init: function () { tourenSync.init(); return touren.get(); },
    startWatch: tourenSync.startWatch,
    save: function (doc) { return tourenSync.save('app', doc); },
    clearLocal: tourenSync.clearLocal
  };

  // ----- Tagesstand der Touren (Sammlung status, ein Dokument je Datum und Tour) -----
  // Jedes Gerät schreibt nur den Stand seiner eigenen echten Tour. Läuft ein Schreibvorgang noch, merkt sich die
  // Plattform nur den neuesten Stand (kein Stau); danach folgt genau ein weiterer Schreibvorgang.
  var stSlots = {};
  var stDay = { date: '', list: [], state: 'aus' };
  var STATUS_KEEP_DAYS = 14, STATUS_CLEAN_MAX = 30;
  function stReason(r) { return r && r.error && r.error.code ? r.error.code : 'error'; }
  function stRun(id, slot, doc, waiters) {
    slot.running = true;
    var path = 'status/' + id;
    var db = ns.db;
    return writeChain(path, function () { return db.doc(path).set(doc); }).then(function (r) {
      slot.running = false;
      var res = r.ok ? { ok: true } : { ok: false, reason: stReason(r) };
      waiters.forEach(function (w) { w(res); });
      if (slot.pending) {
        var next = slot.pending, ws = slot.waiters;
        slot.pending = null; slot.waiters = [];
        if (canPush()) stRun(id, slot, next, ws);
        else ws.forEach(function (w) { w({ ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' }); });
      }
      return res;
    });
  }
  var status = {
    // doc: Tagesstand ohne Kundendaten -> { ok, reason }
    write: function (id, doc) {
      if (demo) return Promise.resolve({ ok: false, reason: 'demo' });
      if (!ns.db) return Promise.resolve({ ok: false, reason: 'no_db' });
      if (!canPush()) return Promise.resolve({ ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' });
      var slot = stSlots[id] = stSlots[id] || { running: false, pending: null, waiters: [] };
      if (slot.running) { slot.pending = doc; return new Promise(function (res) { slot.waiters.push(res); }); }
      return stRun(id, slot, doc, []);
    },
    // Admin: einen Tagesstand löschen (Dokument-ID <Datum>_<tourKey>) -> { ok, reason }
    remove: async function (id) {
      if (demo) return { ok: false, reason: 'demo' };
      if (!ns.db) return { ok: false, reason: 'no_db' };
      if (!canPush()) return { ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' };
      if (!id) return { ok: false, reason: 'error' };
      var path = 'status/' + id;
      var r = await writeChain(path, function () { return ns.db.doc(path).delete(); });
      return r.ok ? { ok: true } : { ok: false, reason: failReason(r) };
    },
    // Admin: ein onSnapshot auf alle Stände eines Tages; gibt die Abmeldung zurück. fn({ list, state })
    watchDay: function (date, fn) {
      var dead = false, unsub = null;
      stDay = { date: date, list: [], state: 'laedt' };
      var out = function () { if (!dead) { stDay = { date: date, list: stDay.list, state: stDay.state, fromCache: stDay.fromCache }; try { fn({ list: stDay.list.slice(), state: stDay.state, fromCache: stDay.fromCache === true }); } catch (e) { /* egal */ } } };
      if (demo || !ns.db) { stDay.state = 'aus'; return function () { }; }
      try {
        unsub = ns.db.collection('status').where('date', '==', date).onSnapshot(function (snap) {
          if (dead) return;
          var list = [];
          snap.docs.forEach(function (d) {
            var v = d.data();
            if (!v) return;
            var n = M.normStatus(v);
            if (n.date === date && n.tourKey) { n.id = d.id; list.push(n); }
          });
          stDay.list = list; stDay.state = 'bereit'; stDay.fromCache = !!(snap.metadata && snap.metadata.fromCache); out();
        }, function () { if (dead) return; stDay.state = 'fehler'; out(); });
      } catch (e) { stDay.state = 'fehler'; }
      return function () { dead = true; try { if (typeof unsub === 'function') unsub(); } catch (e) { /* egal */ } };
    },
    // zuletzt gemeldeter Stand des laufenden Listeners (für das Ende der Führung)
    day: function () { return { date: stDay.date, list: stDay.list.slice(), state: stDay.state }; },
    // Geräte mit Schreibrecht: heutige Stände (eigene Abfrage, unabhängig von watchDay) -> fn({ list, state, fromCache }); gibt die Abmeldung zurück
    watchToday: function (date, fn) {
      return watchQuery(function () { return ns.db.collection('status').where('date', '==', date); },
        function (v) { var n = M.normStatus(v); return n.date === date && n.tourKey ? n : null; }, fn);
    },
    // einmal lesen: date >= from und date < to (je optional) -> { ok, reason, list }
    range: function (from, to) { return rangeGet('status', from, to, function (v) { var n = M.normStatus(v); return n.date && n.tourKey ? n : null; }); },
    // Admin: Stände, die älter als 14 Tage sind, aus bereits eingesammelten Monaten (months: { 'JJJJ-MM': true }) löschen
    // (höchstens 30 je Aufruf) -> Anzahl. Ohne months wird nichts gelöscht.
    cleanup: function (now, months) { return cleanupCol('status', now, months); },
    STATUS_KEEP_DAYS: STATUS_KEEP_DAYS
  };

  // ----- Problem-Meldungen (Dokument meldungen/<fahrerKey>, ein Dokument je Fahrer) -----
  function deviceKey() {
    var k = ls.get(DEVICE_LS);
    if (!k) { k = M.uid('dev'); ls.set(DEVICE_LS, k); }
    return k;
  }
  function driverKey() { return Promise.resolve(caps.userId || deviceKey()); }
  function cleanItem(it) {
    it = it || {};
    return {
      at: typeof it.at === 'number' ? it.at : 0, date: sstr(it.date, 10), tour: sstr(it.tour, 120),
      no: M.toInt(it.no, 0), label: sstr(it.label, 160), name: sstr(it.name, 120), helpKey: sstr(it.helpKey, 190),
      reason: sstr(it.reason, 500), by: sstr(it.by, 80),
      kind: it.kind === 'hinweis' ? 'hinweis' : 'problem', text: sstr(it.text, 1000),
      // Meldungen ohne Art (vor Runde 3) waren immer „nicht zugestellt“
      delivered: it.delivered === true ? true : it.delivered === false ? false : (it.kind ? null : false),
      photo: it.photo && typeof it.photo.id === 'string' && it.photo.id ? { id: it.photo.id } : null,
      status: it.status === 'erledigt' ? 'erledigt' : 'offen',
      doneAt: typeof it.doneAt === 'number' ? it.doneAt : null,
      sample: !!it.sample // Meldung aus einer Beispiel-Tour
    };
  }
  var rep = { list: [], state: 'aus', listeners: [], watching: false, docs: {} };
  function repEmit() {
    var out = { list: rep.list.slice(), state: rep.state };
    rep.listeners.slice().forEach(function (fn) { try { fn(out); } catch (e) { /* egal */ } });
  }
  function repFlatten() {
    var all = [];
    Object.keys(rep.docs).forEach(function (owner) {
      var items = (rep.docs[owner] && rep.docs[owner].items) || {};
      Object.keys(items).forEach(function (id) {
        var it = cleanItem(items[id]);
        if (it.photo) it.photo = { id: it.photo.id, url: '/_blob/' + it.photo.id };
        all.push(Object.assign({ id: id, owner: owner }, it));
      });
    });
    all.sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    rep.list = all;
  }
  async function repGet(path) {
    var snap = await ns.db.doc(path).get();
    var d = snap && snap.exists !== false ? snap.data() : null;
    return d ? M.clone(d) : null;
  }
  function itemsOf(d) { return d && d.items && typeof d.items === 'object' ? d.items : {}; }
  function trimItems(items) {
    var keys = Object.keys(items);
    if (keys.length <= REPORT_MAX_ITEMS) return false;
    var done = keys.filter(function (k) { return items[k] && items[k].status === 'erledigt'; })
      .sort(function (a, b) { return (items[a].at || 0) - (items[b].at || 0); });
    var cut = false;
    while (keys.length > REPORT_MAX_ITEMS && done.length) { delete items[done.shift()]; keys = Object.keys(items); cut = true; }
    return cut;
  }
  var reports = {
    key: driverKey,
    state: function () { return rep.state; },
    list: function () { return rep.list.slice(); },
    // r: { id, at, date, tour, no, label, name, helpKey, reason, by } -> { ok, reason }
    add: async function (r) {
      if (demo) return { ok: false, reason: 'demo' };
      if (!ns.db) return { ok: false, reason: 'no_db' };
      if (!canPush()) return { ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' };
      var key = await driverKey();
      var path = 'meldungen/' + key;
      var item = cleanItem(Object.assign({}, r, { status: 'offen', doneAt: null }));
      var res = await writeChain(path, async function () {
        var cur = await repGet(path);
        var by = item.by;
        if (cur) {
          var items = Object.assign({}, itemsOf(cur)); items[r.id] = item;
          if (trimItems(items)) return ns.db.doc(path).set({ uid: key, by: by, updatedAt: Date.now(), items: items });
          var patch = { uid: key, by: by, updatedAt: Date.now(), items: {} };
          patch.items[r.id] = item;
          return ns.db.doc(path).update(patch);
        }
        var fresh = {}; fresh[r.id] = item;
        return ns.db.doc(path).set({ uid: key, by: by, updatedAt: Date.now(), items: fresh });
      });
      return res.ok ? { ok: true } : { ok: false, reason: (res.error && res.error.code) || 'error' };
    },
    // eigene Meldung nachführen (z. B. zugestellt): ein Schreibvorgang, nur vorhandene Felder -> { ok, reason }
    update: async function (id, patch) {
      if (demo) return { ok: false, reason: 'demo' };
      if (!ns.db) return { ok: false, reason: 'no_db' };
      if (!canPush()) return { ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' };
      var key = await driverKey();
      var path = 'meldungen/' + key;
      var c = cleanItem(patch || {}), out = {};
      ['kind', 'reason', 'text', 'delivered', 'photo'].forEach(function (f) { if (patch && f in patch) out[f] = c[f]; });
      var res = await writeChain(path, async function () {
        var cur = await repGet(path);
        if (!cur || !(id in itemsOf(cur))) return 'none';
        var upd = { updatedAt: Date.now(), items: {} };
        upd.items[id] = out;
        return ns.db.doc(path).update(upd);
      });
      return res.ok ? { ok: true } : { ok: false, reason: (res.error && res.error.code) || 'error' };
    },
    // eigene Meldung zurückziehen
    remove: async function (id) {
      if (demo) return { ok: false, reason: 'demo' };
      if (!ns.db) return { ok: false, reason: 'no_db' };
      if (!canPush()) return { ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' };
      var key = await driverKey();
      return reports.removeAs(key, id);
    },
    // Admin: Meldung (beliebiger Fahrer) löschen
    removeAs: async function (owner, id) {
      if (demo) return { ok: false, reason: 'demo' };
      if (!ns.db || !owner) return { ok: false, reason: 'no_db' };
      if (!canPush()) return { ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' };
      var path = 'meldungen/' + owner;
      var res = await writeChain(path, async function () {
        var cur = await repGet(path);
        if (!cur || !(id in itemsOf(cur))) return 'none';
        var items = Object.assign({}, itemsOf(cur)); delete items[id];
        return ns.db.doc(path).set(Object.assign({}, cur, { items: items, updatedAt: Date.now() }));
      });
      return res.ok ? { ok: true } : { ok: false, reason: (res.error && res.error.code) || 'error' };
    },
    // Admin: erledigt umschalten
    setStatus: async function (owner, id, done) {
      if (demo) return { ok: false, reason: 'demo' };
      if (!ns.db || !owner) return { ok: false, reason: 'no_db' };
      if (!canPush()) return { ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' };
      var path = 'meldungen/' + owner;
      var res = await writeChain(path, async function () {
        var cur = await repGet(path);
        if (!cur || !(id in itemsOf(cur))) return 'none';
        var patch = { updatedAt: Date.now(), items: {} };
        patch.items[id] = { status: done ? 'erledigt' : 'offen', doneAt: done ? Date.now() : null };
        return ns.db.doc(path).update(patch);
      });
      return res.ok ? { ok: true } : { ok: false, reason: (res.error && res.error.code) || 'error' };
    },
    // Admin-Liste: ein onSnapshot auf die Sammlung; startet nur für Admins mit db
    watch: function (fn) {
      rep.listeners.push(fn);
      try { fn({ list: rep.list.slice(), state: rep.state }); } catch (e) { /* egal */ }
      if (caps.isAdmin && settled.db && settled.user) reports.startWatch();
      return function () { rep.listeners = rep.listeners.filter(function (f) { return f !== fn; }); };
    },
    startWatch: function () {
      if (rep.watching || !ns.db || !caps.isAdmin) return;
      rep.watching = true; rep.state = 'laedt'; repEmit();
      var timer = setTimeout(function () { /* nur Hinweis: bleibt 'laedt', bis die Plattform antwortet */ }, 10000);
      try {
        ns.db.collection('meldungen').onSnapshot(function (snap) {
          clearTimeout(timer);
          rep.docs = {};
          snap.docs.forEach(function (d) { var v = d.data(); if (v) rep.docs[d.id] = v; });
          repFlatten(); rep.state = 'bereit'; repEmit();
        }, function () { clearTimeout(timer); rep.state = 'fehler'; repEmit(); });
      } catch (e) { clearTimeout(timer); rep.watching = false; rep.state = 'fehler'; repEmit(); }
    }
  };

  // =====================================================================
  // Admin 1 (PLAN 11): Fahrer, Einteilung, Listen, Übergabe, Abrechnung, Download
  // =====================================================================
  function dbOk() { return !demo && !!ns.db; }
  function errCode(r) { return r && r.error && r.error.code ? r.error.code : 'error'; }
  function failReason(r) { var c = errCode(r); return c === 'invalid_argument' ? 'refused' : c; }
  function noWrite() {
    if (demo) return { ok: false, reason: 'demo' };
    if (!ns.db) return { ok: false, reason: 'no_db' };
    if (!canPush()) return { ok: false, reason: caps.writeRefused ? 'refused' : 'not_allowed' };
    return null;
  }
  // ein onSnapshot auf ein Dokument -> fn({ doc|null, state:'bereit'|'fehler', fromCache }); gibt die Abmeldung zurück
  function watchDoc(path, clean, fn) {
    var dead = false, unsub = null;
    if (!dbOk()) return function () { };
    try {
      unsub = ns.db.doc(path).onSnapshot(function (d) {
        if (dead) return;
        var data = d && d.exists !== false ? d.data() : null;
        fn({ doc: data ? clean(M.clone(data), d.id) : null, state: 'bereit', fromCache: !!(d && d.metadata && d.metadata.fromCache) });
      }, function () { if (!dead) fn({ doc: null, state: 'fehler', fromCache: false }); });
    } catch (e) { setTimeout(function () { if (!dead) fn({ doc: null, state: 'fehler', fromCache: false }); }, 0); }
    return function () { dead = true; try { if (typeof unsub === 'function') unsub(); } catch (e) { /* egal */ } };
  }
  // ein onSnapshot auf eine Abfrage -> fn({ list:[{ id, ... }], state, fromCache }); build() liefert die Abfrage
  function watchQuery(build, clean, fn) {
    var dead = false, unsub = null;
    if (!dbOk()) return function () { };
    try {
      unsub = build().onSnapshot(function (snap) {
        if (dead) return;
        var list = [];
        snap.docs.forEach(function (d) {
          var v = d.data();
          if (!v) return;
          var c = clean(M.clone(v), d.id);
          if (c) { c.id = d.id; list.push(c); }
        });
        fn({ list: list, state: 'bereit', fromCache: !!(snap.metadata && snap.metadata.fromCache) });
      }, function () { if (!dead) fn({ list: [], state: 'fehler', fromCache: false }); });
    } catch (e) { setTimeout(function () { if (!dead) fn({ list: [], state: 'fehler', fromCache: false }); }, 0); }
    return function () { dead = true; try { if (typeof unsub === 'function') unsub(); } catch (e) { /* egal */ } };
  }
  // einmal lesen: date >= from und date < to (je optional) -> { ok, reason, list:[{ id, ... }] }
  async function rangeGet(col, from, to, clean) {
    if (!dbOk()) return { ok: false, reason: demo ? 'demo' : 'no_db', list: [] };
    try {
      var q = ns.db.collection(col);
      if (from) q = q.where('date', '>=', from);
      if (to) q = q.where('date', '<', to);
      var snap = await q.limit(1000).get(), list = [];
      (snap && snap.docs ? snap.docs : []).forEach(function (d) {
        var v = d.data();
        if (!v) return;
        var c = clean(M.clone(v), d.id);
        if (c) { c.id = d.id; list.push(c); }
      });
      return { ok: true, list: list };
    } catch (e) { return { ok: false, reason: (e && e.code) || 'error', list: [] }; }
  }
  // Dokumente, die älter als 14 Tage sind, löschen – nur aus Monaten, die als eingesammelt gelten (months: { 'JJJJ-MM': true })
  // höchstens 30 je Aufruf -> Anzahl
  async function cleanupCol(col, now, months) {
    if (demo || !ns.db || !caps.isAdmin || !canPush() || !months) return 0;
    var cutoff = M.todayISO(new Date((now == null ? Date.now() : now) - STATUS_KEEP_DAYS * 86400000)), n = 0;
    var list = Object.keys(months).filter(function (m) { return months[m] && M.isMonth(m); }).sort();
    for (var i = 0; i < list.length && n < STATUS_CLEAN_MAX; i++) {
      var lo = list[i] + '-01', nx = M.nextMonth(list[i]) + '-01', hi = nx < cutoff ? nx : cutoff;
      if (lo >= hi) continue;
      var snap;
      try { snap = await ns.db.collection(col).where('date', '>=', lo).where('date', '<', hi).limit(STATUS_CLEAN_MAX - n).get(); } catch (e) { continue; }
      var docs = (snap && snap.docs ? snap.docs : []).slice(0, STATUS_CLEAN_MAX - n);
      for (var j = 0; j < docs.length; j++) {
        var path = col + '/' + docs[j].id;
        var r = await writeChain(path, function () { return ns.db.doc(path).delete(); });
        if (r.ok) n += 1; else if (!canPush()) return n;
      }
    }
    return n;
  }

  // ----- Fahrer (team/fahrer, alle lesen) und Telefonnummern (intern/kontakt, nur Admin) -----
  function singleDoc(cfg) {
    var sync = makeSynced(cfg);
    var api = {
      get: function () { return sync.get().app || null; },
      onChange: function (fn) { return sync.onChange(function (m) { fn(m.app || null); }); },
      init: function () { sync.init(); return api.get(); },
      startWatch: sync.startWatch,
      save: function (doc) { return sync.save('app', doc); },
      clearLocal: sync.clearLocal, _reset: sync._reset
    };
    return api;
  }
  var team = singleDoc({
    name: 'team', docPath: 'team/fahrer', lsKey: TEAM_LS, clean: function (h) { return M.normTeam(h); },
    toDoc: function (h) { return { list: h.list, updatedAt: h.updatedAt, by: h.by }; }, photoMax: 0
  });
  var phones = singleDoc({
    name: 'intern', docPath: 'intern/kontakt', lsKey: PHONES_LS, clean: function (h) { return M.normPhones(h); },
    toDoc: function (h) { return { phones: h.phones, rates: h.rates || {}, updatedAt: h.updatedAt, by: h.by }; }, photoMax: 0
  });

  // ----- „Ich bin …“ (claims/<uid>) -----
  var claims = {
    // Admin: alle Anfragen -> fn({ list:[{ uid, fahrerId, name, at }], state })
    watchAll: function (fn) { return watchQuery(function () { return ns.db.collection('claims'); }, function (v, id) { return M.normClaim(v, id); }, fn); },
    // eigene Anfrage -> fn({ doc|null, state })
    watchOwn: function (uid, fn) { return uid ? watchDoc('claims/' + uid, function (v, id) { return M.normClaim(v, id); }, fn) : function () { }; },
    set: async function (uid, claim) {
      var no = noWrite(); if (no) return no;
      if (!uid) return { ok: false, reason: 'no_uid' };
      var doc = M.normClaim(Object.assign({}, claim, { uid: uid }), uid), path = 'claims/' + uid;
      var r = await writeChain(path, function () { return ns.db.doc(path).set(doc); });
      return r.ok ? { ok: true } : { ok: false, reason: failReason(r) };
    },
    remove: async function (uid) {
      var no = noWrite(); if (no) return no;
      if (!uid) return { ok: false, reason: 'no_uid' };
      var path = 'claims/' + uid;
      var r = await writeChain(path, function () { return ns.db.doc(path).delete(); });
      return r.ok ? { ok: true } : { ok: false, reason: failReason(r) };
    }
  };

  // ----- Einteilung je Tag (einteilung/<Datum>, alle lesen, Admin schreibt) -----
  var einteilung = {
    watch: function (date, fn) { return watchDoc('einteilung/' + date, function (v) { return M.normEinteilung(v, date); }, fn); },
    range: function (from) { return rangeGet('einteilung', from, '', function (v, id) { return M.normEinteilung(v, id); }); },
    // Ausnahme für eine Tour setzen (ex) oder entfernen (null); ein Schreibvorgang -> { ok, reason }
    setTour: async function (date, tourKey, ex, by) {
      var no = noWrite(); if (no) return no;
      if (!M.isISO(date) || !tourKey) return { ok: false, reason: 'invalid' };
      var path = 'einteilung/' + date;
      var r = await writeChain(path, async function () {
        var cur = M.normEinteilung(await repGet(path), date);
        if (ex) cur.tours[tourKey] = M.normException(Object.assign({}, ex, { by: ex.by || by || '', at: Date.now() }));
        else delete cur.tours[tourKey];
        cur.date = date; cur.updatedAt = Date.now();
        if (!Object.keys(cur.tours).length) return ns.db.doc(path).delete();
        return ns.db.doc(path).set(cur);
      });
      return r.ok ? { ok: true } : { ok: false, reason: failReason(r) };
    }
  };

  // ----- Zentrale Listen (listen/<Datum>_<tourKey>, Mitwirkende lesen, Admin schreibt) -----
  var LIST_DOC_MAX = 200 * 1024;
  var listen = {
    watchDay: function (date, fn) {
      return watchQuery(function () { return ns.db.collection('listen').where('date', '==', date); }, function (v, id) { return M.normListe(v, id); }, fn);
    },
    get: async function (id) {
      if (!dbOk()) return { ok: false, reason: demo ? 'demo' : 'no_db', doc: null };
      try { var d = await repGet('listen/' + id); return { ok: true, doc: d ? M.normListe(d, id) : null }; } catch (e) { return { ok: false, reason: (e && e.code) || 'error', doc: null }; }
    },
    range: function (from, to) { return rangeGet('listen', from, to, function (v, id) { return M.normListe(v, id); }); },
    // Liste ablegen (ersetzt eine vorhandene) -> { ok, replaced, reason: 'too_big'|'refused'|… }
    save: async function (id, doc) {
      var no = noWrite(); if (no) return no;
      var clean = M.normListe(doc, id);
      if (JSON.stringify(clean).length > LIST_DOC_MAX) return { ok: false, reason: 'too_big' };
      var path = 'listen/' + id, replaced = false;
      var r = await writeChain(path, async function () {
        replaced = !!(await repGet(path));
        return ns.db.doc(path).set(clean);
      });
      return r.ok ? { ok: true, replaced: replaced } : { ok: false, reason: failReason(r) };
    },
    remove: async function (id) {
      var no = noWrite(); if (no) return no;
      var path = 'listen/' + id;
      var r = await writeChain(path, function () { return ns.db.doc(path).delete(); });
      return r.ok ? { ok: true } : { ok: false, reason: failReason(r) };
    },
    cleanup: function (now, months) { return cleanupCol('listen', now, months); }
  };

  // ----- Übergabe (uebergabe/<Datum>_<tourKey>, Mitwirkende lesen und schreiben) -----
  var handover = {
    // alle ab einem Datum (Geräte mit Schreibrecht: heute und später) bzw. genau ein Tag (Admin: gewählter Tag)
    watchFrom: function (date, fn) {
      return watchQuery(function () { return ns.db.collection('uebergabe').where('date', '>=', date); }, function (v) { return M.normHandover(v); }, fn);
    },
    watchDay: function (date, fn) {
      return watchQuery(function () { return ns.db.collection('uebergabe').where('date', '==', date); }, function (v) { return M.normHandover(v); }, fn);
    },
    get: async function (id) {
      if (!dbOk()) return { ok: false, reason: demo ? 'demo' : 'no_db', doc: null };
      try { var d = await repGet('uebergabe/' + id); return { ok: true, doc: d ? M.normHandover(d) : null }; } catch (e) { return { ok: false, reason: (e && e.code) || 'error', doc: null }; }
    },
    range: function (from, to) { return rangeGet('uebergabe', from, to, function (v) { return M.normHandover(v); }); },
    // „Nur einer“: acquire (ttl 10 s) -> get -> fn(aktuell|null) -> schreiben, wenn fn { doc } oder { del:true } liefert.
    // fn liefert { skip:'grund' } für „nichts tun“. o: { holder, lease:false }
    // -> { ok, reason, doc, deleted, cur }  reason: 'busy' (jemand anderes ist dran), 'refused', Fehlercode oder der skip-Grund
    mutate: async function (id, fn, o) {
      o = o || {};
      var no = noWrite(); if (no) return no;
      var path = 'uebergabe/' + id;
      var r = await writeChain(path, async function () {
        if (o.lease !== false) {
          var a = await ns.db.doc(path).acquire({ holder: o.holder || deviceKey(), ttlMs: 10000 });
          if (!a || a.acquired !== true) return { busy: true };
        }
        var raw = await repGet(path), cur = raw ? M.normHandover(raw) : null;
        var out = fn(cur);
        if (!out || out.skip) return { skip: (out && out.skip) || 'unchanged', cur: cur };
        if (out.del) { await ns.db.doc(path).delete(); return { deleted: true, cur: cur }; }
        var doc = M.normHandover(out.doc);
        await ns.db.doc(path).set(doc);
        return { doc: doc, cur: cur };
      });
      if (!r.ok) return { ok: false, reason: failReason(r) };
      var v = r.value || {};
      if (v.busy) return { ok: false, reason: 'busy' };
      if (v.skip) return { ok: false, reason: v.skip, cur: v.cur };
      return { ok: true, doc: v.doc || null, deleted: !!v.deleted, cur: v.cur };
    },
    cleanup: function (now, months) { return cleanupCol('uebergabe', now, months); }
  };

  // ----- Monatsbuch (abrechnung/<JJJJ-MM>, nur Admin) -----
  var LEDGER_DOC_MAX = 240 * 1024;
  var ledger = {
    watch: function (ym, fn) { return watchDoc('abrechnung/' + ym, function (v) { return M.normLedger(v, ym); }, fn); },
    get: async function (ym) {
      if (!dbOk()) return { ok: false, reason: demo ? 'demo' : 'no_db', doc: null };
      try { var d = await repGet('abrechnung/' + ym); return { ok: true, doc: d ? M.normLedger(d, ym) : null }; } catch (e) { return { ok: false, reason: (e && e.code) || 'error', doc: null }; }
    },
    // fn(Monatsbuch|null) -> neues Monatsbuch oder null (nichts ändern); ein Schreibvorgang -> { ok, changed, doc, reason }
    update: async function (ym, fn) {
      var no = noWrite(); if (no) return no;
      if (!M.isMonth(ym)) return { ok: false, reason: 'invalid' };
      var path = 'abrechnung/' + ym;
      var r = await writeChain(path, async function () {
        var raw = await repGet(path), cur = raw ? M.normLedger(raw, ym) : null;
        var next = fn(cur);
        if (!next) return { changed: false, doc: cur };
        next = M.normLedger(next, ym);
        if (JSON.stringify(next).length > LEDGER_DOC_MAX) return { tooBig: true };
        await ns.db.doc(path).set(next);
        return { changed: true, doc: next };
      });
      if (!r.ok) return { ok: false, reason: failReason(r) };
      if (r.value.tooBig) return { ok: false, reason: 'too_big' };
      return { ok: true, changed: r.value.changed, doc: r.value.doc };
    }
  };

  // ----- Auszug je Fahrer (auszug/<uid>: alle lesen den eigenen, Admin schreibt) -----
  var auszug = {
    watch: function (uid, fn) { return uid ? watchDoc('auszug/' + uid, function (v) { return M.normAuszug(v); }, fn) : function () { }; },
    // Monat setzen (entry) oder entfernen (null) -> { ok, reason }
    write: async function (uid, ym, entry) {
      var no = noWrite(); if (no) return no;
      if (!uid || !M.isMonth(ym)) return { ok: false, reason: 'invalid' };
      var path = 'auszug/' + uid;
      var r = await writeChain(path, async function () {
        var cur = M.normAuszug(await repGet(path));
        if (entry) cur.months[ym] = M.normAuszugMonth(entry, ym); else delete cur.months[ym];
        return ns.db.doc(path).set(M.normAuszug(cur));
      });
      return r.ok ? { ok: true } : { ok: false, reason: failReason(r) };
    },
    // eigenen Satz des Fahrers spiegeln (rate:{perPiece,minPerTour} oder null), ohne die Monate anzutasten -> { ok, reason }
    setRate: async function (uid, rate) {
      var no = noWrite(); if (no) return no;
      if (!uid) return { ok: false, reason: 'invalid' };
      var path = 'auszug/' + uid, rt = M.normRate(rate);
      var r = await writeChain(path, async function () {
        var raw = await repGet(path);
        if (!raw && !rt) return null;
        var cur = M.normAuszug(raw);
        cur.rate = rt;
        return ns.db.doc(path).set(M.normAuszug(cur));
      });
      return r.ok ? { ok: true } : { ok: false, reason: failReason(r) };
    }
  };

  // ----- Datei anbieten (Fähigkeit downloads) -----
  var downloads = {
    available: function () { return !demo && !!(ns.downloads && typeof ns.downloads.save === 'function'); },
    // { filename, data } -> { ok, reason }; reason: 'demo' | 'unavailable' | Fehlercode der Plattform ('declined', 'too_large', …)
    save: async function (req) {
      if (demo) return { ok: false, reason: 'demo' };
      if (!ns.downloads || typeof ns.downloads.save !== 'function') return { ok: false, reason: 'unavailable' };
      try { await ns.downloads.save({ filename: String(req && req.filename || 'datei.txt'), data: req && req.data }); return { ok: true }; }
      catch (e) { return { ok: false, reason: (e && typeof e.code === 'string' && e.code) || 'unavailable' }; }
    }
  };

  App.platform = {
    ls: ls, probe: probe, caps: getCaps, onCaps: onCaps, ask: ask,
    speak: speak, stopSpeaking: stopSpeaking, wakeLock: wakeLock,
    helps: helps, products: products, central: central, touren: touren, status: status, reports: reports,
    team: team, phones: phones, claims: claims, einteilung: einteilung, listen: listen, handover: handover, ledger: ledger, auszug: auszug, downloads: downloads, photos: photos, videos: videos, VIDEO_TYPES: VIDEO_TYPES, VIDEO_MAX_BYTES: VIDEO_MAX_BYTES,
    canPush: canPush, setDemo: setDemo, isDemo: function () { return demo; }, resizeImage: resizeImage, decodeImage: decodeImage,
    makeCanvas: makeCanvas, canvasToBlob: canvasToBlob,
    PHOTO_MAX_SIDE: PHOTO_MAX_SIDE, PRODUCT_PHOTO_MAX_SIDE: PRODUCT_PHOTO_MAX_SIDE,
    // nur für Tests: Zustand zurücksetzen
    _reset: function () {
      probing = null; caps = M.defaultCaps(); demo = false;
      ns = { sample: null, db: null, user: null, assets: null, tts: null, downloads: null };
      settled = { db: false, user: false }; wchains = {};
      helps._reset(); products._reset(); centralSync._reset(); tourenSync._reset(); team._reset(); phones._reset();
      stSlots = {}; stDay = { date: '', list: [], state: 'aus' };
      rep.list = []; rep.state = 'aus'; rep.watching = false; rep.docs = {};
    }
  };
})();
