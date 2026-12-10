// Frühtour – Kerntests (Node): node tools/test-core.mjs
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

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

// Die Tests prüfen deutsche Texte: Gerätesprache festlegen, bevor die Logik lädt
Object.defineProperty(globalThis, 'navigator', { value: { languages: ['de-AT'], language: 'de-AT' }, configurable: true, writable: true });

for (const f of ['i18n', 'model', 'maps', 'platform', 'pdfparse', 'extract', 'store']) await import(path.join(root, 'js', f + '.js'));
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
  eq([s.no, s.address, s.plz, s.marks], [3, 'Römerweg 9', '5202', ['NEU']]);
  eq(s.items, [{ name: 'Salz-Stangerl', qty: 2, packed: false }]);
  eq(X.mapAnswer({ stopps: [{ nr: 1, adresse: 'X 1', ort: 'A-5101 Bergheim', artikel: [] }] }).stopps[0].plz, '5101');
  eq(X.mapAnswer(null).stopps, []);
});

console.log('Vermerke');
await t('newStop: marks normalisiert, isNew bleibt in beide Richtungen', () => {
  eq(M.newStop({ marks: ['trg', 'PRO', 'pro', 'NEU', 'x1', 'ABCDE', 'qq'] }).marks, ['PRO', 'NEU', 'TRG', 'QQ']);
  const a = M.newStop({ isNew: true });
  eq([a.marks, a.isNew], [['NEU'], true]);
  const b = M.newStop({ marks: ['RKL'], isNew: true });
  eq([b.marks, b.isNew], [['NEU', 'RKL'], true]);
  eq([M.newStop({}).marks, M.newStop({}).isNew], [[], false]);
  eq(M.newStop({ marks: ['PRO'] }).isNew, false);
});
await t('packNotes, nicht abgehakt und packSummary', () => {
  eq(M.packNotes(M.newStop({ marks: ['NEU', 'PRO', 'RKL', 'TRG'] })), [
    { code: 'PRO', label: 'Probe', text: 'Preisliste beilegen', tone: 'info' },
    { code: 'NEU', label: 'Neukunde', text: 'Morgengold Isoliertasche beifügen', tone: 'info' },
    { code: 'RKL', label: 'Reklamation', text: 'bitte hier besonders aufpassen', tone: 'warn' }]);
  eq(M.packNotes(M.newStop({ marks: ['TRG', 'XY'] })), []);
  eq(M.packNotes(M.newStop({})), []);
  const it = (q, n, p) => ({ qty: q, name: n, packed: p });
  eq(M.notPacked({ items: [it(2, 'Krapfen', false), it(1, 'Semmel')] }), []);
  eq(M.notPacked({ items: [it(2, 'Krapfen', true), it(1, 'Semmel', true)] }), []);
  eq(M.notPacked({ items: [] }), []);
  const part = { items: [it(3, 'Breze', true), it(2, 'Krapfen', false), it(1, 'Semmel')] };
  eq(M.notPacked(part).map((i) => i.name), ['Krapfen', 'Semmel']);
  eq(M.notPackedText(part), '2 × Krapfen, 1 × Semmel');
  eq(M.packSummary({ stops: [M.newStop({ marks: ['PRO'] }), M.newStop({ marks: ['PRO', 'NEU'] }), M.newStop({ marks: ['TRG'] })] }), ['2 Preislisten', '1 Isoliertasche']);
  eq(M.packSummary({ stops: [M.newStop({ marks: ['RKL'] })] }), []);
  const st = M.sampleTour().stops;
  ok(st.some((x) => x.marks.includes('PRO')) && st.some((x) => x.marks.includes('RKL')) && st.some((x) => x.marks.includes('TRG')) && st.some((x) => x.marks.includes('NEU')));
});
await t('Claude-Antwort: vermerke und altes neu:true', () => {
  const m = X.mapAnswer({ stopps: [{ nr: 1, adresse: 'A 1', vermerke: ['rkl', 'PRO'], artikel: [] }, { nr: 2, adresse: 'B 2', neu: true, vermerke: ['TRG'], artikel: [] }, { nr: 3, adresse: 'C 3', neu: false, artikel: [] }] });
  eq(m.stopps.map((s) => s.marks), [['PRO', 'RKL'], ['NEU', 'TRG'], []]);
  const tour = X.toTour(X.mergePages([m]));
  eq(tour.stops.map((s) => s.isNew), [false, true, false]);
  ok(/vermerke/.test(X.pagePrompt(false)) && /PRO/.test(X.pagePrompt(false)));
});
await t('Sprechtext: Reklamation', () => {
  const S = App.sel;
  ok(/Reklamation, bitte sorgfältig\./.test(S.speakText({}, M.newStop({ address: 'A 1', marks: ['RKL'] }))));
  ok(!/Reklamation/.test(S.speakText({}, M.newStop({ address: 'A 1', marks: ['TRG'] }))));
});

