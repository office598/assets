/* Frühtour – extract.js
 * Bilder/PDF vorbereiten, Claude fragen, Antworten tolerant in das Modell abbilden, Seiten zusammenführen.
 * Der Teil ohne Bild (Prompts, Abbildung, Zusammenführen, Fehlertexte, Reihenfolge) läuft auch in Node. */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});
  var M = App.model;
  function tr(k, v) { return App.i18n.t(k, v); }
  function trMark(k) { return k; }

  var MAX_SIDE = 2400;          // lange Kante der vorbereiteten Seite
  var HALF_TOP = 0.58;          // obere Hälfte: 0 bis 58 %
  var HALF_BOTTOM = 0.42;       // untere Hälfte: 42 bis 100 %
  var PDF_WIDTH = 2000;         // PDF-Seiten werden etwa so breit gerendert
  var PDF_MAX_PAGES = 20;

  // ---------- Aufträge an Claude ----------
  var IMAGE_ONE = 'Du bekommst ein Bild der ganzen Seite.';
  var IMAGE_HALVES = 'Du bekommst zwei Bilder derselben Seite: Bild 1 ist der obere Teil (0 bis 58 % der Höhe), ' +
    'Bild 2 der untere Teil (42 bis 100 %). Der Streifen in der Mitte ist auf beiden Bildern zu sehen. ' +
    'Nenne jeden Stopp nur einmal, auch wenn er auf beiden Bildern vorkommt.';

  var PAGE_PROMPT = [
    'Du liest eine gedruckte Ausfahrliste einer Bäckerei (Foto, Screenshot oder PDF-Seite). %BILDER%',
    '',
    'Aufbau der Liste:',
    '- Kopf: "* AUSFAHRLISTE *", "Seite N", "Tour: …", "Logistikpartner: …", Datum (TT.MM.JJ), "Kommissionierzone: …" (das ist die Bäckerei bzw. das Lager) und km.',
    '- Nur auf Seite 1: eine Summenliste in mehreren Spalten mit Zeilen "Menge Artikel" (Gesamtstück je Artikel für die ganze Tour).',
    '- Danach die Stopps, jeder zwischen gestrichelten Linien. Links: Stoppnummer, daneben Straße und Hausnummer. Darunter steht optional ein Ablage- oder Weghinweis über ein bis zwei Zeilen (z. B. "Sackerl an Tür"). "adresse" enthält nur Straße und Hausnummer (mit Stiege/Top, falls angegeben). Beschreibungen, Wegbeschreibungen und andere Zusätze, auch wenn sie in derselben Zeile stehen, kommen in "hinweis". Rechts: "Nachname, Vorname", darunter "A-PLZ Ort" (kann umbrechen). Rechts neben dem Namen stehen manchmal fette Vermerke in Großbuchstaben (mit oder ohne Rahmen), auch mehrere: "PRO" = Probe, "NEU" = Neukunde (kann umrahmt sein), "RKL" = Reklamation, "TRG" = Trinkgeld.',
    '- Unter jedem Stopp stehen die Artikel als "Menge Artikel" in mehreren Spalten. Lies sie zeilenweise von links nach rechts. Ein Artikelname kann über zwei Zeilen umbrechen: "Salz-" und darunter "Stangerl" ist ein Artikel, "Salz-Stangerl".',
    '',
    'Regeln:',
    '- Handschriftliche Häkchen, Striche und Notizen sind keine Daten. Ignoriere sie.',
    '- Übernimm Text genau wie gedruckt. Erfinde nichts. Fehlt ein Feld, schreibe "" (Zahlen: 0). Bist du bei einem Wert unsicher, nenne das kurz im Feld "unsicher" des Stopps.',
    '- Ist ein Stopp am Bildrand abgeschnitten, gib ihn mit dem, was zu sehen ist, und "abgeschnitten":true aus. Fehlende Artikel lässt du weg.',
    '- "plz" nur die vier Ziffern ohne "A-". "datum" wie gedruckt (TT.MM.JJ). "vermerke": die Vermerke des Stopps als Liste von Codes, z. B. ["PRO","NEU"], sonst [].',
    '- Steht keine Summenliste auf dem Bild, ist "summen" leer. Ohne Kopf lässt du die Kopffelder leer.',
    '',
    'Antworte nur mit JSON, ohne Text davor oder danach. Aufbau:',
    '{"seite":1,"tour":"","datum":"TT.MM.JJ","partner":"","depot":"","km":0,"summen":[{"menge":15,"artikel":"Semmel"}],"stopps":[{"nr":1,"adresse":"","hinweis":"","name":"","plz":"","ort":"","vermerke":[],"artikel":[{"menge":1,"artikel":""}],"unsicher":"","abgeschnitten":false}]}',
    'Beispiel eines Stopps: {"nr":3,"adresse":"Lindenallee 12","hinweis":"Sackerl an Tür","name":"Bauer, Eva","plz":"5020","ort":"Salzburg","vermerke":["PRO"],"artikel":[{"menge":4,"artikel":"Semmel"},{"menge":2,"artikel":"Breze"}],"unsicher":"","abgeschnitten":false}'
  ].join('\n');

  var ORDER_PROMPT = [
    'Du ordnest die Stopps einer Brot-Zustelltour in Österreich (Salzburg und Umgebung) neu, damit die Fahrt kurz wird.',
    'Startadresse (Bäckerei): %START%',
    'Heimadresse (Ende der Tour): %HOME%',
    'Regeln:',
    '- Alle Stopps eines Orts bleiben beisammen.',
    '- Beginne in der Nähe der Startadresse und ende möglichst nahe der Heimadresse. Ist eine Adresse leer, ignoriere sie.',
    '- Innerhalb eines Orts bleibt die Reihenfolge der Liste.',
    '- Nimm jeden Stopp genau einmal. Erfinde keine Stopps.',
    'Stopps (Nummer | Adresse | PLZ | Ort), in der Reihenfolge der Liste:',
    '%STOPPS%',
    'Antworte nur mit JSON: {"reihenfolge":[<Nummern aller Stopps in neuer Reihenfolge>],"grund":"<ein kurzer Satz>"}'
  ].join('\n');

  function pagePrompt(halves) { return PAGE_PROMPT.replace('%BILDER%', halves ? IMAGE_HALVES : IMAGE_ONE); }

  // ---------- Fehlertexte ----------
  var ERROR_TEXT = {
    not_granted: trMark('Ohne Freigabe kann Claude die Liste nicht lesen. Du kannst die Stopps von Hand eingeben.'),
    not_declared: trMark('Ohne Freigabe kann Claude die Liste nicht lesen. Du kannst die Stopps von Hand eingeben.'),
    capability_disabled: trMark('Claude steht hier nicht zur Verfügung. Du kannst die Stopps von Hand eingeben.'),
    capability_removed: trMark('Claude steht hier nicht zur Verfügung. Du kannst die Stopps von Hand eingeben.'),
    sampling_disabled: trMark('Claude ist für dein Konto nicht verfügbar. Du kannst die Stopps von Hand eingeben.'),
    images_unavailable: trMark('Mit diesem Zugang kann Claude keine Bilder lesen. Du kannst die Stopps von Hand eingeben.'),
    rate_limited: trMark('Claude ist gerade ausgelastet oder dein Kontingent ist erschöpft. Versuch es später nochmal.'),
    image_rejected: trMark('Claude konnte ein Bild nicht lesen. Nimm die Seite neu auf oder wähle ein anderes Bild.'),
    invalid_json: trMark('Claude hat keine brauchbare Antwort geliefert. Versuch es nochmal oder gib die Stopps von Hand ein.'),
    refused: trMark('Claude hat diese Seite nicht gelesen. Versuch ein anderes Foto.'),
    empty_completion: trMark('Claude hat nichts geliefert. Versuch es nochmal.'),
    session_expired: trMark('Du bist nicht mehr angemeldet. Lade die Seite neu und versuch es nochmal.'),
    prompt_too_large: trMark('Die Liste ist zu groß für einen Durchgang. Lies weniger Seiten auf einmal.'),
    cancelled: '',
    upstream_error: trMark('Das Auslesen hat nicht geklappt. Prüf die Verbindung und versuch es nochmal.')
  };
  function errorText(code) {
    var c = code && typeof code === 'object' ? code.code : code;
    return Object.prototype.hasOwnProperty.call(ERROR_TEXT, c) ? tr(ERROR_TEXT[c]) : tr(ERROR_TEXT.upstream_error);
  }

  // ---------- Abbildung der Antwort ----------
  function str(v) { return M.str(v); }
  function toISODate(v) {
    var s = str(v);
    if (!s) return '';
    var iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return s;
    var m = s.match(/(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{2,4})/);
    if (!m) return '';
    var y = parseInt(m[3], 10);
    if (m[3].length <= 2) y += 2000;
    var mo = parseInt(m[2], 10), d = parseInt(m[1], 10);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return '';
    return y + '-' + (mo < 10 ? '0' : '') + mo + '-' + (d < 10 ? '0' : '') + d;
  }
  function cleanPlz(v) {
    var digits = String(v == null ? '' : v).replace(/\D/g, '');
    var four = digits.match(/\d{4}/);
    return four ? four[0] : digits;
  }
  function joinWrapped(s) { return str(s).replace(/-\s+(?=[A-Za-zÄÖÜäöüß])/g, '-'); }
  function mapItems(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (it) {
      if (!it || typeof it !== 'object') return;
      var name = joinWrapped(it.artikel != null ? it.artikel : it.name);
      if (!name) return;
      var q = M.toInt(it.menge != null ? it.menge : it.qty, 1);
      out.push({ name: name, qty: q > 0 ? q : 1, packed: false });
    });
    return out;
  }
  function mapStop(s) {
    if (!s || typeof s !== 'object') return null;
    var plz = cleanPlz(s.plz), city = str(s.ort != null ? s.ort : s.city);
    var m = city.match(/^(?:A[-\s]*)?(\d{4})\s+(.+)$/i);
    if (m) { if (!plz) plz = m[1]; city = m[2]; }
    var stop = {
      no: M.toInt(s.nr != null ? s.nr : s.no, 0), address: str(s.adresse != null ? s.adresse : s.address),
      note: str(s.hinweis != null ? s.hinweis : s.note), name: str(s.name), plz: plz, city: city,
      marks: M.normMarks(Array.isArray(s.vermerke) ? s.vermerke : (typeof s.vermerke === 'string' ? s.vermerke.split(/[\s,;]+/) : []),
        s.neu === true || /^(true|ja|neu)$/i.test(String(s.neu || ''))),
      items: mapItems(s.artikel != null ? s.artikel : s.items), unsure: str(s.unsicher), cut: s.abgeschnitten === true
    };
    if (!stop.no && !stop.address && !stop.name && !stop.items.length) return null;
    return stop;
  }
  // rohe Antwort einer Seite -> { seite, tour, datum, partner, depot, km, summen, stopps }
  function mapAnswer(raw) {
    if (Array.isArray(raw)) raw = { stopps: raw };
    if (!raw || typeof raw !== 'object') return { seite: 0, tour: '', datum: '', partner: '', depot: '', km: 0, summen: [], stopps: [] };
    var sums = [];
    (Array.isArray(raw.summen) ? raw.summen : []).forEach(function (r) {
      if (!r) return;
      var name = joinWrapped(r.artikel != null ? r.artikel : r.name);
      var q = M.toInt(r.menge != null ? r.menge : r.qty, 0);
      if (name && q > 0) sums.push({ name: name, qty: q });
    });
    var list = raw.stopps != null ? raw.stopps : raw.stops;
    var stops = [];
    (Array.isArray(list) ? list : []).forEach(function (s) { var x = mapStop(s); if (x) stops.push(x); });
    return {
      seite: M.toInt(raw.seite, 0), tour: str(raw.tour), datum: toISODate(raw.datum), partner: str(raw.partner),
      depot: str(raw.depot), km: M.toInt(raw.km, 0), summen: sums, stopps: stops
    };
  }

  // ---------- Zusammenführen ----------
  function pcs(stop) { return M.pieces(stop); }
  // pages: Liste abgebildeter Seiten (mapAnswer) in Seitenreihenfolge -> { head, totals, stops, merged }
  function mergePages(pages) {
    var head = { tour: '', datum: '', partner: '', depot: '', km: 0 };
    var totals = [], seenTotal = {};
    var groups = {}, order = [], loose = [];
    (pages || []).forEach(function (p) {
      if (!p) return;
      ['tour', 'datum', 'partner', 'depot'].forEach(function (k) { if (!head[k] && p[k]) head[k] = p[k]; });
      if (!head.km && p.km) head.km = p.km;
      (p.summen || []).forEach(function (t) {
        var k = M.productKey(t.name);
        if (k && !seenTotal[k]) { seenTotal[k] = true; totals.push({ name: t.name, qty: t.qty }); }
      });
      (p.stopps || []).forEach(function (s) {
        if (!s.no) { loose.push(s); return; }
        if (!groups[s.no]) { groups[s.no] = []; order.push(s.no); }
        groups[s.no].push(s);
      });
    });
    var merged = 0, stops = [];
    order.sort(function (a, b) { return a - b; }).forEach(function (no) {
      var vs = groups[no], best = vs[0];
      if (vs.length > 1) {
        merged += 1;
        vs.forEach(function (v) {
          var better = (best.cut && !v.cut) || (best.cut === v.cut && pcs(v) > pcs(best));
          if (better) best = v;
        });
        best = Object.assign({}, best);
        // fehlende Felder aus den anderen Lesungen auffüllen
        vs.forEach(function (v) {
          ['address', 'note', 'name', 'plz', 'city'].forEach(function (f) { if (!best[f] && v[f]) best[f] = v[f]; });
          best.marks = M.normMarks((best.marks || []).concat(v.marks || []));
        });
        best.cut = vs.every(function (v) { return v.cut; });
        var msg = tr('Doppelt gelesen (Seitenrand), bitte prüfen.');
        best.unsure = best.unsure ? (best.unsure.indexOf(msg) >= 0 ? best.unsure : best.unsure + ' ' + msg) : msg;
      }
      stops.push(best);
    });
    return { head: head, totals: totals, stops: stops.concat(loose), merged: merged };
  }
  function toTour(m, opts) {
    opts = opts || {};
    var tour = M.newTour({
      title: m.head.tour, date: m.head.datum || M.todayISO(), depot: m.head.depot, km: m.head.km, partner: m.head.partner,
      totals: m.totals, stops: m.stops, readTier: opts.tier || 'default', readBy: opts.readBy || 'claude'
    });
    // unterschiedlich gelesene Schreibweisen desselben Artikels angleichen, sonst meldet die Kontrolle Scheinfehler
    M.alignItemNames(tour);
    return tour;
  }

  // Fortschritt aus dem Strom: Anzahl bereits erkannter Stopps
  function countStops(text) {
    var m = String(text || '').match(/"nr"\s*:/g);
    return m ? m.length : 0;
  }

  // ---------- Bilder vorbereiten (nur Browser) ----------
  async function preparePage(source, opts) {
    opts = opts || {};
    var P = App.platform;
    var d = await P.decodeImage(source);
    try {
      var scale = Math.min(1, MAX_SIDE / Math.max(d.w, d.h));
      var W = Math.max(1, Math.round(d.w * scale)), H = Math.max(1, Math.round(d.h * scale));
      async function crop(y0, y1) {
        var sy = Math.round(d.h * y0), sh = Math.max(1, Math.round(d.h * (y1 - y0)));
        var ch = Math.max(1, Math.round(H * (y1 - y0)));
        var c = P.makeCanvas(W, ch), ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, ch);
        ctx.drawImage(d.src, 0, sy, d.w, sh, 0, 0, W, ch);
        return P.canvasToBlob(c, 'image/jpeg', 0.88);
      }
      if (opts.split) {
        return { halves: true, images: [await crop(0, HALF_TOP), await crop(HALF_BOTTOM, 1)] };
      }
      return { halves: false, images: [await crop(0, 1)] };
    } finally { d.close(); }
  }

  // Seite lesen -> abgebildete Seite. opts: { tier, signal, onCount(n), onText }
  async function readPage(prepared, opts) {
    opts = opts || {};
    var raw = await App.platform.ask.json(pagePrompt(prepared.halves), {
      images: prepared.images, tier: opts.tier, signal: opts.signal,
      onText: function (text) {
        if (opts.onCount) opts.onCount(countStops(text));
        if (opts.onText) opts.onText(text);
      }
    });
    return mapAnswer(raw);
  }

  // ---------- PDF ----------
  function loadScript(src) {
    return new Promise(function (res, rej) {
      if (typeof document === 'undefined') return rej(new Error('kein Browser'));
      var s = document.createElement('script');
      s.src = src; s.onload = function () { res(); }; s.onerror = function () { rej(new Error('Skript nicht ladbar')); };
      document.head.appendChild(s);
    });
  }
  async function ensurePdfJs() {
    if (!globalThis.pdfjsLib) await loadScript('js/vendor/pdf.min.js');
    var lib = globalThis.pdfjsLib;
    if (!lib) throw new Error('pdf.js fehlt');
    lib.GlobalWorkerOptions.workerSrc = 'js/vendor/pdf.worker.min.js';
    return lib;
  }
  // PDF-Datei -> [ { blob, name } ] (je Seite ein JPEG, etwa 2000 px breit)
  async function renderPdf(file, onPage) {
    var lib = await ensurePdfJs();
    var buf = await file.arrayBuffer();
    var pdf = await lib.getDocument({ data: buf }).promise;
    var out = [], total = pdf.numPages, n = Math.min(total, PDF_MAX_PAGES);
    for (var i = 1; i <= n; i++) {
      var page = await pdf.getPage(i);
      var base = page.getViewport({ scale: 1 });
      var vp = page.getViewport({ scale: PDF_WIDTH / base.width });
      var c = App.platform.makeCanvas(Math.round(vp.width), Math.round(vp.height));
      var ctx = c.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      var blob = await App.platform.canvasToBlob(c, 'image/jpeg', 0.9);
      out.push({ blob: blob, name: tr('{name} · Seite {n}', { name: file.name || 'PDF', n: i }) });
      if (onPage) onPage(i, n);
      try { page.cleanup(); } catch (e) { /* egal */ }
    }
    try { pdf.destroy(); } catch (e) { /* egal */ }
    return { pages: out, total: total };
  }

  // ---------- PDF lokal lesen (Textebene, ohne Claude) ----------
  var LOCAL_MAX_PAGES = 60;
  var MIN_TEXT_ITEMS = 20;      // weniger Text: gescanntes PDF
  // pdf.js getTextContent().items -> Textstücke für App.pdfparse (y von oben gemessen, h = Schriftgröße)
  function textItems(items, viewHeight) {
    var out = [];
    (items || []).forEach(function (it) {
      if (!it || typeof it.str !== 'string' || !Array.isArray(it.transform)) return;
      var tf = it.transform;
      out.push({
        str: it.str, x: tf[4], y: viewHeight - tf[5], w: it.width || 0,
        h: Math.hypot(tf[2], tf[3]) || it.height || 0, font: it.fontName || ''
      });
    });
    return out;
  }
  // PDF-Dateien -> { ok, tour, problems, noText }. Wirft nur, wenn das PDF nicht zu öffnen ist.
  // opts: Funktion (onPage) wie bisher oder { onPage, lenient } – lenient geht an App.pdfparse.parse
  async function readPdfLocal(files, opts) {
    var onPage = typeof opts === 'function' ? opts : (opts && opts.onPage) || null;
    var parseOpts = opts && typeof opts === 'object' && opts.lenient === true ? { lenient: true } : undefined;
    var lib = await ensurePdfJs();
    var pages = [], textCount = 0, rotated = false;
    for (var f = 0; f < files.length; f++) {
      var buf = await files[f].arrayBuffer();
      var pdf = await lib.getDocument({ data: buf }).promise;
      var n = Math.min(pdf.numPages, LOCAL_MAX_PAGES);
      if (pdf.numPages > n) { try { pdf.destroy(); } catch (e) { /* egal */ } return { ok: false, tour: null, noText: false, problems: [tr('Das PDF hat mehr als {n} Seiten.', { n: LOCAL_MAX_PAGES })] }; }
      for (var i = 1; i <= n; i++) {
        var page = await pdf.getPage(i);
        var vp = page.getViewport({ scale: 1 });
        if (page.rotate % 360 !== 0) rotated = true;
        var content = await page.getTextContent();
        var items = textItems(content.items, vp.height);
        items.forEach(function (t) { if (t.str.trim()) textCount += 1; });
        pages.push({ width: vp.width, height: vp.height, items: items });
        if (onPage) onPage(pages.length);
        try { page.cleanup(); } catch (e) { /* egal */ }
      }
      try { pdf.destroy(); } catch (e) { /* egal */ }
    }
    if (textCount < MIN_TEXT_ITEMS) return { ok: false, tour: null, noText: true, problems: [tr('Im PDF steht kein Text (gescannt oder Foto).')] };
    if (rotated) return { ok: false, tour: null, noText: false, problems: [tr('Das PDF ist gedreht gespeichert.')] };
    var res = App.pdfparse.parse(pages, parseOpts);
    return { ok: res.ok, tour: res.tour, problems: res.problems, noText: false };
  }

  // Fehlertext, wenn die lokale Lesung scheitert und Claude fehlt
  function localErrorText(res) {
    if (res && res.noText) return tr('Im PDF steht kein Text, es ist vermutlich ein Scan. Gib die Stopps von Hand ein oder öffne die Seite in Claude und lies Fotos der Seiten ein.');
    var list = ((res && res.problems) || []).slice(0, 3).join(' ');
    return tr('Die App konnte das PDF nicht sicher lesen. {list}Gib die Stopps von Hand ein oder öffne die Seite in Claude.', { list: list ? list + ' ' : '' });
  }

  // ---------- Reihenfolge-Vorschlag ----------
  function orderKeys(stops) {
    var seen = {}, unique = true;
    stops.forEach(function (s) { if (!(s.no > 0) || seen[s.no]) unique = false; seen[s.no] = true; });
    return stops.map(function (s, i) { return unique ? s.no : i + 1; });
  }
  function buildOrderPrompt(tour, settings) {
    var keys = orderKeys(tour.stops);
    var lines = tour.stops.map(function (s, i) { return [keys[i], s.address, s.plz, s.city].join(' | '); });
    return ORDER_PROMPT
      .replace('%START%', (settings && settings.start && settings.start.address) || '(unbekannt)')
      .replace('%HOME%', (settings && settings.home && settings.home.address) || '(unbekannt)')
      .replace('%STOPPS%', lines.join('\n'));
  }
  // Antwort prüfen: nur annehmen, wenn es genau eine Umordnung aller Stopps ist. -> { order, reason, moved } oder null
  function mapOrder(answer, tour) {
    var stops = tour.stops, keys = orderKeys(stops);
    if (!answer || !Array.isArray(answer.reihenfolge) || answer.reihenfolge.length !== stops.length) return null;
    var byKey = {};
    stops.forEach(function (s, i) { byKey[keys[i]] = s.id; });
    var used = {}, order = [];
    for (var i = 0; i < answer.reihenfolge.length; i++) {
      var k = M.toInt(answer.reihenfolge[i], NaN);
      if (!(k in byKey) || used[k]) return null;
      used[k] = true; order.push(byKey[k]);
    }
    var moved = 0;
    order.forEach(function (id, i) { if (stops[i].id !== id) moved += 1; });
    return { order: order, reason: str(answer.grund), moved: moved };
  }
  async function suggestOrder(tour, settings, opts) {
    opts = opts || {};
    var raw = await App.platform.ask.json(buildOrderPrompt(tour, settings), { tier: 'default', signal: opts.signal });
    var res = mapOrder(raw, tour);
    if (!res) throw { code: 'invalid_json', message: 'Reihenfolge unbrauchbar' };
    return res;
  }

  App.extract = {
    PAGE_PROMPT: PAGE_PROMPT, ORDER_PROMPT: ORDER_PROMPT, IMAGE_ONE: IMAGE_ONE, IMAGE_HALVES: IMAGE_HALVES,
    MAX_SIDE: MAX_SIDE, HALF_TOP: HALF_TOP, HALF_BOTTOM: HALF_BOTTOM, PDF_WIDTH: PDF_WIDTH,
    pagePrompt: pagePrompt, errorText: errorText, mapAnswer: mapAnswer, mapStop: mapStop, toISODate: toISODate,
    mergePages: mergePages, toTour: toTour, countStops: countStops,
    preparePage: preparePage, readPage: readPage, renderPdf: renderPdf, readPdfLocal: readPdfLocal, textItems: textItems, localErrorText: localErrorText,
    buildOrderPrompt: buildOrderPrompt, mapOrder: mapOrder, suggestOrder: suggestOrder
  };
})();
