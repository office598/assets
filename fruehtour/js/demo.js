/* Frühtour – demo.js
 * Beispieldaten für die Führung (alles erfunden) und die Bildnachweise der Beispielfotos. Läuft auch in Node. */
(function () {
  'use strict';
  var App = (globalThis.App = globalThis.App || {});
  var M = App.model;
  var MIN = 60000;

  // ---------- Produkte mit Foto ----------
  // file: Dateiname unter img/demo/ (große Version <file>.jpg, Vorschaubild <file>-t.jpg); credit: Eintrag in CREDITS
  var PRODUCTS = [
    { name: 'Semmel', file: 'semmel', text: 'Runde Kaisersemmel mit sechs Einschnitten, goldbraun gebacken.' },
    { name: 'Salzstangerl', file: 'salzstangerl', text: 'Langes, schlankes Stangerl, goldbraun gebacken.' },
    { name: 'Kornweckerl', file: 'kornweckerl', text: 'Rundes Weckerl, dicht mit Körnern und Haferflocken bestreut.' },
    { name: 'Breze', file: 'breze', text: 'Breze mit dunkler Laugenkruste.' },
    { name: 'Buttercroissant', file: 'buttercroissant', text: 'Glänzend goldgelbe Croissants auf einem weißen Teller.' },
    { name: 'Krapfen', file: 'krapfen', text: 'Krapfen, mit Staubzucker bestreut.' }
  ];

  // ---------- Bildnachweis (nach ../fruehstuecksdienst-demo/img/credits*.json) ----------
  var WM = 'https://commons.wikimedia.org/wiki/File:';
  var CREDITS = [
    { file: 'semmel', name: 'Semmel', title: 'Kaisersemmel-.jpg', author: 'Kobako', license: 'CC BY-SA 2.5', source: WM + 'Kaisersemmel-.jpg' },
    { file: 'salzstangerl', name: 'Salzstangerl', title: 'Salzstangerl.jpg', author: 'Anna reg', license: 'CC BY-SA 3.0', source: WM + 'Salzstangerl.jpg' },
    { file: 'kornweckerl', name: 'Kornweckerl', title: 'Korb mit Brötchen.JPG', author: '3268zauber', license: 'CC BY-SA 3.0', source: WM + 'Korb_mit_Br%C3%B6tchen.JPG', standIn: true },
    { file: 'breze', name: 'Breze', title: 'Pretzel Knot.jpg', author: 'Fadkins', license: 'CC BY-SA 3.0', source: WM + 'Pretzel_Knot.jpg' },
    { file: 'buttercroissant', name: 'Buttercroissant', title: 'MediasLunasenMardelPlata.jpg', author: 'Ezarate', license: 'CC BY-SA 4.0', source: WM + 'MediasLunasenMardelPlata.jpg', standIn: true },
    { file: 'krapfen', name: 'Krapfen', title: 'Wiener Krapfen 1.JPG', author: 'Brücke-Osteuropa', license: 'CC0', source: WM + 'Wiener_Krapfen_1.JPG' }
  ];
  // Foto für die Zugangshilfe (null = ohne Foto)
  var HELP_PHOTO = null;
  if (HELP_PHOTO) CREDITS.push(HELP_PHOTO.credit);

  function products(now) {
    now = now || Date.now();
    var out = {};
    PRODUCTS.forEach(function (p) {
      var thumb = 'img/demo/' + p.file + '-t.jpg';
      out[M.productKey(p.name)] = {
        name: p.name, text: p.text, thumb: thumb,
        photos: [{ id: 'demo-' + p.file, url: 'img/demo/' + p.file + '.jpg', caption: '', kind: 'local', thumb: thumb }],
        updatedAt: now, by: 'Beispiel'
      };
    });
    return out;
  }

  // ---------- Zugangshilfen (Kundenkartei) ----------
  function helpEntry(address, plz, city, name, text, code, navPoint, photos, now) {
    return {
      text: text, code: code || '', navPoint: navPoint || null, photos: photos || [], updatedAt: now, by: 'Beispiel',
      label: M.helpLabel(address, plz, city), address: address, plz: plz, city: city, name: name || ''
    };
  }
  function helps(now) {
    now = now || Date.now();
    var h = {};
    var photos = HELP_PHOTO ? [{ id: 'demo-zugang', url: HELP_PHOTO.url, caption: HELP_PHOTO.caption, kind: 'local' }] : [];
    function add(a, p, c, n, t, code, nav, ph) { h[M.helpKey(a, p)] = helpEntry(a, p, c, n, t, code, nav, ph, now); }
    add('Lindenweg 9', '5202', 'Neumarkt am Wallersee', 'Aigner, Sabine', 'Hintere Tür beim Hof, die Klingel vorne ist ohne Namen. Hund im Garten, Tor bitte wieder schließen.', '3170', { lat: 47.9276, lng: 13.2158 }, photos);
    add('Gartenweg 5', '5203', 'Köstendorf', 'Pichler, Werner', 'Einfahrt links vom Haus. Die Tonne mit rotem Deckel steht ganz hinten, die zweite von rechts.', '', { lat: 47.9172, lng: 13.1136 });
    add('Wiesenweg 12', '5162', 'Obertrum am See', 'Strasser, Markus', 'Gartentor ist meist zu. Code am Pfosten rechts. Kiste steht neben der Garage.', '2580');
    add('Birkenweg 2', '5302', 'Henndorf am Wallersee', 'Seidl, Monika', 'Das Gartentor klemmt, beim Öffnen leicht anheben.', '');
    add('Seestraße 18', '5163', 'Mattsee', 'Kainz, Thomas', 'Parken hinter dem Haus, Sackerl an die Seitentür.', '');
    return h;
  }

  // ---------- Zentrale Vorgaben ----------
  function central(now) {
    return {
      start: { label: 'Backstube Musterhausen', address: 'Bäckereiweg 1, 5300 Hallwang' },
      pay: { perPiece: 0.5, minPerTour: 40 }, contact: { whatsapp: '+43 660 0000000' },
      updatedAt: now || Date.now(), by: 'Beispiel'
    };
  }

  // ---------- Meldungen (zwei offen, eine erledigt) ----------
  function reports(now) {
    now = now || Date.now();
    var date = M.todayISO(new Date(now));
    function r(id, ago, no, label, name, helpKey, reason, by, status, extra) {
      return Object.assign({
        id: id, owner: 'demo-fahrer', at: now - ago * MIN, date: date, tour: 'Beispiel-Tour Wallersee', no: no, label: label, name: name,
        helpKey: helpKey, reason: reason, by: by, status: status, doneAt: status === 'erledigt' ? now - 20 * MIN : null, sample: false,
        kind: 'problem', text: '', delivered: false, photo: null
      }, extra || {});
    }
    return [
      r('demo-m1', 35, 6, 'Birkenweg 2, 5302 Henndorf am Wallersee', 'Seidl, Monika', M.helpKey('Birkenweg 2', '5302'), 'Kein Zugang', 'Beispiel-Fahrer', 'offen'),
      r('demo-m2', 95, 11, 'Waldweg 8, 5161 Elixhausen', 'Reiter, Franz', M.helpKey('Waldweg 8', '5161'), 'Hinweis zur Adresse', 'Beispiel-Fahrer', 'offen', { kind: 'hinweis', delivered: true, text: 'Klingel ohne Namensschild. Der Eingang ist hinten beim Carport, Sackerl dort an die Tür gehängt.' }),
      r('demo-m3', 190, 3, 'Gartenweg 5, 5203 Köstendorf', 'Pichler, Werner', M.helpKey('Gartenweg 5', '5203'), 'Adresse nicht gefunden', 'Beispiel-Fahrer', 'erledigt', { delivered: true })
    ];
  }

  // ---------- Fahrtenbuch: drei Einträge im laufenden Monat ----------
  function history(now) {
    now = now || Date.now();
    var d = new Date(now);
    function entry(back, title, stops, problems, pieces, km, minutes) {
      var day = Math.max(1, d.getDate() - back);
      var date = d.getFullYear() + '-' + M.pad2(d.getMonth() + 1) + '-' + M.pad2(day);
      var fin = new Date(d.getFullYear(), d.getMonth(), day, 6, 10).getTime();
      return {
        id: 'demo-h' + back, date: date, title: title, stops: stops, done: stops - problems, problems: problems, pieces: pieces, km: km,
        minutes: minutes, earned: Math.max(40, Math.round(pieces * 0.5 * 100) / 100), startedAt: fin - minutes * MIN, finishedAt: fin
      };
    }
    return [entry(0, 'Beispiel-Tour Wallersee', 14, 2, 126, 74, 185), entry(1, 'Beispiel-Tour Nord', 11, 0, 92, 58.5, 150), entry(2, 'Beispiel-Tour Seenland', 13, 1, 118, 66, 172)];
  }

  // ---------- Tour in verschiedenen Ständen ----------
  // stage: 'pruefen' | 'packen' | 'fahren' | 'etappen' | 'fertig'
  function tourStage(stage, now) {
    now = now || Date.now();
    var t = M.sampleTour(M.todayISO(new Date(now)));
    var allLoad = {};
    t.totals.forEach(function (x) { allLoad[M.productKey(x.name)] = true; });
    function packAll() { t.stops.forEach(function (s) { s.items.forEach(function (it) { it.packed = true; }); }); }
    if (stage === 'packen') {
      t.phase = 'packen';
      t.load = { semmel: true, handsemmerl: true };
      t.stops[0].items.forEach(function (it) { it.packed = true; });
      t.stops[1].items[0].packed = true;
    } else if (stage === 'fahren' || stage === 'etappen') {
      t.phase = 'fahren'; t.load = allLoad; packAll();
      t.startedAt = now - 27 * MIN;
      [19, 11, 3].forEach(function (ago, i) { t.stops[i].status = 'done'; t.stops[i].doneAt = now - ago * MIN; });
      t.stops[3].navAt = now - MIN;
      if (stage === 'etappen') { t.mode = 'etappen'; t.etappeStart = 0; t.etappeNav = null; }
    } else if (stage === 'fertig') {
      t.phase = 'fertig'; t.load = allLoad; packAll();
      t.finishedAt = now - MIN; t.startedAt = t.finishedAt - 185 * MIN;
      // Stopp 6: nicht zugestellt; Stopp 11: gemeldet, aber trotzdem zugestellt
      t.stops.forEach(function (s, i) {
        s.doneAt = t.startedAt + Math.round((i + 1) * 180 / t.stops.length) * MIN;
        s.status = 'done';
        if (i === 5) {
          s.status = 'problem'; s.problem = 'Kein Zugang';
          s.report = M.normReport({ id: 'demo-r5', sent: true, kind: 'problem', reason: 'Kein Zugang', text: 'Gartentor war versperrt.', delivered: false }, 'problem', '');
        } else if (i === 10) {
          s.report = M.normReport({ id: 'demo-r10', sent: true, kind: 'problem', reason: 'Niemand angetroffen', text: 'Sackerl vor die Tür gestellt.', delivered: true }, 'done', '');
        }
      });
    }
    return t;
  }

  // ---------- Tagesübersicht: fünf erfundene Touren, eine fehlt ----------
  var DAY_TOURS = ['Tour Nord', 'Tour Seeblick', 'Tour Ost', 'Tour Hügelland', 'Tour Süd'];
  // Alarmzeit eine halbe Stunde vor jetzt, damit die fehlende Tour zu jeder Uhrzeit als „fehlt“ erscheint
  function tourList(now) {
    now = now || Date.now();
    var d = new Date(now), mins = Math.max(0, d.getHours() * 60 + d.getMinutes() - 30);
    return M.normTourList({
      list: DAY_TOURS.map(function (n) { return { name: n, days: [0, 1, 2, 3, 4, 5, 6] }; }),
      alarm: M.pad2(Math.floor(mins / 60)) + ':' + M.pad2(mins % 60), updatedAt: now, by: 'Beispiel'
    });
  }
  function dayStatus(now) {
    now = now || Date.now();
    var date = M.todayISO(new Date(now));
    function st(name, by, phase, total, done, nd, curNo, arrived, pack, started, fin) {
      return M.normStatus({
        date: date, tourKey: M.normKey(name), title: name, by: by, phase: phase, total: total, done: done, notDelivered: nd, curNo: curNo,
        arrivedAt: now - arrived * MIN, packAt: pack ? now - pack * MIN : null, startedAt: started ? now - started * MIN : null, finishedAt: fin ? now - fin * MIN : null,
        updatedAt: now - 3 * MIN
      });
    }
    return [
      st('Tour Nord', 'Anna K.', 'fertig', 54, 53, 1, 0, 230, 215, 190, 12),
      st('Tour Seeblick', 'Max B.', 'unterwegs', 48, 24, 0, 25, 150, 135, 95, 0),
      st('Tour Hügelland', '', 'unterwegs', 36, 8, 0, 9, 120, 100, 40, 0),
      st('Tour Süd', 'Lena P.', 'packt', 41, 0, 0, 1, 25, 14, 0, 0)
    ];
  }

  // Einstellungen, die in der Führung unabhängig von den echten gelten
  // Der Lieferschluss liegt eine knappe Dreiviertelstunde nach dem voraussichtlichen Ende (Stand „fahren“: 11 Stopps zu je 8 Minuten),
  // damit die Anzeige zu jeder Uhrzeit stimmig aussieht
  function settings(now) {
    now = now || Date.now();
    var fin = new Date(now + (88 + 45) * MIN), dl = M.pad2(fin.getHours()) + ':' + M.pad2(fin.getMinutes());
    if (fin.getDate() !== new Date(now).getDate()) dl = '23:59';
    return {
      name: '', navApp: 'google', speak: false, start: { label: '', address: '' }, home: { address: 'Musterweg 3, 5300 Hallwang' },
      deadline: { weekday: dl, weekend: dl }, pay: { perPiece: null, minPerTour: null },
      setupDone: true, guideSeen: true // der Start in der Führung zeigt weder die Einrichtung noch die Einladung zur Führung
    };
  }

  App.demo = {
    PRODUCTS: PRODUCTS, CREDITS: CREDITS, HELP_PHOTO: HELP_PHOTO,
    products: products, helps: helps, central: central, reports: reports, history: history, tourList: tourList, dayStatus: dayStatus, tourStage: tourStage, settings: settings
  };
})();