await t('Wiederherstellen: alter Stopp mit isNew bekommt NEU, marks werden bereinigt', () => {
  mem.set('fruehtour-v1', JSON.stringify({ v: 1, screen: 'pruefen', settings: {}, tour: { id: 't', stops: [
    { id: 'a', no: 1, address: 'A 1', isNew: true, items: [] }, { id: 'b', no: 2, address: 'B 2', marks: ['trg', 'PRO', 'pro'], items: [] }, { id: 'c', no: 3, address: 'C 3', items: [] }] } }));
  const t = fresh().getState().tour;
  eq(t.stops.map((x) => x.marks), [['NEU'], ['PRO', 'TRG'], []]);
  eq(t.stops.map((x) => x.isNew), [true, false, false]);
  const st = fresh(); st.actions.updateStop('c', { marks: ['rkl', 'NEU'] });
  eq([st.getState().tour.stops[2].marks, st.getState().tour.stops[2].isNew], [['NEU', 'RKL'], true]);
  st.actions.updateStop('c', { isNew: false });
  eq([st.getState().tour.stops[2].marks, st.getState().tour.stops[2].isNew], [['RKL'], false]);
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
await t('mitten in der Tour umgeschaltet: nur die offenen Stopps der Etappe gehen an Maps', () => {
  const st = storeWith(tourWith(23));
  const a = st.actions;
  st.getState().tour.stops.slice(0, 17).map((s) => s.id).forEach((id) => a.markDone(id));
  a.setMode('etappen');
  let e = S.etappe(st.getState());
  eq([e.index, e.from, e.to, e.total, e.openCount, e.openFrom, e.openTo], [1, 11, 20, 10, 3, 18, 20]);
  eq(decodeURIComponent(e.url.split('&waypoints=')[1]).split('|').length, 2, 'zwei Zwischenziele und ein Ziel');
  a.markDone(st.getState().tour.stops[17].id); a.markDone(st.getState().tour.stops[18].id);
  e = S.etappe(st.getState());
  eq([e.openCount, e.openFrom, e.openTo, e.url.includes('waypoints')], [1, 20, 20, false]);
  a.markDone(st.getState().tour.stops[19].id);
  e = S.etappe(st.getState());
  eq([e.finished, e.openCount, e.openFrom, e.openTo], [true, 0, null, null]);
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
  eq([pp.packed, pp.stopsPacked], [1 + 3, 1]);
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

// =====================================================================
console.log('\nRunde 2: Navigation ab Stopp 1');
const idsOf = (st) => st.getState().tour.stops.map((s) => s.id);
await t('navAt: Start, markDoneNav, Problem, reopen, undo', async () => {
  const st = storeWith(tourWith(4)), a = st.actions, id = idsOf(st);
  const stop = (i) => st.getState().tour.stops[i];
  a.startDriving(1000);
  eq([st.getState().screen, st.getState().tour.phase], ['fahren', 'fahren']);
  eq(stop(0).navAt, 1000); eq(stop(1).navAt, null); ok(st.getState().tour.startedAt > 0);
  a.markDoneNav(id[0], 2000);
  eq([stop(0).status, stop(1).navAt], ['done', 2000]);
  const p = a.markProblem(id[1], 'Hund', 3000);
  eq([stop(1).status, stop(1).report.sent], ['problem', false]);
  eq(S.currentStop(st.getState().tour).no, 3);
  eq(S.currentStop(st.getState().tour).navAt, null, 'nach einem Problem: wieder „Navigation starten“');
  await p;
  a.markNav(id[2], 4000); eq(stop(2).navAt, 4000);
  a.markNav(id[0], 5000); eq(stop(0).navAt, 1000, 'erledigte Stopps bekommen kein navAt');
  a.reopen(id[1]);
  eq([stop(1).status, stop(1).navAt, !!stop(1).report, stop(1).report.delivered], ['open', null, true, null], 'reopen löscht die Meldung nicht mehr');
  a.undo();
  eq([stop(1).status, stop(1).navAt, stop(1).report.sent], ['problem', 2000, false], 'undo stellt navAt und report wieder her');
  a.undo();
  eq([stop(1).status, stop(1).navAt, stop(1).report], ['open', 2000, null]);
  a.undo();
  eq([stop(0).status, stop(0).navAt, stop(1).navAt], ['open', 1000, null], 'undo von markDoneNav nimmt auch das navAt des nächsten zurück');
  // markDoneNav am letzten Stopp
  const st2 = storeWith(tourWith(1)); st2.actions.startDriving();
  st2.actions.markDoneNav(idsOf(st2)[0]);
  eq(st2.getState().tour.stops[0].status, 'done');
});
await t('startUrl einzeln und Etappe', () => {
  const st = storeWith(tourWith(12));
  const s = () => st.getState();
  const u = S.startUrl(s());
  eq(u, S.navUrl(s(), s().tour.stops[0]));
  ok(u.indexOf('destination=Testweg%201%2C') > 0, u);
  st.actions.markDone(idsOf(st)[0]);
  ok(S.startUrl(s()).indexOf('Testweg%202%2C') > 0, 'erster offener Stopp');
  st.actions.setMode('etappen');
  const e = S.startUrl(s());
  ok(e.indexOf('waypoints=') > 0 && e === S.etappe(s()).url, e);
  eq(S.startUrl({ tour: null, settings: M.defaultSettings(), helps: {} }), '');
  const noAddr = storeWith(M.newTour({ stops: [{ no: 1, name: 'x' }] }));
  eq(S.startUrl(noAddr.getState()), '', 'ohne Ziel kein Link');
});
await t('etappe(): opened und nextUrl', () => {
  const st = storeWith(tourWith(13)), a = st.actions, s = () => st.getState();
  a.setMode('etappen');
  let e = S.etappe(s());
  eq([e.opened, e.nextUrl], [false, '']);
  a.startDriving();
  e = S.etappe(s()); eq([e.opened, e.nextUrl], [true, '']);
  idsOf(st).slice(0, 9).forEach((id) => a.markDone(id));
  eq(S.etappe(s()).nextUrl, '', 'Etappe noch nicht zu Ende');
  a.markDone(idsOf(st)[9]);
  e = S.etappe(s());
  eq([e.finished, e.opened], [true, true]);
  ok(e.nextUrl.indexOf('destination=Testweg%2013%2C') > 0 && e.nextUrl.indexOf('waypoints=') > 0, e.nextUrl);
  a.startEtappe(); a.markEtappeNav();
  e = S.etappe(s());
  eq([e.index, e.opened, e.nextUrl], [1, true, '']);
  a.startEtappe();
  eq(S.etappe(s()).opened, true, 'gleiche Etappe bleibt geöffnet');
  idsOf(st).slice(10).forEach((id) => a.markDone(id));
  eq(S.etappe(s()).nextUrl, '', 'keine weitere Etappe');
});

console.log('Kilometer, Verdienst, Fahrtenbuch');
await t('Beträge: parseMoney, fmtMoney, fmtKm', () => {
  eq([M.parseMoney('0,5'), M.parseMoney('0.50'), M.parseMoney(' 40 € '), M.parseMoney('1.234,50'), M.parseMoney(''), M.parseMoney('abc'), M.parseMoney(-3)], [0.5, 0.5, 40, 1234.5, null, null, null]);
  eq([M.fmtMoney(12.5), M.fmtMoney(0), M.fmtMoney(1234.5), M.fmtMoney(null)], ['12,50 €', '0,00 €', '1.234,50 €', '']);
  eq([M.fmtKm(74), M.fmtKm(74.5), M.fmtKm(null)], ['74 km', '74,5 km', '']);
});
await t('earnings: unter/über dem Mindestbetrag und ohne Satz', () => {
  const st = storeWith(tourWith(10)); // 20 Stück
  const s = () => st.getState();
  eq(S.earnings(s()).known, false);
  eq(S.earnings(s()).pieces, 20);
  st.actions.setSettings({ pay: { perPiece: '0,50', minPerTour: '40' } });
  eq(s().settings.pay, { perPiece: 0.5, minPerTour: 40 });
  eq(S.earnings(s()), { pieces: 20, perPiece: 0.5, raw: 10, min: 40, total: 40, minApplied: true, known: true });
  const big = storeWith(tourWith(100)); big.actions.setSettings({ pay: { perPiece: 0.5, minPerTour: 40 } });
  eq(S.earnings(big.getState()), { pieces: 200, perPiece: 0.5, raw: 100, min: 40, total: 100, minApplied: false, known: true });
  big.actions.setSettings({ pay: { perPiece: 0.33 } });
  eq(S.earnings(big.getState()).raw, 66, 'auf Cent gerundet');
  eq(S.earnings(big.getState(), tourWith(1)).pieces, 2, 'andere Tour');
  big.actions.setSettings({ pay: { perPiece: '' } });
  eq(S.earnings(big.getState()).known, false);
});
await t('eff: eigene Einstellung vor zentraler Vorgabe', () => {
  mem.clear();
  const st = fresh();
  const central = { start: { label: 'Zentrale Backstube', address: 'Zentralweg 1, 5301 Eugendorf' }, pay: { perPiece: 0.4, minPerTour: 30 }, contact: { whatsapp: '+43 660 000000' } };
  st.setState({ central });
  const s = () => st.getState();
  eq(S.eff(s()), { start: central.start, perPiece: 0.4, minPerTour: 30, whatsapp: '+43 660 000000' });
  ok(S.navUrlTo(s(), 'start').indexOf('Zentralweg') > 0, 'zentrale Startadresse');
  st.actions.setSettings({ start: { label: 'Meine', address: 'Eigenweg 2' }, pay: { perPiece: 0.55 } });
  eq(S.eff(s()), { start: { label: 'Meine', address: 'Eigenweg 2' }, perPiece: 0.55, minPerTour: 30, whatsapp: '+43 660 000000' });
  ok(S.navUrlTo(s(), 'start').indexOf('Eigenweg') > 0);
  eq(S.eff({ settings: M.defaultSettings(), central: null }), { start: { label: '', address: '' }, perPiece: null, minPerTour: null, whatsapp: '' });
  eq(S.navUrlTo({ settings: M.defaultSettings(), central: null }, 'start'), '');
});
await t('distance und duration', () => {
  const tr = tourWith(2); tr.km = 63;
  eq(S.distance(tr), { km: 63, source: 'liste' });
  tr.kmDriven = 70.5; eq(S.distance(tr), { km: 70.5, source: 'eingabe' });
  eq(S.distance(M.newTour({})), { km: null, source: null });
  eq(S.duration(tr), null);
  tr.startedAt = 1000; tr.finishedAt = 1000 + 95 * 60000; eq(S.duration(tr), 95);
  tr.finishedAt = null; tr.stops[0].doneAt = 1000 + 30 * 60000; eq(S.duration(tr), 30);
  const st = storeWith(tourWith(2)); st.actions.setKm('74,5'); eq(st.getState().tour.kmDriven, 74.5);
  st.actions.setKm(null); eq(st.getState().tour.kmDriven, null);
});
await t('history: Abschluss, Beispiel nicht, monthStats, removeHistory', () => {
  mem.clear();
  const st = fresh(), a = st.actions, s = () => st.getState();
  a.setSettings({ pay: { perPiece: 0.5, minPerTour: 40 } });
  a.newEmptyTour();
  const id1 = a.addStop(null), id2 = a.addStop(id1);
  a.updateStop(id1, { address: 'Probeweg 2', plz: '5201', city: 'Seekirchen', name: 'Muster, Ida' });
  a.setItem(id1, 0, {}); const i1 = a.addItem(id1); a.setItem(id1, i1, { name: 'Semmel', qty: 90 });
  a.setPhase('fahren'); a.markDone(id1); a.markProblem(id2, 'zu'); a.setKm('71'); a.finishTour();
  const t = s().tour; t.startedAt = t.finishedAt - 50 * 60000; st.setState({ tour: t });
  a.discardTour(); st.flush();
  eq(s().history.length, 1);
  const h = s().history[0];
  eq([h.stops, h.done, h.problems, h.pieces, h.km, h.minutes, h.earned], [2, 1, 1, 90, 71, 50, 45]);
  ok(h.id && h.date && h.finishedAt);
  eq(s().lastTour.stops, 2);
  const raw = mem.get('fruehtour-v1');
  ok(raw.indexOf('Probeweg') < 0 && raw.indexOf('Muster') < 0, 'keine Kundendaten im Fahrtenbuch');
  eq(fresh().getState().history.length, 1, 'bleibt nach dem Neuladen');
  // Beispiel-Tour und nie gestartete Tour: kein Eintrag
  a.loadSampleTour(); a.setPhase('fahren'); a.discardTour(); eq(s().history.length, 1);
  a.newEmptyTour(); a.discardTour(); eq(s().history.length, 1);
  // Monate
  st.setState({ history: [
    { id: 'a', date: '2026-12-04', title: 'x', stops: 11, done: 10, problems: 1, pieces: 100, km: 60, minutes: 80, earned: 50, startedAt: 1, finishedAt: 2 },
    { id: 'b', date: '2026-12-05', title: 'y', stops: 5, done: 5, problems: 0, pieces: 20, km: 10.5, minutes: 30, earned: 40, startedAt: 1, finishedAt: 2 },
    { id: 'c', date: '2026-11-30', title: 'z', stops: 3, done: 3, problems: 0, pieces: 9, km: null, minutes: null, earned: null, startedAt: 1, finishedAt: 2 }] });
  eq(S.months(s()), ['2026-12', '2026-11']);
  eq(S.monthStats(s(), '2026-12'), { tours: 2, stops: 16, pieces: 120, km: 70.5, minutes: 110, earned: 90 });
  eq(S.monthStats(s(), '2026-11'), { tours: 1, stops: 3, pieces: 9, km: 0, minutes: 0, earned: 0 });
  eq(S.monthStats(s(), '2026-10').tours, 0);
  a.removeHistory('a'); eq(s().history.map((x) => x.id), ['b', 'c']);
  eq(s().lastTour.title, 'y');
});
await t('Laden eines alten Speicherstands', () => {
  mem.clear();
  const old = {
    v: 1, screen: 'fahren', savedAt: 1,
    settings: { name: 'Alt', start: { label: 'B', address: 'Altweg 1' }, home: { address: '' }, navApp: 'waze', speak: true, theme: 'dark', deadline: { weekday: '06:00', weekend: '08:00' }, setupDone: true },
    lastTour: { date: '2026-11-20', title: 'Alte Tour', stops: 12, done: 11, problems: 1, startedAt: 1000000, finishedAt: 1000000 + 70 * 60000 },
    tour: { id: 't1', title: 'Alt', date: '2026-11-21', depot: '', km: 50, partner: '', sample: false, totals: [], phase: 'fahren', mode: 'einzeln', etappeStart: null, load: {}, startedAt: 5, finishedAt: null, suggestion: null, readTier: 'default', history: [],
      stops: [{ id: 's1', no: 1, address: 'Altweg 3', plz: '5201', city: 'Ort', name: 'A, B', note: '', isNew: false, items: [{ name: 'Semmel', qty: 2, packed: false }], unsure: '', cut: false, status: 'problem', doneAt: 7, problem: 'zu', helpKey: 'altweg35201' },
        { id: 's2', no: 2, address: 'Altweg 5', plz: '5201', city: 'Ort', name: 'C, D', note: '', isNew: false, items: [], unsure: '', cut: false, status: 'open', doneAt: null, problem: '', helpKey: 'altweg55201' }] }
  };
  mem.set('fruehtour-v1', JSON.stringify(old));
  const s = fresh().getState();
  eq(s.settings.pay, { perPiece: null, minPerTour: null }); eq(s.settings.navApp, 'waze');
  eq([s.tour.kmDriven, s.tour.etappeNav], [null, null]);
  eq(s.tour.stops.map((x) => x.navAt), [null, null]);
  eq([s.tour.stops[0].report.kind, s.tour.stops[0].report.reason, s.tour.stops[0].report.delivered, s.tour.stops[0].report.sent, s.tour.stops[1].report], ['problem', 'zu', false, false, null], 'alter Problem-Stopp lädt als Meldung');
  eq(s.history.length, 1); eq([s.history[0].title, s.history[0].minutes, s.history[0].km, s.history[0].earned], ['Alte Tour', 70, null, null]);
  eq([s.products, s.central, s.reports, s.reportsState, s.adminTab], [{}, null, [], 'aus', 'heute']);
  eq(s.caps.isAdmin, false); eq(s.screen, 'fahren');
  eq(S.unsentReports(s.tour).map((x) => x.id), ['s1'], 'alter Problem-Stopp ohne Meldung gilt als nicht gesendet');
  eq(S.openReports(s), 0);
  const st = fresh(); st.actions.retryReports(); // ohne db: kein Absturz
});
await t('Bildschirme: admin nur für Admins, neue Bildschirme', () => {
  mem.clear();
  const st = fresh(), a = st.actions, s = () => st.getState();
  a.go('produkte'); eq(s().screen, 'produkte');
  a.go('fahrtenbuch'); eq(s().screen, 'fahrtenbuch');
  a.go('admin'); eq(s().screen, 'start', 'kein Admin');
  st.setState({ caps: Object.assign(M.defaultCaps(), { isAdmin: true }) });
  a.go('admin'); eq(s().screen, 'start', 'gesperrt');
  ok(a.adminLogin('Test', 'Test'));
  a.go('admin'); eq(s().screen, 'admin');
  a.setAdminTab('kartei'); a.setAdminTab('quatsch'); eq(s().adminTab, 'kartei');
  st.flush();
  const again = fresh().getState();
  eq([again.screen, again.adminTab], ['start', 'kartei'], 'Admin-Bildschirm wird nicht ungeprüft wiederhergestellt');
});
await t('Admin-Zugang: vorläufige Anmeldung, nicht gespeichert, Führung ohne Anmeldung', () => {
  mem.clear();
  const adm = Object.assign(M.defaultCaps(), { isAdmin: true });
  const st = fresh(), a = st.actions, s = () => st.getState();
  st.setState({ caps: adm });
  eq(s().adminUnlocked, false, 'standardmäßig gesperrt');
  a.go('admin'); eq(s().screen, 'start', 'gesperrt: bleibt auf Start');
  eq(a.adminLogin('test', 'falsch'), false); eq(a.adminLogin('', ''), false); eq(a.adminLogin('falsch', 'Test'), false);
  eq(s().adminUnlocked, false); a.go('admin'); eq(s().screen, 'start');
  eq(a.adminLogin(' test ', ' TEST '), true); eq(s().adminUnlocked, true);
  a.adminLock(); eq(s().adminUnlocked, false);
  eq(a.adminLogin('TEST', 'Test'), true);
  a.go('admin'); eq(s().screen, 'admin');
  a.adminLock(); eq([s().adminUnlocked, s().screen], [false, 'start'], 'Sperren verlässt den Admin-Bereich');
  // nicht gespeichert
  a.adminLogin('Test', 'Test'); a.go('admin'); st.flush();
  ok(JSON.parse(mem.get('fruehtour-v1')).adminUnlocked === undefined, 'Flag nicht im Speicher');
  ok(!/adminUnlocked/.test(mem.get('fruehtour-v1')));
  const again = fresh(); again.setState({ caps: adm });
  eq([again.getState().adminUnlocked, again.getState().screen], [false, 'start'], 'nach dem Laden gesperrt und auf Start');
  // Nicht-Admin kann nie
  const dr = fresh();
  eq(dr.actions.adminLogin('Test', 'Test'), false); eq(dr.getState().adminUnlocked, false);
  dr.actions.go('admin'); eq(dr.getState().screen, 'start');
  // Führung: ohne Anmeldung, danach wieder gesperrt
  const g = fresh(); g.setState({ caps: adm });
  g.actions.guideStart(); g.actions.guideSet({ screen: 'admin', caps: { isAdmin: true } });
  eq(g.getState().screen, 'admin');
  g.actions.go('start'); g.actions.go('admin'); eq(g.getState().screen, 'admin', 'Führung braucht keine Anmeldung');
  g.actions.guideEnd(); eq(g.getState().adminUnlocked, false);
  g.actions.go('admin'); eq(g.getState().screen, 'start');
});
await t('productInfo, productList, kartei, tourAddresses, problemShare, createHelp', () => {
  mem.clear();
  const st = fresh({ platform: true }), a = st.actions, s = () => st.getState();
  const tr = tourWith(3); tr.stops[1].items.push({ name: 'Kornspitz', qty: 4, packed: false });
  st.setState({ tour: tr, products: { kornspitz: { name: 'Kornspitz', text: 'Mit Körnern', thumb: 'data:image/jpeg;base64,AA', photos: [{ id: 'f1', url: '/_blob/f1', caption: '', kind: 'asset' }], updatedAt: 1, by: '' }, brezn: { name: 'Brezn', text: '', thumb: '', photos: [], updatedAt: 1, by: '' } } });
  eq(S.productInfo(s(), 'Korn-Spitz').has, true);
  eq(S.productInfo(s(), 'Korn-Spitz').key, 'kornspitz');
  eq(S.productInfo(s(), 'Unbekannt'), { key: 'unbekannt', name: 'Unbekannt', text: '', thumb: '', photos: [], has: false });
  eq(S.productInfo(s(), 'Brezn').has, false);
  const pl = S.productList(s());
  eq(pl.map((p) => p.name), ['Brezn', 'Kornspitz', 'Semmel']);
  eq(pl.map((p) => [p.inTour, p.qty]), [[false, 0], [true, 4], [true, 6]]);
  eq(pl[1].has, true);
  // Kartei
  st.setState({ caps: Object.assign(M.defaultCaps(), { isAdmin: true }) });
  const r = a.createHelp({ address: 'Probeweg 2', plz: '5201', city: 'Seekirchen', name: 'Muster, Ida' });
  eq([r.ok, r.key, r.existed], [true, 'probeweg25201', false]);
  eq(s().helps.probeweg25201.label, 'Probeweg 2, 5201 Seekirchen');
  eq([s().helps.probeweg25201.name, s().helps.probeweg25201.city], ['Muster, Ida', 'Seekirchen']);
  eq(a.createHelp({ address: 'Probe-Weg 2', plz: '5201' }).existed, true);
  eq(a.createHelp({ address: '', plz: '5201' }).ok, false);
  a.saveHelp('testweg25201', { text: 'Tür hinten', code: '1234' });
  eq(S.kartei(s(), '').map((k) => k.key), ['probeweg25201', 'testweg25201']);
  eq(S.kartei(s(), 'hinten').map((k) => [k.key, k.inTour, k.stopNo]), [['testweg25201', true, 2]]);
  eq(S.kartei(s(), 'ida').length, 1); eq(S.kartei(s(), 'Seekirchen')[0].key, 'probeweg25201');
  eq(S.kartei(s(), 'nichtda'), []);
  eq(S.tourAddresses(s()).map((x) => [x.no, x.has]), [[1, false], [2, true], [3, false]]);
  eq(S.tourAddresses(s())[0].label, 'Testweg 1, 5201 Seekirchen');
  // Fahrer dürfen den Namen nicht setzen
  st.setState({ caps: M.defaultCaps() });
  a.saveHelp('probeweg25201', { name: 'Anders', text: 'neu' });
  eq([s().helps.probeweg25201.name, s().helps.probeweg25201.text], ['Muster, Ida', 'neu']);
  // Problem teilen
  a.setSettings({ name: 'Tester' });
  eq(S.problemShare(s()), { text: '', url: '' });
  const st2 = storeWith(tourWith(3), { name: 'Tester' });
  st2.setState({ central: { start: { label: '', address: '' }, pay: { perPiece: null, minPerTour: null }, contact: { whatsapp: '+43 660 000000' } } });
  st2.actions.markProblem(idsOf(st2)[1], 'Hund im Garten'); st2.actions.markProblem(idsOf(st2)[2], 'Tor zu');
  const ps = S.problemShare(st2.getState());
  const lines = ps.text.split('\n');
  ok(/^Meldungen · t · /.test(lines[0]), lines[0]);
  eq(lines[1], 'Stopp 2 · Testweg 2, 5201 Seekirchen · Test, 2 · Hund im Garten · nicht zugestellt');
  eq(lines[3], 'Fahrer: Tester');
  eq(ps.url, 'https://wa.me/43660000000?text=' + encodeURIComponent(ps.text));
  st2.setState({ central: null });
  ok(S.problemShare(st2.getState()).url.startsWith('https://wa.me/?text='));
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
  const snaps = globalThis.__mockClaude.snapshots;
  eq([snaps.hilfen, snaps.produkte, snaps['config/app'], snaps.meldungen], [1, 1, 1, 1], 'je Sammlung/Dokument genau ein onSnapshot');
  st.actions.loadSampleTour();
  const key = M.helpKey('Gartenweg 5', '5203');
  await wait(10);
  ok(st.getState().helps[key].sample, 'Beispiel-Hilfe angehängt');
  await st.actions.saveHelp(key, { text: 'neu', code: '1' });
  eq(globalThis.__mockClaude.db._docs.size, 0, 'Beispiel-Hilfe nicht in die gemeinsame db');
  await st.actions.saveHelp('realkey', { text: 'Tor hinten', code: '99', navPoint: { lat: '47,5', lng: 13.1 } });
  const doc = globalThis.__mockClaude.db._docs.get('hilfen/realkey');
  eq([doc.text, doc.code, doc.navPoint], ['Tor hinten', '99', { lat: 47.5, lng: 13.1 }]);
  eq(Object.keys(doc).sort(), ['address', 'by', 'city', 'code', 'label', 'name', 'navPoint', 'photos', 'plz', 'text', 'updatedAt']);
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

// =====================================================================
console.log('\nRunde 2: Rollen, Katalog, Meldungen (Mock)');
async function mockStore(cfg) {
  mock.install(Object.assign({ delay: 2 }, cfg || {})); P._reset(); mem.clear();
  const st = fresh({ platform: true });
  await until(() => st.getState().caps.ready);
  await wait(40);
  return st;
}
const mdb = () => globalThis.__mockClaude.db._docs;
let photoSeq = 0;
const stubPhotos = {
  add: async (file, cap, o) => { photoSeq++; stubPhotos.lastOpts = o; return { ok: true, photo: { id: 'ph' + photoSeq, url: '/_blob/ph' + photoSeq, caption: cap || '', kind: 'asset' } }; },
  remove: async (p) => { stubPhotos.removed.push(p.id); },
  thumb: async () => 'data:image/jpeg;base64,THUMB', removed: []
};
await t('Rollen je Stufe', async () => {
  const exp = { owner: [true, true, true], admin: [false, true, true], interact: [false, false, true], view: [false, false, null] };
  for (const lvl of Object.keys(exp)) {
    const st = await mockStore({ level: lvl });
    const c = st.getState().caps;
    eq([c.isOwner, c.isAdmin, c.canWrite], exp[lvl], lvl);
    eq([S.mayWrite(st.getState()), c.writeRefused], [true, false], lvl);
  }
  const st = await mockStore({ level: 'owner', can: false });
  eq(S.mayWrite(st.getState()), false, 'can(data.write) === false');
  const ohne = await mockStore({ off: ['user'] });
  eq([ohne.getState().caps.isAdmin, ohne.getState().caps.canWrite, S.mayWrite(ohne.getState())], [false, null, true]);
  eq(S.mayWrite({ caps: { db: false, canWrite: null, writeRefused: false } }), false);
});
await t('Produkte: Admin speichert, Foto, Vorschaubild, höchstens 3, entfernen', async () => {
  const real = P.photos; P.photos = stubPhotos;
  try {
    const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState();
    ok(s().caps.isAdmin);
    eq(await a.saveProduct('kornspitz', { name: 'Kornspitz', text: 'Mit Körnern' }), { ok: true });
    await wait(20);
    eq([mdb().get('produkte/kornspitz').name, mdb().get('produkte/kornspitz').text], ['Kornspitz', 'Mit Körnern']);
    eq((await a.addProductPhoto('kornspitz', new Blob(['x']))).ok, true);
    eq(stubPhotos.lastOpts.maxSide, 1000);
    const e = s().products.kornspitz;
    eq([e.photos.length, e.thumb, e.photos[0].url], [1, 'data:image/jpeg;base64,THUMB', '/_blob/ph' + photoSeq]);
    await a.addProductPhoto('kornspitz', new Blob(['y'])); await a.addProductPhoto('kornspitz', new Blob(['z']));
    eq((await a.addProductPhoto('kornspitz', new Blob(['w']))).reason, 'max');
    await wait(20);
    eq(mdb().get('produkte/kornspitz').photos.length, 3);
    eq(S.productInfo(s(), 'Kornspitz').photos.length, 3);
    const first = s().products.kornspitz.photos[0].id;
    await a.removeProductPhoto('kornspitz', first);
    eq([s().products.kornspitz.photos.length, stubPhotos.removed.includes(first)], [2, true]);
    // Foto zu einem Artikel ohne Eintrag: Eintrag entsteht
    eq((await a.addProductPhoto('neu', new Blob(['n']), 'Neu-Ding')).ok, true);
    eq(s().products.neu.name, 'Neu-Ding');
    eq((await a.saveProduct('x', {})).ok, false);
    await a.removeProduct('kornspitz'); await wait(20);
    eq([mdb().has('produkte/kornspitz'), s().products.kornspitz], [false, undefined]);
    eq(JSON.parse(mem.get('fruehtour-produkte-v1')).neu.name, 'Neu-Ding', 'lokaler Zwischenspeicher');
  } finally { P.photos = real; }
});
await t('Videos bei Zugangshilfen: Admin, Grenzen, Form, Entfernen', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState(), m = globalThis.__mockClaude;
  ok(s().caps.isAdmin && s().caps.assets);
  const vid = (n = 'x', type = 'video/mp4') => new Blob([n], { type });
  m.reset();
  const r1 = await a.addHelpVideo('vk', vid('clip'));
  eq([r1.ok, m.uploads.length, m.uploads[0].type], [true, 1, 'video/mp4']);
  await wait(20);
  const v1 = s().helps.vk.videos[0];
  eq([s().helps.vk.videos.length, v1.url, v1.kind, v1.size, v1.type], [1, '/_blob/' + v1.id, 'asset', 4, 'video/mp4']);
  eq(mdb().get('hilfen/vk').videos, [{ id: v1.id, size: 4, type: 'video/mp4' }], 'zentrales Dokument');
  eq(JSON.parse(mem.get('fruehtour-hilfen-v1')).vk.videos[0].id, v1.id, 'lokaler Zwischenspeicher');
  // webm, dann das vierte
  eq((await a.addHelpVideo('vk', vid('b', 'video/webm'))).ok, true);
  eq((await a.addHelpVideo('vk', vid('c'))).ok, true);
  const up = m.uploads.length;
  eq((await a.addHelpVideo('vk', vid('d'))).reason, 'max');
  eq([m.uploads.length, s().helps.vk.videos.length], [up, 3], 'kein Upload beim vierten');
  // zu groß und falscher Typ: kein Upload
  const rr = await a.addHelpVideo('vk2', { type: 'video/mp4', size: 34 * 1048576 });
  eq([rr.ok, rr.reason, m.uploads.length], [false, 'no_convert', up], 'zu groß: ohne Browser keine Umwandlung, kein Upload');
  eq((await a.addHelpVideo('vk2', vid('q', 'video/quicktime'))).reason, 'no_convert');
  const pq = await P.videos.prepare(vid('q', 'video/quicktime'));
  eq([pq.ok, pq.reason], [false, 'no_convert']);
  const pd = await P.videos.prepare(vid('ok'));
  eq([pd.ok, pd.converted, pd.type], [true, false, 'video/mp4'], 'direkter Weg unverändert');
  P.videos._limits = { forceConvert: true };
  eq((await P.videos.prepare(vid('ok'))).reason, 'no_convert', 'erzwungen, aber ohne Browser');
  P.videos._limits = { maxBytes: 2 };
  eq((await P.videos.prepare(vid('okok'))).reason, 'no_convert');
  P.videos._limits = {};
  // Gründe aus prepare kommen durch den Store (Seiten und Größe bleiben erhalten)
  const realPrep = P.videos.prepare;
  P.videos.prepare = async () => ({ ok: false, reason: 'too_long', seconds: 250 });
  const tl = await a.addHelpVideo('vk2', vid('z'));
  eq([tl.reason, tl.seconds], ['too_long', 250]);
  P.videos.prepare = async () => ({ ok: false, reason: 'too_big', size: 30 * 1048576 });
  eq((await a.addHelpVideo('vk2', vid('z'))).sizeMB, 30);
  P.videos.prepare = async (f, o) => { o.onProgress(0.5); return { ok: true, blob: vid('conv', 'video/webm'), type: 'video/webm', converted: true }; };
  const steps = [];
  const cv = await a.addHelpVideo('vk3', vid('z', 'video/quicktime'), { onProgress: (p) => steps.push(p.step + ':' + p.ratio) });
  eq([cv.ok, steps, m.uploads[m.uploads.length - 1].type], [true, ['verkleinern:0.5', 'hochladen:0'], 'video/webm']);
  P.videos.prepare = realPrep;
  await a.removeHelp('vk3');
  eq((await a.addHelpVideo('vk2', vid('q', 'image/png'))).reason, 'type');
  eq((await a.addHelpVideo('vk2', vid('q', ''))).reason, 'type');
  eq(m.uploads.length, up + 1, "nur der Umwandlungs-Test hat hochgeladen");
  // Plattform lehnt ab
  // Entfernen: ein Schreibvorgang, Asset gelöscht
  await wait(30); m.reset();
  eq((await a.removeHelpVideo('vk', v1.id)).ok, true);
  await wait(30);
  eq([s().helps.vk.videos.length, m.deleted, m.writes.length], [2, [v1.id], 1]);
  // Eintrag löschen entfernt die Videos mit
  const rest = s().helps.vk.videos.map((v) => v.id);
  m.reset(); await a.removeHelp('vk'); await wait(20);
  eq(m.deleted.slice().sort(), rest.slice().sort());
});
await t('Videos: Fahrer forbidden, Vorführung schreibt nichts, ohne assets no_upload, alter Eintrag', async () => {
  let st = await mockStore({ level: 'interact' }), m = globalThis.__mockClaude;
  eq(st.getState().caps.isAdmin, false);
  eq(await st.actions.addHelpVideo('k', new Blob(['x'], { type: 'video/mp4' })), { ok: false, reason: 'forbidden' });
  eq([m.uploads.length, m.writes.length, mdb().size], [0, 0, 0]);
  // Vorführmodus
  st = await mockStore({ level: 'owner' }); m = globalThis.__mockClaude;
  st.actions.guideStart(); m.reset();
  eq((await st.actions.addHelpVideo('k', new Blob(['x'], { type: 'video/mp4' }))).reason, 'demo');
  await wait(30);
  eq([m.uploads.length, m.writes.length, mdb().size], [0, 0, 0]);
  eq((await P.videos.add(new Blob(['x'], { type: 'video/mp4' }))).reason, 'demo');
  // ohne assets
  st = await mockStore({ level: 'owner', off: ['assets'] });
  eq((await st.actions.addHelpVideo('k', new Blob(['x'], { type: 'video/mp4' }))).reason, 'no_upload');
  // Upload von der Plattform abgelehnt: reason upload mit code
  st = await mockStore({ level: 'owner' }); m = globalThis.__mockClaude;
  const assetsNs = await globalThis.claude.use('assets');
  const realUpload = assetsNs.upload;
  assetsNs.upload = () => Promise.reject({ code: 'quota_or_state', message: 'voll' });
  const ru = await P.videos.add(new Blob(['x'], { type: 'video/mp4' }));
  eq([ru.ok, ru.reason, ru.detail], [false, 'upload', 'quota_or_state']);
  assetsNs.upload = realUpload;
  // alter Eintrag ohne videos
  await m.db.doc('hilfen/alt').set({ text: 'alt', code: '', navPoint: null, photos: [], updatedAt: 1, by: 'a', label: 'Alt 1' });
  await until(() => st.getState().helps.alt);
  eq(st.getState().helps.alt.videos, []);
});
await t('Produkte: Fahrer bekommt forbidden und schreibt nichts', async () => {
  const real = P.photos; P.photos = stubPhotos;
  try {
    const st = await mockStore({ level: 'interact' }), a = st.actions;
    eq(st.getState().caps.isAdmin, false);
    eq(await a.saveProduct('k', { name: 'K' }), { ok: false, reason: 'forbidden' });
    eq(await a.addProductPhoto('k', new Blob(['x'])), { ok: false, reason: 'forbidden' });
    eq(await a.removeProductPhoto('k', 'p'), { ok: false, reason: 'forbidden' });
    eq(await a.removeProduct('k'), { ok: false, reason: 'forbidden' });
    eq(await a.saveCentral({ pay: { perPiece: 1 } }), false);
    eq([mdb().size, globalThis.__mockClaude.writes.length, globalThis.__mockClaude.rejected.length], [0, 0, 0]);
  } finally { P.photos = real; }
});
await t('Produkte und Vorgaben kommen aus der db (Seed), Admin nicht nötig zum Lesen', async () => {
  const seed = {
    'produkte/kornspitz': { name: 'Kornspitz', text: 'Körner', thumb: 'data:image/jpeg;base64,AAA', photos: [{ id: 'abc', caption: '' }], updatedAt: 5, by: 'x' },
    'config/app': { start: { label: 'Backstube', address: 'Backweg 1' }, pay: { perPiece: 0.5, minPerTour: 40 }, contact: { whatsapp: '+43 660 000000' }, updatedAt: 5, by: 'x' }
  };
  const st = await mockStore({ level: 'view', seed });
  const s = st.getState();
  eq([s.products.kornspitz.name, s.products.kornspitz.photos[0].url, s.products.kornspitz.thumb], ['Kornspitz', '/_blob/abc', 'data:image/jpeg;base64,AAA']);
  eq(s.central.start.address, 'Backweg 1');
  eq(S.eff(s), { start: { label: 'Backstube', address: 'Backweg 1' }, perPiece: 0.5, minPerTour: 40, whatsapp: '+43 660 000000' });
  ok(S.navUrlTo(s, 'start').indexOf('Backweg') > 0);
  eq(S.earnings(Object.assign({}, s, { tour: tourWith(10) })).total, 40);
  eq(JSON.parse(mem.get('fruehtour-central-v1')).app.pay.minPerTour, 40, 'Zwischenspeicher');
  eq(s.reportsState, 'aus');
});
await t('Zentrale Vorgaben: Admin speichert, doc config/app', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions;
  st.actions.setSettings({ name: 'Chef' });
  eq(await a.saveCentral({ start: { label: 'Backstube', address: 'Backweg 1' }, pay: { perPiece: '0,5', minPerTour: '40' }, contact: { whatsapp: '+43 660 000000' } }), true);
  const d = mdb().get('config/app');
  eq([d.start.address, d.pay, d.contact.whatsapp, d.by], ['Backweg 1', { perPiece: 0.5, minPerTour: 40 }, '+43 660 000000', 'Chef']);
  eq(await a.saveCentral({ pay: { minPerTour: '' } }), true);
  eq(mdb().get('config/app').pay, { perPiece: 0.5, minPerTour: null });
  eq(mdb().get('config/app').start.address, 'Backweg 1', 'Rest bleibt');
  await wait(30);
  eq(st.getState().central.pay.minPerTour, null);
});
await t('Meldung: senden, zurückziehen, Admin erledigt und löscht', async () => {
  const st = await mockStore({ level: 'owner', seed: { 'meldungen/u_test': { uid: 'u_test', by: 'Anderer', updatedAt: 1, items: { r1: { at: 5, date: '2026-12-01', tour: 'Alt', no: 3, label: 'Altweg 3, 5201 Ort', name: 'X, Y', helpKey: 'altweg35201', reason: 'Tor zu', by: 'Anderer', status: 'offen', doneAt: null } } } } });
  const a = st.actions, s = () => st.getState(), id = () => idsOf(st);
  eq(s().reportsState, 'bereit'); eq(s().reports.map((r) => r.id), ['r1']); eq(S.openReports(s()), 1);
  a.setSettings({ name: 'Franz' });
  a.loadSampleTour(); a.setPhase('fahren');
  const r = await a.markProblem(id()[2], 'Tonne fehlt', Date.now());
  eq(r, { sent: true });
  eq(s().tour.stops[2].report.sent, true);
  const doc = mdb().get('meldungen/u_mock');
  const rid = s().tour.stops[2].report.id;
  eq([doc.uid, doc.by, Object.keys(doc.items)], ['u_mock', 'Franz', [rid]]);
  const it = doc.items[rid];
  eq([it.no, it.label, it.name, it.reason, it.by, it.status, it.doneAt, it.tour, it.helpKey], [3, 'Gartenweg 5, 5203 Köstendorf', 'Pichler, Werner', 'Tonne fehlt', 'Franz', 'offen', null, 'Beispiel-Tour Wallersee', 'gartenweg55203']);
  await wait(30);
  eq(s().reports.map((x) => x.id).sort(), [rid, 'r1'].sort());
  eq(S.openReports(s()), 2);
  eq(s().reports[0].id, rid, 'neueste zuerst');
  // zweites Problem: update() fügt zum vorhandenen Dokument hinzu
  const r2 = await a.markProblem(id()[3], 'Hund'); eq(r2.sent, true);
  eq(Object.keys(mdb().get('meldungen/u_mock').items).length, 2);
  eq(globalThis.__mockClaude.writes.filter((w) => w.path === 'meldungen/u_mock').map((w) => w.kind), ['set', 'update']);
  // zurückziehen
  eq(await a.withdrawReport(id()[3]), true); await wait(30);
  eq(s().tour.stops[3].report, null); eq(s().tour.stops[3].status, 'problem', 'zurückziehen ändert den Status nicht');
  eq(Object.keys(mdb().get('meldungen/u_mock').items), [rid]);
  a.undo(); await wait(40);
  eq(Object.keys(mdb().get('meldungen/u_mock').items).length, 2, 'undo nimmt die Meldung wieder auf');
  eq(s().tour.stops[3].report.sent, true);
  a.undo(); await wait(30); // markProblem rückgängig
  eq(Object.keys(mdb().get('meldungen/u_mock').items), [rid]);
  eq(s().tour.stops[3].report, null);
  // Admin: erledigt umschalten, löschen
  eq(await a.resolveReport('u_test', 'r1', true), true); await wait(30);
  eq(mdb().get('meldungen/u_test').items.r1.status, 'erledigt');
  ok(mdb().get('meldungen/u_test').items.r1.doneAt > 0);
  eq(mdb().get('meldungen/u_test').items.r1.reason, 'Tor zu', 'update führt verschachtelt zusammen');
  eq(S.openReports(s()), 1);
  eq(await a.resolveReport('u_test', 'r1', false), true); await wait(30);
  eq(s().reports.find((x) => x.id === 'r1').status, 'offen');
  eq(await a.removeReport('u_test', 'r1'), true); await wait(30);
  eq(s().reports.map((x) => x.id), [rid]);
  eq(await a.removeReport('u_test', 'gibtsnicht'), true);
  // Problem-Stopp erledigen behält die Meldung und führt sie einmal nach
  const w0 = globalThis.__mockClaude.writes.length;
  a.markDone(id()[2]); await wait(30);
  eq(Object.keys(mdb().get('meldungen/u_mock').items), [rid]);
  eq(mdb().get('meldungen/u_mock').items[rid].delivered, true);
  eq(globalThis.__mockClaude.writes.length - w0, 1, 'genau ein Schreibvorgang');
  eq([s().tour.stops[2].report.delivered, s().tour.stops[2].report.sent], [true, true]);
});
await t('Meldung: nicht gesendet bleibt erhalten, retryReports, finishTour, einmal bei bereit', async () => {
  const st = await mockStore({ off: ['db'] });
  const a = st.actions, s = () => st.getState(), id = () => idsOf(st);
  a.loadSampleTour(); a.setPhase('fahren');
  eq(await a.markProblem(id()[0], 'a'), { sent: false });
  await a.markProblem(id()[1], 'b');
  eq(S.unsentReports(s().tour).length, 2);
  eq(await a.retryReports(), { sent: 0, failed: 2 });
  // db kommt später: neuer Besuch mit db, gleicher Speicherstand -> automatisch einmal beim Bereitwerden
  st.flush();
  mock.install({ delay: 2 }); P._reset();
  const st2 = fresh({ platform: true });
  eq(S.unsentReports(st2.getState().tour).length, 2, 'Meldungen überleben das Neuladen');
  await until(() => st2.getState().caps.ready); await wait(80);
  eq(S.unsentReports(st2.getState().tour).length, 0, 'automatischer Versuch bei bereit');
  eq(Object.keys(mdb().get('meldungen/u_mock').items).length, 2);
  const before = globalThis.__mockClaude.writes.length;
  eq(await st2.actions.retryReports(), { sent: 0, failed: 0 });
  eq(globalThis.__mockClaude.writes.length, before, 'nichts erneut gesendet');
  // finishTour versucht noch einmal
  st2.actions.markProblem(idsOf(st2)[2], 'c');
  await wait(30);
  globalThis.__mockClaude.config.level = 'view'; // jetzt abgelehnt
  const p3 = await st2.actions.markProblem(idsOf(st2)[3], 'd');
  eq(p3.sent, false);
  eq(st2.getState().caps.writeRefused, true);
  globalThis.__mockClaude.config.level = 'owner';
  st2.actions.finishTour(); await wait(30);
  eq(S.unsentReports(st2.getState().tour).length, 1, 'writeRefused: in diesem Besuch kein weiterer Versuch');
});
await t('Stufe interact: Hilfe und Meldung ja, Produkt nein; Admin-Liste leer', async () => {
  const st = await mockStore({ level: 'interact', seed: { 'meldungen/u_test': { uid: 'u_test', by: 'x', updatedAt: 1, items: { r1: { at: 1, status: 'offen' } } } } });
  const a = st.actions, s = () => st.getState();
  eq([s().caps.isAdmin, s().reportsState, s().reports], [false, 'aus', []]);
  await a.saveHelp('musterweg15201', { text: 'Tor links', label: 'Musterweg 1, 5201 Ort' }); await wait(20);
  eq(mdb().get('hilfen/musterweg15201').text, 'Tor links');
  eq(s().helps.musterweg15201.unsynced, undefined);
  a.loadSampleTour(); a.setPhase('fahren');
  eq((await a.markProblem(idsOf(st)[0], 'x')).sent, true);
  eq(mdb().get('meldungen/u_mock').items[s().tour.stops[0].report.id].reason, 'x');
  eq((await a.saveProduct('k', { name: 'K' })).reason, 'forbidden');
  eq(globalThis.__mockClaude.rejected.length, 0);
  eq(s().caps.writeRefused, false);
});
await t('Stufe view: nichts wird geschrieben, writeRefused, Eintrag bleibt auf dem Gerät', async () => {
  const st = await mockStore({ level: 'view' });
  const a = st.actions, s = () => st.getState(), m = globalThis.__mockClaude;
  eq([s().caps.canWrite, s().caps.isAdmin, S.mayWrite(s())], [null, false, true]);
  a.go('admin'); eq(s().screen, 'start');
  await a.saveHelp('musterweg15201', { text: 'Tor links', label: 'Musterweg 1, 5201 Ort' });
  eq(m.writes, []); eq(m.rejected.length, 1);
  eq([s().caps.writeRefused, S.mayWrite(s())], [true, false]);
  eq([s().helps.musterweg15201.text, s().helps.musterweg15201.unsynced], ['Tor links', true]);
  // Snapshots schieben den Eintrag nicht wieder hoch und löschen ihn nicht
  m.config.level = 'owner';
  await m.db.doc('hilfen/fremd').set({ text: 'andere', code: '', navPoint: null, photos: [], updatedAt: 1, by: 'a', label: 'Fremd 1' });
  m.config.level = 'view';
  await wait(40);
  eq(m.rejected.length, 1, 'kein Wiederholen bei jedem Snapshot');
  eq([s().helps.fremd.text, s().helps.musterweg15201.text, s().helps.musterweg15201.unsynced], ['andere', 'Tor links', true]);
  eq(JSON.parse(mem.get('fruehtour-hilfen-v1')).musterweg15201.unsynced, true);
  // Meldung: bleibt lokal, kein weiterer Versuch
  a.loadSampleTour(); a.setPhase('fahren');
  const r = await a.markProblem(idsOf(st)[0], 'x');
  eq(r, { sent: false }); eq(s().tour.stops[0].report.sent, false);
  eq(m.rejected.length, 1, 'writeRefused: kein neuer Schreibversuch');
  eq(await a.retryReports(), { sent: 0, failed: 1 });
  eq(m.rejected.length, 1);
  eq(S.unsentReports(s().tour).length, 1);
  // Produkt: kein Admin
  eq((await a.saveProduct('k', { name: 'K' })).reason, 'forbidden');
  // App bleibt benutzbar
  a.markDone(idsOf(st)[1]); eq(s().tour.stops[1].status, 'done');
  eq(m.writes.map((w) => w.path), ['hilfen/fremd'], 'nur mein eigener Test-Eintrag (als Besitzer) ist in der db');
});
await t('can(data.write) === false: es wird gar nicht erst geschrieben', async () => {
  const st = await mockStore({ level: 'view', can: false });
  const m = globalThis.__mockClaude;
  await st.actions.saveHelp('k1', { text: 'x' });
  st.actions.loadSampleTour(); st.actions.setPhase('fahren');
  await st.actions.markProblem(idsOf(st)[0], 'x');
  eq([m.writes.length, m.rejected.length, st.getState().caps.writeRefused], [0, 0, false]);
  eq([st.getState().helps.k1.unsynced, st.getState().tour.stops[0].report.sent], [true, false]);
});
await t('Karteieintrag: lokal angelegt, später per db nachgereicht (Stufe owner)', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState();
  const r = a.createHelp({ address: 'Probeweg 2', plz: '5201', city: 'Seekirchen', name: 'Muster, Ida' });
  await wait(30);
  const d = mdb().get('hilfen/' + r.key);
  eq([d.label, d.address, d.plz, d.city, d.name], ['Probeweg 2, 5201 Seekirchen', 'Probeweg 2', '5201', 'Seekirchen', 'Muster, Ida']);
  eq(s().helps[r.key].unsynced, undefined);
  eq(S.kartei(s(), 'probe')[0].name, 'Muster, Ida');
});
await t('Admin-Bildschirm nach Neuladen: erst nach Bestätigung', async () => {
  const st = await mockStore({ level: 'owner' });
  ok(st.actions.adminLogin('Test', 'Test'));
  st.actions.go('admin'); eq(st.getState().screen, 'admin');
  st.flush();
  mock.install({ delay: 2, level: 'owner' }); P._reset();
  const st2 = fresh({ platform: true });
  eq(st2.getState().screen, 'start', 'bis die Plattform bestätigt hat');
  await until(() => st2.getState().caps.isAdmin); await wait(10);
  eq([st2.getState().screen, st2.getState().adminUnlocked], ['start', false], 'nach dem Neuladen gesperrt, kein Sprung in den Admin-Bereich');
  st2.flush();
  mock.install({ delay: 2, level: 'interact' }); P._reset();
  const st3 = fresh({ platform: true });
  await until(() => st3.getState().caps.ready); await wait(20);
  eq(st3.getState().screen, 'start', 'Fahrer landet nicht im Admin-Bereich');
});

console.log('\nRunde 3: Melden');
await t('Meldung ohne Statusänderung, dann Zugestellt behält die Meldung', async () => {
  P._reset();
  const st = storeWith(tourWith(3)), a = st.actions, id = idsOf(st);
  const stop = (i) => st.getState().tour.stops[i];
  const r = await a.reportStop(id[0], { reason: 'Niemand angetroffen', text: 'Sackerl vor die Tür gestellt' });
  eq(r, { sent: false });
  eq([stop(0).status, stop(0).problem], ['open', '']);
  eq([stop(0).report.kind, stop(0).report.reason, stop(0).report.text, stop(0).report.delivered, stop(0).report.sent], ['problem', 'Niemand angetroffen', 'Sackerl vor die Tür gestellt', null, false]);
  eq(S.currentStop(st.getState().tour).no, 1, 'Stopp bleibt aktuell');
  eq(S.progress(st.getState().tour).problems, 0);
  a.markDone(id[0]);
  eq([stop(0).status, stop(0).report.delivered, stop(0).report.reason], ['done', true, 'Niemand angetroffen']);
  eq(S.tourReports(st.getState().tour).length, 1);
  eq(S.unsentReports(st.getState().tour).map((x) => x.id), [id[0]]);
  ok(S.problemShare(st.getState()).text.split('\n')[1].endsWith('Niemand angetroffen: Sackerl vor die Tür gestellt · zugestellt'));
  // nichts anzugeben: keine Meldung
  await a.reportStop(id[1], {}); eq(stop(1).report, null);
  // Hinweis ohne Grund
  await a.reportStop(id[1], { text: 'Klingel links' }); eq([stop(1).report.kind, stop(1).report.reason], ['hinweis', '']);
});
await t('Meldung mit „nicht zugestellt“, Doch zugestellt, reopen behält, undo zieht zurück', async () => {
  P._reset();
  const st = storeWith(tourWith(3)), a = st.actions, id = idsOf(st);
  const stop = (i) => st.getState().tour.stops[i];
  await a.reportStop(id[0], { reason: 'Kein Zugang', notDelivered: true, now: 5 });
  eq([stop(0).status, stop(0).doneAt, stop(0).problem, stop(0).report.delivered], ['problem', 5, 'Kein Zugang', false]);
  eq(S.progress(st.getState().tour), { total: 3, done: 0, problems: 1, open: 2 });
  a.markDelivered(id[0]);
  eq([stop(0).status, stop(0).report.delivered, stop(0).report.reason, stop(0).problem], ['done', true, 'Kein Zugang', '']);
  eq(S.progress(st.getState().tour).done, 1);
  a.reopen(id[0]);
  eq([stop(0).status, !!stop(0).report, stop(0).report.delivered], ['open', true, null], 'reopen löscht die Meldung nicht');
  // undo direkt nach dem Melden zieht sie zurück
  await a.reportStop(id[1], { reason: 'Kein Zugang' });
  ok(stop(1).report);
  eq(a.undo(), id[1]); eq(stop(1).report, null);
  // ersetzen behält die Meldungs-Id; undo stellt die alte wieder her
  await a.reportStop(id[1], { reason: 'A' }); const rid = stop(1).report.id;
  await a.reportStop(id[1], { reason: 'B', text: 'neu' });
  eq([stop(1).report.id, stop(1).report.reason], [rid, 'B']);
  a.undo(); eq([stop(1).report.id, stop(1).report.reason, stop(1).report.text], [rid, 'A', '']);
  // ausdrücklich zurückziehen
  eq(await a.withdrawReport(id[1]), true); eq(stop(1).report, null);
  eq(await a.withdrawReport(id[1]), false);
  // markProblem bleibt als Hülle
  await a.markProblem(id[2], 'Hund'); eq([stop(2).status, stop(2).report.reason, stop(2).report.delivered], ['problem', 'Hund', false]);
});
await t('Alte Tour mit status problem lädt als Meldung (nicht zugestellt)', () => {
  mem.clear();
  mem.set('fruehtour-v1', JSON.stringify({ v: 1, screen: 'fahren', settings: {}, tour: { id: 't', phase: 'fahren', stops: [
    { id: 'a', no: 1, address: 'A 1', status: 'problem', problem: 'Tor zu', report: { id: 'm1', sent: true }, items: [] },
    { id: 'b', no: 2, address: 'B 2', status: 'problem', problem: 'Hund', items: [] },
    { id: 'c', no: 3, address: 'C 3', status: 'done', items: [] }] } }));
  const t = fresh().getState().tour;
  eq([t.stops[0].report.id, t.stops[0].report.sent, t.stops[0].report.kind, t.stops[0].report.reason, t.stops[0].report.delivered], ['m1', true, 'problem', 'Tor zu', false]);
  eq([t.stops[1].report.reason, t.stops[1].report.sent, t.stops[1].report.delivered], ['Hund', false, false]);
  eq(t.stops[2].report, null);
  eq(S.unsentReports(t).map((x) => x.id), ['b']);
});
await t('Gesendete Meldung wird beim Zustellen mit einem Schreibvorgang nachgeführt, nie gesendete nicht', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState(), m = globalThis.__mockClaude;
  a.loadSampleTour(); a.setPhase('fahren');
  const id = idsOf(st);
  eq(await a.reportStop(id[0], { reason: 'Niemand angetroffen', text: 'rang zweimal' }), { sent: true });
  const doc = () => mdb().get('meldungen/u_mock').items[s().tour.stops[0].report.id];
  eq([doc().kind, doc().text, doc().delivered, doc().reason], ['problem', 'rang zweimal', null, 'Niemand angetroffen']);
  const w0 = m.writes.length;
  a.markDone(id[0]); await wait(40);
  eq(m.writes.length - w0, 1); eq(m.writes[m.writes.length - 1].kind, 'update');
  eq([doc().delivered, doc().text, doc().status], [true, 'rang zweimal', 'offen']);
  // nicht gesendet: nichts schreiben
  m.config.level = 'view'; await a.saveHelp('xx1', { text: 'x' }); // writeRefused
  eq(await a.reportStop(id[1], { reason: 'Kein Zugang', notDelivered: true }), { sent: false });
  const w1 = m.writes.length;
  a.markDelivered(id[1]); await wait(40);
  eq(m.writes.length, w1, 'nie gesendet: kein Schreibvorgang'); eq(s().tour.stops[1].report.delivered, true);
  m.config.level = 'owner';
});
await t('Meldung mit Foto: { id } zentral, Admin-Liste löst die URL auf', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState();
  const real = P.photos; P.photos = stubPhotos;
  try {
    a.loadSampleTour(); a.setPhase('fahren');
    eq(s().caps.assets, true);
    const r = await a.reportStop(idsOf(st)[0], { text: 'Tor links', file: { name: 'f' } });
    eq(r.sent, true);
    const rp = s().tour.stops[0].report;
    eq([rp.photo.id, rp.photo.url, rp.photo.kind], ['ph' + photoSeq, '/_blob/ph' + photoSeq, 'asset']);
    eq(mdb().get('meldungen/u_mock').items[rp.id].photo, { id: 'ph' + photoSeq });
    await wait(40);
    eq(s().reports.find((x) => x.id === rp.id).photo.url, '/_blob/ph' + photoSeq);
  } finally { P.photos = real; }
});
await t('adoptReport: Text angehängt, Foto angehängt (max. 4), Meldung erledigt, liefert helpKey', async () => {
  const hk = M.helpKey('Musterweg 1', '5201');
  const item = (o) => Object.assign({ at: 5, date: '2026-12-01', tour: 'T', no: 3, label: 'Musterweg 1, 5201 Ort', name: 'X, Y', helpKey: hk, reason: 'Kein Zugang', kind: 'problem', text: 'Tor nachts zu', delivered: false, by: 'F', status: 'offen', doneAt: null }, o);
  const st = await mockStore({ level: 'owner', seed: {
    'meldungen/u_a': { uid: 'u_a', by: 'F', updatedAt: 1, items: { r1: item({ photo: { id: 'pp1' } }), r2: item({ kind: 'hinweis', reason: 'Hinweis zur Adresse', text: 'Klingel links', photo: { id: 'pp2' } }) } }
  } }), a = st.actions, s = () => st.getState();
  eq(s().reports.length, 2);
  // neuer Eintrag
  eq(await a.adoptReport('u_a', 'r1'), hk); await wait(40);
  let h = mdb().get('hilfen/' + hk);
  eq([h.text, h.label, h.name, h.photos], ['Kein Zugang: Tor nachts zu', 'Musterweg 1, 5201 Ort', 'X, Y', [{ id: 'pp1', caption: '' }]]);
  eq(s().reports.find((x) => x.id === 'r1').status, 'erledigt');
  // bestehender Eintrag: Text neue Zeile, Label bleibt
  eq(await a.adoptReport('u_a', 'r2'), hk); await wait(40);
  h = mdb().get('hilfen/' + hk);
  eq(h.text, 'Kein Zugang: Tor nachts zu\nKlingel links'); eq(h.photos.map((p) => p.id), ['pp1', 'pp2']);
  eq(s().reports.find((x) => x.id === 'r2').status, 'erledigt');
  eq(await a.adoptReport('u_a', 'gibtsnicht'), '');
  // Fahrer darf das nicht
  const drv = await mockStore({ level: 'interact' });
  eq(await drv.actions.adoptReport('u_a', 'r1'), '');
});
await t('Meldungen in der Führung: nichts wird geschrieben', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState(), m = globalThis.__mockClaude;
  a.loadSampleTour(); a.setPhase('fahren');
  const id = idsOf(st);
  m.reset(); a.guideStart();
  a.guideSet({ caps: { isAdmin: true, db: true, canWrite: true, writeRefused: false, sample: true } });
  eq(await a.reportStop(id[0], { reason: 'x', file: { name: 'f' } }), { sent: false });
  eq(await a.reportStop(id[1], { reason: 'y', notDelivered: true }), { sent: false });
  a.markDelivered(id[1]); a.markDone(id[0]); a.reopen(id[0]); a.undo();
  eq(await a.withdrawReport(id[1]), true);
  eq(await a.adoptReport('u', 'r'), '');
  await wait(60);
  eq([m.writes.length, m.rejected.length, m.uploads.length], [0, 0, 0]);
  a.guideEnd();
});

