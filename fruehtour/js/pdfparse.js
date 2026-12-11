/* Frühtour – pdfparse.js
 * Liest die digitale Ausfahrliste (PDF mit Textebene) aus den Textstücken von pdf.js, ganz ohne Claude.
 * Arbeitet nach der Geometrie (Spalten, Zeilenlage, Abstand zwischen den Stopps), nicht nach festen Zeichenstellen.
 * Rein, läuft im Browser und in Node. Eingabe: Seiten { width, height, items:[{ str, x, y, w, h, font }] },
 * y von oben gemessen. Ausgabe: { ok, tour, problems }.
 * Zum Abbilden in das Modell nutzt es zur Laufzeit App.extract (mapAnswer, mergePages, toTour). */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});
  function tr(k, v) { return App.i18n.t(k, v); }
  function trMark(k) { return k; }

  var TOL = 1.6;            // Toleranz für "gleiche Zeile" / Mittelpunkt
  var MIN_PITCH = 9.5;      // Zeilenabstand innerhalb eines Namens (normal 12)
  var MAX_PITCH = 14.5;
  var MAX_LINES = 6;        // so viele Zeilen darf ein Name umbrechen
  var QTY_GAP_MIN = 0.3;    // Abstand rechter Rand der Menge bis Namensanfang
  var QTY_GAP_MAX = 7;
  var CHAIN_PITCH = 13.5;   // Hinweiszeilen in dichter Folge (normal 12)
  var STOP_BAND = 14;       // so weit darf der Name einer Menge von ihr entfernt stehen (3 Zeilen)
  var STOP_TOP = 13;        // Adresszeilen dürfen so weit über der Stoppnummer stehen
  var WORD_X = 1;           // so genau steht die Folgezeile eines Namens unter der ersten
  var BODY_GAP = 7.5;       // Artikelzeilen beginnen etwa 15 unter dem Kopf; bis hierher gehört noch zum Kopf

  function norm(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function isDigits(t) { return /^\d{1,4}$/.test(t.str); }
  // Zahl = Menge oder Stoppnummer. Eine Zahl, die als eigene Zeile zu einem umbrochenen Namen gehört, zählt als Text.
  function isNum(t) { return isDigits(t) && !t.word; }
  // Umbrochene Namen wie "Wurzelbrot" / "250": Die Zahl steht bündig unter der Textzeile davor, im normalen
  // Zeilenabstand. Mengen stehen rechtsbündig links vom Namen, Stoppnummern in einer eigenen Spalte ganz links;
  // unter einem Textstück mit demselben linken Rand steht keine von beiden.
  function markWords(tokens) {
    var sorted = tokens.filter(isDigits).sort(byY);
    sorted.forEach(function (n) {
      if (n.word) return;
      for (var i = 0; i < tokens.length; i++) {
        var t = tokens[i], d = n.y - t.y;
        if (t === n || (isDigits(t) && !t.word)) continue;
        if (Math.abs(t.x - n.x) <= WORD_X && d >= MIN_PITCH && d <= MAX_PITCH) { n.word = true; return; }
      }
    });
    return tokens;
  }
  function right(t) { return t.x + (t.w || 0); }
  function byY(a, b) { return a.y - b.y || a.x - b.x; }
  function byX(a, b) { return a.x - b.x || a.y - b.y; }
  // Zeilenende "-" klebt ohne Leerzeichen an, sonst mit Leerzeichen
  function joinLines(lines) {
    var out = '';
    lines.forEach(function (l) {
      l = norm(l);
      if (!l) return;
      if (!out) out = l; else out += (/-$/.test(out) ? '' : ' ') + l;
    });
    return out;
  }

  // Textstücke -> Zeilen (gleiche y-Lage), je Zeile die Stücke von links nach rechts
  function toLines(tokens) {
    var sorted = tokens.slice().sort(byY), lines = [];
    sorted.forEach(function (t) {
      var last = lines[lines.length - 1];
      if (last && Math.abs(t.y - last.y) <= TOL) { last.tokens.push(t); }
      else lines.push({ y: t.y, tokens: [t] });
    });
    lines.forEach(function (l) {
      l.tokens.sort(byX);
      var text = '', prev = null;
      l.tokens.forEach(function (t) {
        if (prev && t.x - right(prev) > 0.8) text += ' ';
        text += t.str; prev = t;
      });
      l.text = norm(text); l.x = l.tokens[0].x;
    });
    return lines;
  }

  // ---------- Artikel-Raster (Summenliste und Artikel unter einem Stopp) ----------
  // tokens: nicht leere Textstücke -> { items:[{ name, qty, y0, y1, col }], problems }
  function parseGrid(tokens, label) {
    var problems = [], items = [];
    markWords(tokens);
    var nums = tokens.filter(isNum), texts = tokens.filter(function (t) { return !isNum(t); });
    if (!tokens.length) return { items: items, problems: problems };
    // Spalten: Namensanfang rechts neben jeder Mengenzahl (Mengen stehen rechtsbündig vor dem Namen)
    var anchors = [];
    nums.forEach(function (n) {
      var e = right(n), best = null;
      texts.forEach(function (t) {
        var gap = t.x - e;
        if (gap < QTY_GAP_MIN || gap > QTY_GAP_MAX) return;
        var dy = Math.abs(t.y - n.y);
        if (dy > MAX_PITCH * 2) return;
        if (!best || dy < best.dy) best = { x: t.x, dy: dy };
      });
      n.col = null;
      if (best) { n.anchor = best.x; anchors.push(best.x); }
      else { n.anchor = null; }
    });
    anchors.sort(function (a, b) { return a - b; });
    var cols = [];
    anchors.forEach(function (a) {
      var c = cols[cols.length - 1];
      if (c && a - c.x <= 2) { c.n += 1; c.x = (c.x * (c.n - 1) + a) / c.n; } else cols.push({ x: a, n: 1, qtys: [], lines: [] });
    });
    function colFor(x, slack) {
      var hit = null;
      cols.forEach(function (c) { if (c.x - slack <= x) hit = c; });
      return hit;
    }
    var lost = 0;
    nums.forEach(function (n) {
      if (n.anchor == null) { lost += 1; return; }
      var c = colFor(n.anchor, 2.5); c.qtys.push(n);
    });
    if (lost) problems.push(tr('{label}: {n} Mengenangabe(n) ohne Artikelname.', { label: label, n: lost }));
    var strays = 0;
    texts.forEach(function (t) {
      var c = colFor(t.x, 2.5);
      if (!c) { strays += 1; return; }
      c.lines.push(t);
    });
    if (strays) problems.push(tr('{label}: {n} Textstück(e) außerhalb der Artikelspalten.', { label: label, n: strays }));
    cols.forEach(function (c, ci) {
      var lines = toLines(c.lines);
      var qtys = c.qtys.slice().sort(byY);
      var i = 0;
      qtys.forEach(function (q) {
        var took = false;
        for (var n = 1; n <= MAX_LINES && i + n <= lines.length && !took; n++) {
          var ok = true, mean = 0;
          for (var k = 0; k < n; k++) {
            mean += lines[i + k].y;
            if (k > 0) { var d = lines[i + k].y - lines[i + k - 1].y; if (d < MIN_PITCH || d > MAX_PITCH) ok = false; }
          }
          mean /= n;
          if (ok && Math.abs(mean - q.y) <= TOL) {
            var grp = lines.slice(i, i + n);
            items.push({
              name: joinLines(grp.map(function (l) { return l.text; })), qty: parseInt(q.str, 10),
              y0: grp[0].y, y1: grp[n - 1].y, col: ci
            });
            i += n; took = true;
          }
        }
        if (!took) { problems.push(tr('{label}: Menge {qty} passt zu keinem Artikelnamen.', { label: label, qty: q.str })); }
      });
      if (i < lines.length) problems.push(tr('{label}: {n} Zeile(n) ohne Menge.', { label: label, n: lines.length - i }));
    });
    // Reihenfolge: Zeile für Zeile, in der Zeile von links nach rechts
    items.sort(function (a, b) { return a.y0 - b.y0 || a.col - b.col; });
    var rows = [], cur = null;
    items.forEach(function (it) {
      if (cur && it.y0 < cur.end + 6) { cur.items.push(it); cur.end = Math.max(cur.end, it.y1); }
      else { cur = { items: [it], end: it.y1 }; rows.push(cur); }
    });
    var ordered = [];
    rows.forEach(function (r) { r.items.sort(function (a, b) { return a.col - b.col; }).forEach(function (it) { ordered.push(it); }); });
    return { items: ordered, problems: problems };
  }

  // ---------- Seitenkopf ----------
  function readHead(page, pageNo, problems) {
    var tokens = page.items.map(function (t) {
      return { str: norm(t.str), x: +t.x || 0, y: +t.y || 0, w: +t.w || 0, h: +t.h || 0, font: t.font || '' };
    }).filter(function (t) { return t.str; });
    var kom = tokens.filter(function (t) { return /^Kommissionierzone\s*:/i.test(t.str); }).sort(byY)[0];
    var head = { tour: '', datum: '', partner: '', depot: '', km: 0, ok: false };
    if (!kom) { problems.push(tr('Seite {n}: Kopf mit "Kommissionierzone" nicht gefunden.', { n: pageNo })); return { head: head, body: [] }; }
    var headTokens = tokens.filter(function (t) { return t.y <= kom.y + TOL; });
    var body = tokens.filter(function (t) { return t.y > kom.y + TOL; });
    var text = toLines(headTokens).map(function (l) { return l.text; }).join('\n');
    if (!/AUSFAHRLISTE/i.test(text)) { problems.push(tr('Seite {n}: Das ist keine Ausfahrliste.', { n: pageNo })); return { head: head, body: [] }; }
    head.ok = true;
    var d = text.match(/(\d{1,2}\.\d{1,2}\.\d{2,4})/);
    if (d) head.datum = d[1];
    var tl = toLines(headTokens).filter(function (l) { return /Tour\s*:/.test(l.text); })[0];
    if (tl) {
      var s = tl.text;
      var ti = s.search(/Tour\s*:/), pi = s.search(/Logistikpartner\s*:/);
      var km = s.match(/(\d+(?:[.,]\d+)?)\s*km/);
      var ki = km ? s.indexOf(km[0]) : -1;
      var tEnd = pi >= 0 ? pi : (ki >= 0 ? ki : s.length);
      head.tour = norm(s.slice(ti, tEnd).replace(/^Tour\s*:/, ''));
      if (pi >= 0) head.partner = norm(s.slice(pi, ki > pi ? ki : s.length).replace(/^Logistikpartner\s*:/, ''));
      if (km) head.km = parseFloat(km[1].replace(',', '.')) || 0;
    }
    head.depot = norm(kom.str.replace(/^Kommissionierzone\s*:/i, ''));
    return { head: head, body: body };
  }

  // ---------- Stopps ----------
  function findStopRows(body) {
    // Stoppnummer: reine Zahl ohne Namen unmittelbar rechts daneben. Eine Menge hat immer ihren Artikelnamen
    // gleich rechts (Abstand eines Leerzeichens), vor der Nummer steht erst weiter rechts die Adresse.
    var rows = [];
    markWords(body);
    body.forEach(function (n) {
      if (!isNum(n)) return;
      var e = right(n), named = false;
      body.forEach(function (t) {
        if (t === n || isNum(t)) return;
        var gap = t.x - e;
        if (gap >= QTY_GAP_MIN && gap <= QTY_GAP_MAX && Math.abs(t.y - n.y) <= STOP_BAND) named = true;
      });
      if (!named) rows.push({ num: n, y: n.y });
    });
    return rows.sort(function (a, b) { return a.y - b.y; });
  }
  function median(a) {
    if (!a.length) return 0;
    var s = a.slice().sort(function (x, y) { return x - y; });
    return s[Math.floor(s.length / 2)];
  }
  // Ein Stopp aus allen Textstücken zwischen seiner Zeile und der nächsten; rightX = Spalte "Name / PLZ Ort".
  // Aufbau: Zeile 1 = Nummer, Adresse (kann umbrechen), Name, alles mittig zur Nummer; Zeile 2 = Hinweis links,
  // "A-PLZ Ort" rechts; danach etwa 15 tiefer die Artikel.
  function readStop(row, tokens, rightX) {
    var no = parseInt(row.num.str, 10), problems = [], marks = [], markTokens = [];
    tokens = tokens.filter(function (t) {
      if (t === row.num) return false;
      // Vermerke in Großbuchstaben rechts neben dem Namen (z. B. NEU) sind keine Adress- oder Namensdaten
      if (t.x > rightX + 5 && Math.abs(t.y - row.y) <= TOL && /^[A-ZÄÖÜ]{2,}$/.test(t.str)) {
        marks.push(t.str);
        markTokens.push(t);
        return false;
      }
      return true;
    });
    var rt = tokens.filter(function (t) { return Math.abs(t.x - rightX) <= 2; });
    var rightLines = toLines(rt);
    var yb = rightLines.length ? rightLines[rightLines.length - 1].y : row.y;
    // links: erste Zeile bestimmt, wie viele Adresszeilen es sind (mittig zur Nummer, Abstand 12)
    var leftLines = toLines(tokens.filter(function (t) { return t.x < rightX - 5; }));
    var addrLines = [], notes = [], address = '', lastY = null;
    if (leftLines.length) {
      var d = row.y - leftLines[0].y;
      if (d >= -TOL && d <= 13) {
        var nAddr = Math.round(d / 6) + 1, rest = [];
        leftLines.forEach(function (l, i) { if (i < nAddr) addrLines.push(l); else rest.push(l); });
        address = joinLines(addrLines.map(function (l) { return l.text; }));
        lastY = addrLines[addrLines.length - 1].y;
        // Hinweiszeilen: im Kopf (bis zur letzten rechten Zeile) oder in dichter Folge darunter
        rest.forEach(function (l) {
          if (l.y <= yb + BODY_GAP || l.y - lastY <= CHAIN_PITCH) { notes.push(l); lastY = l.y; }
        });
      }
    }
    var bodyTop = Math.max(yb, lastY == null ? yb : lastY) + BODY_GAP;
    var bodyTokens = tokens.filter(function (t) { return t.y > bodyTop; });
    var note = joinLines(notes.map(function (l) { return l.text; }));
    // rechts: Name (eine oder mehr Zeilen), dann "A-PLZ Ort", dann weitere Ortszeilen
    var plz = '', nameParts = [], cityParts = [], plzAt = -1;
    rightLines.forEach(function (l, idx) {
      if (plzAt < 0 && /^(?:A\s*-\s*)?\d{4}(\s+\S|$)/.test(l.text) && idx > 0) plzAt = idx;
    });
    if (plzAt < 0) nameParts = rightLines.map(function (l) { return l.text; });
    else {
      nameParts = rightLines.slice(0, plzAt).map(function (l) { return l.text; });
      var m = rightLines[plzAt].text.match(/^(?:A\s*-\s*)?(\d{4})\s*(.*)$/);
      plz = m[1]; cityParts = [m[2]];
      rightLines.slice(plzAt + 1).forEach(function (l) { cityParts.push(l.text); });
    }
    return {
      no: no, address: address, note: note, name: joinLines(nameParts), plz: plz, city: joinLines(cityParts),
      marks: marks, bodyTokens: bodyTokens, problems: problems, label: tr('Stopp {n}', { n: no }),
      parts: { addr: addrLines, notes: notes, right: rightLines, marks: markTokens }
    };
  }

  // opts.lenient: die Tour kommt auch bei Problemen zurück, solange Stopps gefunden wurden (ok bleibt dann false)
  function parse(pages, opts) {
    opts = opts || {};
    var problems = [];
    pages = Array.isArray(pages) ? pages : [];
    if (!pages.length) return { ok: false, tour: null, problems: [tr('Das PDF hat keine Seiten.')] };
    var head = null, summaryTokens = [], stops = [], rightXs = [], segs = [];
    var summaryOpen = true;
    pages.forEach(function (pg, pi) {
      var r = readHead(pg, pi + 1, problems);
      if (!r.head.ok) return;
      if (!head) head = r.head;
      var rows = findStopRows(r.body);
      var firstY = rows.length ? rows[0].y - STOP_TOP : Infinity;
      var pre = r.body.filter(function (t) { return t.y < firstY; });
      if (pre.length) {
        if (summaryOpen) summaryTokens = summaryTokens.concat(pre);
        else if (segs.length) segs[segs.length - 1].extra.push(pre);
        else problems.push(tr('Seite {n}: Text vor dem ersten Stopp.', { n: pi + 1 }));
      }
      rows.forEach(function (row, ri) {
        summaryOpen = false;
        var end = ri + 1 < rows.length ? rows[ri + 1].y - STOP_TOP : Infinity;
        var toks = r.body.filter(function (t) { return t.y >= row.y - STOP_TOP && t.y < end; });
        // Name-Spalte: das am weitesten rechts liegende Textstück der Stoppzeile (NEU zählt nicht)
        var cand = toks.filter(function (t) { return Math.abs(t.y - row.y) <= TOL && t !== row.num && !isNum(t) && !/^[A-ZÄÖÜ]{2,}$/.test(t.str); })
          .sort(byX);
        var rt = cand.length ? cand[cand.length - 1] : null;
        if (rt) rightXs.push(rt.x);
        segs.push({ row: row, toks: toks, extra: [], page: pi + 1 });
      });
    });
    if (!head) return { ok: false, tour: null, problems: problems.length ? problems : [tr('Das ist keine Ausfahrliste.')] };
    var rightX = median(rightXs);
    // Summenliste
    var sums = [];
    var sg = parseGrid(summaryTokens, tr('Summenliste'));
    problems = problems.concat(sg.problems);
    sg.items.forEach(function (it) { sums.push({ name: it.name, qty: it.qty }); });
    if (!sums.length) problems.push(tr('Die Summenliste auf Seite 1 wurde nicht gefunden.'));
    // Stopps
    segs.forEach(function (sg2) {
      var st = readStop(sg2.row, sg2.toks, rightX);
      var regions = [st.bodyTokens].concat(sg2.extra);
      var items = [];
      regions.forEach(function (reg, ri) {
        var g = parseGrid(reg.map(function (t) { return t; }), ri ? tr('{label} (Fortsetzung)', { label: st.label }) : st.label);
        problems = problems.concat(g.problems);
        items = items.concat(g.items.map(function (it) { return { name: it.name, qty: it.qty }; }));
      });
      stops.push({
        nr: st.no, adresse: st.address, hinweis: st.note, name: st.name, plz: st.plz, ort: st.city, vermerke: st.marks,
        artikel: items.map(function (it) { return { menge: it.qty, artikel: it.name }; }), page: sg2.page
      });
    });
    var M = App.model, X = App.extract;
    if (!stops.length) problems.push(tr('Keine Stopps gefunden.'));
    // Plausibilität: Nummern 1..N, Pflichtfelder
    var seen = {}, max = 0;
    stops.forEach(function (s) {
      if (seen[s.nr]) problems.push(tr('Stopp {n} kommt doppelt vor.', { n: s.nr }));
      seen[s.nr] = true; if (s.nr > max) max = s.nr;
    });
    var missing = [];
    for (var n = 1; n <= max; n++) if (!seen[n]) missing.push(n);
    if (missing.length) problems.push(tr('Stopp-Nummern fehlen: {list}.', { list: missing.slice(0, 12).join(', ') + (missing.length > 12 ? ' …' : '') }));
    stops.forEach(function (s) {
      var lack = [];
      if (!s.adresse) lack.push(tr('Adresse'));
      if (!s.name) lack.push(tr('Name'));
      if (!s.plz) lack.push(tr('Postleitzahl'));
      if (lack.length) problems.push(tr('Stopp {n}: {list} fehlt.', { n: s.nr, list: lack.join(', ') }));
      if (!s.artikel.length) problems.push(tr('Stopp {n}: keine Artikel gefunden.', { n: s.nr }));
    });
    // Summenvergleich je Artikel
    var key = M.productKey, want = {}, have = {}, label = {};
    sums.forEach(function (t) { var k = key(t.name); want[k] = (want[k] || 0) + t.qty; label[k] = label[k] || t.name; });
    stops.forEach(function (s) { s.artikel.forEach(function (a) { var k = key(a.artikel); have[k] = (have[k] || 0) + a.menge; label[k] = label[k] || a.artikel; }); });
    var bad = [];
    Object.keys(label).forEach(function (k) {
      if ((want[k] || 0) !== (have[k] || 0)) bad.push(tr('{name} (Summenliste {want}, bei den Stopps {have})', { name: label[k], want: want[k] || 0, have: have[k] || 0 }));
    });
    if (sums.length && bad.length) {
      problems.push(tr('Die Summen stimmen nicht mit der Summenliste überein: {list}.', { list: bad.slice(0, 6).join('; ') + (bad.length > 6 ? ' …' : '') }));
    }
    var raw = {
      seite: 1, tour: head.tour, datum: head.datum, partner: head.partner, depot: head.depot, km: head.km,
      summen: sums.map(function (t) { return { menge: t.qty, artikel: t.name }; }),
      stopps: stops.map(function (s) { var c = Object.assign({}, s); delete c.page; return c; })
    };
    var tour = null;
    if (X && X.mapAnswer) {
      var merged = X.mergePages([X.mapAnswer(raw)]);
      tour = X.toTour(merged, { tier: 'default', readBy: 'pdf' });
    }
    var hasStops = !!tour && tour.stops.length > 0;
    var ok = problems.length === 0 && hasStops;
    return { ok: ok, tour: ok || (opts.lenient === true && hasStops) ? tour : null, problems: problems };
  }

  App.pdfparse = {
    parse: parse, parseGrid: parseGrid, joinLines: joinLines,
    // Bausteine, für Tests und das Erzeugen der Beispieldaten
    parts: { readHead: readHead, findStopRows: findStopRows, readStop: readStop, median: median, markWords: markWords }
  };
})();
