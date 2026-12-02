// Frühtour – Kerntests (Node): node tools/test-core.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const require = createRequire(import.meta.url);

// Speicher-Ersatz, vor dem Laden der Logik
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); }
};

for (const f of ['model', 'maps', 'platform', 'extract', 'store']) await import(path.join(root, 'js', f + '.js'));
const App = globalThis.App;
const { model: M, maps: MAPS, extract: X, platform: P, sel: S } = App;
const mock = require(path.join(here, 'mock-claude.js'));

let pass = 0, fail = 0;
const failures = [];
async function t(name, fn) {
  try { await fn(); pass++; console.log('  ok   ' + name); }
  catch (e) { fail++; failures.push(name); console.log('  FAIL ' + name + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n       ') : e)); }
}
function eq(a, b, msg) {
  const x = JSON.stringify(a), y = JSON.stringify(b);
  if (x !== y) throw new Error((msg || 'ungleich') + '\n  ist:   ' + x + '\n  soll:  ' + y);
}
function ok(c, msg) { if (!c) throw new Error(msg || 'nicht wahr'); }
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 2000) {
  const t0 = Date.now();
  while (!fn()) { if (Date.now() - t0 > ms) throw new Error('Zeitüberschreitung'); await wait(5); }
}
const fresh = (extra) => App.createStore(Object.assign({ storage: P.ls, sync: true, platform: false, listeners: false }, extra));
function tourWith(n) {
  const stops = [];
  for (let i = 1; i <= n; i++) stops.push({ no: i, address: 'Testweg ' + i, plz: '5201', city: 'Seekirchen', name: 'Test, ' + i, items: [{ name: 'Semmel', qty: 2 }] });
  return M.newTour({ title: 't', stops });
}
function storeWith(tour, settings) {
  const st = fresh();
  st.setState({ tour, screen: 'fahren', settings: Object.assign(M.defaultSettings(), settings || {}) });
  return st;
}

console.log('Normalisierung');
await t('normKey und productKey', () => {
  eq(M.productKey('Salz-Stangerl'), M.productKey('Salzstangerl'));
  eq(M.productKey('Salz- Stangerl'), 'salzstangerl');
  eq(M.normKey('Mühlweg Straße'), 'muehlwegstrasse');
  eq(M.productKey('Steinofenbrot 500 g'), 'steinofenbrot500g');
});
await t('helpKey', () => {
  eq(M.helpKey('Birkenstraße 4', '5201'), 'birkenstrasse45201');
  eq(M.helpKey(' Birken-Straße  4 ', '5201'), M.helpKey('Birkenstraße 4', '5201'));
  ok(/^[a-z0-9]+$/.test(M.helpKey('Äußere Gasse 1/2', '5020')));
});
await t('fullAddress', () => {
  eq(M.fullAddress({ address: 'Birkenstraße 4', plz: '5201', city: 'Seekirchen' }), 'Birkenstraße 4, 5201 Seekirchen, Österreich');
});
await t('Abbildung der Antwort: tolerant', () => {
  const m = X.mapAnswer({ seite: '1', datum: '04.12.26', km: '63 km', summen: [{ menge: '15', artikel: ' Semmel ' }, { menge: 0, artikel: '' }],
    stopps: [{ nr: '3', adresse: ' Römerweg   9 ', plz: 'A-5202', ort: 'Neumarkt', name: 'Eder, Johann', neu: true, artikel: [{ menge: '2', artikel: 'Salz- Stangerl' }, { menge: 1, artikel: '' }] }, {}] });
  eq(m.datum, '2026-12-04'); eq(m.km, 63); eq(m.summen, [{ name: 'Semmel', qty: 15 }]);
  eq(m.stopps.length, 1);
  const s = m.stopps[0];
  eq([s.no, s.address, s.plz, s.isNew], [3, 'Römerweg 9', '5202', true]);
  eq(s.items, [{ name: 'Salz-Stangerl', qty: 2, packed: false }]);
  eq(X.mapAnswer({ stopps: [{ nr: 1, adresse: 'X 1', ort: 'A-5101 Bergheim', artikel: [] }] }).stopps[0].plz, '5101');
  eq(X.mapAnswer(null).stopps, []);
});

console.log('Summen und Lücken');
await t('totalsCheck passend (Beispiel-Tour)', () => {
  const tr = M.sampleTour();
  const c = M.totalsCheck(tr);
  ok(c.hasTotals && c.ok, 'Summen der Beispiel-Tour passen nicht');
  eq(c.listTotal, c.readTotal); eq(tr.stops.length, 14);
  ok(tr.stops.filter((s) => s.isNew).length === 1);
});
await t('totalsCheck mit Abweichung', () => {
  const tr = M.sampleTour();
  tr.stops[0].items[0].qty += 3;
  tr.stops[1].items.push({ name: 'Salz-Stangerl', qty: 1 });
  const c = M.totalsCheck(tr);
  ok(!c.ok);
  const sem = c.rows.find((r) => r.key === 'semmel');
  eq(sem.diff, 3);
  const salz = c.rows.find((r) => r.key === 'salzstangerl');
  eq(salz.diff, 1, 'Salz-Stangerl muss zu Salzstangerl zählen');
  eq(c.rows.filter((r) => r.diff !== 0).length, 2);
  eq(M.totalsCheck({ totals: [], stops: tr.stops }).hasTotals, false);
});
await t('gaps', () => {
  const tr = tourWith(8);
  tr.stops = tr.stops.filter((s) => s.no !== 3 && s.no !== 6);
  eq(M.gaps(tr), [3, 6]);
  eq(M.gaps(tourWith(5)), []);
});

console.log('Seiten zusammenführen');
await t('zwei Seiten mit geteiltem Stopp', () => {
  const p1 = X.mapAnswer(mock.pageAnswer(1)), p2 = X.mapAnswer(mock.pageAnswer(2));
  eq(p1.stopps.find((s) => s.no === 7).cut, true);
  const m = X.mergePages([p1, p2]);
  eq(m.stops.map((s) => s.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  eq(m.merged, 1);
  const s7 = m.stops.find((s) => s.no === 7);
  eq(s7.cut, false); eq(s7.items.length, 3);
  ok(/Doppelt gelesen/.test(s7.unsure));
  const tour = X.toTour(m);
  eq(tour.title, '4412 Nordrunde Wallersee'); eq(tour.date, '2026-12-04'); eq(tour.km, 63);
  ok(M.totalsCheck(tour).ok, 'Summen der Test-Liste passen nicht zu den Stopps');
  eq(M.gaps(tour), []);
  eq(tour.stops[1].isNew, true);
  ok(tour.stops[3].note.indexOf('Tonne mit rotem Deckel') > 0);
});

console.log('Navigation');
const sampleStop = { address: 'Musterstraße 1', plz: '5201', city: 'Seekirchen am Wallersee' };
await t('Google Einzelziel', () => {
  eq(MAPS.navUrl('google', sampleStop, null),
    'https://www.google.com/maps/dir/?api=1&destination=Musterstra%C3%9Fe%201%2C%205201%20Seekirchen%20am%20Wallersee%2C%20%C3%96sterreich&travelmode=driving&dir_action=navigate');
});
await t('Navigationspunkt', () => {
  const u = MAPS.navUrl('google', sampleStop, { navPoint: { lat: 47.9172, lng: 13.1136 } });
  ok(u.indexOf('destination=47.9172,13.1136&') > 0, u);
  ok(MAPS.navUrl('waze', sampleStop, { navPoint: { lat: 47.9, lng: 13.1 } }).indexOf('ll=47.9,13.1&navigate=yes') > 0);
});
await t('Apple und Waze', () => {
  ok(MAPS.navUrl('apple', sampleStop, null).startsWith('https://maps.apple.com/?daddr=Musterstra%C3%9Fe'));
  ok(MAPS.navUrl('apple', sampleStop, null).endsWith('&dirflg=d'));
  ok(MAPS.navUrl('waze', sampleStop, null).startsWith('https://waze.com/ul?q=Musterstra%C3%9Fe'));
  ok(MAPS.navUrl('waze', sampleStop, null).endsWith('&navigate=yes'));
});
await t('Etappe mit genau 9 Zwischenzielen', () => {
  const tr = tourWith(12);
  const open = tr.stops.slice(0, 10);
  const u = MAPS.etappeUrl(open, null);
  const wp = decodeURIComponent(u.split('&waypoints=')[1]).split('|');
  eq(wp.length, 9);
  ok(wp[0].startsWith('Testweg 1,') && wp[8].startsWith('Testweg 9,'));
  ok(decodeURIComponent(u.split('destination=')[1].split('&')[0]).startsWith('Testweg 10,'));
  ok(u.indexOf('%7C') > 0);
  eq(MAPS.etappeUrl(open.slice(0, 1), null).indexOf('waypoints'), -1);
});
await t('navUrl/navUrlTo über Zustand', () => {
  const st = storeWith(tourWith(3), { navApp: 'apple', start: { label: 'Bäckerei', address: 'Backweg 1, 5301 Eugendorf' }, home: { address: '' } });
  const s = st.getState();
  ok(S.navUrl(s, s.tour.stops[0]).startsWith('https://maps.apple.com/'));
  ok(S.navUrlTo(s, 'start').indexOf('Backweg') > 0);
  eq(S.navUrlTo(s, 'home'), '');
});

console.log('Etappen');
await t('Grenzen bei 23 Stopps', () => {
  const st = storeWith(tourWith(23));
  const a = st.actions;
  a.setMode('etappen');
  let e = S.etappe(st.getState());
  eq([e.index, e.count, e.from, e.to, e.stops.length, e.nextFrom, e.done], [0, 3, 1, 10, 10, 11, 0]);
  ok(e.url.includes('waypoints'));
  const ids = () => st.getState().tour.stops.map((s) => s.id);
  ids().slice(0, 10).forEach((id) => a.markDone(id));
  e = S.etappe(st.getState());
  eq([e.index, e.done, e.finished, e.url], [0, 10, true, ''], 'Etappe 1 bleibt stehen, bis die nächste gestartet wird');
  a.startEtappe();
  e = S.etappe(st.getState());
  eq([e.index, e.from, e.to, e.nextFrom, e.stops.length], [1, 11, 20, 21, 10]);
  ids().slice(10, 20).forEach((id) => a.markDone(id));
  a.startEtappe();
  e = S.etappe(st.getState());
  eq([e.index, e.from, e.to, e.nextFrom, e.stops.length], [2, 21, 23, null, 3]);
  const wp = decodeURIComponent(e.url.split('&waypoints=')[1]).split('|');
  eq(wp.length, 2);
});

console.log('Fahren');
await t('markDone / undo / markProblem', () => {
  const st = storeWith(tourWith(4));
  const a = st.actions, id = (i) => st.getState().tour.stops[i].id;
  eq(S.currentStop(st.getState().tour).no, 1);
  a.markDone(id(0), 1000);
  eq(S.currentStop(st.getState().tour).no, 2);
  eq(S.nextStop(st.getState().tour).no, 3);
  a.markProblem(id(1), 'Hund im Garten', 2000);
  const tr = st.getState().tour;
  eq([tr.stops[1].status, tr.stops[1].problem], ['problem', 'Hund im Garten']);
  eq(S.progress(tr), { total: 4, done: 1, problems: 1, open: 2 });
  eq(S.currentStop(tr).no, 3);
  eq(a.undo(), id(1));
  eq(st.getState().tour.stops[1].status, 'open');
  eq(S.currentStop(st.getState().tour).no, 2);
  a.undo();
  const s0 = st.getState().tour.stops[0];
  eq([s0.status, s0.doneAt], ['open', null]);
  eq(a.undo(), null, 'nichts mehr rückgängig zu machen');
  a.markDone(id(0), 3000); a.reopen(id(0));
  eq(st.getState().tour.stops[0].status, 'open');
  a.undo();
  eq(st.getState().tour.stops[0].status, 'done');
});
await t('Verlauf bleibt klein', () => {
  const st = storeWith(tourWith(30));
  st.getState().tour.stops.forEach((s) => st.actions.markDone(s.id));
  ok(st.getState().tour.history.length <= 20);
});
await t('eta', () => {
  const min = 60000, t0 = new Date(2026, 11, 4, 1, 0, 0).getTime();
  const tr = tourWith(10); tr.date = '2026-12-04'; tr.startedAt = t0;
  const st = storeWith(tr);
  const a = st.actions, id = (i) => st.getState().tour.stops[i].id;
  a.markDone(id(0), t0 + 5 * min); a.markDone(id(1), t0 + 10 * min);
  eq(S.eta(st.getState(), t0 + 11 * min), null, 'erst ab 3 Stopps');
  a.markDone(id(2), t0 + 15 * min);
  let e = S.eta(st.getState(), t0 + 16 * min);
  eq(e.avgMin, 5); eq(e.remaining, 7);
  eq(e.finishAt, t0 + 16 * min + 35 * min);
  eq(e.deadline, new Date(2026, 11, 4, 6, 30).getTime()); // Freitag: werktags
  eq(e.late, false);
  const st2 = storeWith(M.clone(st.getState().tour), { deadline: { weekday: '01:30', weekend: '08:30' } });
  eq(S.eta(st2.getState(), t0 + 16 * min).late, true);
  const tw = M.clone(st.getState().tour); tw.date = '2026-12-05'; // Samstag
  eq(S.eta(storeWith(tw).getState(), t0 + 16 * min).deadline, new Date(2026, 11, 5, 8, 30).getTime());
});
await t('Packen und Ladeliste', () => {
  const st = storeWith(M.sampleTour());
  const a = st.actions;
  const ll = S.loadList(st.getState().tour);
  eq(ll.length, 12); ok(ll.every((r) => !r.checked));
  a.toggleLoad(ll[0].key);
  ok(S.loadList(st.getState().tour)[0].checked);
  const id = st.getState().tour.stops[0].id;
  a.togglePacked(id, 0);
  a.packAll(st.getState().tour.stops[1].id, true);
  const pp = S.packProgress(st.getState().tour);
  eq([pp.packed, pp.stopsPacked, pp.loadChecked], [1 + 3, 1, 1]);
  a.setPhase('fahren');
  const s = st.getState();
  eq([s.screen, s.tour.phase], ['fahren', 'fahren']); ok(s.tour.startedAt > 0);
});
await t('Prüfen: bearbeiten, verschieben, zurück zur Listenreihenfolge', () => {
  const st = storeWith(M.sampleTour()), a = st.actions;
  const ids = () => st.getState().tour.stops.map((s) => s.no);
  const id0 = st.getState().tour.stops[0].id;
  a.moveStop(id0, 1); eq(ids().slice(0, 3), [2, 1, 3]);
  a.moveStop(id0, -1); a.moveStop(id0, -1); eq(ids().slice(0, 3), [1, 2, 3]);
  a.updateStop(id0, { address: 'Neue Gasse 9', plz: '5301' });
  eq(st.getState().tour.stops[0].helpKey, M.helpKey('Neue Gasse 9', '5301'));
  a.setItem(id0, 0, { qty: '7' }); eq(st.getState().tour.stops[0].items[0].qty, 7);
  const i = a.addItem(id0); eq(i, 3);
  a.removeItem(id0, i); eq(st.getState().tour.stops[0].items.length, 3);
  const nid = a.addStop(id0); eq(st.getState().tour.stops[1].id, nid); eq(st.getState().tour.stops[1].no, 15);
  a.removeStop(nid);
  a.moveStop(id0, 1); a.moveStop(id0, 1); a.resetOrder(); eq(ids().slice(0, 3), [1, 2, 3]);
});

console.log('Persistenz');
await t('Rundlauf: gleiche Stelle nach dem Neuladen', () => {
  mem.clear();
  const st = fresh();
  const a = st.actions;
  a.setSettings({ name: 'Test', start: { address: 'Backweg 1' }, theme: 'dark' });
  a.loadSampleTour();
  a.setPhase('fahren');
  a.setMode('etappen');
  const ids = st.getState().tour.stops.map((s) => s.id);
  a.markDone(ids[0]); a.markDone(ids[1]); a.markProblem(ids[2], 'zu');
  a.togglePacked(ids[3], 0);
  st.setState({ import: { pages: [{ id: 'x', thumbUrl: 'blob:nix', status: 'liest' }], running: true, error: '', progress: 'x' }, caps: Object.assign(M.defaultCaps(), { sample: true }) });
  st.flush();
  const raw = mem.get('fruehtour-v1');
  ok(raw && raw.indexOf('thumbUrl') < 0 && raw.indexOf('"caps"') < 0, 'caps/thumbUrl dürfen nicht gespeichert werden');
  const st2 = fresh();
  const b = st2.getState(), o = st.getState();
  eq(b.screen, 'fahren');
  eq(b.settings, o.settings);
  eq(b.tour.stops.map((s) => [s.id, s.status]), o.tour.stops.map((s) => [s.id, s.status]));
  eq(b.tour.mode, 'etappen'); eq(b.tour.etappeStart, o.tour.etappeStart);
  eq(S.currentStop(b.tour).id, ids[3]);
  eq(b.import, { pages: [], running: false, error: '', progress: '' });
  eq(b.caps.sample, false);
  eq(b.tour.stops[3].items[0].packed, true);
});
await t('kaputter Speicher und fremde Version', () => {
  mem.set('fruehtour-v1', '{kaputt');
  eq(fresh().getState().screen, 'start');
  mem.set('fruehtour-v1', JSON.stringify({ v: 1, screen: 'fahren', settings: {} }));
  eq(fresh().getState().screen, 'start', 'Tour-Bildschirm ohne Tour');
  mem.set('fruehtour-v1', JSON.stringify({ v: 9 }));
  eq(fresh().getState().tour, null);
});
await t('Tour abschließen behält nur die Zusammenfassung', () => {
  mem.clear();
  const st = fresh(), a = st.actions;
  a.newEmptyTour();
  const id = a.addStop(null);
  a.updateStop(id, { address: 'Probeweg 2', plz: '5201', city: 'Seekirchen', name: 'Muster, Ida' });
  a.setPhase('fahren'); a.markDone(id); a.finishTour();
  eq(st.getState().screen, 'fertig');
  a.discardTour(); st.flush();
  const s = st.getState();
  eq([s.tour, s.screen], [null, 'start']);
  eq([s.lastTour.stops, s.lastTour.done], [1, 1]);
  ok(mem.get('fruehtour-v1').indexOf('Probeweg') < 0, 'Kundendaten müssen weg sein');
});
await t('Beispiel-Tour: Hilfen, Abschluss ohne Spuren', () => {
  mem.clear();
  const st = fresh();
  st.actions.loadSampleTour();
  const s = st.getState(); // Hilfen kommen über die Plattform-Anbindung
  const tr = s.tour;
  const keyed = tr.stops.filter((x) => P.helps.get()[x.helpKey]);
  eq(keyed.length, 2);
  st.actions.discardTour();
  eq(Object.keys(P.helps.get()).length, 0);
  eq(st.getState().lastTour, null);
});

console.log('Claude (Mock)');
mock.install({});
P._reset();
await P.probe();
await until(() => P.caps().ready);
await t('Fähigkeiten erkundet', () => {
  const c = P.caps();
  ok(c.sample && c.images && c.db && c.assets && c.tts && c.user && c.ready);
  eq(c.maxImages, 4);
});
await t('Auftragstext: Aufbau, JSON-Form, Hälften', () => {
  const p1 = X.pagePrompt(true), p0 = X.pagePrompt(false);
  for (const w of ['AUSFAHRLISTE', 'Logistikpartner', 'Kommissionierzone', 'Menge Artikel', 'gestrichelt', 'Nachname, Vorname', 'A-PLZ', 'NEU', 'Salz-', 'Häkchen', 'unsicher', 'abgeschnitten', '"stopps"', '"summen"', '"nr"'])
    ok(p1.indexOf(w) >= 0, 'Prompt ohne ' + w);
  ok(p1.indexOf('0 bis 58 %') > 0 && p1.indexOf('42 bis 100 %') > 0);
  ok(p0.indexOf('ganzen Seite') > 0 && p0.indexOf('%BILDER%') < 0);
  ok(p1.length < 4500, 'Prompt zu lang: ' + p1.length);
});
await t('ask.json: cache:false, frische Signale, Fehlercodes', async () => {
  mock.install({}); P._reset(); await P.probe();
  const ac = new AbortController();
  const b = new Blob(['x'], { type: 'image/jpeg' });
  await P.ask.json('hallo\n1 | A 1 | 5201 | Seekirchen', { images: [b], signal: ac.signal, tier: 'complex' });
  const c1 = globalThis.__mockClaude.calls[0];
  eq(c1.options.cache, false); eq(c1.options.modelTier, 'complex');
  ok(c1.options.signal !== ac.signal && c1.options.signal instanceof AbortSignal);
  globalThis.__mockClaude.config.failNext = 'rate_limited';
  let err = null; try { await P.ask.json('x', {}); } catch (e) { err = e; }
  eq(err.code, 'rate_limited');
  ok(X.errorText(err).indexOf('ausgelastet') > 0);
  globalThis.__mockClaude.config.failNext = 'komisch';
  try { await P.ask.json('x', {}); } catch (e) { err = e; }
  eq(err.code, 'upstream_error');
  const c2 = new AbortController(); c2.abort();
  try { await P.ask.json('x', { signal: c2.signal }); } catch (e) { err = e; }
  eq(err.code, 'cancelled');
});
await t('Fehlertexte je Code', () => {
  for (const c of ['not_granted', 'rate_limited', 'image_rejected', 'invalid_json', 'refused', 'upstream_error', 'was_neues'])
    ok(X.errorText(c).length > 10, c);
  eq(X.errorText('not_granted'), 'Ohne Freigabe kann Claude die Liste nicht lesen. Du kannst die Stopps von Hand eingeben.');
  eq(X.errorText('cancelled'), '');
});
await t('Einlesen: zwei Seiten, Fortschritt, Tour entsteht', async () => {
  mock.install({ delay: 3 }); P._reset(); await P.probe();
  mem.clear();
  const st = fresh({ platform: true });
  await until(() => st.getState().caps.ready && st.getState().caps.maxImages >= 2);
  const sentImages = [];
  const orig = X.preparePage;
  X.preparePage = async (blob, o) => { sentImages.push(o.split); return { halves: o.split, images: o.split ? [new Blob(['a']), new Blob(['b'])] : [new Blob(['a'])] }; };
  try {
    await st.actions.importAdd([new File(['1'], 'a.jpg', { type: 'image/jpeg' }), new File(['2'], 'b.png', { type: 'image/png' }), new File(['3'], 'c.txt', { type: 'text/plain' })]);
    eq(st.getState().import.pages.length, 2);
    eq(st.getState().import.pages[0].kind, 'image');
    const seen = [];
    const unsub = st.subscribe((s) => { if (s.import.progress) seen.push(s.import.progress); });
    await st.actions.importRun();
    unsub();
    ok(seen.some((p) => /Seite 1 von 2/.test(p)));
    ok(seen.some((p) => /Seite 2 von 2 · \d+ Stopps erkannt/.test(p)), seen.join(' | '));
    const s = st.getState();
    eq(s.screen, 'pruefen'); eq(s.import.running, false);
    eq(s.tour.stops.length, 11);
    ok(M.totalsCheck(s.tour).ok); eq(M.gaps(s.tour), []);
    eq(sentImages, [true, true]);
    eq(globalThis.__mockClaude.calls.filter((c) => c.imageCount === 2).length, 2);
    eq(s.import.pages.map((p) => p.status), ['fertig', 'fertig']);
    // Fehler: Seite 2 scheitert, nichts wird wiederholt
    st.actions.discardTour();
    await st.actions.importAdd([new File(['1'], 'a.jpg', { type: 'image/jpeg' }), new File(['2'], 'b.png', { type: 'image/png' })]);
    globalThis.__mockClaude.reset();
    globalThis.__mockClaude.config.failNext = 'not_granted';
    await st.actions.importRun();
    const s2 = st.getState();
    eq(s2.tour, null); eq(s2.import.pages[0].status, 'fehler');
    ok(/Freigabe/.test(s2.import.error));
    eq(globalThis.__mockClaude.calls.length, 1, 'kein automatisches Wiederholen');
    // abbrechen
    st.actions.importRemove(s2.import.pages[1].id);
    globalThis.__mockClaude.config.delay = 30;
    const run = st.actions.importRun();
    await wait(5); st.actions.importCancel(); await run;
    eq(st.getState().import.running, false); eq(st.getState().tour, null);
  } finally { X.preparePage = orig; }
});
await t('Reihenfolge-Vorschlag: Annahme', async () => {
  mock.install({ delay: 2 }); P._reset(); await P.probe();
  const tr = M.sampleTour();
  const st = fresh({ platform: true });
  await until(() => st.getState().caps.sample);
  st.setState({ tour: tr, screen: 'pruefen', settings: Object.assign(M.defaultSettings(), { start: { address: 'Backweg 1, 5301 Eugendorf' }, home: { address: 'Heimweg 2, 5201 Seekirchen' } }) });
  await st.actions.suggestOrder();
  const sg = st.getState().tour.suggestion;
  ok(sg && sg.order.length === 14 && sg.moved > 0 && sg.reason, JSON.stringify(sg));
  const prompt = globalThis.__mockClaude.calls.at(-1).prompt;
  ok(prompt.indexOf('Backweg 1') > 0 && prompt.indexOf('Heimweg 2') > 0 && /\n3 \| Gartenweg 5 \| 5203 \| Köstendorf/.test(prompt));
  st.actions.applySuggestion();
  const t2 = st.getState().tour;
  eq(t2.stops.map((s) => s.id), sg.order); eq(t2.suggestion, null);
  eq(t2.stops.length, 14);
  st.actions.resetOrder();
  eq(st.getState().tour.stops.map((s) => s.no), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
});
await t('Reihenfolge-Vorschlag: Ablehnung und unbrauchbare Antwort', async () => {
  const tr = tourWith(4); // Nummern 1..4
  const ids = tr.stops.map((s) => s.id);
  ok(X.mapOrder({ reihenfolge: [2, 1, 3, 4], grund: 'x' }, tr).moved === 2);
  eq(X.mapOrder({ reihenfolge: [1, 2, 3] }, tr), null, 'zu kurz');
  eq(X.mapOrder({ reihenfolge: [1, 2, 3, 3] }, tr), null, 'doppelt');
  eq(X.mapOrder({ reihenfolge: [1, 2, 3, 9] }, tr), null, 'fremde Nummer');
  eq(X.mapOrder({ reihenfolge: 'egal' }, tr), null);
  eq(X.mapOrder({ reihenfolge: ['4', '3', '2', '1'] }, tr).order, ids.slice().reverse(), 'Zahlen als Text');
  const st = fresh({ platform: true });
  st.setState({ tour: tr, screen: 'pruefen' });
  await st.actions.suggestOrder();
  const sg = st.getState().tour.suggestion;
  ok(sg);
  st.actions.dismissSuggestion();
  eq(st.getState().tour.suggestion, null);
  eq(st.getState().tour.stops.map((s) => s.id), ids, 'Verwerfen ändert nichts');
  // Vorschlag veraltet nach Umbau
  await st.actions.suggestOrder(); st.actions.moveStop(ids[0], 1);
  eq(st.getState().tour.suggestion, null);
  // Claude-Fehler
  globalThis.__mockClaude.config.failNext = 'rate_limited';
  await st.actions.suggestOrder();
  ok(/ausgelastet/.test(st.getState().tour.suggestError)); eq(st.getState().tour.suggesting, false);
});
await t('Zugangshilfen: db, ein onSnapshot, Beispiel nie in db', async () => {
  mock.install({ delay: 2 }); P._reset(); mem.clear();
  const st = fresh({ platform: true });
  await until(() => st.getState().caps.db);
  await wait(30);
  eq(globalThis.__mockClaude.snapshotCount, 1);
  st.actions.loadSampleTour();
  const key = M.helpKey('Gartenweg 5', '5203');
  await wait(10);
  ok(st.getState().helps[key].sample, 'Beispiel-Hilfe angehängt');
  await st.actions.saveHelp(key, { text: 'neu', code: '1' });
  eq(globalThis.__mockClaude.db._docs.size, 0, 'Beispiel-Hilfe nicht in die gemeinsame db');
  await st.actions.saveHelp('realkey', { text: 'Tor hinten', code: '99', navPoint: { lat: '47,5', lng: 13.1 } });
  const doc = globalThis.__mockClaude.db._docs.get('hilfen/realkey');
  eq([doc.text, doc.code, doc.navPoint], ['Tor hinten', '99', { lat: 47.5, lng: 13.1 }]);
  eq(Object.keys(doc).sort(), ['by', 'code', 'label', 'navPoint', 'photos', 'text', 'updatedAt']);
  await wait(30);
  eq(st.getState().helps.realkey.text, 'Tor hinten');
  // andere Betrachter schreiben -> Snapshot
  await globalThis.__mockClaude.db.doc('hilfen/other').set({ text: 'fremd', code: '', navPoint: null, photos: [{ id: 'abc', caption: 'x' }], updatedAt: 1, by: 'a' });
  await wait(30);
  eq(st.getState().helps.other.photos[0].url, '/_blob/abc');
  eq(JSON.parse(mem.get('fruehtour-hilfen-v1')).realkey.text, 'Tor hinten', 'lokaler Zwischenspeicher');
  eq(eval_free_count(JSON.stringify([...globalThis.__mockClaude.db._docs.entries()])), 0, 'keine Tourdaten in db');
  await st.actions.removeHelp('realkey'); await wait(10);
  eq(globalThis.__mockClaude.db._docs.has('hilfen/realkey'), false);
  st.actions.discardTour();
});
function eval_free_count(s) { return ['Hinterleitner', 'Birkenweg', 'Wiesenweg'].filter((w) => s.indexOf(w) >= 0).length; }
await t('Zugangshilfen ohne db: lokal', async () => {
  mock.install({ off: ['db', 'assets', 'tts', 'user'], delay: 2 }); P._reset(); mem.clear();
  const st = fresh({ platform: true });
  await until(() => st.getState().caps.ready);
  eq([st.getState().caps.db, st.getState().caps.sample], [false, true]);
  await st.actions.saveHelp('k1', { text: 'lokal' });
  eq(st.getState().helps.k1.text, 'lokal');
  eq(JSON.parse(mem.get('fruehtour-hilfen-v1')).k1.unsynced, true);
  // db taucht später auf? hier nicht: kein Absturz bei Foto ohne Canvas
  const r = await st.actions.addHelpPhoto('k1', new Blob(['x'], { type: 'image/jpeg' }), '');
  eq(r.ok, false);
});
await t('Vorlesen mit und ohne tts, ohne window.claude', async () => {
  mock.install({ delay: 2 }); P._reset(); await P.probe(); await until(() => P.caps().ready);
  await P.speak('Stopp 1.');
  eq(globalThis.__mockClaude.spoken, ['Stopp 1.']);
  mock.install({ off: ['tts'] }); P._reset(); await P.probe(); await until(() => P.caps().ready);
  await P.speak('Stopp 2.'); // kein speechSynthesis in Node: still
  eq(globalThis.__mockClaude.spoken, []);
  delete globalThis.claude; P._reset(); await P.probe();
  eq(P.caps().ready, true); eq(P.caps().sample, false);
  const st = fresh({ platform: true });
  await st.actions.suggestOrder(); // ohne Tour: nichts passiert
  st.actions.loadSampleTour();
  await st.actions.suggestOrder();
  ok(/Freigabe/.test(st.getState().tour.suggestError), 'ohne Claude: freundlicher Text');
  await st.actions.importRun();
  eq(st.getState().tour.stops.length, 14);
  ok(S.speakText(st.getState(), S.currentStop(st.getState().tour)).startsWith('Stopp 1. Bahnhofstraße 7, Seekirchen am Wallersee. Josef Hinterleitner.'));
});
await t('Beispiel-Tour: nichts Echtes, 14 Orte/Stopps, zwei Hilfen', () => {
  const tr = M.sampleTour();
  eq(tr.stops.length, 14);
  ok(new Set(tr.stops.map((s) => s.city)).size >= 8);
  eq(Object.keys(M.sampleHelps()).length, 2);
  ok(tr.stops.every((s) => s.helpKey));
});

console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
if (fail) { console.log('Fehlgeschlagen: ' + failures.join('; ')); process.exit(1); }
process.exit(0);