console.log('Führung (Vorführmodus)');
const withoutSeen = (st) => { const x = JSON.parse(JSON.stringify(st.getState())); delete x.settings.guideSeen; return x; };
const lsMinus = () => { const o = JSON.parse(mem.get('fruehtour-v1')); delete o.savedAt; delete o.settings.guideSeen; return o; };
await t('Führung bei laufender Tour: Speicher bleibt, Ende stellt den Zustand her', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState(), m = globalThis.__mockClaude;
  a.setSettings({ name: 'Echt', navApp: 'waze' });
  a.loadSampleTour(); a.setPhase('fahren'); a.markDone(idsOf(st)[0]); a.go('fahren');
  st.flush(); await wait(30);
  const before = withoutSeen(st), lsStart = JSON.parse(mem.get('fruehtour-v1')), lsHelps = mem.get('fruehtour-hilfen-v1');
  m.reset();
  eq(a.guideStart(), true);
  const lsBefore = mem.get('fruehtour-v1'); // der Start sichert den echten Stand noch einmal (neuer Zeitstempel), danach bleibt er stehen
  eq([s().demo, s().guide, s().settings.guideSeen], [true, { i: 0 }, false]);
  eq(a.guideStart(), false, 'zweiter Start tut nichts');
  a.guideSet({ screen: 'einlesen', tour: null, settings: { navApp: 'google', name: '' }, guideView: { packTab: 'sack' }, caps: { isAdmin: true, sample: true, db: true, canWrite: true } });
  eq([s().screen, s().tour, s().settings.navApp, s().guideView, s().caps.isAdmin], ['einlesen', null, 'google', { packTab: 'sack' }, true]);
  a.guideSet({ tour: M.sampleTour(), screen: 'fahren', helps: { x: { text: 'a', code: '', navPoint: null, photos: [] } } });
  a.guideGo(7); eq(s().guide, { i: 7 }); a.guideGo(-1); a.guideGo(1.5); eq(s().guide, { i: 7 });
  a.setSettings({ name: 'Vorführung' }); a.markDone(idsOf(st)[2]); a.go('hilfen');
  // nichts wird gespeichert, auch nicht nach einer Pause
  await wait(300); st.flush();
  eq(mem.get('fruehtour-v1'), lsBefore, 'localStorage unverändert');
  eq(mem.get('fruehtour-hilfen-v1'), lsHelps);
  // ein Neuladen mitten in der Führung landet im echten Zustand
  const reloaded = fresh({ platform: false });
  eq([reloaded.getState().demo, reloaded.getState().settings.name, reloaded.getState().tour.sample, reloaded.getState().tour.stops[0].status], [false, 'Echt', true, 'done']);
  eq(a.guideEnd(), true);
  eq(withoutSeen(st), before, 'Zustand wie vorher');
  eq(s().settings.guideSeen, true);
  eq([s().demo, s().guide, s().guideView], [false, null, null]);
  eq(lsMinus(), (() => { const o = lsStart; delete o.savedAt; delete o.settings.guideSeen; return o; })(), 'gespeicherter Stand wie vorher (bis auf guideSeen und savedAt)');
  eq(JSON.parse(mem.get('fruehtour-v1')).settings.guideSeen, true);
  eq(a.guideEnd(), false);
  eq([m.writes.length, m.calls.length], [0, 0]);
});
await t('Führung: kein Schreibvorgang, kein Claude-Aufruf, keine Foto-Ablage', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState(), m = globalThis.__mockClaude;
  a.loadSampleTour(); a.setPhase('fahren');
  m.reset();
  a.guideStart();
  a.guideSet({ caps: { isAdmin: true, db: true, canWrite: true, writeRefused: false, sample: true, images: true } });
  eq(P.canPush(), false); eq(P.isDemo(), true); eq(P.ask.available(), false);
  const rej = await P.ask.json('x').then(() => null, (e) => e.code);
  eq(rej, 'not_granted');
  eq((await P.photos.add({ type: 'image/png' }, '')).ok, false);
  eq(await a.saveHelp('k1', { text: 'x' }), false);
  eq((await a.saveProduct('k1', { name: 'K' })).ok, false);
  eq(await a.saveCentral({ pay: { perPiece: 1 } }), false);
  eq(a.createHelp({ address: 'Probeweg 2', plz: '5201', city: 'Seekirchen' }).ok, false);
  eq((await a.addHelpPhoto('k1', {}, '')).ok, false);
  await a.markProblem(idsOf(st)[0], 'x');
  eq(await a.resolveReport('u', 'r', true), false);
  eq(await a.retryReports(), { sent: 0, failed: 0 });
  await a.suggestOrder();
  await wait(60);
  eq([m.writes.length, m.rejected.length, m.calls.length, m.uploads.length], [0, 0, 0, 0], 'db, Claude und Ablage unberührt');
  a.guideEnd();
  // dieselben Aufrufe nach der Führung schreiben wirklich: die Sperre kommt vom Vorführmodus
  eq(await a.saveHelp('k1', { text: 'x' }), true);
  await wait(30);
  ok(m.writes.length >= 1, 'nach der Führung wird wieder geschrieben');
});
await t('Führung: guideSet außerhalb des Vorführmodus tut nichts', () => {
  const st = fresh(), a = st.actions;
  const before = JSON.stringify(st.getState());
  eq(a.guideSet({ screen: 'einstellungen', tour: M.sampleTour(), caps: { isAdmin: true } }), false);
  eq(a.guideGo(3), false);
  eq(JSON.stringify(st.getState()), before);
  eq(a.guideEnd(), false);
});
await t('Führung: Änderungen der Plattform kommen erst beim Beenden in den Zustand', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions, s = () => st.getState();
  const m = globalThis.__mockClaude;
  a.guideStart();
  a.guideSet({ helps: { demoeintrag: { text: 'Beispiel', code: '', navPoint: null, photos: [], label: 'Demo' } }, caps: { isAdmin: false } });
  await m.db.doc('hilfen/fremd').set({ text: 'von draußen', code: '', navPoint: null, photos: [], updatedAt: 1, by: 'x', label: 'Fremd 1' });
  await wait(60);
  eq(Object.keys(s().helps), ['demoeintrag'], 'Vorführdaten bleiben, Plattform wird nicht eingemischt');
  eq(s().caps.isAdmin, false);
  a.guideEnd();
  ok(s().helps.fremd && s().helps.fremd.text === 'von draußen', 'beim Beenden frisch gelesen');
  ok(!s().helps.demoeintrag);
  eq(s().caps.isAdmin, true, 'echte Fähigkeiten zurück');
});
await t('Führung: nicht während des Einlesens', () => {
  const st = fresh();
  st.setState({ import: { pages: [], running: true, error: '', progress: '' } });
  eq(st.actions.guideStart(), false);
  eq(st.getState().demo, false);
});
await t('Führung: guideSeen wird gespeichert und geladen, Vorgabe ist falsch', () => {
  mem.clear();
  const st = fresh(), a = st.actions;
  eq(st.getState().settings.guideSeen, false);
  a.setSettings({ guideSeen: true }); st.flush();
  eq(fresh().getState().settings.guideSeen, true);
  mem.set('fruehtour-v1', JSON.stringify({ v: 1, settings: { name: 'Alt' } }));
  eq(fresh().getState().settings.guideSeen, false, 'alter Stand ohne das Feld');
});

