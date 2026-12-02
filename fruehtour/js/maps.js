/* Frühtour – maps.js: Navigations-Links. Läuft auch in Node. */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});

  function enc(s) {
    var e = encodeURIComponent(s);
    // Koordinaten "lat,lng" behalten das Komma
    return /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(s) ? e.replace(/%2C/g, ',') : e;
  }
  function validPoint(p) {
    return !!p && typeof p.lat === 'number' && typeof p.lng === 'number' && isFinite(p.lat) && isFinite(p.lng);
  }
  function pointText(p) { return p.lat + ',' + p.lng; }

  // Ziel eines Stopps: Navigationspunkt der Hilfe, sonst volle Adresse
  function target(stop, help) {
    if (help && validPoint(help.navPoint)) return { text: pointText(help.navPoint), point: help.navPoint };
    var fa = App.model.fullAddress(stop);
    return { text: fa, point: null };
  }

  function placeUrl(navApp, text, point) {
    if (!text) return '';
    if (navApp === 'apple') return 'https://maps.apple.com/?daddr=' + enc(text) + '&dirflg=d';
    if (navApp === 'waze') {
      return point
        ? 'https://waze.com/ul?ll=' + point.lat + ',' + point.lng + '&navigate=yes'
        : 'https://waze.com/ul?q=' + enc(text) + '&navigate=yes';
    }
    return 'https://www.google.com/maps/dir/?api=1&destination=' + enc(text) + '&travelmode=driving&dir_action=navigate';
  }

  // Einzelziel
  function navUrl(navApp, stop, help) {
    var t = target(stop, help);
    return placeUrl(navApp, t.text, t.point);
  }
  // freie Adresse (Bäckerei, Heimadresse)
  function navUrlAddress(navApp, address) {
    return placeUrl(navApp, String(address || '').trim(), null);
  }
  // Etappe (nur Google): stops = offene Stopps in Fahrreihenfolge, helpOf(stop) -> Hilfe
  function etappeUrl(stops, helpOf) {
    stops = (stops || []).slice(0, 10);
    if (!stops.length) return '';
    var texts = stops.map(function (s) { return target(s, helpOf ? helpOf(s) : null).text; });
    var dest = texts[texts.length - 1];
    var url = 'https://www.google.com/maps/dir/?api=1&destination=' + enc(dest) + '&travelmode=driving&dir_action=navigate';
    var via = texts.slice(0, -1);
    if (via.length) url += '&waypoints=' + via.map(enc).join('%7C');
    return url;
  }

  App.maps = { target: target, navUrl: navUrl, navUrlAddress: navUrlAddress, etappeUrl: etappeUrl, enc: enc };
})();
