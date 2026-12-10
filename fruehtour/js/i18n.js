// Frühtour – Sprachen.
// Der deutsche Text ist der Schlüssel: t('Zugestellt') liefert auf Deutsch genau diesen Text,
// in jeder anderen Sprache die Übersetzung aus js/lang/<code>.js. Fehlt dort ein Eintrag, bleibt es deutsch.
// Läuft auch in Node (Tests), deshalb ohne neuere Sprachmittel.
(function (root) {
  'use strict';
  var App = root.App = root.App || {};

  // Reihenfolge = Reihenfolge im Umschalter. Der Name steht immer in der eigenen Sprache.
  var LANGS = [{ code: 'de', name: 'Deutsch' }, { code: 'en', name: 'English' }];
  var BASE = 'de';
  var PSEUDO = 'xx'; // nur für Prüfungen: jeder übersetzbare Text bekommt Klammern
  var dict = {};     // dict[code][deutscher Text] = Übersetzung
  var cur = BASE;
  var CTX = /##[^#]*$/; // 'Start##Bildschirm': der Zusatz nach ## unterscheidet gleiche Wörter und wird nie angezeigt

  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function known(code) { return LANGS.some(function (l) { return l.code === code; }); }
  function fill(s, vars) {
    if (!vars) return s;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return has(vars, k) && vars[k] != null ? String(vars[k]) : m; });
  }
  // Übersetzen. vars füllt Platzhalter: t('Stopp {n} von {m}', { n: 3, m: 14 })
  function t(key, vars) {
    key = String(key == null ? '' : key);
    if (!key) return '';
    var d = dict[cur];
    var out = d && has(d, key) && d[key] ? d[key] : key.replace(CTX, '');
    out = fill(out, vars);
    return cur === PSEUDO ? '⟦' + out + '⟧' : out;
  }
  // Text nur kennzeichnen, damit die Prüfung ihn findet; übersetzt wird später mit t(wert).
  // Für feste Listen am Dateianfang, die vor der Sprachwahl geladen werden.
  function mark(key) { return key; }
  // Zahl mit Wort: plural(3, 'Stopp', 'Stopps') -> '3 Stopps'
  function plural(n, one, many) { return n + ' ' + t(n === 1 ? one : many); }

  function add(code, entries) {
    var d = dict[code] = dict[code] || {};
    Object.keys(entries || {}).forEach(function (k) { d[k] = entries[k]; });
  }
  // Sprache des Geräts, falls die App sie kann, sonst Deutsch
  function detect() {
    var list = [];
    try {
      var nav = root.navigator;
      if (nav && nav.languages && nav.languages.length) list = [].slice.call(nav.languages);
      else if (nav && nav.language) list = [nav.language];
    } catch (e) { list = []; }
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i] || '').toLowerCase().split('-')[0];
      if (known(code)) return code;
    }
    return BASE;
  }
  // Einstellung -> Sprache: '' heißt „wie das Gerät“
  function resolve(pref) { return known(pref) ? pref : detect(); }
  var forced = ''; // Prüfungen legen die Sprache fest, auch gegen die Einstellung
  function force(code) { forced = code || ''; return set(cur); }
  function set(code) {
    cur = forced || (known(code) || code === PSEUDO ? code : BASE);
    try { if (root.document && root.document.documentElement) root.document.documentElement.lang = cur === PSEUDO ? BASE : cur; } catch (e) { /* egal */ }
    return cur;
  }
  function get() { return cur; }

  App.i18n = {
    t: t, mark: mark, plural: plural, add: add, set: set, force: force, get: get, detect: detect, resolve: resolve,
    langs: LANGS, base: BASE, pseudo: PSEUDO, known: known,
    keys: function (code) { return Object.keys(dict[code] || {}); },
    has: function (code, key) { return !!(dict[code] && has(dict[code], key) && dict[code][key]); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