console.log('\nPDF lokal lesen (anonymisierte Beispiellisten)');
const PP = App.pdfparse;
const fx = (n) => JSON.parse(fs.readFileSync(path.join(here, 'fixtures', n), 'utf8'));
const clonePages = (p) => JSON.parse(JSON.stringify(p));
const sumsOf = (tour) => { const m = {}; tour.stops.forEach((s) => s.items.forEach((i) => { m[M.productKey(i.name)] = (m[M.productKey(i.name)] || 0) + i.qty; })); return m; };
const bodyOf = (pg) => { const kom = pg.items.find((i) => /^Kommissionierzone/.test(i.str)); return pg.items.filter((i) => i.y > kom.y + 2); };
await t('Liste A: 35 Stopps, 211 Stück, Summen stimmen', () => {
  const r = PP.parse(fx('liste-a.json'));
  eq(r.problems, []);
  ok(r.ok && r.tour);
  eq(r.tour.stops.length, 35);
  eq(M.tourPieces(r.tour), 211);
  ok(M.totalsCheck(r.tour).ok, 'Summenvergleich');
  eq(r.tour.stops.map((s) => s.no), Array.from({ length: 35 }, (_, i) => i + 1));
  eq([r.tour.sample, r.tour.readBy, r.tour.phase], [false, 'pdf', 'pruefen']);
  eq([r.tour.title, r.tour.partner, r.tour.depot, r.tour.date, r.tour.km], ['3. Wallersee Nord', 'Beispiel-Logistik GmbH', 'Backstube Musterhausen', '2026-12-07', 69]);
  r.tour.stops.forEach((s) => ok(s.helpKey && s.id, 'Zugangshilfe-Schlüssel und ID'));
});
await t('Liste B (anderes Bild: umbrechende Adresse, Vermerk): 26 Stopps, 162 Stück', () => {
  const r = PP.parse(fx('liste-b.json'));
  eq(r.problems, []);
  ok(r.ok);
  eq(r.tour.stops.length, 26);
  eq(M.tourPieces(r.tour), 162);
  ok(M.totalsCheck(r.tour).ok);
});
await t('Summenliste: umbrechende Namen, Menge steht mittig daneben', () => {
  const tot = Object.fromEntries(PP.parse(fx('liste-a.json')).tour.totals.map((x) => [x.name, x.qty]));
  eq(tot['Dampfi-Semmel'], 14);
  eq(tot['Dinkel-VK 500g'], 2);
  eq(tot['Jourgebäck (nur auf Anfrage)'], 30);
  eq(tot['Salz-Stangerl'], 4);
  eq(Object.keys(tot).length, 52);
});
await t('Stopp mit zweizeiligem Hinweis, Ort mit Umbruch, Artikel mit Umbruch', () => {
  const s = PP.parse(fx('liste-a.json')).tour.stops;
  eq([s[0].address, s[0].note, s[0].name, s[0].plz, s[0].city], ['Musterweg 1', 'Zufahrt von links, Holzbox neben dem Gartentor', 'Hofmeier, Anna', '5203', 'Köstendorf bei Salzburg']);
  eq(s[0].items, [{ name: 'Nuss-Weckerl', qty: 1, packed: false }, { name: 'Buttercroissant', qty: 3, packed: false }, { name: 'Krapfen', qty: 1, packed: false }]);
  eq(s[2].items.map((i) => i.qty + ' ' + i.name), ['2 Dampfi-Semmel', '1 Mohn-Weckerl', '1 Schuster groß', '2 Protein-Weckerl', '1 Dinkel-VK 500g']);
  eq(s[7].note, 'Blaues Tor, hinterer Eingang, Beutel an den Haken');
  eq(s[34].note, '');
  ok(s.some((x) => x.city === 'Neumarkt am Wallersee'), 'Ort mit Umbruch in der Mitte');
});
await t('Adresse über zwei Zeilen (Nummer mittig), Vermerk neben dem Namen wird nicht zum Namen', () => {
  const r = PP.parse(fx('liste-b.json')), s = r.tour.stops[16];
  eq([s.no, s.address, s.name, s.plz, s.city, s.isNew], [17, 'Fichtenweg 21 (Hinterhaus, 1. Stock)', 'Leeb, Josef', '5023', 'Salzburg-Gnigl', false]);
  eq(s.items.length, 5);
  eq(r.tour.stops[17].note, 'Blaues Tor, hinterer Eingang, Beutel an den Haken');
});
await t('Leerzeichen-Textstücke und leere Textstücke stören nicht', () => {
  const pages = clonePages(fx('liste-a.json'));
  pages.forEach((pg) => {
    const add = [];
    pg.items.forEach((i, k) => { if (k % 3 === 0) { add.push({ str: ' ', x: i.x + i.w, y: i.y, w: 2.78, h: i.h, font: i.font }); add.push({ str: '', x: i.x, y: i.y, w: 0, h: i.h, font: i.font }); } });
    pg.items = pg.items.concat(add).reverse(); // Reihenfolge der Textstücke ist egal
  });
  const r = PP.parse(pages);
  eq(r.problems, []);
  eq(r.tour.stops.length, 35);
});
await t('Name mit Zahl in eigener Zeile ("Wurzelbrot" / "250") ist weder Menge noch Stoppnummer', () => {
  // Raster: Menge mittig neben zwei Namenszeilen, die zweite Zeile ist nur eine Zahl
  const tk = (str, x, y) => ({ str, x, y, w: str.length * 5.56, h: 10 });
  const g = PP.parseGrid([
    tk('5', 261, 208), tk('Käselaugen-', 269, 202), tk('Stangerl', 269, 214),
    tk('1', 459, 208), tk('Wurzelbrot', 467.7, 202), tk('250', 467.7, 214),
    tk('3', 261, 232), tk('Semmel', 269, 232), tk('12', 453.4, 232), tk('Kornspitz', 467.7, 232)
  ], 'Test');
  eq(g.problems, []);
  eq(g.items.map((i) => i.qty + ' ' + i.name), ['5 Käselaugen-Stangerl', '1 Wurzelbrot 250', '3 Semmel', '12 Kornspitz']);
  // ganze Liste: ein einzeiliger Artikel bekommt überall die Folgezeile "250"
  const pages = clonePages(fx('liste-a.json'));
  const all = pages.flatMap((pg) => pg.items);
  const lone = (i) => !all.some((o) => o !== i && Math.abs(o.x - i.x) <= 1 && Math.abs(o.y - i.y) > 1 && Math.abs(o.y - i.y) <= 14.5 && !/^\d+$/.test(o.str));
  const base = PP.parse(fx('liste-a.json')).tour;
  const cand = base.totals.map((x) => x.name).find((nm) => { const hit = all.filter((i) => i.str === nm); return hit.length >= 2 && hit.length <= 4 && hit.every(lone); });
  ok(cand, 'einzeiliger Artikel in der Beispielliste');
  let added = 0;
  pages.forEach((pg) => pg.items.filter((i) => i.str === cand).forEach((i) => { i.y -= 6; pg.items.push({ str: '250', x: i.x, y: i.y + 12, w: 16.7, h: i.h, font: i.font }); added++; }));
  const r = PP.parse(pages);
  eq(r.problems, []);
  ok(r.ok);
  eq([r.tour.stops.length, M.tourPieces(r.tour)], [35, 211]);
  eq(r.tour.stops.map((x) => x.no), base.stops.map((x) => x.no));
  const want = base.totals.find((x) => x.name === cand).qty;
  eq(r.tour.totals.find((x) => x.name === cand + ' 250').qty, want);
  eq(sumsOf(r.tour)[M.productKey(cand + ' 250')], want);
  ok(added >= 2 && M.totalsCheck(r.tour).ok, 'Summenvergleich');
});
await t('Marker NEU neben dem Namen: isNew', () => {
  const pages = clonePages(fx('liste-a.json'));
  const num = bodyOf(pages[1]).find((i) => i.str === '8' && i.x < 70);
  ok(num, 'Stoppnummer 8');
  pages[1].items.push({ str: 'NEU', x: 470, y: num.y, w: 20, h: 10, font: 'g_d0_f3' });
  const r = PP.parse(pages);
  ok(r.ok, r.problems.join(' '));
  eq(r.tour.stops.filter((s) => s.isNew).map((s) => s.no), [1, 8]);
  eq(r.tour.stops[7].name, 'Pammer, Maria');
});
await t('Vermerke PRO, NEU, RKL, TRG neben dem Namen (auch mehrere, unbekannte Codes)', () => {
  const r0 = PP.parse(fx('liste-a.json'));
  ok(r0.ok, r0.problems.join(' '));
  eq(r0.tour.stops.slice(0, 5).map((s) => s.marks), [['NEU'], ['PRO'], ['RKL'], ['PRO', 'TRG'], []]);
  eq(r0.tour.stops[0].isNew, true);
  eq(r0.tour.stops[3].name, r0.tour.stops[3].name.trim());
  const pages = clonePages(fx('liste-a.json'));
  const num = bodyOf(pages[1]).find((i) => i.str === '8' && i.x < 70);
  pages[1].items.push({ str: 'XYZ', x: 470, y: num.y, w: 20, h: 10, font: 'g_d0_f3' });
  const r = PP.parse(pages);
  ok(r.ok, r.problems.join(' '));
  eq(r.tour.stops[7].marks, ['XYZ']);
  eq(r.tour.stops[7].name, 'Pammer, Maria');
});
await t('Stopp über den Seitenumbruch: Artikel auf der nächsten Seite werden angehängt', () => {
  const pages = clonePages(fx('liste-a.json'));
  // letzte Stoppnummer von Seite 2 suchen, ihre Artikelzeilen an den Anfang von Seite 3 schieben
  const rows = PP.parts.findStopRows(bodyOf(pages[1]));
  const last = rows[rows.length - 1];
  const rightX = PP.parts.median(rows.map((r) => bodyOf(pages[1]).find((i) => Math.abs(i.y - r.y) < 1.6 && i.x > 300 && i.x < 340).x));
  const st = PP.parts.readStop(last, bodyOf(pages[1]).filter((i) => i.y >= last.y - 13), rightX);
  const moved = pages[1].items.filter((i) => st.bodyTokens.some((b) => b.x === i.x && b.y === i.y && b.str === i.str));
  ok(moved.length > 4, 'Artikel gefunden');
  const top = Math.min(...moved.map((i) => i.y)), bottom = Math.max(...moved.map((i) => i.y));
  pages[1].items = pages[1].items.filter((i) => moved.indexOf(i) < 0);
  const kom = pages[2].items.find((i) => /^Kommissionierzone/.test(i.str));
  const shift = bottom - top + 24;
  pages[2].items.forEach((i) => { if (i.y > kom.y + 2) i.y += shift; });
  moved.forEach((i) => { i.y = i.y - top + kom.y + 21; });
  pages[2].items = pages[2].items.concat(moved);
  const r = PP.parse(pages);
  eq(r.problems, []);
  ok(r.ok);
  eq(r.tour.stops.length, 35);
  eq(M.tourPieces(r.tour), 211);
});
await t('Fehler: fehlende Stoppnummer -> ok:false mit Hinweis', () => {
  const pages = clonePages(fx('liste-a.json'));
  pages[1].items = pages[1].items.filter((i) => !(i.str === '9' && i.x < 70 && i.y > 110));
  const r = PP.parse(pages);
  eq(r.ok, false);
  eq(r.tour, null);
  ok(r.problems.some((x) => /Stopp-Nummern fehlen: 9\./.test(x)), r.problems.join('|'));
});
await t('Fehler: Menge weicht von der Summenliste ab -> ok:false', () => {
  const pages = clonePages(fx('liste-a.json'));
  const q = bodyOf(pages[2]).filter((i) => /^\d$/.test(i.str) && i.x > 75 && i.x < 90)[3];
  q.str = String(+q.str + 1);
  const r = PP.parse(pages);
  eq(r.ok, false);
  ok(r.problems.some((x) => /Summen stimmen nicht/.test(x)), r.problems.join('|'));
});
await t('Fehler: doppelte Stoppnummer, fehlende Postleitzahl, kein Text, keine Ausfahrliste', () => {
  const a = clonePages(fx('liste-a.json'));
  a[1].items.filter((i) => i.str === '7' && i.x < 70 && i.y > 110).forEach((i) => { i.str = '6'; });
  const r1 = PP.parse(a);
  eq(r1.ok, false); ok(r1.problems.some((x) => /doppelt/.test(x)));
  const b = clonePages(fx('liste-a.json'));
  b[0].items = b[0].items.filter((i) => !/^A-5203/.test(i.str));
  const r2 = PP.parse(b);
  eq(r2.ok, false); ok(r2.problems.some((x) => /Postleitzahl/.test(x)));
  eq(PP.parse([]).ok, false);
  const r3 = PP.parse([{ width: 595, height: 842, items: [{ str: 'Hallo', x: 10, y: 20, w: 30, h: 10, font: 'f' }] }]);
  eq(r3.ok, false); ok(r3.problems.length > 0);
  const c = clonePages(fx('liste-a.json')); c[0].items = c[0].items.filter((i) => !/AUSFAHRLISTE/.test(i.str));
  eq(PP.parse(c).ok, false);
});
await t('Textstücke aus pdf.js werden normiert (y von oben, Größe aus der Schrift)', () => {
  const out = X.textItems([{ str: 'A', transform: [10, 0, 0, 10, 50, 800], width: 7, height: 10, fontName: 'g_d0_f1' }, { type: 'beginMarkedContent' }], 842);
  eq(out, [{ str: 'A', x: 50, y: 42, w: 7, h: 10, font: 'g_d0_f1' }]);
});
await t('Fehlertexte der lokalen Lesung', () => {
  ok(/kein Text/.test(X.localErrorText({ noText: true, problems: [] })));
  ok(/Stopp 3/.test(X.localErrorText({ noText: false, problems: ['Stopp 3: Name fehlt.'] })));
});
await t('Tour vom PDF läuft durch den Speicher wie eine von Claude gelesene', () => {
  const r = PP.parse(fx('liste-a.json'));
  const st = fresh();
  st.setState({ tour: r.tour, screen: 'pruefen' }); st.flush();
  const back = fresh().getState().tour;
  eq(back.readBy, 'pdf');
  eq(back.stops.length, 35);
  eq(M.newTour({ title: 'x' }).readBy, 'hand');
  eq(X.toTour(X.mergePages([X.mapAnswer({ stopps: [{ nr: 1, adresse: 'a', name: 'b', plz: '5020', ort: 'c', artikel: [{ menge: 1, artikel: 'x' }] }] })])).readBy, 'claude');
});

// =====================================================================
console.log('\nRunde 3, Teil 2: Touren und Tagesübersicht');
const TODAY = M.todayISO();
const sdocs = () => [...mdb().entries()].filter(([k]) => k.startsWith('status/'));
const sWrites = () => globalThis.__mockClaude.writes.filter((w) => w.path.startsWith('status/'));
const tourN = (title, n) => { const x = tourWith(n); x.title = title; return x; };
const sdoc = (title) => mdb().get('status/' + TODAY + '_' + M.normKey(title));
await t('Tagesstand: Felder, Datum und Schlüssel der Tour', () => {
  const tr = tourN('Tour Nord', 3);
  eq([tr.statusDate, typeof tr.arrivedAt, tr.packAt], [TODAY, 'number', null]);
  eq(M.normKey('Tour Nord'), 'tournord');
  eq(M.normStatus({ date: '2026-12-08', tourKey: 'x', phase: 'quatsch', total: '5', done: -2 }).phase, 'da');
  eq(M.normStatus({ date: 'kaputt' }).date, '');
});
await t('Tagesstand: Schreiben in jeder Phase mit richtigen Zahlen, keine Kundendaten', async () => {
  const st = await mockStore({ level: 'interact' }), a = st.actions, s = () => st.getState();
  a.setSettings({ name: 'Anna K.' });
  const tr = tourN('Tour Nord', 5); tr.stops[0].items.push({ name: 'Breze', qty: 1, packed: false });
  st.setState({ tour: tr, screen: 'pruefen' }); await wait(30);
  const d0 = sdoc('Tour Nord');
  eq([d0.phase, d0.total, d0.done, d0.notDelivered, d0.curNo, d0.by, d0.date, d0.tourKey, d0.title], ['da', 5, 0, 0, 1, 'Anna K.', TODAY, 'tournord', 'Tour Nord']);
  ok(d0.arrivedAt > 0 && d0.packAt === null && d0.startedAt === null && d0.finishedAt === null && d0.updatedAt > 0);
  eq(Object.keys(d0).sort(), ['arrivedAt', 'by', 'curNo', 'date', 'done', 'finishedAt', 'notDelivered', 'packAt', 'phase', 'startedAt', 'title', 'total', 'tourKey', 'updatedAt']);
  ok(!/Testweg|Semmel|Breze/.test(JSON.stringify(d0)), 'keine Kundendaten');
  // Packen: erst das erste Abhaken meldet „packt“, weitere nicht
  a.setPhase('packen'); await wait(20); eq(sWrites().length, 1, 'Phase packen ohne Abhaken schreibt nichts');
  a.togglePacked(s().tour.stops[0].id, 0); await wait(30);
  const d1 = sdoc('Tour Nord'); eq(d1.phase, 'packt'); ok(d1.packAt > 0);
  const n1 = sWrites().length;
  a.togglePacked(s().tour.stops[0].id, 1); a.toggleLoad('semmel'); await wait(30);
  eq(sWrites().length, n1, 'weiteres Abhaken schreibt nichts');
  // Tour starten
  a.startDriving(); await wait(30);
  const d2 = sdoc('Tour Nord'); eq([d2.phase, d2.curNo, d2.done], ['unterwegs', 1, 0]); ok(d2.startedAt > 0);
  const ids = s().tour.stops.map((x) => x.id);
  a.markDone(ids[0]); await wait(30);
  eq([sdoc('Tour Nord').done, sdoc('Tour Nord').curNo], [1, 2]);
  await a.markProblem(ids[1], 'Kein Zugang'); await wait(30);
  const d3 = sdoc('Tour Nord'); eq([d3.done, d3.notDelivered, d3.curNo], [1, 1, 3]);
  a.markDelivered(ids[1]); await wait(30);
  eq([sdoc('Tour Nord').done, sdoc('Tour Nord').notDelivered], [2, 0], 'Doch zugestellt');
  a.undo(); await wait(30);
  eq([sdoc('Tour Nord').done, sdoc('Tour Nord').notDelivered, sdoc('Tour Nord').curNo], [1, 1, 3], 'Rückgängig');
  a.reopen(ids[0]); await wait(30);
  eq([sdoc('Tour Nord').done, sdoc('Tour Nord').curNo], [0, 1], 'wieder öffnen');
  ids.forEach((id) => a.markDone(id)); await wait(40);
  eq([sdoc('Tour Nord').done, sdoc('Tour Nord').curNo], [5, 0]);
  const before = sWrites().length;
  a.finishTour(); await wait(30);
  const d4 = sdoc('Tour Nord'); eq([d4.phase, d4.done, d4.total], ['fertig', 5, 5]); ok(d4.finishedAt > 0);
  ok(sWrites().length > before);
  eq(sdocs().length, 1, 'ein Dokument je Tag und Tour');
  // Neuladen: unveränderter Stand wird nicht nochmal geschrieben
  st.flush();
  const st2 = fresh({ platform: true }); await until(() => st2.getState().caps.ready); await wait(40);
  const w = sWrites().length; st2.actions.go('start'); st2.actions.go('fertig'); await wait(30);
  eq(sWrites().length, w, 'nach dem Laden kein unveränderter Schreibvorgang');
});
await t('Tagesstand: Datum bleibt über Mitternacht, Alt-Tour ohne Felder lädt', async () => {
  const st = await mockStore({ level: 'interact' });
  const tr = tourN('Tour Seeblick', 2); tr.statusDate = '2026-12-07';
  st.setState({ tour: tr }); await wait(30);
  ok(mdb().has('status/2026-12-07_tourseeblick') && !mdb().has('status/' + TODAY + '_tourseeblick'), 'Dokument folgt statusDate');
  mem.clear();
  mem.set('fruehtour-v1', JSON.stringify({ v: 1, screen: 'fahren', settings: {}, tour: { id: 't1', title: 'Alt', date: '2026-11-21', phase: 'fahren', startedAt: 5, stops: [{ id: 's1', no: 1, address: 'Altweg 3', plz: '5201', items: [], status: 'open' }] } }));
  const s = fresh().getState();
  eq([s.tour.statusDate, typeof s.tour.arrivedAt, s.tour.packAt, s.tourList, s.dayStatus, s.dayStatusState], [TODAY, 'number', null, null, [], 'aus']);
});
await t('Tagesstand: kein Schreiben bei Beispiel-Tour, in der Führung, ohne Erlaubnis', async () => {
  let st = await mockStore({ level: 'interact' });
  st.actions.loadSampleTour(); await wait(20);
  st.actions.setPhase('fahren'); st.actions.markDone(st.getState().tour.stops[0].id); st.actions.finishTour(); await wait(40);
  eq(sWrites().length, 0, 'Beispiel-Tour');
  // Führung
  st = await mockStore({ level: 'interact' });
  st.actions.guideStart();
  st.actions.guideSet({ tour: tourN('Tour Nord', 3), screen: 'fahren', caps: { db: true, canWrite: true } });
  st.actions.markDone(st.getState().tour.stops[0].id); st.actions.setSettings({ name: 'X' }); await wait(40);
  eq([sWrites().length, mdb().size], [0, 0], 'Vorführmodus');
  st.actions.guideEnd();
  // nicht erlaubt (can('data.write') === false)
  st = await mockStore({ level: 'owner', can: false });
  st.setState({ tour: tourN('Tour Nord', 3) }); st.actions.markDone(st.getState().tour.stops[0].id); await wait(40);
  eq([sWrites().length, globalThis.__mockClaude.rejected.length], [0, 0], 'canWrite false');
  // ohne db
  st = await mockStore({ off: ['db'] });
  st.setState({ tour: tourN('Tour Nord', 3) }); st.actions.markDone(st.getState().tour.stops[0].id); await wait(30);
  eq(sWrites().length, 0, 'ohne db');
  // von außen: die Plattform lehnt ab -> writeRefused, danach kein Versuch mehr
  st = await mockStore({ level: 'view' });
  st.setState({ tour: tourN('Tour Nord', 4) }); await wait(40);
  eq([globalThis.__mockClaude.rejected.length, st.getState().caps.writeRefused], [1, true]);
  st.actions.markDone(st.getState().tour.stops[0].id); st.actions.markDone(st.getState().tour.stops[1].id); await wait(40);
  eq(globalThis.__mockClaude.rejected.length, 1, 'nach Ablehnung kein weiterer Versuch');
});
await t('Tagesstand: schnelle Stoppwechsel – höchstens ein laufender und ein wartender Schreibvorgang', async () => {
  const st = await mockStore({ level: 'interact' }), a = st.actions;
  st.setState({ tour: tourN('Tour Nord', 8), screen: 'fahren' }); await wait(30);
  const base = sWrites().length;
  const ids = st.getState().tour.stops.map((x) => x.id);
  ids.slice(0, 6).forEach((id) => a.markDone(id));
  await wait(60);
  const n = sWrites().length - base;
  ok(n >= 1 && n <= 2, 'Schreibvorgänge: ' + n);
  eq([sdoc('Tour Nord').done, sdoc('Tour Nord').curNo], [6, 7], 'der neueste Stand gewinnt');
  // direkt an der Plattform: zehn Stände auf einmal
  const w0 = sWrites().length;
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => P.status.write(TODAY + '_coalesce', { date: TODAY, tourKey: 'coalesce', phase: 'da', total: 10, done: i, notDelivered: 0, curNo: i + 1, updatedAt: i + 1 })));
  eq(sWrites().length - w0, 2, 'ein laufender und ein wartender');
  eq(mdb().get('status/' + TODAY + '_coalesce').done, 9);
  eq(rs.every((r) => r.ok), true);
});
await t('Tagesstand: eine Tour ohne Namen oder mit Beispiel-Titel meldet sich nicht ohne Schlüssel', async () => {
  const st = await mockStore({ level: 'interact' });
  const tr = tourN('   ', 2);
  st.setState({ tour: tr }); st.actions.markDone(st.getState().tour.stops[0].id); await wait(30);
  eq(sWrites().length, 0);
});

// ----- dayBoard -----
const TL = { list: [
  { key: 'tournord', name: 'Tour Nord', days: [0, 1, 2, 3, 4, 5, 6] },
  { key: 'tourseeblick', name: 'Tour Seeblick', days: [0, 1, 2, 3, 4, 5, 6] },
  { key: 'tourost', name: 'Tour Ost', days: [1, 3, 5] },
  { key: 'toursued', name: 'Tour Süd', days: [0, 1, 2, 3, 4, 5, 6] }], alarm: '04:30', updatedAt: 1, by: '' };
const stat = (name, phase, extra) => M.normStatus(Object.assign({ date: '2026-12-08', tourKey: M.normKey(name), title: name, by: 'Anna', phase, total: 54, done: 24, notDelivered: 1, curNo: 26, arrivedAt: 1, updatedAt: 5 }, extra || {}));
const at = (h, m, day = 8) => new Date(2026, 11, day, h, m).getTime();
await t('dayBoard: Wochentag, Reihenfolge, Phasen, überfällig nach der Alarmzeit', () => {
  const state = { tourList: TL, dayDate: '2026-12-08', dayStatus: [stat('Tour Süd', 'packt'), stat('Tour Nord', 'unterwegs'), stat('Tour Wald', 'da')] }; // 8.12.2026 = Dienstag
  let b = S.dayBoard(state, at(5, 0));
  eq([b.date, b.alarm, b.afterAlarm, b.isToday, b.weekday], ['2026-12-08', '04:30', true, true, 2]);
  eq(b.rows.map((r) => r.key), ['tournord', 'tourseeblick', 'toursued', 'tourwald'], 'Tour Ost fährt dienstags nicht, Unbekannte zuletzt');
  eq(b.rows.map((r) => r.phase), ['unterwegs', 'fehlt', 'packt', 'da']);
  eq(b.rows.map((r) => r.listed), [true, true, true, false]);
  eq(b.rows.map((r) => r.expected), [true, true, true, false]);
  eq(b.rows.map((r) => r.late), [false, true, false, false]);
  eq([b.missing, b.expected, b.present], [1, 3, 2]);
  eq(b.rows[0].status.curNo, 26);
  // vor der Alarmzeit
  b = S.dayBoard(state, at(4, 29));
  eq([b.afterAlarm, b.rows.some((r) => r.late), b.missing], [false, false, 1]);
  eq(S.dayBoard(state, at(4, 30)).afterAlarm, true, 'ab der Alarmzeit');
  // anderer Tag: nie überfällig; Montag fährt Tour Ost
  const mon = S.dayBoard(Object.assign({}, state, { dayDate: '2026-12-07', dayStatus: [] }), at(5, 0));
  eq(mon.rows.map((r) => r.key), ['tournord', 'tourseeblick', 'tourost', 'toursued']);
  eq([mon.afterAlarm, mon.isToday, mon.rows.some((r) => r.late), mon.missing], [false, false, false, 4]);
  eq(S.dayBoard(Object.assign({}, state, { dayDate: '2026-12-09', dayStatus: [] }), at(5, 0)).afterAlarm, false, 'Zukunft');
  // Tour der Liste, die heute nicht fährt, aber gemeldet ist, steht nach den erwarteten
  const odd = S.dayBoard({ tourList: TL, dayDate: '2026-12-08', dayStatus: [stat('Tour Ost', 'da')] }, at(5, 0));
  eq(odd.rows.map((r) => [r.key, r.listed, r.expected]), [['tournord', true, true], ['tourseeblick', true, true], ['toursued', true, true], ['tourost', true, false]]);
  // Stände eines anderen Datums zählen nicht
  eq(S.dayBoard({ tourList: TL, dayDate: '2026-12-08', dayStatus: [stat('Tour Nord', 'fertig', { date: '2026-12-07' })] }, at(5, 0)).rows[0].phase, 'fehlt');
  // ohne Liste: nur Gemeldete
  const nl = S.dayBoard({ tourList: null, dayDate: '2026-12-08', dayStatus: [stat('Tour Wald', 'da')] }, at(5, 0));
  eq([nl.hasList, nl.rows.map((r) => r.key), nl.missing, nl.alarm], [false, ['tourwald'], 0, '04:30']);
  eq(S.dayBoard({}, at(5, 0)).rows, []);
});

// ----- Tourenliste -----
await t('Tourenliste: Admin speichert (config/touren), normalisiert, Fahrer wird abgelehnt', async () => {
  const st = await mockStore({ level: 'owner' }), a = st.actions;
  a.setSettings({ name: 'Chef' });
  eq(await a.saveTourList({ list: [{ name: ' Tour  Nord ', days: [1, 2, 3, 9, 3] }, { name: 'Tour Süd' }, { name: 'tour nord' }, { name: '' }], alarm: '4:30' }), true);
  const d = mdb().get('config/touren');
  eq(d.list, [{ key: 'tournord', name: 'Tour Nord', days: [1, 2, 3] }, { key: 'toursued', name: 'Tour Süd', days: [0, 1, 2, 3, 4, 5, 6] }]);
  eq([d.alarm, d.by, typeof d.updatedAt], ['04:30', 'Chef', 'number']);
  await wait(30);
  eq(st.getState().tourList.list.length, 2);
  eq(JSON.parse(mem.get('fruehtour-touren-v1')).app.alarm, '04:30', 'lokaler Zwischenspeicher');
  eq(await a.saveTourList({ alarm: 'quatsch' }), true);
  eq(mdb().get('config/touren').alarm, '04:30', 'ungültige Alarmzeit -> Standard'); eq(mdb().get('config/touren').list.length, 2, 'Liste bleibt');
  eq(await a.saveTourList({ alarm: '05:15', list: [] }), true);
  eq([mdb().get('config/touren').alarm, mdb().get('config/touren').list], ['05:15', []]);
  const w = globalThis.__mockClaude.writes.length;
  eq(await a.addTourToList('Tour Seeblick'), true); eq(await a.addTourToList('tour  seeblick'), true);
  eq(mdb().get('config/touren').list, [{ key: 'tourseeblick', name: 'Tour Seeblick', days: [0, 1, 2, 3, 4, 5, 6] }]);
  eq(globalThis.__mockClaude.writes.length - w, 1, 'zweites Aufnehmen schreibt nichts');
  eq(await a.addTourToList('  '), false);
  // Fahrer
  const dr = await mockStore({ level: 'interact', seed: { 'config/touren': { list: [{ key: 'tournord', name: 'Tour Nord', days: [1] }], alarm: '04:00', updatedAt: 3, by: 'x' } } });
  eq(dr.getState().tourList.alarm, '04:00', 'Fahrer liest die Liste');
  eq(await dr.actions.saveTourList({ alarm: '05:00' }), false);
  eq(await dr.actions.addTourToList('Neu'), false);
  eq([globalThis.__mockClaude.writes.length, globalThis.__mockClaude.rejected.length], [0, 0]);
});
await t('Tourenliste: ohne Datenbank nur lokal, in der Führung kein Schreiben', async () => {
  const st = await mockStore({ off: ['db'], level: 'owner' });
  eq(await st.actions.saveTourList({ list: [{ name: 'Tour Nord' }] }), false);
  eq(st.getState().tourList.list.length, 1, 'bleibt auf dem Gerät');
  const st2 = await mockStore({ level: 'owner' });
  st2.actions.guideStart(); eq(await st2.actions.saveTourList({ list: [{ name: 'X' }] }), false); eq(await st2.actions.addTourToList('X'), false);
  eq(mdb().size, 0); st2.actions.guideEnd();
});

// ----- Admin liest den Tag -----
await t('Tagesübersicht: ein Listener auf den Tag, erst beim Öffnen, neu nur bei Datumswechsel', async () => {
  const D0 = '2026-12-07';
  const seed = {
    ['status/' + TODAY + '_tournord']: stat('Tour Nord', 'unterwegs', { date: TODAY }),
    ['status/' + D0 + '_tournord']: stat('Tour Nord', 'fertig', { date: D0 }),
    ['status/' + D0 + '_tourwald']: stat('Tour Wald', 'fertig', { date: D0 })
  };
  const st = await mockStore({ level: 'owner', seed }), a = st.actions, s = () => st.getState();
  // (Stores aus früheren Tests hängen noch an der Plattform; darum zählen wir ab jetzt)
  const b0 = globalThis.__mockClaude.snapshots.status || 0;
  const cnt = () => (globalThis.__mockClaude.snapshots.status || 0) - b0;
  eq([cnt(), s().dayStatusState, s().dayStatus], [0, 'aus', []], 'vor dem Öffnen kein Listener');
  a.adminLogin('Test', 'Test'); a.go('admin'); await wait(30);
  eq([cnt(), s().dayStatusState, s().dayStatus.length, s().dayStatus[0].phase], [1, 'bereit', 1, 'unterwegs']);
  a.setAdminTab('kartei'); a.setAdminTab('heute'); a.go('start'); a.go('admin'); await wait(20);
  eq(cnt(), 1, 'kein neuer Listener beim Hin- und Herwechseln');
  a.setDay(D0); await wait(30);
  eq([cnt(), s().dayDate, s().dayStatus.map((x) => x.tourKey).sort()], [2, D0, ['tournord', 'tourwald']]);
  a.setDay(D0); await wait(20); eq(cnt(), 2, 'gleiches Datum: nichts');
  a.setDay('quatsch'); eq(s().dayDate, D0);
  // Stand ändert sich live
  mdb().set('status/' + D0 + '_tourost', stat('Tour Ost', 'da', { date: D0 }));
  a.setDay(TODAY); await wait(30); eq(cnt(), 3);
  eq(s().dayStatus.length, 1);
  // Fahrer und Admin ohne db: nie
  const dr = await mockStore({ level: 'interact', seed }); const b1 = globalThis.__mockClaude.snapshots.status || 0;
  dr.actions.go('admin'); dr.actions.setAdminTab('heute'); await wait(30);
  eq([(globalThis.__mockClaude.snapshots.status || 0) - b1, dr.getState().screen], [0, 'start']);
  // Führung: kein Abo, Beispieldaten nur im Arbeitsspeicher
  const g = await mockStore({ level: 'owner', seed }); const b2 = globalThis.__mockClaude.snapshots.status || 0; g.actions.guideStart();
  g.actions.guideSet({ screen: 'admin', adminTab: 'heute', caps: { isAdmin: true }, dayStatus: [stat('Tour Nord', 'fertig', { date: TODAY })], dayStatusState: 'bereit', tourList: TL });
  g.actions.setDay(D0); await wait(30);
  eq([(globalThis.__mockClaude.snapshots.status || 0) - b2, g.getState().dayStatus.length, g.getState().tourList.list.length], [0, 1, 4], 'Führung abonniert nichts');
  g.actions.guideEnd(); await wait(30);
  eq(g.getState().tourList, null, 'nach der Führung wieder der echte Stand');
  eq(g.getState().dayDate, TODAY);
});
await t('Tagesübersicht: alte Stände (über 14 Tage) werden beim Öffnen weggeräumt, höchstens 30', async () => {
  const old = M.todayISO(new Date(Date.now() - 20 * 86400000)), edge = M.todayISO(new Date(Date.now() - 13 * 86400000));
  const seed = { ['status/' + edge + '_tourrand']: stat('Tour Rand', 'fertig', { date: edge }), ['status/' + TODAY + '_tournord']: stat('Tour Nord', 'da', { date: TODAY }) };
  for (let i = 0; i < 35; i++) seed['status/' + old + '_tour' + i] = stat('Tour ' + i, 'fertig', { date: old });
  const st = await mockStore({ level: 'owner', seed });
  const oldCount = () => [...mdb().keys()].filter((k) => k.startsWith('status/' + old)).length;
  eq(oldCount(), 35);
  st.actions.adminLogin('Test', 'Test'); st.actions.go('admin'); await wait(150);
  eq(oldCount(), 5, 'höchstens 30 je Besuch');
  eq(globalThis.__mockClaude.writes.filter((w) => w.kind === 'delete').length, 30);
  ok(mdb().has('status/' + edge + '_tourrand') && mdb().has('status/' + TODAY + '_tournord'), 'Neues bleibt');
  st.actions.go('start'); st.actions.go('admin'); await wait(60);
  eq(oldCount(), 5, 'nicht bei jedem Öffnen');
  eq(await st.actions.cleanupStatus(), 5); eq(oldCount(), 0);
  const dr = await mockStore({ level: 'interact', seed }); eq(await dr.actions.cleanupStatus(), 0);
});

// =====================================================================
console.log('\nAnzahl Sackerl');
await t('bags: Standard und Klemmen', () => {
  const b = (v) => M.newStop({ address: 'x', bags: v }).bags;
  eq(M.newStop({ address: 'x' }).bags, 1);
  eq([b(0), b(5), b('x'), b(2.7), b(-3), b(null), b('3'), b(4), b(1)], [1, 4, 1, 3, 1, 1, 3, 4, 1]);
});
await t('setBags: ändert nur bags, kein Rückgängig-Eintrag, packed bleibt', () => {
  const st = storeWith(tourWith(3)), a = st.actions, id = idsOf(st);
  a.togglePacked(id[1], 0);
  const hist = st.getState().tour.history.length, stop = (i) => st.getState().tour.stops[i];
  a.setBags(id[1], 3);
  eq([stop(1).bags, stop(0).bags, stop(1).items[0].packed], [3, 1, true]);
  a.setBags(id[1], 9); eq(stop(1).bags, 4);
  a.setBags(id[1], 0); eq(stop(1).bags, 1);
  a.setBags(id[1], 2);
  eq(st.getState().tour.history.length, hist, 'keine Historie');
  a.setBags('gibt-es-nicht', 3); eq(stop(1).bags, 2);
  a.markDone(id[1]); a.undo(); eq(stop(1).bags, 2, 'Rückgängig lässt bags stehen');
  const st2 = fresh(); st2.setState({ tour: null }); st2.actions.setBags(id[0], 2); eq(st2.getState().tour, null, 'ohne Tour: nichts');
});
await t('bags: Speichern und Laden, alte Touren ohne bags', () => {
  const st = storeWith(tourWith(2)), id = idsOf(st);
  st.actions.setBags(id[0], 3); st.flush();
  eq(fresh().getState().tour.stops.map((x) => x.bags), [3, 1]);
  const o = JSON.parse(mem.get('fruehtour-v1')); delete o.tour.stops[0].bags; o.tour.stops[1].bags = 'x';
  mem.set('fruehtour-v1', JSON.stringify(o));
  eq(fresh().getState().tour.stops.map((x) => x.bags), [1, 1]);
  st.actions.updateStop(id[0], { name: 'Neu' }); st.actions.setBags(id[0], 2);
  st.actions.updateStop(id[0], { name: 'Neuer' }); eq(st.getState().tour.stops[0].bags, 2, 'Bearbeiten behält bags');
});
await t('packReverse: Einstellung am Gerät, bleibt über Touren, alte Stände ohne das Feld', () => {
  const st = storeWith(tourWith(3)), before = st.getState().tour.stops.map((x) => x.id);
  eq(st.getState().settings.packReverse, false, 'Standard: wie auf der Liste');
  st.actions.setSettings({ packReverse: true }); st.flush();
  eq(st.getState().tour.stops.map((x) => x.id), before, 'die Tour selbst bleibt in ihrer Reihenfolge');
  eq(fresh().getState().settings.packReverse, true, 'gespeichert');
  const o = JSON.parse(mem.get('fruehtour-v1')); delete o.settings.packReverse; mem.set('fruehtour-v1', JSON.stringify(o));
  eq(fresh().getState().settings.packReverse, false, 'alter Stand');
  o.settings.packReverse = 'ja'; mem.set('fruehtour-v1', JSON.stringify(o));
  eq(fresh().getState().settings.packReverse, true, 'wird zu wahr/falsch');
  st.actions.setSettings({ packReverse: 0 }); eq(st.getState().settings.packReverse, false);
});
await t('alignItemNames: fast gleich gelesene Artikelnamen bekommen die Schreibweise der Summenliste', () => {
  const mk = (totals, stops) => M.newTour({ title: 'T', totals, stops: stops.map((items, i) => ({ no: i + 1, address: 'Weg ' + (i + 1), plz: '5000', city: 'Ort', name: 'N', items })) });
  const names = (tr) => tr.stops.map((s) => s.items.map((i) => i.qty + ' ' + i.name).join(', '));
  // ein Buchstabe anders, der Summenliste fehlen genau diese Stück
  let tr = mk([{ name: 'Sonnenblumer Weckerl', qty: 3 }, { name: 'Semmel', qty: 2 }], [[{ name: 'Sonnenblumer Weckerl', qty: 1 }], [{ name: 'Sonnenblumen Weckerl', qty: 1 }, { name: 'Semmel', qty: 2 }], [{ name: 'Sonnenblumen-Weckerl', qty: 1 }]]);
  ok(!M.totalsCheck(tr).ok, 'vorher Scheinfehler');
  eq(M.alignItemNames(tr), 2);
  eq(names(tr), ['1 Sonnenblumer Weckerl', '1 Sonnenblumer Weckerl, 2 Semmel', '1 Sonnenblumer Weckerl']);
  ok(M.totalsCheck(tr).ok, 'danach stimmt die Kontrolle');
  eq(M.alignItemNames(tr), 0, 'zweiter Lauf ändert nichts');
  // echte Abweichung bleibt sichtbar: der Summenliste fehlt nichts mehr
  tr = mk([{ name: 'Mohn-Weckerl', qty: 1 }], [[{ name: 'Mohn-Weckerl', qty: 1 }], [{ name: 'Mohn-Weckerln', qty: 1 }]]);
  eq(M.alignItemNames(tr), 0);
  eq(names(tr)[1], '1 Mohn-Weckerln');
  // andere Zahl im Namen ist ein anderer Artikel
  tr = mk([{ name: 'Dinkel-VK 500g', qty: 2 }], [[{ name: 'Dinkel-VK 600g', qty: 2 }]]);
  eq(M.alignItemNames(tr), 0);
  // zwei mögliche Ziele: nichts raten
  tr = mk([{ name: 'Kornweckerl A', qty: 1 }, { name: 'Kornweckerl B', qty: 1 }], [[{ name: 'Kornweckerl C', qty: 1 }]]);
  eq(M.alignItemNames(tr), 0);
  // zu verschieden, zu kurz, ohne Summenliste
  tr = mk([{ name: 'Salz-Stangerl', qty: 1 }, { name: 'Breze', qty: 1 }], [[{ name: 'Pizza-Stangerl', qty: 1 }, { name: 'Brezn', qty: 1 }]]);
  eq(M.alignItemNames(tr), 0);
  eq(M.alignItemNames(mk([], [[{ name: 'Semmel', qty: 1 }]])), 0);
  eq([M.editDist('abc', 'abc'), M.editDist('abc', 'abd'), M.editDist('abc', 'ab'), M.editDist('', 'abc'), M.editDist('sonnenblumer', 'sonnenblumen')], [0, 1, 1, 3, 1]);
});
await t('toTour gleicht Schreibweisen an (Lesung mit Claude)', () => {
  const X = App.extract;
  const m = X.mergePages([X.mapAnswer({ seite: 1, tour: 'T', datum: '10.12.26', summen: [{ menge: 3, artikel: 'Sonnenblumer Weckerl' }],
    stopps: [{ nr: 1, adresse: 'Weg 1', name: 'A', plz: '5000', ort: 'Ort', artikel: [{ menge: 1, artikel: 'Sonnenblumer Weckerl' }] }, { nr: 2, adresse: 'Weg 2', name: 'B', plz: '5000', ort: 'Ort', artikel: [{ menge: 2, artikel: 'Sonnenblumen Weckerl' }] }] })]);
  const tr = X.toTour(m, { readBy: 'claude' });
  ok(M.totalsCheck(tr).ok, JSON.stringify(M.totalsCheck(tr).rows));
  eq(tr.stops[1].items[0].name, 'Sonnenblumer Weckerl');
});
await t('backToPacking: vom Fahren zurück; unberührte Tour gilt wieder als nicht gestartet', () => {
  const st = storeWith(tourWith(3)), id = idsOf(st), g = () => st.getState();
  st.actions.setPhase('packen'); st.actions.togglePacked(id[0], 0); st.actions.setBags(id[1], 2);
  st.actions.startDriving(1000);
  eq([g().screen, g().tour.phase, !!g().tour.startedAt, g().tour.stops[0].navAt], ['fahren', 'fahren', true, 1000]);
  st.actions.backToPacking();
  eq([g().screen, g().tour.phase, g().tour.startedAt, g().tour.stops.map((x) => x.navAt)], ['packen', 'packen', null, [null, null, null]]);
  eq([g().tour.stops[0].items[0].packed, g().tour.stops[1].bags], [true, 2], 'Packstand bleibt');
  st.flush(); eq([fresh().getState().screen, fresh().getState().tour.phase], ['packen', 'packen'], 'gespeichert');
  // nach dem ersten erledigten Stopp bleibt alles, es geht nur zurück zur Ansicht
  st.actions.startDriving(2000); const t0 = g().tour.startedAt;
  st.actions.markDone(id[0]);
  st.actions.backToPacking();
  eq([g().screen, g().tour.phase, g().tour.startedAt, g().tour.stops[0].status], ['packen', 'packen', t0, 'done']);
  st.actions.startDriving(3000);
  eq([g().screen, g().tour.phase, g().tour.startedAt, App.sel.currentStop(g().tour).id], ['fahren', 'fahren', t0, id[1]]);
  // Etappen: Anfang der Etappe wird bei unberührter Tour neu bestimmt
  const e = storeWith(tourWith(12)), ge = () => e.getState();
  e.actions.setMode('etappen'); e.actions.startDriving(1000);
  ok(ge().tour.etappeNav != null && ge().tour.etappeStart != null, 'Etappe läuft');
  e.actions.backToPacking();
  eq([ge().tour.etappeNav, ge().tour.etappeStart, ge().tour.mode], [null, null, 'etappen']);
  const n = fresh(); n.setState({ tour: null }); n.actions.backToPacking(); eq(n.getState().tour, null, 'ohne Tour: nichts');
});

console.log('Sprachen');
await t('tr: Deutsch ist der Schlüssel, Platzhalter, Zusatz nach ##', () => {
  const I = App.i18n;
  eq(I.get(), 'de');
  eq(I.t('Zugestellt'), 'Zugestellt');
  eq(I.t('Stopp {n} von {m}', { n: 3, m: 14 }), 'Stopp 3 von 14');
  eq(I.t('Stopp {n}', {}), 'Stopp {n}', 'fehlender Wert bleibt sichtbar');
  eq(I.t('Start##Bildschirm'), 'Start');
  eq(I.t(''), ''); eq(I.t(null), '');
  eq(I.plural(1, 'Stopp', 'Stopps'), '1 Stopp'); eq(I.plural(3, 'Stopp', 'Stopps'), '3 Stopps');
  eq(I.mark('Probe'), 'Probe');
});
await t('tr: andere Sprache, Rückfall auf Deutsch, Prüfsprache', () => {
  const I = App.i18n;
  I.add('en', { 'Prüftext {n}': 'Check text {n}', 'Start##Bildschirm': 'Home', 'Prüfstopp': 'test stop', 'Prüfstopps': 'test stops' });
  try {
    eq(I.set('en'), 'en');
    eq(I.t('Prüftext {n}', { n: 2 }), 'Check text 2');
    eq(I.t('Start##Bildschirm'), 'Home');
    eq(I.t('Gibt es nicht##x'), 'Gibt es nicht', 'ohne Eintrag bleibt es deutsch, ohne Zusatz');
    eq(I.plural(1, 'Prüfstopp', 'Prüfstopps'), '1 test stop'); eq(I.plural(2, 'Prüfstopp', 'Prüfstopps'), '2 test stops');
    eq(I.set('xx'), 'xx');
    eq(I.t('Prüftext {n}', { n: 2 }), '⟦Prüftext 2⟧');
    eq(I.set('zz'), 'de', 'unbekannte Sprache: Deutsch');
    eq(I.force('xx'), 'xx'); eq(I.set('en'), 'xx', 'festgelegt bleibt festgelegt'); I.force('');
  } finally { I.force(''); I.set('de'); }
});
await t('Sprache: Gerät, Einstellung, gespeichert', () => {
  const I = App.i18n;
  const nav = globalThis.navigator;
  try {
    globalThis.navigator = { languages: ['hu-HU', 'en-GB', 'de-AT'] }; eq(I.detect(), 'en', 'erste Sprache, die es gibt');
    globalThis.navigator = { languages: ['hu-HU'] }; eq(I.detect(), 'de', 'sonst Deutsch');
    globalThis.navigator = { language: 'en-US' }; eq(I.detect(), 'en');
    eq(I.resolve('de'), 'de', 'Einstellung geht vor'); eq(I.resolve(''), 'en'); eq(I.resolve('zz'), 'en');
  } finally { globalThis.navigator = nav; }
  eq(M.defaultSettings().lang, '');
  const st = fresh();
  try {
    st.actions.setSettings({ lang: 'en' }); eq(st.getState().settings.lang, 'en'); eq(I.get(), 'en');
    st.actions.setSettings({ lang: 'zz' }); eq(st.getState().settings.lang, '', 'unbekannt: wie das Gerät'); eq(I.get(), 'de');
    st.actions.setSettings({ lang: 'en' });
    const again = fresh(); eq(again.getState().settings.lang, 'en', 'bleibt gespeichert'); eq(I.get(), 'en');
    again.actions.setSettings({ lang: 'de' }); eq(I.get(), 'de');
  } finally { st.actions.setSettings({ lang: '' }); I.set('de'); }
});

console.log('\n' + pass + ' bestanden, ' + fail + ' fehlgeschlagen');
if (fail) { console.log('Fehlgeschlagen: ' + failures.join('; ')); process.exit(1); }
process.exit(0);
