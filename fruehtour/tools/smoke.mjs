// Rauchtest. node tools/smoke.mjs [--port 4200] [--mock] [--eval "JS"] [--quick]
// Prüft alle Bildschirme (390, 360, 1280 breit), dann die Beispiel-Tour von Start bis Fertig über die Oberfläche.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { listen } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const flag = n => args.includes('--' + n);
const port = Number(opt('port', 4200));
const mock = flag('mock');
const evalJs = opt('eval', '');
const LOCALE = opt('locale', 'de-AT'); // die App nimmt die Sprache des Geräts; der Rauchtest prüft deutsche Texte
const sizes = flag('quick') ? [[390, 844]] : [[390, 844], [360, 740], [1280, 800]];
const SCREENS = ['start', 'einlesen', 'pruefen', 'packen', 'fahren', 'fertig', 'hilfen', 'einstellungen', 'produkte', 'fahrtenbuch', 'admin:heute', 'admin:meldungen', 'admin:abrechnung', 'admin:fahrer', 'admin:kartei', 'admin:produkte', 'admin:zentral'];
const ignore = t => /fonts\.g|fonts\.gstatic|ERR_NAME|ERR_INTERNET|ERR_CONNECTION|ERR_PROXY|ERR_TUNNEL|ERR_FAILED|Failed to load resource/.test(t);
const NOW = Date.now();
const SEED = {
  'produkte/kornspitz': { name: 'Kornspitz', text: 'Kleines Gebäck mit Körnern.', photos: [], thumb: '', updatedAt: NOW, by: 'Test' },
  'meldungen/u_x': { uid: 'u_x', by: 'Fahrer Test', updatedAt: NOW, items: {
    r1: { at: NOW - 3600000, date: '2026-12-01', tour: 'Testrunde', no: 7, label: 'Musterweg 3, 5300 Hallwang', name: 'Muster, Erika', helpKey: 'musterweg-3-5300', reason: 'Kein Zugang', by: 'Fahrer Test', status: 'offen', doneAt: null },
    r2: { at: NOW - 7200000, date: '2026-12-01', tour: 'Testrunde', no: 9, label: 'Beispielgasse 12, 5300 Hallwang', name: '', helpKey: 'beispielgasse-12-5300', reason: 'Niemand angetroffen', by: 'Fahrer Test', status: 'erledigt', doneAt: NOW - 1000, sample: true }
  } }
};

// kleines PNG ohne Bibliothek (Farbverlauf), damit Foto-Uploads getestet werden können
function makePng(w = 64, h = 48) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = buf => { let c = 0xffffffff; for (const b of buf) c = crcT[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; raw[o] = x * 4; raw[o + 1] = y * 5; raw[o + 2] = 140; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

let srv = null;
try { srv = await listen(port); } catch { /* läuft schon */ }
const browser = await chromium.launch();
let failures = 0;

async function open(w, h, errs, dark, cfg) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light', locale: LOCALE });
  if (mock) {
    await ctx.addInitScript(c => { globalThis.__mockClaudeConfig = c; }, cfg || {});
    await ctx.addInitScript({ path: path.join(HERE, 'mock-claude.js') });
  }
  // Navigations-Links nicht wirklich laden, aber merken, wohin sie führen
  const opened = [];
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => { if (!/fonts\.g/.test(r.request().url())) opened.push(r.request().url()); r.abort(); });
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !ignore(m.text())) errs.push('console: ' + m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector('#app *', { timeout: 8000 }).catch(() => errs.push('App nicht gemountet'));
  if (mock) await page.waitForFunction(() => App.store.getState().caps.ready, null, { timeout: 12000 }).catch(() => errs.push('caps nicht bereit'));
  if (evalJs) await page.evaluate(evalJs);
  return { ctx, page, opened };
}
async function metrics(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const small = [];
    document.querySelectorAll('button, a.btn, a[href], input:not([type=file]), select, textarea, [role=checkbox]').forEach(el => {
      const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
      if (r.width && r.height && cs.visibility !== 'hidden' && (r.height < 47.5 || r.width < 47.5) && !el.closest('.sr') && el.type !== 'file' && el.type !== 'checkbox') small.push((el.textContent || el.id || el.tagName).trim().slice(0, 24) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    });
    return { sw: de.scrollWidth, cw: de.clientWidth, txt: (document.getElementById('app') || {}).innerText || '', boundary: !!document.querySelector('.ui-error'), small };
  });
}

for (const [w, h] of sizes) {
  const errs = [];
  const { ctx, page } = await open(w, h, errs, false, { seed: SEED });
  for (const sc of SCREENS) {
    const [s, tab] = sc.split(':');
    if (s === 'admin' && !mock) continue;
    const before = errs.length;
    await page.evaluate(async ([s, tab]) => {
      const A = App.actions;
      if (!['start', 'einlesen', 'hilfen', 'einstellungen', 'produkte', 'fahrtenbuch', 'admin'].includes(s) && !App.store.getState().tour) await A.loadSampleTour();
      if (s === 'fertig' || s === 'fahren') A.setPhase(s);
      if (s === 'fahrtenbuch') App.store.setState({ history: [
        { id: 'h1', date: '2026-12-01', title: 'Testrunde', stops: 11, done: 10, problems: 1, pieces: 89, km: 63, minutes: 185, earned: 44.5, startedAt: 1, finishedAt: 2 },
        { id: 'h2', date: '2026-11-28', title: 'Nordrunde', stops: 8, done: 8, problems: 0, pieces: 60, km: null, minutes: null, earned: null, startedAt: 1, finishedAt: 2 }] });
      if (tab) A.setAdminTab(tab);
      if (s === 'admin') A.adminLogin('Test', 'Test');
      A.go(s);
    }, [s, tab]);
    await page.waitForTimeout(300);
    const m = await metrics(page);
    if (m.sw > m.cw + 1) errs.push(`horizontales Scrollen: ${m.sw} > ${m.cw}`);
    if (m.boundary) errs.push('Fehlerkasten (.ui-error) sichtbar');
    if (m.txt.trim().length < 20) errs.push('Seite praktisch leer');
    if (s === 'admin' && (await page.evaluate(() => App.store.getState().screen)) !== 'admin') errs.push('Admin-Bildschirm nicht erreicht');
    if (sc === 'admin:heute' && (!(await page.locator('#day-label').count()) || !/Heute, /.test(await page.locator('#day-label').innerText()))) errs.push('Heute: Datumszeile fehlt');
    if (sc === 'admin:zentral' && !(await page.locator('#touren-form #tour-add').count())) errs.push('Zentral: Abschnitt „Touren“ fehlt');
    if (s === 'admin') {
      // sieben Reiter: nur die Reiterzeile scrollt, nie die Seite; keine sichtbare Leiste
      const tabs = await page.evaluate(() => { const r = document.querySelector('.seg.tabs'); const cs = getComputedStyle(r); return r ? { n: r.children.length, sbw: r.offsetHeight - r.clientHeight - (parseFloat(cs.borderBottomWidth) || 0), ov: cs.overflowX, first: r.children[0].textContent.trim() } : null; });
      if (!tabs || tabs.n !== 7 || tabs.first !== 'Heute') errs.push('Reiter: ' + JSON.stringify(tabs));
      else if (tabs.sbw > 0) errs.push('Reiterzeile zeigt eine Leiste: ' + tabs.sbw);
    }
    if (m.small.length) console.log(`   Hinweis kleine Tippflächen (${sc}): ${m.small.slice(0, 4).join('; ')}`);
    const bad = errs.slice(before);
    failures += bad.length;
    console.log(`${bad.length ? 'FEHLER' : 'ok    '} ${w}x${h} ${sc}` + (bad.length ? '\n   ' + bad.join('\n   ') : ''));
  }
  await ctx.close();
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
function stepper(page, errs) {
  const step = async (name, fn) => { try { await fn(); } catch (e) { errs.push(name + ': ' + String(e.message).split('\n')[0]); } };
  const click = (name, sel) => step(name, async () => { await page.locator(sel).first().click({ timeout: 4000 }); await page.waitForTimeout(200); });
  const st = () => page.evaluate(() => { const s = App.store.getState(); return { screen: s.screen, tour: s.tour, done: s.tour ? App.sel.progress(s.tour).done : 0 }; });
  const expect = async sc => { const c = (await st()).screen; if (c !== sc) errs.push(`Bildschirm ${c}, erwartet ${sc}`); };
  const text = sel => page.evaluate(q => (document.querySelector(q) || {}).innerText || '', sel);
  return { step, click, st, expect, text };
}

// ---- Geschichte: Beispiel-Tour von Start bis Fertig über die Oberfläche ----
{
  const errs = [];
  const { ctx, page, opened } = await open(390, 844, errs, true, { seed: SEED });
  const { step, click, st, expect, text } = stepper(page, errs);
  const lastOpened = () => opened[opened.length - 1];
  const urlOf = (which) => page.evaluate(w => { const s = App.store.getState(); const t = s.tour; const stop = w === 'first' ? t.stops[0] : w === 'next' ? App.sel.nextStop(t) : App.sel.currentStop(t); return stop ? App.sel.navUrl(s, stop) : ''; }, which);

  const lbl = await page.evaluate(() => document.getElementById('app').innerText);
  const hasRead = /Liste einlesen/.test(lbl);
  if (!hasRead) errs.push('„Liste einlesen“ fehlt' + (mock ? '' : ' (PDFs lesen geht auch ohne Claude)'));
  if (!/Beispiel-Tour laden/.test(lbl)) errs.push('„Beispiel-Tour laden“ fehlt');
  if (!/von Hand/.test(lbl)) errs.push('Handeingabe fehlt');
  await click('Beispiel laden', 'button:has-text("Beispiel-Tour laden")'); await expect('pruefen');
  await click('Prüfen: Stopp öffnen', '.list .item >> nth=0');
  await step('Sheet', async () => { await page.waitForSelector('[role=dialog] #edit-address', { timeout: 3000 }); });
  await click('Sheet schließen', '[role=dialog] button[aria-label="Schließen"]');
  await step('Prüfen: Abweichung verständlich erklärt', async () => {
    const before = await page.evaluate(() => JSON.stringify(App.store.getState().tour.totals));
    const exp = await page.evaluate(() => { const t = JSON.parse(JSON.stringify(App.store.getState().tour)); const a = t.totals[0], b = t.totals[1]; a.qty += 2; b.qty -= 2; App.store.setState({ tour: t }); return { a: a.name, aq: a.qty, b: b.name }; });
    await page.waitForSelector('#check-rows li', { timeout: 3000 });
    const box = await text('[data-guide=pruefen-check]');
    if (!/Stückzahl weicht ab/.test(box) || !/bei 2 Artikeln nicht zusammen/.test(box)) throw new Error('Kopf: ' + box);
    if (!box.includes(exp.a + ': Summenliste ' + exp.aq + ', bei den Stopps ' + (exp.aq - 2))) throw new Error('Zeile: ' + box);
    if (!/Insgesamt stimmt es \(\d+ Stück\)\. Vermutlich wurde ein Artikelname verschieden gelesen\./.test(box)) throw new Error('Summe gleich: ' + box);
    if (/gelesen \d/.test(box)) throw new Error('alter Wortlaut');
    await page.evaluate(() => { const t = JSON.parse(JSON.stringify(App.store.getState().tour)); t.totals[0].qty -= 1; App.store.setState({ tour: t }); }); await page.waitForTimeout(150);
    const box2 = await text('[data-guide=pruefen-check]');
    if (!/Insgesamt: Summenliste \d+ Stück, bei den Stopps \d+\./.test(box2)) throw new Error('Summe verschieden: ' + box2);
    await page.evaluate((b) => { const t = JSON.parse(JSON.stringify(App.store.getState().tour)); t.totals = JSON.parse(b); App.store.setState({ tour: t }); }, before); await page.waitForTimeout(150);
    if (await page.locator('#check-rows').count()) throw new Error('nicht zurückgestellt');
  });
  await click('Weiter zum Packen', 'button:has-text("Weiter zum Packen")'); await expect('packen');
  await step('Packen öffnet auf Sackerl', async () => {
    const pr = await page.locator('.page [aria-label=Ansicht] button[aria-pressed=true]').first().innerText();
    if (!/Sackerl/.test(pr)) throw new Error('Reiter ' + pr);
    const labels = await page.locator('.page [aria-label=Ansicht] button').allInnerTexts();
    if (labels.join('|') !== 'Sackerl|Übersicht') throw new Error('Reiter-Reihenfolge ' + labels.join('|'));
    if (!(await page.locator('section[aria-label^="Sackerl Stopp"]').count())) throw new Error('keine Sackerl-Karten');
  });
  await step('Packen: Reihenfolge umkehren', async () => {
    const nos = async () => (await page.locator('section[aria-label^="Sackerl Stopp"]').evaluateAll(els => els.map(e => e.getAttribute('aria-label').replace('Sackerl Stopp ', ''))));
    const a = await nos();
    if (a.length < 2) throw new Error('zu wenige Karten');
    if (await page.locator('#pack-order').getAttribute('aria-pressed') !== 'false' || await page.locator('#pack-order-hint').count()) throw new Error('Anfangszustand');
    await page.locator('#pack-order').click(); await page.waitForTimeout(200);
    const b = await nos();
    if (b.join(',') !== a.slice().reverse().join(',')) throw new Error('nicht umgekehrt: ' + b.join(','));
    if (await page.locator('#pack-order').getAttribute('aria-pressed') !== 'true') throw new Error('Knopf nicht als gedrückt markiert');
    if (!new RegExp('So liegt Stopp ' + a[0] + ' oben in der Kiste').test(await text('#pack-order-hint'))) throw new Error('Hinweis: ' + await text('#pack-order-hint'));
    const order = await page.evaluate(() => App.store.getState().tour.stops.map(x => String(x.no)).join(','));
    if (order !== a.join(',')) throw new Error('Tour-Reihenfolge verändert: ' + order);
    await page.locator('#pack-order').click(); await page.waitForTimeout(200);
    if ((await nos()).join(',') !== a.join(',')) throw new Error('nicht zurückgestellt');
  });
  await step('Packen: Vermerke fallen auf', async () => {
    const r = await page.evaluate(() => {
      const card = document.querySelector('section.marked'); if (!card) return null;
      const note = card.querySelector('.packnote');
      const bw = e => parseFloat(getComputedStyle(e).borderTopWidth);
      return { card: bw(card), note: bw(note), icon: !!note.querySelector('svg'), same: getComputedStyle(card).borderTopColor, plain: bw(document.querySelector('section[data-pack-stop]:not(.marked)')) };
    });
    if (!r) throw new Error('keine markierte Karte');
    if (r.card !== 3 || r.note !== 3 || !r.icon || r.plain !== 1) throw new Error(JSON.stringify(r));
    const rkl = await page.locator('section.marked.m-RKL .packnote.m-RKL').count();
    if (!rkl) throw new Error('Reklamation ohne eigene Farbe');
  });
  await step('Packen: nach dem letzten Haken zum nächsten Sackerl', async () => {
    // ein ganz unberührtes Sackerl suchen, dessen Nachbar darunter auch noch offen ist
    const pick = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('section[data-pack-stop]')], st = App.store.getState().tour.stops;
      for (let i = 0; i + 1 < cards.length; i++) {
        const s = st.find(x => x.id === cards[i].dataset.packStop);
        if (s.items.length >= 2 && s.items.every(it => !it.packed) && cards[i + 1].dataset.done === '0') return { id: s.id, n: s.items.length };
      }
      return null;
    });
    if (!pick) throw new Error('kein passendes Sackerl');
    const gap = () => page.evaluate((id) => { const c = document.querySelector('section[data-pack-stop="' + id + '"]'); return Math.round(c.querySelector('.bagsrow').getBoundingClientRect().top - document.querySelector('.topbar').getBoundingClientRect().bottom); }, pick.id);
    const card = page.locator('section[data-pack-stop="' + pick.id + '"]');
    const reset = async () => { await page.evaluate((id) => { App.actions.packAll(id, false); window.scrollTo(0, 0); }, pick.id); await page.waitForTimeout(200); };
    // Weg 1: Knopf „Alles gepackt“
    await card.scrollIntoViewIfNeeded(); await card.locator('[data-role=pack-all]').click(); await page.waitForTimeout(1300);
    let g = await gap(); if (g < 0 || g > 30) throw new Error('nach „Alles gepackt“: Sackerl-Zeile ' + g + ' px unter der Kopfzeile');
    if (!/Stopp \d+/.test(await card.locator('.bagsrow .lbl').innerText())) throw new Error('Stoppnummer an der Sackerl-Zeile fehlt');
    await reset();
    // Weg 2: letzter einzelner Haken; ein Haken mittendrin springt nicht
    await card.scrollIntoViewIfNeeded(); const y0 = await page.evaluate(() => window.scrollY);
    await card.locator('.check').first().click(); await page.waitForTimeout(900);
    if (Math.abs(await page.evaluate(() => window.scrollY) - y0) > 2) throw new Error('springt schon nach dem ersten Haken');
    for (let i = 1; i < pick.n; i++) await card.locator('.check').nth(i).click();
    await page.waitForTimeout(1300);
    g = await gap(); if (g < 0 || g > 30) throw new Error('nach dem letzten Haken: Sackerl-Zeile ' + g + ' px unter der Kopfzeile');
    await reset();
  });
  await step('Packen hält den Bildschirm wach', async () => {
    const r = await page.evaluate(async () => {
      const w = App.platform.wakeLock, o = { request: w.request, release: w.release }, n = { req: 0, rel: 0 };
      w.request = () => { n.req++; }; w.release = () => { n.rel++; };
      const wait = () => new Promise(res => setTimeout(res, 150));
      App.actions.go('einstellungen'); await wait(); const a = { ...n };
      App.actions.go('packen'); await wait(); const b = { ...n };
      w.request = o.request; w.release = o.release;
      return { a, b };
    });
    if (r.a.rel !== 1 || r.a.req !== 0) throw new Error('Einstellungen: ' + JSON.stringify(r.a));
    if (r.b.req !== 1 || r.b.rel !== 1) throw new Error('Packen: ' + JSON.stringify(r.b));
  });
  await step('Vorschaubild-Knopf nicht im Abhak-Knopf', async () => { const n = await page.locator('.check .pthumb, button button').count(); if (n) throw new Error('Knopf im Knopf'); });
  // Übersicht: nur Anzeige, alle Artikel mit Menge, keine Kästchen
  await click('Übersicht', '.seg button:has-text("Übersicht")');
  await step('Übersicht listet Artikel ohne Kästchen', async () => {
    const want = await page.evaluate(() => App.sel.loadList(App.store.getState().tour).length);
    const rows = await page.locator('.checkrow').count();
    if (rows !== want || !want) throw new Error('Zeilen ' + rows + ' statt ' + want);
    if (await page.locator('.checkrow [role=checkbox], .checkrow .box').count()) throw new Error('Kästchen in der Übersicht');
    if (!/^\d+ Artikel · \d+ Stück$/.test((await page.locator('.wrap > .stack-s .grow').first().innerText()).trim())) throw new Error('Kopfzeile');
    if (await page.locator('[role=progressbar]').count()) throw new Error('Fortschrittsbalken in der Übersicht');
    if (/geladen/.test(await page.evaluate(() => document.getElementById('app').innerText))) throw new Error('„geladen“ sichtbar');
    if (!/^\d+ ×/.test(await page.locator('.checkrow .qty').first().innerText())) throw new Error('Menge fehlt');
    const th = page.locator('.checkrow .pthumb').first();
    if (await th.count()) { await th.click(); await page.waitForSelector('[role=dialog]', { timeout: 3000 }); await page.locator('[role=dialog] button[aria-label="Schließen"]').first().click(); await page.waitForTimeout(200); }
  });
  await click('Sackerl', '.seg button:has-text("Sackerl")');
  // Vermerk Probe: eine Zeile „Probe – Preisliste beilegen“; teilweise Abhaken am Stopp 2
  await step('Vermerk Probe und teilweise abhaken', async () => {
    await page.evaluate(() => { const t = App.store.getState().tour; App.actions.updateStop(t.stops[1].id, { marks: ['PRO'] }); });
    await page.waitForTimeout(200);
    const sec = page.locator('section[aria-label^="Sackerl Stopp"]').nth(1);
    const pn = (await sec.locator('.packnote').allInnerTexts()).map(x => x.trim());
    if (pn.length !== 1 || pn[0] !== 'Probe – Preisliste beilegen') throw new Error('Zeilen ' + JSON.stringify(pn));
    const n = await sec.locator('.check').count();
    if (n < 2) throw new Error('zu wenige Positionen im Stopp 2');
    await sec.locator('.check').first().click(); await page.waitForTimeout(150);
    const r = await page.evaluate(() => App.store.getState().tour.stops[1].items.map(i => !!i.packed));
    if (!r[0] || r.every(Boolean)) throw new Error('Abhaken ' + JSON.stringify(r));
  });
  // Anzahl Sackerl: beim zweiten Stopp zwei Sackerl, ein Tipp in der Packansicht
  let bagsId = '';
  await step('Anzahl Sackerl setzen', async () => {
    const info = await page.evaluate(() => { const st = App.store.getState().tour.stops[1]; return { id: st.id, no: st.no }; });
    bagsId = info.id;
    const grp = page.locator('[data-role=bags][aria-label="Anzahl Sackerl Stopp ' + info.no + '"]'); await grp.waitFor({ timeout: 3000 });
    if ((await grp.locator('[aria-pressed=true]').getAttribute('data-bags')) !== '1') throw new Error('Standard nicht 1');
    const b = await grp.locator('[data-bags="2"]').boundingBox();
    if (!b || b.width < 48 || b.height < 48) throw new Error('Knopf zu klein ' + JSON.stringify(b));
    await grp.locator('[data-bags="2"]').click(); await page.waitForTimeout(150);
    if ((await grp.locator('[aria-pressed=true]').getAttribute('data-bags')) !== '2') throw new Error('2 nicht gedrückt');
    const v = await page.evaluate((id) => App.store.getState().tour.stops.find(x => x.id === id).bags, info.id);
    if (v !== 2) throw new Error('bags ' + v);
  });

  // Tour starten: echter Link, öffnet genau die Navigation zum ersten Stopp
  const firstUrl = await urlOf('first');
  const startA = page.locator('#start-tour');
  await step('Tour starten ist Link', async () => {
    if ((await startA.evaluate(e => e.tagName)) !== 'A') throw new Error('kein Link');
    const href = await startA.getAttribute('href');
    if (href !== firstUrl) throw new Error('href ' + href);
    const addr = await page.evaluate(() => App.store.getState().tour.stops[0].address);
    if (!decodeURIComponent(href).includes(addr.split(' ')[0])) throw new Error('Adresse des ersten Stopps fehlt im Link');
  });
  opened.length = 0;
  await startA.click({ noWaitAfter: true }).catch(e => errs.push('Klick Tour starten: ' + e.message.split('\n')[0]));
  await page.waitForTimeout(500);
  if (opened.length !== 1 || opened[0] !== firstUrl) errs.push('Tour starten öffnete: ' + JSON.stringify(opened));
  await page.waitForFunction(() => App.store.getState().screen === 'fahren', null, { timeout: 3000 }).catch(() => errs.push('nicht auf Fahren'));
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});

  // Stopp 1: „Tour starten“ hat die Navigation schon geöffnet, der Hauptknopf ist „Zugestellt & weiter“
  await step('Stopp 1 nach Tour starten', async () => {
    const a = page.locator('[data-role=done]').first(); await a.waitFor({ timeout: 3000 });
    if (!/Zugestellt & weiter/.test(await a.innerText())) throw new Error('Text ' + await a.innerText());
    if (await page.locator('[data-role=nav]').count()) throw new Error('„Navigation starten“ trotz Start-Link');
  });
  await step('Vom Fahren zurück zum Packen und wieder los', async () => {
    const before = await page.evaluate(() => JSON.stringify(App.store.getState().tour));
    if (await page.locator('#back').getAttribute('aria-label') !== 'Zurück zum Packen') throw new Error('Beschriftung des Zurück-Pfeils');
    await page.locator('#back').click(); await page.waitForTimeout(300);
    const a = await page.evaluate(() => { const s = App.store.getState(); return { screen: s.screen, phase: s.tour.phase, startedAt: s.tour.startedAt, nav: s.tour.stops.filter(x => x.navAt).length }; });
    if (a.screen !== 'packen' || a.phase !== 'packen' || a.startedAt !== null || a.nav) throw new Error(JSON.stringify(a));
    if (!/Tour starten/.test(await text('#start-tour'))) throw new Error('Knopf: ' + await text('#start-tour'));
    // läuft die Tour schon, heißt der Knopf „Weiterfahren“
    await page.evaluate(() => { const t = JSON.parse(JSON.stringify(App.store.getState().tour)); t.stops[0].status = 'done'; App.store.setState({ tour: t }); }); await page.waitForTimeout(150);
    if (!/Weiterfahren/.test(await text('#start-tour'))) throw new Error('Knopf bei laufender Tour: ' + await text('#start-tour'));
    await page.evaluate((b) => { App.store.setState({ tour: JSON.parse(b), screen: 'fahren' }); }, before); await page.waitForTimeout(300);
    if ((await st()).screen !== 'fahren') throw new Error('nicht zurück auf Fahren');
  });
  await step('Fahren: Stopps durchblättern, nur Ansicht', async () => {
    const before = await page.evaluate(() => JSON.stringify(App.store.getState().tour));
    const info = await page.evaluate(() => { const s = App.store.getState(), t = s.tour; return { n: t.stops.length, no: t.stops.map(x => x.no), id: t.stops.map(x => x.id), addr: t.stops.map(x => x.address), url1: App.sel.navUrl(s, t.stops[1]) }; });
    const where = async () => (await text('#where')).trim();
    if (await where() !== 'Stopp 1 von ' + info.n) throw new Error('Anfang: ' + await where());
    if (!(await page.locator('#stop-prev').isDisabled()) || await page.locator('#peek-band').count()) throw new Error('Anfangszustand der Pfeile');
    // vor: Stopp 2 nur ansehen
    await page.locator('#stop-next').click(); await page.waitForTimeout(200);
    if (await where() !== 'Stopp 2 von ' + info.n) throw new Error('nach „vor“: ' + await where());
    const band = (await text('#peek-band')).replace(/\s+/g, ' ');
    if (!/noch offen/.test(band) || !band.includes('Nur Ansicht · dran ist Stopp ' + info.no[0])) throw new Error('Band: ' + band);
    if ((await text('#stop-address')).trim() !== info.addr[1]) throw new Error('Adresse: ' + await text('#stop-address'));
    if (await page.locator('#peek-nav').getAttribute('href') !== info.url1) throw new Error('Navigation führt nicht zu Stopp 2');
    if (!new RegExp('Navigation zu Stopp ' + info.no[1]).test(await text('#peek-nav'))) throw new Error('Hauptknopf: ' + await text('#peek-nav'));
    if (await page.locator('#done, #nav-start, #problem, .after').count()) throw new Error('Knöpfe des aktuellen Stopps in der Ansicht');
    if (await page.evaluate(() => JSON.stringify(App.store.getState().tour)) !== before) throw new Error('Ansehen hat die Tour verändert');
    // zurück zum aktuellen
    await page.locator('#peek-back').click(); await page.waitForTimeout(200);
    if (await where() !== 'Stopp 1 von ' + info.n || await page.locator('#peek-band').count()) throw new Error('nicht zurück beim aktuellen Stopp');
    // über die Liste springen und dort abhaken
    await page.locator('#open-list').click(); await page.locator('[role=dialog] .item[data-stop="' + info.id[2] + '"]').click(); await page.waitForTimeout(250);
    if (await page.locator('[role=dialog]').count()) throw new Error('Liste bleibt offen');
    if (await where() !== 'Stopp 3 von ' + info.n) throw new Error('nach Liste: ' + await where());
    await page.waitForTimeout(1100);
    await page.locator('#peek-done').click(); await page.waitForTimeout(250);
    let r = await page.evaluate(() => App.store.getState().tour.stops.map(x => x.status).slice(0, 3).join(','));
    if (r !== 'open,open,done') throw new Error('Abhaken außer der Reihe: ' + r);
    if (await where() !== 'Stopp 1 von ' + info.n) throw new Error('nach Abhaken nicht beim aktuellen: ' + await where());
    // zurück zu einem erledigten Stopp und wieder öffnen
    await page.evaluate((id) => App.actions.markDone(id), info.id[0]); await page.waitForTimeout(200);
    if (await where() !== 'Stopp 2 von ' + info.n) throw new Error('nach Stopp 1: ' + await where());
    await page.locator('#stop-prev').click(); await page.waitForTimeout(200);
    if (!/erledigt/.test(await text('#peek-band')) || (await text('#stop-address')).trim() !== info.addr[0]) throw new Error('voriger Stopp: ' + await text('#peek-band'));
    await page.waitForTimeout(1100);
    await page.locator('#peek-reopen').click(); await page.waitForTimeout(250);
    r = await page.evaluate(() => App.store.getState().tour.stops[0].status);
    if (r !== 'open' || await where() !== 'Stopp 1 von ' + info.n || await page.locator('#peek-band').count()) throw new Error('Wieder öffnen: ' + r + ' / ' + await where());
    await page.evaluate((b) => { App.store.setState({ tour: JSON.parse(b) }); }, before); await page.waitForTimeout(1100);
  });
  // „Gleich losfahren“-Zustand: ohne navAt ist der Hauptknopf „Navigation starten“ für den ersten Stopp
  await step('Navigation starten ohne navAt', async () => {
    await page.evaluate(() => { const s = App.store.getState(); const t = JSON.parse(JSON.stringify(s.tour)); t.stops[0].navAt = null; App.store.setState({ tour: t }); });
    const nav = page.locator('[data-role=nav]'); await nav.waitFor({ timeout: 3000 });
    if (!/Navigation starten/.test(await nav.innerText())) throw new Error('Text ' + await nav.innerText());
    if ((await nav.getAttribute('href')) !== firstUrl) throw new Error('falscher Link');
    if (!/Zugestellt/.test(await page.locator('.pair').first().innerText())) throw new Error('„Zugestellt“ fehlt in der zweiten Reihe');
    opened.length = 0;
    await nav.click({ noWaitAfter: true }); await page.waitForTimeout(400);
    if (opened.length !== 1 || opened[0] !== firstUrl) throw new Error('öffnete ' + JSON.stringify(opened));
    await page.waitForFunction(() => !!App.store.getState().tour.stops[0].navAt, null, { timeout: 2000 });
  });
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});
  // Sperre gegen Doppeltipp: direkt nach „Navigation starten“ wird eine Sekunde lang nichts verbucht
  await step('Sperre nach Navigation starten', async () => {
    const done0 = (await st()).done;
    await page.locator('[data-role=done]').first().evaluate(e => e.click());
    await page.waitForTimeout(300);
    if ((await st()).done !== done0) throw new Error('Tipp direkt nach „Navigation starten“ hat verbucht');
  });
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});
  await sleep(1100);

  // „Zugestellt & weiter“ öffnet die Adresse des zweiten Stopps, nicht des dritten; Doppeltipp verbucht nur einen Stopp
  await step('Zugestellt & weiter + Doppeltipp', async () => {
    const want = await urlOf('next');
    const done0 = (await st()).done;
    const a = page.locator('[data-role=done]').first();
    if (!/Zugestellt & weiter/.test(await a.innerText())) throw new Error('Text ' + await a.innerText());
    opened.length = 0;
    await a.evaluate(e => { e.click(); e.click(); });
    await page.waitForTimeout(600);
    if (!opened.length || opened[0] !== want) throw new Error('öffnete ' + JSON.stringify(opened) + ' statt ' + want);
    const done1 = (await st()).done;
    if (done1 !== done0 + 1) throw new Error(`Doppeltipp verbuchte ${done1 - done0} Stopps`);
  });
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});
  await sleep(1100);

  // Inhalt eingeklappt, Zugangshilfe und Ablage statt Artikelliste; Navigationsknöpfe grün
  await step('Stoppkarte', async () => {
    const tg = page.locator('#contents-toggle'); await tg.waitFor({ timeout: 3000 });
    if ((await tg.getAttribute('aria-expanded')) !== 'false') throw new Error('Inhalt nicht eingeklappt');
    if (!/^Inhalt · \d+ Stück/.test(await tg.innerText())) throw new Error('Text ' + await tg.innerText());
    if (!/Sackerl/.test(await tg.innerText())) throw new Error('„Sackerl“ fehlt im Inhalt-Knopf: ' + await tg.innerText());
    const curId = await page.evaluate(() => App.sel.currentStop(App.store.getState().tour).id);
    if (curId !== bagsId) throw new Error('aktueller Stopp ist nicht der mit 2 Sackerl');
    const sb = page.locator('#stop-bags'); await sb.waitFor({ timeout: 2000 });
    if (!/2 Sackerl/.test(await sb.innerText())) throw new Error('#stop-bags: ' + await sb.innerText());
    if (!/Inhalt · \d+ Stück · 2 Sackerl/.test(await tg.innerText())) throw new Error('Inhalt-Knopf ohne 2 Sackerl');
    const np = page.locator('#stop-notpacked'); await np.waitFor({ timeout: 2000 });
    if (!/^Beim Packen nicht abgehakt: \d+ × .+/.test((await np.innerText()).trim())) throw new Error('#stop-notpacked: ' + await np.innerText());
    if (await page.locator('.stopcard .items').count()) throw new Error('Artikel sichtbar');
    await tg.click(); await page.waitForTimeout(150);
    if ((await tg.getAttribute('aria-expanded')) !== 'true' || !(await page.locator('.stopcard .items').count())) throw new Error('Aufklappen geht nicht');
    await tg.click(); await page.waitForTimeout(100);
    if (await page.locator('#help-edit').count()) throw new Error('„Hilfe bearbeiten“ in der Fahrer-Ansicht');
    const go = await page.evaluate(() => { const a = document.querySelector('#nav-now'); return a ? getComputedStyle(a).backgroundColor + '|' + getComputedStyle(document.documentElement).getPropertyValue('--go').trim() : 'kein Knopf'; });
    const [bg, tok] = go.split('|');
    if (!tok || bg === 'kein Knopf') throw new Error('Navigation-Knopf: ' + go);
    if (/255, 176, 32/.test(bg)) throw new Error('Navigation ist bernstein: ' + bg);
  });
  // Melden: der Stopp bleibt, danach geht „Zugestellt & weiter“ wie gewohnt; die Meldung bleibt und gilt als zugestellt
  let reportedNo = 0;
  await step('Melden (Stopp bleibt)', async () => {
    reportedNo = await page.evaluate(() => App.sel.currentStop(App.store.getState().tour).no);
    await page.locator('#problem').click(); await page.waitForTimeout(250);
    if (!(await page.locator('#report-text').count())) throw new Error('Melden-Blatt fehlt');
    if (!(await page.locator('#report-send').isDisabled())) throw new Error('Melden ohne Angabe möglich');
    await page.locator('[role=dialog] button:has-text("Niemand angetroffen")').click();
    await page.fill('#report-text', 'rang zweimal, Sackerl vor die Tür gestellt');
    await page.locator('#report-send').click(); await page.waitForTimeout(500);
    const toast = await text('.toasts');
    if (!/Stopp \d+: (gemeldet|gespeichert)/.test(toast)) throw new Error('Hinweis fehlt: ' + toast);
    const r = await page.evaluate(() => { const t = App.store.getState().tour, c = App.sel.currentStop(t); return { no: c.no, status: c.status, rep: c.report && c.report.reason, delivered: c.report && c.report.delivered }; });
    if (r.no !== reportedNo || r.status !== 'open' || r.rep !== 'Niemand angetroffen' || r.delivered !== null) throw new Error('Stand ' + JSON.stringify(r));
    if (!/gemeldet: Niemand angetroffen/.test(await text('.stopcard'))) throw new Error('Vermerk „gemeldet“ fehlt');
    const a = page.locator('[data-role=done]').first();
    if (!/Zugestellt & weiter/.test(await a.innerText())) throw new Error('Hauptknopf ' + await a.innerText());
  });
  await sleep(1100);
  await step('Zugestellt & weiter nach Meldung', async () => {
    const a = page.locator('[data-role=done]').first();
    opened.length = 0;
    await a.click({ noWaitAfter: true }); await page.waitForTimeout(500);
    const r = await page.evaluate(n => { const x = App.store.getState().tour.stops.find(q => q.no === n); return { st: x.status, d: x.report && x.report.delivered, reason: x.report && x.report.reason }; }, reportedNo);
    if (r.st !== 'done' || r.d !== true || r.reason !== 'Niemand angetroffen') throw new Error('Stand ' + JSON.stringify(r));
  });
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});
  await sleep(1100);

  // Melden · nicht zugestellt: danach ist der Hauptknopf „Navigation starten“ für den dann aktuellen Stopp
  await step('Melden · nicht zugestellt', async () => {
    await page.locator('#problem').click(); await page.waitForTimeout(200);
    await page.locator('[role=dialog] button:has-text("Kein Zugang")').click();
    await page.locator('#report-send-nd').click(); await page.waitForTimeout(500);
    const toast = await text('.toasts');
    if (!/Stopp \d+: (gemeldet|gespeichert)/.test(toast)) throw new Error('Hinweis fehlt: ' + toast);
    if ((await page.evaluate(() => App.sel.progress(App.store.getState().tour).problems)) !== 1) throw new Error('nicht als nicht zugestellt gezählt');
    const nav = page.locator('[data-role=nav]'); await nav.waitFor({ timeout: 3000 });
    if (!/\bgo\b/.test(await nav.getAttribute('class'))) throw new Error('Navigation starten ist nicht grün');
    const want = await urlOf('cur');
    opened.length = 0;
    await nav.click({ noWaitAfter: true }); await page.waitForTimeout(400);
    if (opened[0] !== want) throw new Error('Navigation nach Problem öffnete ' + JSON.stringify(opened));
  });
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});

  // 10er-Etappen gibt es nicht mehr: kein Umschalter, kein Etappen-Knopf, immer nur ein Ziel
  await step('Fahren: keine Etappen', async () => {
    const n = await page.evaluate(() => document.querySelectorAll('[data-guide=mode], [data-role=etappe], .etappe-band').length);
    if (n) throw new Error('Etappen-Teile noch da: ' + n);
    const txt = await page.locator('#main').innerText();
    if (/Etappe/.test(txt)) throw new Error('Text „Etappe“ noch sichtbar');
    const url = await page.evaluate(() => App.sel.startUrl(App.store.getState()));
    if (/waypoints=/.test(url)) throw new Error('Link mit Zwischenzielen: ' + url);
  });

  // Rest durchklicken
  let guard = 0;
  while (guard++ < 40 && (await st()).screen === 'fahren') {
    const a = page.locator('[data-role=done]').first();
    if (!(await a.count())) { errs.push('Hauptknopf fehlt'); break; }
    const tag = await a.evaluate(e => e.tagName), href = await a.getAttribute('href');
    if (tag === 'A' && !/^https?:\/\//.test(href || '')) errs.push('Zugestellt-Link ohne Ziel: ' + href);
    await sleep(1050);
    await a.click({ timeout: 4000, noWaitAfter: true }).catch(e => errs.push('Klick: ' + e.message.split('\n')[0]));
    await page.waitForTimeout(150);
    for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});
  }
  await page.waitForTimeout(400);
  await expect('fertig');
  const t = await page.evaluate(() => document.getElementById('app').innerText);
  if (!/Nach Hause navigieren|Tour abschließen/.test(t)) errs.push('Fertig-Bildschirm unvollständig');
  for (const w of ['Kilometer', 'Stück', 'Verdienst', 'nicht zugestellt', 'Meldungen dieser Tour', 'Dauer', 'Per WhatsApp schicken']) if (!t.includes(w)) errs.push('Fertig: „' + w + '“ fehlt');
  await step('WhatsApp-Link', async () => { const h = await page.locator('a:has-text("Per WhatsApp schicken")').getAttribute('href'); if (!/^https:\/\/wa\.me\//.test(h)) throw new Error(h); });
  if (!/gemeldet|nicht gesendet/.test(t)) errs.push('Sendestatus fehlt');
  await step('Meldungen auf Fertig', async () => {
    const li = page.locator('#report-list li');
    if ((await li.count()) !== 2) throw new Error('Meldungen: ' + await li.count());
    const first = await li.nth(0).innerText(), second = await li.nth(1).innerText();
    const all = first + '\n' + second;
    if (!/Niemand angetroffen/.test(all) || !/Kein Zugang/.test(all)) throw new Error(all);
    const okLi = li.filter({ hasText: 'Niemand angetroffen' }), badLi = li.filter({ hasText: 'Kein Zugang' });
    if (/nicht zugestellt/.test(await okLi.innerText()) || !/zugestellt/.test(await okLi.innerText())) throw new Error('Stopp mit Meldung und Zustellung: ' + await okLi.innerText());
    if (!/nicht zugestellt/.test(await badLi.innerText())) throw new Error('nicht zugestellt fehlt');
    if (await page.locator('[aria-label*="wieder öffnen"]').count()) throw new Error('Pfeil „wieder öffnen“ noch da');
    if (await okLi.locator('button:has-text("Doch zugestellt")').count()) throw new Error('„Doch zugestellt“ bei zugestelltem Stopp');
    await badLi.locator('button:has-text("Doch zugestellt")').click(); await page.waitForTimeout(400);
    const r = await page.evaluate(() => App.model && App.sel.tourReports(App.store.getState().tour).map(x => [x.status, x.report.delivered].join('/')).join(','));
    if (r !== 'done/true,done/true') throw new Error('Stand ' + r);
    if ((await page.evaluate(() => App.sel.progress(App.store.getState().tour).problems)) !== 0) throw new Error('weiter als nicht zugestellt gezählt');
    if (await page.locator('#report-list button:has-text("Doch zugestellt")').count()) throw new Error('Knopf bleibt');
  });
  // Kilometer eintragen
  await click('Kilometer-Kachel', '#km-tile');
  await step('Kilometer speichern', async () => {
    await page.fill('#km-input', '70,5'); await page.locator('[role=dialog] button:has-text("Speichern")').click(); await page.waitForTimeout(300);
    const km = await page.evaluate(() => App.store.getState().tour.kmDriven);
    if (km !== 70.5) throw new Error('kmDriven ' + km);
    if (!/70,5 km/.test(await text('#km-tile')) || !/eingegeben/.test(await text('#km-tile'))) throw new Error('Kachel: ' + await text('#km-tile'));
  });
  // Vergütung: ohne Satz nur ein Hinweis, kein Sprung in die Einstellungen
  await step('Verdienst-Kachel ohne Satz', async () => {
    const t = await text('#earn-tile');
    if (!/Die Vergütung legt der Admin fest\./.test(t)) throw new Error('Kachel: ' + t);
    if (await page.locator('button#earn-tile').count()) throw new Error('Kachel ist noch ein Knopf');
  });
  await page.evaluate(() => App.actions.go('einstellungen')); await expect('einstellungen');
  await step('Vergütung: nur Text, kein Eingabefeld', async () => {
    if (await page.locator('#set-pp, #set-min').count()) throw new Error('Eingabefelder für die Vergütung sind noch da');
    const t0 = await text('#set-pay-info');
    if (t0.trim() !== 'Die Vergütung legt der Admin fest.') throw new Error('ohne zentralen Satz: ' + t0);
    await page.evaluate(() => App.store.setState({ central: { start: { label: '', address: '' }, pay: { perPiece: 0.5, minPerTour: 40 }, contact: { whatsapp: '' }, updatedAt: Date.now(), by: 'Test' } })); await page.waitForTimeout(300);
    const t1 = await text('#set-pay-info');
    if (!/0,50 € je Stück, mindestens 40,00 € je Tour\./.test(t1) || !/Die Vergütung legt der Admin fest\./.test(t1)) throw new Error('mit zentralem Satz: ' + t1);
    const own = await page.evaluate(() => 'pay' in App.store.getState().settings);
    if (own) throw new Error('settings.pay existiert noch');
  });
  await click('Zurück', '#back'); await expect('fertig');
  await step('Rechnung', async () => { const c = await text('#earn-calc'); if (!/Stück × 0,50 € = /.test(c)) throw new Error(c); });
  await click('Tour abschließen', 'button:has-text("Tour abschließen")');
  await step('Bestätigen', async () => { const b = page.locator('[role=dialog] button:has-text("Abschließen")'); if (await b.count()) await b.first().click(); });
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ tour: !!App.store.getState().tour, hist: App.store.getState().history.length, screen: App.store.getState().screen }));
  if (after.tour) errs.push('Tour nach Abschluss noch da');
  if (after.hist !== 0) errs.push('Beispiel-Tour kam ins Fahrtenbuch');
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Geschichte Start bis Fertig${mock ? ' (mit Claude-Ersatz)' : ' (ohne Claude)'}` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

// ---- Adresse mit Zusatz: Google Maps bekommt nur Straße und Hausnummer ----
{
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, true, mock ? { seed: SEED } : {});
  const { step } = stepper(page, errs);
  const txt = (sel) => page.locator(sel).first().innerText();
  await page.evaluate(() => App.actions.loadSampleTour()); await page.waitForTimeout(300);
  await page.evaluate(() => {
    const t = JSON.parse(JSON.stringify(App.store.getState().tour));
    Object.assign(t.stops[0], { address: 'Musterweg 3 Zufahrt über den Hof, bitte klopfen', plz: '5999', city: 'Musterdorf' });
    t.stops[1].address = 'Sonnhang';
    App.store.setState({ tour: t }); App.actions.go('pruefen');
  }); await page.waitForTimeout(400);
  await step('Prüfen: Straße und Zusatz getrennt, „Hausnummer fehlt“', async () => {
    const r0 = await txt('ol.list > li:nth-child(1)'), r1 = await txt('ol.list > li:nth-child(2)');
    if (!/^.*Musterweg 3\n/m.test(r0) || !/Zufahrt über den Hof, bitte klopfen/.test(r0)) throw new Error(r0);
    if (/Hausnummer fehlt/.test(r0) || !/Hausnummer fehlt/.test(r1)) throw new Error('Chip: ' + r0 + ' | ' + r1);
  });
  await step('Bearbeiten zeigt, was das Navi bekommt', async () => {
    await page.locator('ol.list > li:nth-child(1) .item').click(); await page.waitForSelector('#edit-navtarget', { timeout: 3000 });
    const t = await txt('#edit-navtarget');
    if (!/Navi bekommt: Musterweg 3, 5999$/.test(t.trim())) throw new Error(t);
    await page.locator('[role=dialog] button[aria-label="Schließen"]').first().click(); await page.waitForTimeout(300);
  });
  await step('Fahren: Stoppkarte trennt den Zusatz, Link ohne Zusatz', async () => {
    await page.evaluate(() => { const A = App.actions; A.setPhase('packen'); A.startDriving(); A.go('fahren'); }); await page.waitForTimeout(500);
    const a = (await txt('#stop-address')).trim(), x = (await txt('#stop-addr-extra')).trim();
    if (a !== 'Musterweg 3' || x !== 'Zufahrt über den Hof, bitte klopfen') throw new Error(a + ' | ' + x);
    const href = await page.evaluate(() => App.sel.navUrl(App.store.getState(), App.sel.currentStop(App.store.getState().tour)));
    if (!/Musterweg%203%2C%205999%2C%20%C3%96sterreich/.test(href) || /Zufahrt|klopfen|Musterdorf/.test(href)) throw new Error(href);
  });
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Adresse mit Zusatz: Navigation nur Straße und Hausnummer` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

// ---- PDF direkt lesen: echte Dateieingabe, ohne Claude-Aufruf ----
{
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, false, mock ? { seed: SEED } : {});
  const { step, click, expect } = stepper(page, errs);
  const FIX = path.join(HERE, 'fixtures');
  await click('Liste einlesen', '#read'); await expect('einlesen');
  const claudeCalls = () => page.evaluate(() => globalThis.__mockClaude ? __mockClaude.calls.length : 0);
  const body = () => page.evaluate(() => document.getElementById('app').innerText);
  await step('Oberfläche Einlesen', async () => {
    const t = await body();
    if (!/PDFs liest die App direkt auf dem Handy/.test(t)) throw new Error('Hinweis zu PDF fehlt');
    const cam = await page.locator('#file-cam').count();
    if (mock && !cam) throw new Error('Mit Claude fehlt die Kamera');
    if (!mock && cam) throw new Error('Ohne Claude sollte es keine Kamera geben');
    if (!(await page.locator('#file-any').count())) throw new Error('PDF-Auswahl fehlt');
  });
  const c0 = await claudeCalls();
  await page.setInputFiles('#file-any', path.join(FIX, 'beispiel-liste.pdf'));
  await step('Seiten erscheinen', async () => { await page.waitForFunction(() => App.store.getState().import.pages.length === 5, null, { timeout: 20000 }); });
  await click('Auslesen', '#import-run');
  await step('Prüfen mit Tour', async () => { await page.waitForFunction(() => App.store.getState().screen === 'pruefen' && App.store.getState().tour, null, { timeout: 20000 }); });
  await step('Tour stimmt', async () => {
    const r = await page.evaluate(() => { const t = App.store.getState().tour; return { n: t.stops.length, by: t.readBy, sample: t.sample, ok: App.model.totalsCheck(t).ok, pcs: App.model.tourPieces(t), nos: t.stops.map(x => x.no).join(',') }; });
    if (r.n !== 35) throw new Error('Stopps: ' + r.n);
    if (r.by !== 'pdf') throw new Error('readBy: ' + r.by);
    if (r.sample) throw new Error('als Beispiel markiert');
    if (!r.ok) throw new Error('Summen stimmen nicht');
    if (r.pcs !== 211) throw new Error('Stück: ' + r.pcs);
    if (r.nos !== Array.from({ length: 35 }, (_, i) => i + 1).join(',')) throw new Error('Nummern');
    await page.waitForTimeout(200);
    const t = await body();
    if (!/aus PDF gelesen/.test(t)) throw new Error('Chip „aus PDF gelesen“ fehlt');
    if (!/Stückzahl stimmt/.test(t)) throw new Error('Chip „Stückzahl stimmt“ fehlt');
    if (/Summen stimmen/.test(t)) throw new Error('grüne Notiz trotz Chip');
    if (!/35 Stopps/.test(t)) throw new Error('Kopfzeile ohne 35 Stopps');
  });
  if ((await claudeCalls()) !== c0) errs.push('Claude wurde für ein lesbares PDF aufgerufen');
  // PDF ohne Textebene: ohne Claude erscheint ein Fehlertext, mit Claude geht es zum Ersatzweg
  await page.evaluate(() => App.actions.discardTour()); await page.evaluate(() => App.actions.go('einlesen')); await page.waitForTimeout(200);
  await page.setInputFiles('#file-any', path.join(FIX, 'ohne-text.pdf'));
  await step('Seite erscheint', async () => { await page.waitForFunction(() => App.store.getState().import.pages.length === 1, null, { timeout: 20000 }); });
  await click('Auslesen (ohne Text)', '#import-run');
  if (!mock) {
    await step('Fehlertext ohne Claude', async () => {
      await page.waitForFunction(() => /kein Text/.test(App.store.getState().import.error), null, { timeout: 15000 });
      if ((await page.evaluate(() => App.store.getState().screen)) !== 'einlesen') throw new Error('Bildschirm gewechselt');
    });
  } else {
    await step('Claude als Ersatzweg', async () => {
      await page.waitForFunction(() => __mockClaude.calls.length > 0, null, { timeout: 15000 });
    });
  }
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} PDF lesen ohne Claude${mock ? ' (mit Claude-Ersatz: kein Aufruf, Ersatzweg bei Scan)' : ''}` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

// ---- Stufe „view“: nur lesen ----
if (mock) {
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, true, { level: 'view', seed: SEED });
  const { step, click, expect, text } = stepper(page, errs);
  await step('kein Admin-Zugang', async () => {
    if (await page.locator('#modebar').count()) throw new Error('Umschalter sichtbar');
    if (await page.locator('#start-admin').count()) throw new Error('Admin-Knopf auf der Startseite sichtbar');
    await page.locator('#menu').click(); await page.waitForTimeout(250);
    if (await page.locator('#menu-admin').count()) throw new Error('Menüpunkt Admin sichtbar');
    if (!(await page.locator('#menu-fahrtenbuch').count()) || !(await page.locator('#menu-settings').count())) throw new Error('Menüpunkte fehlen');
    if ((await page.locator('#menu-produkte').count()) || (await page.locator('#menu-hilfen').count())) throw new Error('Menüpunkte Produkte/Kundenkartei sind noch da');
    await page.locator('[role=dialog] button[aria-label="Schließen"]').click();
    const un = await page.evaluate(() => { const A = App.actions; const r = A.adminLogin('Test', 'Test'); A.go('admin'); return [r, App.store.getState().adminUnlocked]; });
    if (un[0] !== false || un[1] !== false) throw new Error('Nicht-Admin konnte sich anmelden: ' + un);
    await page.waitForTimeout(200);
  });
  await expect('start');
  await click('Beispiel laden', 'button:has-text("Beispiel-Tour laden")');
  await page.evaluate(() => { App.actions.setPhase('fahren'); App.actions.go('fahren'); }); await page.waitForTimeout(300);
  await step('Zugangshilfe beim Stopp, kein Bearbeiten', async () => {
    const k = await page.evaluate(() => App.sel.currentStop(App.store.getState().tour).helpKey);
    await page.evaluate(async k => { await App.actions.saveHelp(k, { text: 'Hintere Tür', code: '4711' }); }, k); await page.waitForTimeout(400);
    const h = await text('.stopcard .help');
    if (!/Hintere Tür/.test(h) || !/Code 4711/.test(h)) throw new Error('Zugangshilfe nicht sichtbar: ' + h);
    if (await page.locator('#help-edit').count()) throw new Error('„Hilfe bearbeiten“ sichtbar');
    const w = await page.evaluate(() => __mockClaude.writes.length);
    if (w !== 0) throw new Error('Schreibvorgänge: ' + w);
  });
  await step('Produkte lesbar, kein Bearbeiten', async () => {
    await page.evaluate(() => App.actions.go('produkte')); await page.waitForTimeout(300);
    if (await page.locator('#prod-add').count()) throw new Error('Hinzufügen sichtbar');
    await page.locator('.ptile').first().click(); await page.waitForTimeout(250);
    if (await page.locator('#prod-name').count()) throw new Error('Editor sichtbar');
  });
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Stufe view (nur lesen)` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

// ---- Stufe „owner“: Produkt, Kartei, Zentral, Meldung ----
if (mock) {
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, true, { level: 'owner' });
  const { step, click, expect, text, st } = stepper(page, errs);
  const wrote = re => page.evaluate(s => __mockClaude.writes.some(w => new RegExp(s).test(w.path)), re.source);
  await step('Admin-Knopf nur auf der Startseite', async () => {
    await page.waitForSelector('#start-admin', { timeout: 3000 });
    if (await page.locator('#modebar').count()) throw new Error('alter Umschalter sichtbar');
    await page.locator('#menu').click(); await page.waitForTimeout(250);
    if (await page.locator('#menu-admin').count()) throw new Error('Menüpunkt Admin sichtbar');
    await page.locator('[role=dialog] button[aria-label="Schließen"]').click(); await page.waitForTimeout(200);
    for (const sc of ['einlesen', 'einstellungen', 'fahrtenbuch', 'hilfen', 'produkte']) {
      await page.evaluate(sc => App.actions.go(sc), sc); await page.waitForTimeout(150);
      if (await page.locator('#start-admin').count()) throw new Error('Admin-Knopf auf ' + sc);
      if (await page.locator('#modebar').count()) throw new Error('Umschalter auf ' + sc);
    }
    await page.evaluate(async () => { await App.actions.loadSampleTour(); App.actions.setPhase('packen'); App.actions.go('packen'); }); await page.waitForTimeout(300);
    if (await page.locator('#start-admin').count()) throw new Error('Admin-Knopf auf packen');
    await page.evaluate(() => { App.actions.startDriving(); }); await page.waitForTimeout(300);
    if (await page.locator('#start-admin, #modebar').count()) throw new Error('Admin-Knopf/Umschalter beim Fahren');
    await page.evaluate(async () => { await App.actions.discardTour(); App.actions.go('start'); }); await page.waitForTimeout(300);
  });
  await step('Gesperrt: go(admin) bleibt auf Start', async () => {
    await page.evaluate(() => App.actions.go('admin')); await page.waitForTimeout(150);
    if ((await st()).screen !== 'start') throw new Error('Admin-Bereich ohne Anmeldung');
  });
  // In der Fahrer-Ansicht sieht auch der Admin nur, was jeder Fahrer sieht
  await step('Fahrer-Ansicht ohne Admin-Funktionen', async () => {
    await page.evaluate(() => App.actions.go('produkte')); await page.waitForTimeout(300);
    if (await page.locator('#prod-add').count()) throw new Error('„Produkt hinzufügen“ in der Fahrer-Ansicht');
    if (await page.locator('#prod-sort').count()) throw new Error('Sortierung nach Foto in der Fahrer-Ansicht');
    await page.evaluate(() => App.actions.go('hilfen')); await page.waitForTimeout(300);
    if (await page.locator('#kartei-new').count()) throw new Error('„Neue Adresse“ in der Fahrer-Ansicht');
    await page.evaluate(async () => { await App.actions.loadSampleTour(); App.actions.setPhase('packen'); App.actions.go('packen'); }); await page.waitForTimeout(400);
    if (await page.locator('.pthumb.add').count()) throw new Error('Kamera-Knopf in der Packliste');
    await page.evaluate(async () => { await App.actions.discardTour(); App.actions.go('start'); }); await page.waitForTimeout(300);
  });
  await step('Anmeldung über die Oberfläche', async () => {
    await page.locator('#start-admin').click(); await page.waitForSelector('#admin-user', { timeout: 3000 });
    await page.fill('#admin-user', 'Test'); await page.fill('#admin-pass', 'falsch');
    await page.locator('#admin-login').click(); await page.waitForTimeout(200);
    if (!(await page.locator('[role=dialog] [role=alert]:has-text("Benutzer oder Passwort stimmt nicht.")').count())) throw new Error('Fehlertext fehlt');
    if ((await st()).screen !== 'start' || await page.evaluate(() => App.store.getState().adminUnlocked)) throw new Error('trotz falschem Passwort entsperrt');
    await page.fill('#admin-pass', 'Test'); await page.locator('#admin-pass').press('Enter'); await page.waitForTimeout(300);
    if (await page.locator('[role=dialog]').count()) throw new Error('Anmeldefenster bleibt offen');
  });
  await expect('admin');
  await step('Im Admin-Bereich: kein Umschalter, Abmelden da', async () => {
    if (await page.locator('#modebar').count()) throw new Error('Umschalter sichtbar');
    if (await page.locator('#start-admin').count()) throw new Error('Admin-Knopf im Admin-Bereich');
    if (!(await page.locator('#admin-logout').count())) throw new Error('Abmelden fehlt');
    await page.locator('#back').click(); await page.waitForTimeout(200);
    if ((await st()).screen !== 'start' || !(await page.evaluate(() => App.store.getState().adminUnlocked))) throw new Error('Zurück sperrt oder bleibt im Admin-Bereich');
    await page.locator('#start-admin').click(); await page.waitForTimeout(200);
    if (await page.locator('#admin-user').count()) throw new Error('entsperrt, aber Anmeldung wieder gefragt');
  });
  await expect('admin');
  await step('Abmelden sperrt', async () => {
    await page.locator('#admin-logout').click(); await page.waitForTimeout(200);
    if ((await st()).screen !== 'start' || await page.evaluate(() => App.store.getState().adminUnlocked)) throw new Error('Abmelden sperrt nicht');
    await page.evaluate(() => App.actions.go('admin')); await page.waitForTimeout(150);
    if ((await st()).screen !== 'start') throw new Error('gesperrt, aber Admin-Bereich offen');
    await page.locator('#start-admin').click(); await page.fill('#admin-user', ' test '); await page.fill('#admin-pass', 'TEST'); await page.locator('#admin-login').click(); await page.waitForTimeout(300);
  });
  await expect('admin');
  await click('Tab Produkte', '.seg.tabs button:has-text("Produkte")');
  await click('Produkt hinzufügen', '#prod-add');
  await step('Produkt anlegen', async () => {
    await page.fill('#newprod-name', 'Testbrot'); await page.locator('[role=dialog] button:has-text("Weiter")').click();
    await page.waitForSelector('#prod-file', { timeout: 3000 });
    await page.setInputFiles('#prod-file', { name: 'brot.png', mimeType: 'image/png', buffer: makePng() });
    await page.waitForFunction(() => { const p = App.store.getState().products.testbrot; return p && p.photos.length === 1 && p.thumb; }, null, { timeout: 8000 });
    await page.fill('#prod-text', 'Rundes Testbrot'); await page.locator('[role=dialog] button:has-text("Speichern")').click(); await page.waitForTimeout(500);
    if (!(await wrote(/produkte\/testbrot/))) throw new Error('nichts nach produkte geschrieben');
    const p = await page.evaluate(() => App.store.getState().products.testbrot);
    if (p.text !== 'Rundes Testbrot') throw new Error('Text fehlt');
    if (!/Testbrot/.test(await text('.pgrid'))) throw new Error('Kachel fehlt');
  });
  await click('Tab Kartei', '.seg.tabs button:has-text("Kartei")');
  await click('Neue Adresse', '#kartei-new');
  await step('Karteieintrag', async () => {
    await page.fill('#na-address', 'Testweg 5'); await page.fill('#na-plz', '5300'); await page.fill('#na-city', 'Hallwang'); await page.fill('#na-name', 'Test, Tina');
    await page.locator('[role=dialog] button:has-text("Weiter")').click();
    await page.waitForSelector('#help-text', { timeout: 3000 });
    if (!(await page.locator('#help-kname').count())) throw new Error('Namensfeld für Admins fehlt');
    await page.fill('#help-text', 'Klingel links'); await page.locator('[role=dialog] button:has-text("Speichern")').click(); await page.waitForTimeout(500);
    if (!(await wrote(/hilfen\//))) throw new Error('nichts nach hilfen geschrieben');
    if (!/Testweg 5/.test(await text('main'))) throw new Error('Eintrag fehlt in der Liste');
  });
  await step('Video bei Zugangshilfe', async () => {
    await page.waitForTimeout(400);
    await page.locator('.list .item', { hasText: 'Testweg 5' }).first().click();
    await page.waitForSelector('#help-video', { state: 'attached', timeout: 4000 });
    if (!/Videos \(0 von 3\)/.test(await text('[role=dialog]'))) throw new Error('Abschnitt Videos fehlt');
    await page.setInputFiles('#help-video', { name: 'einfahrt.mp4', mimeType: 'video/mp4', buffer: Buffer.from('fakevideo') });
    await page.waitForFunction(() => /Videos \(1 von 3\)/.test((document.querySelector('[role=dialog]') || {}).innerText || ''), null, { timeout: 5000 });
    if (!/Video 1 · 0 MB/.test(await text('[role=dialog]'))) throw new Error('Listenzeile: ' + await text('#help-videos'));
    await page.locator('[role=dialog] button:has-text("Speichern")').click(); await page.waitForTimeout(400);
    if (!/1 Video/.test(await text('main'))) throw new Error('Video fehlt in der Kartei-Zeile');
    const v = await page.evaluate(() => { const h = App.store.getState().helps.testweg55300; return h && h.videos; });
    if (!v || v.length !== 1 || v[0].url !== '/_blob/' + v[0].id) throw new Error('Zustand: ' + JSON.stringify(v));
    await page.evaluate(() => { const M = App.model; App.store.setState({ tour: M.newTour({ title: 'Videotour', stops: [{ no: 1, address: 'Testweg 5', plz: '5300', city: 'Hallwang', name: 'Test, Tina', items: [{ name: 'Semmel', qty: 1 }] }] }), screen: 'fahren' }); });
    await page.waitForSelector('button:has-text("Video ansehen")', { timeout: 4000 });
    await page.locator('button:has-text("Video ansehen")').click();
    await page.waitForSelector('[role=dialog] video', { state: 'attached', timeout: 3000 });
    // src setzt ein Effekt nach dem Zeichnen: kurz warten statt sofort prüfen
    await page.waitForFunction(() => { const v = document.querySelector('[role=dialog] video'); return v && (v.getAttribute('src') || '').startsWith('/_blob/'); }, null, { timeout: 3000 }).catch(() => { throw new Error('src nicht gesetzt'); });
    await page.locator('[role=dialog] .ib[aria-label="Schließen"]').click(); await page.waitForTimeout(200);
    if (await page.locator('video').count()) throw new Error('Video nach dem Schließen noch da');
    await page.evaluate(async () => { await App.actions.discardTour(); App.actions.adminLogin('Test', 'Test'); App.actions.go('admin'); }); await page.waitForTimeout(300);
  });
  await step('Video verkleinern (erzwungen, echter Browser)', async () => {
    await page.locator('.list .item', { hasText: 'Testweg 5' }).first().click();
    await page.waitForSelector('#help-video', { state: 'attached', timeout: 4000 });
    await page.evaluate(() => {
      const V = App.platform.videos, orig = V.prepare;
      V._limits = { forceConvert: true }; window.__prog = [];
      V.prepare = async (f, o) => {
        const r = await orig(f, { ...o, onProgress: x => { window.__prog.push(x); o && o.onProgress && o.onProgress(x); } });
        window.__prep = { ok: r.ok, reason: r.reason, type: r.type, size: r.blob && r.blob.size, converted: r.converted };
        if (r.blob) window.__url = URL.createObjectURL(r.blob);
        return r;
      };
    });
    await page.setInputFiles('#help-video', path.join(HERE, 'fixtures', 'clip.webm'));
    await page.waitForFunction(() => window.__prep, null, { timeout: 30000 });
    const prep = await page.evaluate(() => window.__prep);
    if (!prep.ok) throw new Error('Umwandlung fehlgeschlagen: ' + JSON.stringify(prep) + (prep.reason === 'no_convert' || prep.reason === 'convert' ? ' (Chromium kann nicht aufnehmen/dekodieren?)' : ''));
    if (!prep.converted || !/^video\/(mp4|webm)$/.test(prep.type) || !(prep.size > 0)) throw new Error('Ergebnis: ' + JSON.stringify(prep));
    const prog = await page.evaluate(() => window.__prog);
    if (prog.length < 2 || !prog.some(p => p > 0) || prog[prog.length - 1] !== 1) throw new Error('Fortschritt: ' + JSON.stringify(prog));
    await page.waitForFunction(() => /Videos \(2 von 3\)/.test((document.querySelector('[role=dialog]') || {}).innerText || ''), null, { timeout: 8000 });
    const d = await page.evaluate(() => new Promise(res => { const v = document.createElement('video'); v.preload = 'metadata'; v.onloadedmetadata = () => { if (isFinite(v.duration)) res(v.duration); else { v.ontimeupdate = () => { if (isFinite(v.duration)) res(v.duration); }; v.currentTime = 1e101; } }; v.onerror = () => res(-1); v.src = window.__url; }));
    const src = 3;
    // WebM-Aufnahmen aus MediaRecorder tragen oft keine Dauer im Kopf; der Test springt ans Ende, um sie zu ermitteln
    if (!isFinite(d) || d < 0 || Math.abs(d - src) > 0.7) throw new Error('Dauer ' + d + ' statt ca. ' + src);
    console.log('   Umwandlung: Quelle ' + fs.statSync(path.join(HERE, 'fixtures', 'clip.webm')).size + ' B / 3 s -> ' + prep.size + ' B (' + prep.type + '), Dauer ' + d + ' s, Fortschritt ' + prog.length + 'x');
    await page.evaluate(() => { App.platform.videos._limits = {}; });
    await page.locator('[role=dialog] button:has-text("Abbrechen")').first().click(); await page.waitForTimeout(300);
  });
  await click('Tab Zentral', '.seg.tabs button:has-text("Zentral")');
  await step('Zentral speichern', async () => {
    await page.fill('#z-label', 'Testbäckerei'); await page.fill('#z-address', 'Musterweg 3, 5300 Hallwang'); await page.fill('#z-pp', '0,60'); await page.fill('#z-min', '35'); await page.fill('#z-wa', '+43 660 0000000');
    const w0 = await page.evaluate(() => __mockClaude.writes.length);
    await page.locator('#z-save').click(); await page.waitForTimeout(600);
    const c = await page.evaluate(() => ({ c: App.store.getState().central, w: __mockClaude.writes.length }));
    if (!c.c || c.c.pay.perPiece !== 0.6 || c.c.pay.minPerTour !== 35 || c.c.contact.whatsapp !== '+43 660 0000000') throw new Error('central: ' + JSON.stringify(c.c));
    if (c.w - w0 !== 1) throw new Error('Schreibvorgänge je Speichern: ' + (c.w - w0));
    if (!(await wrote(/config\/app/))) throw new Error('config/app fehlt');
    if (!/Zentral gespeichert/.test(await text('main'))) throw new Error('Rückmeldung fehlt');
  });
  // Problem melden, im Admin-Bereich sehen, erledigen
  await step('Melden', async () => {
    await page.evaluate(async () => { await App.actions.loadSampleTour(); App.actions.startDriving(); }); await page.waitForTimeout(400);
    await page.locator('#problem').click(); await page.waitForTimeout(200);
    await page.locator('[role=dialog] button:has-text("Adresse nicht gefunden")').click();
    await page.fill('#report-text', 'Hausnummer fehlt am Tor');
    await page.locator('#report-send-nd').click(); await page.waitForTimeout(700);
    if (!/Stopp \d+: gemeldet/.test(await text('.toasts'))) throw new Error('Hinweis: ' + await text('.toasts'));
  });
  await step('Meldung im Admin', async () => {
    await page.evaluate(() => { App.actions.go('start'); }); await page.waitForTimeout(300);
    const badge = await text('#start-admin'); if (!/1/.test(badge)) throw new Error('Zahl am Admin-Knopf fehlt: ' + badge);
    if (!/1 offene Meldungen/.test(await page.locator('#start-admin .badge').getAttribute('aria-label'))) throw new Error('aria-label am Badge');
    await page.locator('#start-admin').click(); await page.evaluate(() => App.actions.setAdminTab('meldungen')); await page.waitForTimeout(400);
    const card = page.locator('.report', { hasText: 'Adresse nicht gefunden' });
    await card.waitFor({ timeout: 4000 });
    if (!/Beispiel-Tour/.test(await card.innerText())) throw new Error('Chip Beispiel-Tour fehlt');
    const ct = await card.innerText();
    if (!/Problem/.test(ct) || !/nicht zugestellt/.test(ct) || !/Hausnummer fehlt am Tor/.test(ct)) throw new Error('Karte: ' + ct);
    if (await card.locator('button:has-text("Hilfe anlegen")').count()) throw new Error('alter Knopf „Hilfe anlegen“');
    await card.locator('[data-act=adopt]').click();
    await page.waitForSelector('#help-text', { timeout: 4000 });
    if (!/Adresse nicht gefunden: Hausnummer fehlt am Tor/.test(await page.inputValue('#help-text'))) throw new Error('Text nicht übernommen: ' + await page.inputValue('#help-text'));
    await page.locator('[role=dialog] button:has-text("Speichern")').click(); await page.waitForTimeout(400);
    await page.waitForFunction(() => App.store.getState().reports.some(r => r.reason === 'Adresse nicht gefunden' && r.status === 'erledigt'), null, { timeout: 4000 });
    await page.locator('#rep-filter').click(); await page.waitForTimeout(200);
    if (!/erledigt/.test(await text('main'))) throw new Error('erledigt nicht sichtbar');
  });
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Stufe owner (Produkt, Kartei, Zentral, Meldung)` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

// ---- Stufe „owner“: Touren anlegen, Tour einlesen, Tagesübersicht ----
if (mock) {
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, true, { level: 'owner' });
  const { step, click, expect, text } = stepper(page, errs);
  const FIX = path.join(HERE, 'fixtures');
  const board = () => text('#board');
  const rowOf = n => page.locator('#board .trow', { hasText: n });
  await page.evaluate(() => { App.actions.adminLogin('Test', 'Test'); App.actions.go('admin'); App.actions.setAdminTab('zentral'); }); await page.waitForTimeout(300);
  await step('Zwei Touren anlegen', async () => {
    await page.locator('#tour-add').click(); await page.locator('#tour-add').click(); await page.waitForTimeout(150);
    const names = page.locator('.tedit-name');
    if ((await names.count()) !== 2) throw new Error('Zeilen: ' + await names.count());
    await names.nth(0).fill('3. Wallersee Nord'); await names.nth(1).fill('Tour Seeblick');
    // Tour Seeblick fährt nur Montag bis Freitag
    for (const d of [6, 0]) await page.locator('.tedit li').nth(1).locator('[data-day="' + d + '"]').click();
    await page.fill('#tl-alarm', '23:59'); // spät, damit die Tour vor der Alarmzeit „fehlt“ noch nicht rot ist
    const w0 = await page.evaluate(() => __mockClaude.writes.length);
    await page.locator('#tl-save').click(); await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ d: __mockClaude.db._docs.get('config/touren'), w: __mockClaude.writes.length }));
    if (!r.d || r.d.list.length !== 2 || r.d.list[0].key !== '3wallerseenord' || r.d.alarm !== '23:59') throw new Error('config/touren: ' + JSON.stringify(r.d));
    if (r.d.list[1].days.join() !== '1,2,3,4,5') throw new Error('Tage: ' + r.d.list[1].days);
    if (r.w - w0 !== 1) throw new Error('Schreibvorgänge je Speichern: ' + (r.w - w0));
    if (!/Touren zentral gespeichert/.test(await text('main'))) throw new Error('Rückmeldung fehlt');
  });
  await click('Tab Heute', '.seg.tabs button:has-text("Heute")');
  await step('Board vor dem Einlesen', async () => {
    await page.waitForSelector('#board .trow', { timeout: 3000 });
    const b = await board();
    if (!/3\. Wallersee Nord/.test(b) || !/Tour Seeblick/.test(b) || !/noch nicht eingecheckt/.test(b)) throw new Error(b);
    if (!/Hier erscheinen nur Touren von Fahrern/.test(await text('main'))) throw new Error('Hinweiszeile fehlt');
  });
  // Heute: Tour bearbeiten (Bearbeiten-Knopf, Blatt, Speichern, Entfernen), Stammfahrer bleibt erhalten
  const exactBtn = n => page.getByRole('button', { name: n, exact: true });
  const touren = () => page.evaluate(() => __mockClaude.db._docs.get('config/touren'));
  await step('Heute: Tour bearbeiten, Wochentag, Stammfahrer bleibt', async () => {
    await page.evaluate(() => App.actions.saveTourList({ list: [{ name: '3. Wallersee Nord', days: [0, 1, 2, 3, 4, 5, 6], driver: { 1: 'f_x', 2: 'f_x' } }, { name: 'Tour Seeblick', days: [1, 2, 3, 4, 5], driver: { 1: 'f_x' } }] }));
    await page.waitForTimeout(400);
    const r = rowOf('Tour Seeblick');
    await r.locator('[data-act="tour-edit"]').click(); await page.waitForSelector('#te-save', { timeout: 3000 });
    if (!/Der Name muss so heißen/.test(await text('.sheet'))) throw new Error('Hinweis fehlt');
    const sw = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    if (sw) throw new Error('Blatt: horizontales Scrollen');
    await page.locator('.sheet [data-day="6"]').click();
    await page.fill('#te-name', 'Tour Seeblick 2'); await page.waitForTimeout(100);
    if (!/gilt die Tour als neue Tour/.test(await text('.sheet'))) throw new Error('Umbenennen-Hinweis fehlt');
    await page.fill('#te-name', 'Tour Seeblick'); await page.waitForTimeout(100);
    if (/gilt die Tour als neue Tour/.test(await text('.sheet'))) throw new Error('Umbenennen-Hinweis bleibt');
    await page.fill('#te-name', '3. Wallersee Nord'); await page.locator('#te-save').click(); await page.waitForTimeout(200);
    if (!/gibt es schon/.test(await text('.sheet'))) throw new Error('Namenskonflikt nicht gemeldet');
    await page.fill('#te-name', 'Tour Seeblick'); await page.locator('#te-save').click(); await page.waitForTimeout(500);
    const d = await touren();
    const e = d.list.find(t => t.key === 'tourseeblick');
    if (!e || e.days.join() !== '1,2,3,4,5,6' || !e.driver || e.driver[1] !== 'f_x') throw new Error('config/touren: ' + JSON.stringify(d));
    if (d.list.find(t => t.key === '3wallerseenord').driver[2] !== 'f_x') throw new Error('Stammfahrer der anderen Tour weg');
    if (await page.locator('#te-save').count()) throw new Error('Blatt noch offen');
  });
  await step('Heute: Tour aus der Liste entfernen', async () => {
    await rowOf('Tour Seeblick').locator('[data-act="tour-edit"]').click(); await page.waitForSelector('#te-remove', { timeout: 3000 });
    await page.locator('#te-remove').click(); await page.waitForTimeout(200);
    await exactBtn('Entfernen').click(); await page.waitForTimeout(500);
    const d = await touren();
    if (d.list.length !== 1 || d.list[0].key !== '3wallerseenord') throw new Error('config/touren: ' + JSON.stringify(d));
    // Zustand für die folgenden Schritte wiederherstellen (ohne Stammfahrer)
    await page.evaluate(() => App.actions.saveTourList({ list: [{ name: '3. Wallersee Nord', days: [0, 1, 2, 3, 4, 5, 6], driver: {} }, { name: 'Tour Seeblick', days: [1, 2, 3, 4, 5], driver: {} }] }));
    await page.waitForTimeout(400);
    if ((await touren()).list.length !== 2) throw new Error('Liste nicht wiederhergestellt');
  });
  // das fiktive PDF laden: Tourname im Kopf = Name in der Liste
  await page.evaluate(() => { App.actions.go('einlesen'); }); await page.waitForTimeout(250);
  await page.setInputFiles('#file-any', path.join(FIX, 'beispiel-liste.pdf'));
  await step('Seiten', async () => { await page.waitForFunction(() => App.store.getState().import.pages.length === 5, null, { timeout: 20000 }); });
  await click('Auslesen', '#import-run');
  await step('Tour da', async () => { await page.waitForFunction(() => App.store.getState().tour && App.store.getState().tour.title === '3. Wallersee Nord', null, { timeout: 20000 }); });
  await step('Status da geschrieben', async () => {
    await page.waitForFunction(() => [...__mockClaude.db._docs.keys()].some(k => /^status\//.test(k)), null, { timeout: 4000 });
    const d = await page.evaluate(() => { const k = [...__mockClaude.db._docs.keys()].find(k => /^status\//.test(k)); return [k, __mockClaude.db._docs.get(k)]; });
    if (d[1].phase !== 'da' || d[1].total !== 35 || d[1].tourKey !== '3wallerseenord') throw new Error(JSON.stringify(d));
    if (/Hinterleitner|Birkenweg/.test(JSON.stringify(d[1]))) throw new Error('Kundendaten im Status');
  });
  await page.evaluate(() => { App.actions.adminLogin('Test', 'Test'); App.actions.go('admin'); App.actions.setAdminTab('heute'); }); await page.waitForTimeout(500);
  await step('Board: da', async () => {
    const r = rowOf('3. Wallersee Nord');
    if (!/eingecheckt/.test(await r.locator('.chip').last().innerText())) throw new Error('Chip: ' + await r.innerText());
    if (!/eingecheckt seit \d\d:\d\d/.test(await r.innerText())) throw new Error('Zeile: ' + await r.innerText());
    if (!/1 von 2 Touren eingecheckt/.test(await board())) throw new Error('Zähler: ' + await board());
  });
  await step('Heute: Tagesstand löschen', async () => {
    const r = rowOf('3. Wallersee Nord');
    await r.locator('[data-act="tour-edit"]').click(); await page.waitForSelector('#te-status-del', { timeout: 3000 });
    if (!/Tagesstand am \d\d\.\d\d\./.test(await text('.sheet'))) throw new Error('Abschnitt fehlt');
    await page.locator('#te-status-del').click(); await page.waitForTimeout(200);
    await exactBtn('Löschen').click(); await page.waitForTimeout(700);
    const left = await page.evaluate(() => [...__mockClaude.db._docs.keys()].filter(k => /^status\//.test(k)));
    if (left.length) throw new Error('Tagesstand noch da: ' + left);
    if (await page.locator('#te-status-del').count()) throw new Error('Blatt noch offen');
    if (!/noch nicht eingecheckt/.test(await r.innerText())) throw new Error('Zeile: ' + await r.innerText());
  });
  // fahren und einen Stopp abhaken
  await page.evaluate(() => { const A = App.actions; A.setPhase('packen'); A.startDriving(); }); await page.waitForTimeout(400);
  await page.evaluate(() => { const A = App.actions; A.markDone(App.sel.currentStop(App.store.getState().tour).id); }); await page.waitForTimeout(400);
  await page.evaluate(() => { App.actions.adminLogin('Test', 'Test'); App.actions.go('admin'); }); await page.waitForTimeout(500);
  await step('Board: unterwegs', async () => {
    const r = rowOf('3. Wallersee Nord');
    const t = await r.innerText();
    if (!/unterwegs · Stopp 2 von 35/.test(t)) throw new Error('Zeile: ' + t);
    const pb = await r.locator('.progress').getAttribute('aria-valuenow');
    if (+pb !== 3) throw new Error('Balken ' + pb);
  });
  await step('Tag wechseln', async () => {
    await page.locator('#day-prev').click(); await page.waitForTimeout(400);
    if (!/Gestern, /.test(await text('#day-label'))) throw new Error(await text('#day-label'));
    if (/unterwegs/.test(await board())) throw new Error('Stand von heute am Vortag sichtbar');
    await page.locator('#day-today').click(); await page.waitForTimeout(400);
    if (!/unterwegs · Stopp 2 von 35/.test(await board())) throw new Error('Heute: ' + await board());
  });
  await step('Unbekannte Tour aufnehmen', async () => {
    await page.evaluate(() => { App.actions.saveTourList({ list: [{ name: 'Tour Seeblick' }] }); }); await page.waitForTimeout(500);
    const r = rowOf('3. Wallersee Nord');
    if (!/nicht in der Liste/.test(await r.innerText())) throw new Error(await r.innerText());
    await r.locator('[data-act=add-tour]').click(); await page.waitForTimeout(500);
    if (/nicht in der Liste/.test(await board())) throw new Error('bleibt unbekannt');
  });
  const m = await metrics(page);
  if (m.sw > m.cw + 1) errs.push('horizontales Scrollen');
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Stufe owner: Touren, Einlesen, Tagesübersicht (da, unterwegs, Tagwechsel)` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

// ---- Admin 1 (Oberfläche): Fahrer, Einteilung, Liste hochladen, Übergabe, Reklamation, Abrechnung ----
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const TODAY = iso(new Date()), YM = TODAY.slice(0, 7), WDAY = new Date().getDay();
const PREV_YM = iso(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)).slice(0, 7);
const ALLDAYS = [0, 1, 2, 3, 4, 5, 6];
const A1_CENTRAL = { start: { label: '', address: '' }, pay: { perPiece: 0.5, minPerTour: 0 }, contact: { whatsapp: '' }, billing: { feeMonth: 2, penalty: 5, bonus: 3 }, updatedAt: NOW, by: 'Test' };
if (mock) {
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, true, { level: 'owner', seed: {
    'config/app': A1_CENTRAL,
    'config/touren': { list: [{ name: 'Tour Ost', days: ALLDAYS }, { name: '3. Wallersee Nord', days: ALLDAYS }], alarm: '23:59', autoOffer: true, updatedAt: NOW, by: 'Test' },
    'produkte/semmel': { name: 'Semmel', text: '', photos: [], thumb: '', price: 0.4, updatedAt: NOW, by: 'Test' },
    'meldungen/u_rep': { uid: 'u_rep', by: 'Fahrer A', updatedAt: NOW, items: { r1: { at: NOW, date: TODAY, tour: 'Tour Ost', no: 3, label: 'Musterweg 3, 5300 Hallwang', name: 'Muster, Erika', helpKey: '', reason: 'Nicht zugestellt', by: 'Fahrer A', status: 'offen', doneAt: null, delivered: false } } }
  } });
  const { step, click, text } = stepper(page, errs);
  const FIX = path.join(HERE, 'fixtures');
  const doc = k => page.evaluate(k => { const d = __mockClaude.db._docs.get(k); return d ? JSON.parse(JSON.stringify(d)) : null; }, k);
  const rowOf = n => page.locator('#board .trow', { hasText: n });
  const tab = n => page.locator('.seg.tabs button', { hasText: n }).first().click();
  const dlg = '[role=dialog]';
  await page.evaluate(() => { App.actions.adminLogin('Test', 'Test'); App.actions.go('admin'); App.actions.setAdminTab('fahrer'); }); await page.waitForTimeout(500);
  await step('Tabs: Reihenfolge', async () => {
    const t = (await page.locator('.seg.tabs button').allInnerTexts()).map(x => x.replace(/\d+$/, '').trim());
    if (t.join('|') !== 'Heute|Meldungen|Abrechnung|Fahrer|Kartei|Produkte|Zentral') throw new Error(t.join('|'));
  });
  await step('Fahrer anlegen (Stamm und Springer)', async () => {
    await page.locator('#adm-driver-add').click(); await page.fill('#adm-driver-name', 'Fahrer A'); await page.fill('#adm-driver-phone', '+43 660 0000001');
    await page.locator('#adm-driver-save').click(); await page.waitForTimeout(500);
    await page.locator('#adm-driver-add').click(); await page.fill('#adm-driver-name', 'Fahrer B');
    await page.locator(dlg + ' .seg button', { hasText: 'Springer' }).click(); await page.locator('#adm-driver-save').click(); await page.waitForTimeout(500);
    const t = await doc('team/fahrer'), k = await doc('intern/kontakt');
    if (!t || t.list.length !== 2 || t.list[0].name !== 'Fahrer A' || t.list[0].role !== 'stamm' || t.list[1].role !== 'springer') throw new Error('team: ' + JSON.stringify(t));
    if (!k || k.phones[t.list[0].id] !== '+43 660 0000001') throw new Error('Telefon: ' + JSON.stringify(k));
    const lt = await text('#adm-driver-list');
    if (!/Fahrer A/.test(lt) || !/Stamm/.test(lt) || !/Springer/.test(lt) || !/kein Konto/.test(lt) || !/\+43 660 0000001/.test(lt)) throw new Error(lt);
  });
  await step('Anfrage bestätigen', async () => {
    const t = await doc('team/fahrer');
    await page.evaluate(f => App.platform.claims.set('u_neu', { fahrerId: f, name: 'Kollege Test', at: Date.now() }), t.list[1].id);
    await page.waitForSelector('#adm-claims', { timeout: 4000 });
    if (!/Konto ‚Kollege Test‘ möchte ‚Fahrer B‘ sein/.test(await text('#adm-claims'))) throw new Error(await text('#adm-claims'));
    await page.locator('#adm-claims [data-act=claim-yes]').click(); await page.waitForTimeout(600);
    const t2 = await doc('team/fahrer');
    if (t2.list[1].uid !== 'u_neu' || await doc('claims/u_neu')) throw new Error('uid ' + t2.list[1].uid);
    if (!/verknüpft/.test(await text('#adm-driver-list'))) throw new Error('Chip verknüpft fehlt');
    await page.locator('#adm-driver-list [data-id="' + t2.list[1].id + '"]').click(); await page.locator('#adm-driver-unlink').click(); await page.locator(dlg + ' button.danger').last().click(); await page.waitForTimeout(500);
    if ((await doc('team/fahrer')).list[1].uid !== '') throw new Error('Verknüpfung nicht gelöst');
  });
  await step('Stammfahrer einteilen', async () => {
    await page.selectOption('#adm-asg-tourost-' + WDAY, { label: 'Fahrer A' });
    await page.selectOption('#adm-asg-3wallerseenord-' + WDAY, { label: 'Fahrer A' });
    await page.locator('#adm-asg-save').click(); await page.waitForTimeout(500);
    const t = await doc('team/fahrer'), c = await doc('config/touren');
    if (c.list[0].driver[WDAY] !== t.list[0].id || c.list[1].driver[WDAY] !== t.list[0].id) throw new Error(JSON.stringify(c));
    if (c.alarm !== '23:59' || c.list[0].name !== 'Tour Ost' || c.list[0].days.length !== 7) throw new Error('Name/Tage/Alarm verändert: ' + JSON.stringify(c));
    if (!/unter „Heute“ ein/.test(await text('#adm-einteilung'))) throw new Error('Hinweis auf Ausnahmen fehlt');
  });
  await tab('Heute'); await page.waitForTimeout(600);
  await step('Listen hochladen: PDF, Wiederholung, Nicht-PDF', async () => {
    await page.setInputFiles('#adm-list-file', path.join(FIX, 'beispiel-liste.pdf'));
    await page.waitForSelector('#adm-upload-result .upres', { timeout: 25000 });
    let t = await text('#adm-upload-result');
    if (!/beispiel-liste\.pdf/.test(t) || !/abgelegt/.test(t) || !/3\. Wallersee Nord/.test(t)) throw new Error(t);
    const key = await page.evaluate(() => [...__mockClaude.db._docs.keys()].find(k => /^listen\/.*_3wallerseenord$/.test(k)));
    if (!key) throw new Error('kein listen-Dokument');
    await page.setInputFiles('#adm-list-file', path.join(FIX, 'beispiel-liste.pdf')); await page.waitForTimeout(100);
    await page.waitForFunction(() => /ersetzt/.test((document.querySelector('#adm-upload-result') || { innerText: '' }).innerText), null, { timeout: 25000 });
    await page.setInputFiles('#adm-list-file', { name: 'notiz.txt', mimeType: 'text/plain', buffer: Buffer.from('kein PDF') });
    await page.waitForFunction(() => /nicht gelesen/.test((document.querySelector('#adm-upload-result') || { innerText: '' }).innerText), null, { timeout: 8000 });
    t = await text('#adm-upload-result');
    if (!/Das ist kein PDF\./.test(t)) throw new Error(t);
    await page.locator('#adm-upload-result [data-act=up-hide]').click(); await page.waitForTimeout(100);
    if (await page.locator('#adm-upload-result').count()) throw new Error('Ergebnis nicht ausgeblendet');
    const date = key.slice(7, 17);
    await page.evaluate(d => App.actions.setDay(d), date); await page.waitForTimeout(700);
    const r1 = await rowOf('3. Wallersee Nord').innerText(), r2 = await rowOf('Tour Ost').innerText();
    if (!/Liste liegt bereit/.test(r1) || !/Liste fehlt/.test(r2)) throw new Error('Chips: ' + r1 + ' | ' + r2);
    await page.evaluate(() => App.actions.setDay(App.model.todayISO())); await page.waitForTimeout(600);
  });
  await step('Heute: Soll-Fahrer, Telefon, Ausnahme', async () => {
    const r = rowOf('Tour Ost');
    const t = await r.innerText();
    if (!/Fahrer: Fahrer A/.test(t)) throw new Error('Soll-Fahrer: ' + t);
    const call = await r.locator('[data-act=call]').getAttribute('href'), wa = await r.locator('[data-act=wa]').getAttribute('href');
    if (call !== 'tel:+436600000001' || wa !== 'https://wa.me/436600000001') throw new Error(call + ' ' + wa);
    await r.locator('[data-act=plan-edit]').click(); await page.waitForSelector('#adm-exc-driver', { timeout: 3000 });
    await page.selectOption('#adm-exc-driver', { label: 'Fahrer B' }); await page.locator(dlg + ' .seg button', { hasText: 'Urlaub' }).click();
    await page.locator('#adm-exc-save').click(); await page.waitForTimeout(700);
    const tm = await doc('team/fahrer'), e = await doc('einteilung/' + TODAY);
    if (!e || !e.tours.tourost || e.tours.tourost.driver !== tm.list[1].id || e.tours.tourost.reason !== 'urlaub') throw new Error(JSON.stringify(e));
    const t2 = await r.innerText();
    if (!/Fahrer: Fahrer B/.test(t2) || !/Ausnahme: Urlaub/.test(t2)) throw new Error('nach Ausnahme: ' + t2);
    await r.locator('[data-act=plan-edit]').click(); await page.locator('#adm-exc-remove').click(); await page.waitForTimeout(700);
    const e2 = await doc('einteilung/' + TODAY);
    if (e2 && e2.tours && e2.tours.tourost) throw new Error('Ausnahme nicht entfernt');
    if (!/Fahrer: Fahrer A/.test(await r.innerText())) throw new Error('Stammfahrer nicht zurück');
  });
  await step('Heute: ausschreiben, vergeben, Pauschale, zurücknehmen', async () => {
    const r = rowOf('Tour Ost'), id = TODAY + '_tourost';
    await r.locator('[data-act=offer]').click(); await page.waitForTimeout(700);
    let h = await doc('uebergabe/' + id);
    if (!h || h.state !== 'ausgeschrieben' || h.cause !== 'admin' || h.from === '') throw new Error('Übergabe: ' + JSON.stringify(h));
    if (!/ausgeschrieben seit \d\d:\d\d/.test(await r.innerText())) throw new Error('Text: ' + await r.innerText());
    await r.locator('[data-act=assign-open]').click(); await page.waitForSelector('#adm-assign-list', { timeout: 3000 });
    const first = await page.locator('#adm-assign-list li').first().innerText();
    if (!/Fahrer B/.test(first) || !/Springer/.test(first)) throw new Error('Reihenfolge: ' + first);
    await page.locator('#adm-assign-list [data-act=assign]').first().click(); await page.waitForTimeout(800);
    h = await doc('uebergabe/' + id);
    if (h.state !== 'vergeben' || h.toName !== 'Fahrer B') throw new Error('vergeben: ' + JSON.stringify(h));
    if (!/vergeben an Fahrer B um \d\d:\d\d/.test(await r.innerText())) throw new Error('Text: ' + await r.innerText());
    const before = h.penalty;
    await r.locator('[id^=adm-pen-]').click(); await page.waitForTimeout(700);
    if ((await doc('uebergabe/' + id)).penalty === before) throw new Error('Pauschale nicht umgeschaltet');
    if (await r.locator('[id^=adm-pen-]').getAttribute('aria-checked') !== String(!before)) throw new Error('Schalter-Zustand');
    await r.locator('[id^=adm-bon-]').click(); await page.waitForTimeout(500);
    await r.locator('[data-act=hv-cancel]').click(); await page.waitForSelector(dlg, { timeout: 3000 });
    await page.locator(dlg + ' button.primary').click(); await page.waitForTimeout(700);
    if (await doc('uebergabe/' + id)) throw new Error('Übergabe nicht gelöscht');
    if (await r.locator('.hv').count()) throw new Error('Übergabe-Block bleibt');
  });
  await step('Heute: rote Zeile bietet Ausschreiben und Vergeben', async () => {
    await page.evaluate(() => App.actions.saveTourList({ alarm: '00:00' })); await page.waitForTimeout(700);
    const r = rowOf('Tour Ost');
    if (!(await r.evaluate(e => e.classList.contains('late')))) throw new Error('Zeile nicht rot');
    if (!(await r.locator('[data-act=offer]').count()) || !(await r.locator('[data-act=assign-open]').count())) throw new Error('Knöpfe fehlen');
    await page.evaluate(() => App.actions.saveTourList({ alarm: '23:59' })); await page.waitForTimeout(500);
  });
  const m1 = await metrics(page); if (m1.sw > m1.cw + 1) errs.push('Heute: horizontales Scrollen');
  await page.evaluate(() => App.actions.setAdminTab('abrechnung')); await page.waitForTimeout(800);
  await step('Abrechnung: Tour nachtragen', async () => {
    await page.locator('[data-act=rows-toggle]').click(); await page.locator('#adm-row-add').click();
    await page.selectOption('#adm-row-tour', { label: 'Tour Ost' }); await page.selectOption('#adm-row-driver', { label: 'Fahrer A' });
    await page.fill('#adm-row-pieces', '100'); await page.locator('#adm-row-save').click(); await page.waitForTimeout(700);
    const b = await doc('abrechnung/' + YM);
    if (!b || !b.days[TODAY + '_tourost'] || b.days[TODAY + '_tourost'].pieces !== 100) throw new Error(JSON.stringify(b));
    if (!/48,00 €/.test(await text('#adm-sum-total'))) throw new Error('Summe: ' + await text('#adm-abrechnung'));
    if (!/von Hand/.test(await text('#adm-rows')) || !/bearbeitet/.test(await text('#adm-rows'))) throw new Error('Chips');
  });
  await step('Eigener Satz im Fahrerblatt: Abrechnung rechnet damit, leer = zentral', async () => {
    const tm = await doc('team/fahrer'), idA = tm.list[0].id;
    await page.evaluate(() => App.actions.setAdminTab('fahrer')); await page.waitForTimeout(500);
    await page.locator('#adm-driver-list [data-id="' + idA + '"]').click(); await page.waitForSelector('#adm-driver-pp', { timeout: 3000 });
    if ((await page.locator('#adm-driver-pp').getAttribute('placeholder')) !== 'zentral: 0,50') throw new Error('Platzhalter: ' + await page.locator('#adm-driver-pp').getAttribute('placeholder'));
    await page.fill('#adm-driver-pp', 'abc'); await page.locator('#adm-driver-save').click(); await page.waitForTimeout(300);
    if (!/gültigen Betrag/.test(await text(dlg)) || (await doc('intern/kontakt')).rates && Object.keys((await doc('intern/kontakt')).rates).length) throw new Error('ungültiger Betrag nicht abgelehnt');
    await page.fill('#adm-driver-pp', '0,60'); await page.locator('#adm-driver-save').click(); await page.waitForTimeout(600);
    const k = await doc('intern/kontakt');
    if (!k.rates || k.rates[idA].perPiece !== 0.6 || k.rates[idA].minPerTour !== null) throw new Error('rates: ' + JSON.stringify(k));
    if (!/eigener Satz/.test(await text('#adm-driver-list'))) throw new Error('Chip „eigener Satz“ fehlt');
    await page.evaluate(() => App.actions.setAdminTab('abrechnung')); await page.waitForTimeout(700);
    if (!/58,00 €/.test(await text('#adm-sum-total'))) throw new Error('Summe mit eigenem Satz: ' + await text('#adm-sum-total'));
    // wieder leeren: zentrale Vorgabe gilt
    await page.evaluate(() => App.actions.setAdminTab('fahrer')); await page.waitForTimeout(500);
    await page.locator('#adm-driver-list [data-id="' + idA + '"]').click(); await page.waitForSelector('#adm-driver-pp', { timeout: 3000 });
    if ((await page.locator('#adm-driver-pp').inputValue()) !== '0,60') throw new Error('Feld nicht gefüllt');
    await page.fill('#adm-driver-pp', ''); await page.locator('#adm-driver-save').click(); await page.waitForTimeout(600);
    const k2 = await doc('intern/kontakt');
    if (k2.rates && Object.keys(k2.rates).length) throw new Error('rates nicht leer: ' + JSON.stringify(k2));
    await page.evaluate(() => App.actions.setAdminTab('abrechnung')); await page.waitForTimeout(700);
    if (!/48,00 €/.test(await text('#adm-sum-total'))) throw new Error('Summe zurück: ' + await text('#adm-sum-total'));
  });
  await step('Reklamation erfassen, Summe', async () => {
    await page.locator('#adm-rekl-add').click(); await page.waitForSelector('#adm-rekl-form', { timeout: 3000 });
    await page.selectOption('#adm-rekl-tour', { label: 'Tour Ost' });
    const tm = await doc('team/fahrer');
    if ((await page.locator('#adm-rekl-driver').inputValue()) !== tm.list[0].id) throw new Error('Fahrer nicht vorbelegt');
    await page.fill('#adm-rekl-article', 'Semmel');
    if ((await page.locator('#adm-rekl-price').inputValue()) !== '0,40') throw new Error('Preis nicht aus Produkt: ' + await page.locator('#adm-rekl-price').inputValue());
    await page.fill('#adm-rekl-qty', '3'); await page.fill('#adm-rekl-stop', 'Musterweg 3');
    await page.locator(dlg + ' .seg button', { hasText: 'Abziehen' }).click();
    if (!/1,20 €/.test(await text('#adm-rekl-amount'))) throw new Error('Wert: ' + await text('#adm-rekl-amount'));
    await page.locator('#adm-rekl-save').click(); await page.waitForTimeout(800);
    const b = await doc('abrechnung/' + YM), rk = Object.values(b.reklamationen);
    if (rk.length !== 1 || rk[0].qty !== 3 || rk[0].price !== 0.4 || rk[0].cause !== 'fahrer' || rk[0].state !== 'abziehen' || rk[0].driver !== tm.list[0].id) throw new Error(JSON.stringify(rk));
    if (!/46,80 €/.test(await text('#adm-sum-total'))) throw new Error('Summe nach Reklamation: ' + await text('#adm-sum-total'));
    if (!/Fahrer/.test(await text('#adm-rekl')) || !/Abziehen/.test(await text('#adm-rekl'))) throw new Error('Chips in der Liste');
  });
  await step('Fahrer-Karte: Text, E-Mail, WhatsApp', async () => {
    await page.locator('[data-act=driver-card][data-name="Fahrer A"]').click(); await page.waitForSelector('#adm-statement', { timeout: 3000 });
    if (!/46,80 €/.test(await text('#adm-stmt-total'))) throw new Error('Summe: ' + await text('#adm-stmt-total'));
    const mail = await page.locator('#adm-stmt-mail').getAttribute('href'), wa = await page.locator('#adm-stmt-wa').getAttribute('href');
    if (!/^mailto:\?subject=Abrechnung%20/.test(mail) || !/Fahrer%20A/.test(mail) || !/46%2C80/.test(mail)) throw new Error(mail.slice(0, 120));
    if (!/^https:\/\/wa\.me\/436600000001\?text=/.test(wa)) throw new Error(wa.slice(0, 80));
    const body = await page.evaluate(() => document.querySelector('.stext pre').textContent);
    if (!/Summe: 46,80 €/.test(body) || !/Reklamation 3 × Semmel/.test(body)) throw new Error(body);
    await page.locator('#adm-corr-add').click(); await page.fill('#adm-corr-amount', '-1,50'); await page.fill('#adm-corr-note', 'Test'); await page.locator('#adm-corr-save').click(); await page.waitForTimeout(700);
    const b = await doc('abrechnung/' + YM);
    if (Object.values(b.korrekturen).length !== 1 || Object.values(b.korrekturen)[0].amount !== -1.5) throw new Error('Korrektur: ' + JSON.stringify(b.korrekturen));
    if (!/45,30 €/.test(await text('#adm-stmt-total'))) throw new Error('Summe mit Korrektur: ' + await text('#adm-stmt-total'));
    await page.locator('#adm-statement [data-act=corr-del]').click(); await page.waitForTimeout(600);
    await page.locator(dlg + ' button[aria-label="Schließen"]').click(); await page.waitForTimeout(200);
  });
  await step('Reklamation aus einer Meldung vorbelegt', async () => {
    await page.evaluate(() => App.actions.setAdminTab('meldungen')); await page.waitForSelector('[data-act=complaint]', { timeout: 4000 });
    await page.locator('[data-act=complaint]').first().click(); await page.waitForSelector('#adm-rekl-form', { timeout: 3000 });
    const tm = await doc('team/fahrer');
    if ((await page.locator('#adm-rekl-date').inputValue()) !== TODAY || (await page.locator('#adm-rekl-tour').inputValue()) !== 'tourost') throw new Error('Datum/Tour');
    if ((await page.locator('#adm-rekl-driver').inputValue()) !== tm.list[0].id) throw new Error('Fahrer');
    if (!/Stopp 3 · Musterweg 3/.test(await page.locator('#adm-rekl-stop').inputValue())) throw new Error('Stopp: ' + await page.locator('#adm-rekl-stop').inputValue());
    await page.locator(dlg + ' button[aria-label="Schließen"]').click(); await page.waitForTimeout(200);
  });
  await page.evaluate(() => App.actions.setAdminTab('abrechnung')); await page.waitForTimeout(800);
  await step('Tabelle herunterladen und kopieren', async () => {
    await page.locator('#adm-csv').click(); await page.waitForTimeout(500);
    const d = await page.evaluate(() => JSON.stringify(__mockClaude.downloads || []));
    if (!/abrechnung-/.test(d) || !/Fahrer A/.test(d)) throw new Error(d.slice(0, 200));
    if (!(await page.locator('#adm-csv-copy').count())) throw new Error('Kopieren fehlt');
  });
  await step('Monat abschließen: nur noch lesen, wieder öffnen', async () => {
    await page.locator('#adm-close').click(); await page.waitForSelector(dlg, { timeout: 3000 });
    await page.locator(dlg + ' button.primary').click(); await page.waitForTimeout(900);
    const b = await doc('abrechnung/' + YM);
    if (!b.closed || !b.closedTotals) throw new Error('nicht abgeschlossen');
    if (!/abgeschlossen/.test(await text('#adm-abrechnung')) || await page.locator('#adm-rekl-add').count() || await page.locator('#adm-close').count()) throw new Error('nicht schreibgeschützt');
    if (!(await page.locator('#adm-reopen').count())) throw new Error('Wieder öffnen fehlt');
    if (!/46,80 €/.test(await text('#adm-sum-total'))) throw new Error('eingefrorene Summe: ' + await text('#adm-sum-total'));
    await page.locator('#adm-reopen').click(); await page.waitForTimeout(800);
    if ((await doc('abrechnung/' + YM)).closed) throw new Error('nicht wieder geöffnet');
    if (!(await page.locator('#adm-close').count())) throw new Error('Abschließen fehlt wieder');
  });
  await step('Monatswechsel', async () => {
    await page.locator('#adm-month-prev').click(); await page.waitForTimeout(600);
    if (!new RegExp(String(new Date().getFullYear() - (new Date().getMonth() === 0 ? 1 : 0))).test(await text('#adm-month-label'))) throw new Error(await text('#adm-month-label'));
    await page.locator('#adm-month-next').click(); await page.waitForTimeout(400);
    if (!(await page.locator('#adm-month-next').isDisabled())) throw new Error('„Nächster Monat“ geht über heute hinaus');
  });
  const m2 = await metrics(page); if (m2.sw > m2.cw + 1) errs.push('Abrechnung: horizontales Scrollen ' + m2.sw + ' > ' + m2.cw);
  await page.evaluate(() => App.actions.setAdminTab('zentral')); await page.waitForTimeout(400);
  await step('Zentral: Gebühren, Pauschale, Zuschlag, automatisch ausschreiben', async () => {
    await page.fill('#z-fee', '2,50'); await page.fill('#z-pen', '6'); await page.fill('#z-bon', '4,25'); await page.locator('#z-save').click(); await page.waitForTimeout(600);
    const c = await doc('config/app');
    if (!c.billing || c.billing.feeMonth !== 2.5 || c.billing.penalty !== 6 || c.billing.bonus !== 4.25) throw new Error(JSON.stringify(c.billing));
    if (c.pay.perPiece !== 0.5) throw new Error('Satz verloren');
    if (await page.locator('#adm-auto-offer').getAttribute('aria-checked') !== 'true') throw new Error('Standard nicht an');
    await page.locator('#adm-auto-offer').click(); await page.locator('#tl-save').click(); await page.waitForTimeout(600);
    const t = await doc('config/touren');
    if (t.autoOffer !== false || t.list[0].driver[WDAY] === undefined) throw new Error('autoOffer/Stammfahrer: ' + JSON.stringify(t));
  });
  const m3 = await metrics(page); if (m3.sw > m3.cw + 1) errs.push('Zentral: horizontales Scrollen');
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Admin 1: Fahrer, Einteilung, Liste hochladen, Übergabe, Reklamation, Abrechnung` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

// ---- Admin 1 (Fahrerseite): Pop-up, Übernahme, Abgeben, Zuordnung, Abrechnung im Fahrtenbuch ----
if (mock) {
  const T = (extra) => Object.assign({
    'team/fahrer': { list: [{ id: 'f1', name: 'Fahrer A', role: 'stamm', active: true, uid: 'u_fahrer', fee: true }, { id: 'f2', name: 'Fahrer B', role: 'stamm', active: true, uid: '', fee: true }, { id: 'f3', name: 'Fahrer C', role: 'springer', active: true, uid: '', fee: true }], updatedAt: NOW, by: 'Test' },
    'config/touren': { list: [{ name: 'Tour Ost', days: ALLDAYS, driver: { [WDAY]: 'f2' } }, { name: 'Tour West', days: ALLDAYS, driver: { [WDAY]: 'f1' } }], alarm: '23:59', autoOffer: true, updatedAt: NOW, by: 'Test' },
    'config/app': A1_CENTRAL
  }, extra || {});
  const HV = { date: TODAY, tourKey: 'tourost', title: 'Tour Ost', state: 'ausgeschrieben', cause: 'nicht_erschienen', reason: '', note: '', from: 'f2', fromName: 'Fahrer B', fromUid: '', to: '', toName: '', toUid: '', penalty: true, bonus: true, auto: true, createdAt: NOW, updatedAt: NOW, takenAt: null, log: [] };
  const LIST = { date: TODAY, tourKey: 'tourost', title: 'Tour Ost', stops: 2, pieces: 10, problems: [], by: 'Admin', at: NOW, tour: { title: 'Tour Ost', date: TODAY, depot: 'Backstube Test', km: 12, partner: '', totals: [{ name: 'Semmel', qty: 10 }],
    stops: [{ no: 1, address: 'Musterweg 3', plz: '5300', city: 'Hallwang', name: 'Muster, Erika', note: '', marks: [], items: [{ name: 'Semmel', qty: 6 }] }, { no: 2, address: 'Beispielgasse 12', plz: '5300', city: 'Hallwang', name: '', note: '', marks: [], items: [{ name: 'Semmel', qty: 4 }] }] } };
  const AUSZUG = { months: { [PREV_YM]: { month: PREV_YM, total: 46.8, tours: 1, pieces: 100, pay: 50, bonus: 0, penalties: 0, fee: 2, reklamationen: 1.2, korrekturen: 0, closedAt: NOW,
    lines: [{ kind: 'tour', date: PREV_YM + '-03', text: 'Tour Ost · 100 Stück', amount: 50 }, { kind: 'fee', date: '', text: 'Softwaregebühr', amount: -2 }, { kind: 'reklamation', date: PREV_YM + '-05', text: 'Reklamation 3 × Semmel', amount: -1.2 }] } } };
  // --- Pop-up und Übernahme ---
  {
    const errs = [];
    const { ctx, page } = await open(390, 844, errs, true, { level: 'interact', userId: 'u_fahrer', seed: T({ ['uebergabe/' + TODAY + '_tourost']: HV, ['listen/' + TODAY + '_tourost']: LIST }) });
    const { step, text } = stepper(page, errs);
    const doc = k => page.evaluate(k => { const d = __mockClaude.db._docs.get(k); return d ? JSON.parse(JSON.stringify(d)) : null; }, k);
    await step('Pop-up „ist offen – übernehmen?“', async () => {
      await page.waitForSelector('#drv-offer', { timeout: 8000 });
      const t = await text('[role=dialog]');
      if (!/Tour Ost ist offen – übernehmen\?/.test(t) || !/Der Fahrer ist noch nicht da\./.test(t)) throw new Error(t);
      if (/Fahrer B/.test(t)) throw new Error('Name des fehlenden Fahrers im Pop-up: ' + t);
      await page.waitForFunction(() => /2 Stopps/.test(document.querySelector('#drv-offer').innerText) && /10 Stück/.test(document.querySelector('#drv-offer').innerText), null, { timeout: 5000 });
    });
    await step('Zeile mit „Ansehen“, Blatt nur einmal', async () => {
      await page.locator('[role=dialog] button[aria-label="Schließen"]').click(); await page.waitForTimeout(300);
      if (await page.locator('[role=dialog]').count()) throw new Error('Blatt nicht zu');
      if (!/Tour Ost ist offen/.test(await text('[data-offer]'))) throw new Error('Zeile fehlt');
      await page.evaluate(() => App.actions.go('einstellungen')); await page.waitForTimeout(200); await page.evaluate(() => App.actions.go('start')); await page.waitForTimeout(500);
      if (await page.locator('[role=dialog]').count()) throw new Error('Blatt erscheint ein zweites Mal');
      await page.locator('[data-offer] [data-act=offer-view]').click(); await page.waitForSelector('#drv-offer', { timeout: 3000 });
    });
    await step('Übernehmen lädt die Tour', async () => {
      await page.locator('#drv-offer-yes').click();
      await page.waitForFunction(() => App.store.getState().screen === 'pruefen' && App.store.getState().tour && App.store.getState().tour.title === 'Tour Ost', null, { timeout: 8000 });
      const h = await doc('uebergabe/' + TODAY + '_tourost'), t = await page.evaluate(() => App.store.getState().tour);
      if (h.state !== 'vergeben' || h.toUid !== 'u_fahrer' || h.toName !== 'Fahrer A') throw new Error(JSON.stringify(h));
      if (!t.takeover || t.takeover.fromName !== 'Fahrer B' || t.stops.length !== 2 || t.stops[0].address !== 'Musterweg 3') throw new Error('Tour: ' + JSON.stringify(t.takeover));
      await page.evaluate(() => App.actions.go('start')); await page.waitForTimeout(500);
      if (await page.locator('#drv-takeover').count()) throw new Error('Karte „Übernommene Tour“ trotz geladener Tour');
      if (await page.locator('[role=dialog]').count()) throw new Error('Blatt nach Übernahme');
    });
    const m = await metrics(page); if (m.sw > m.cw + 1) errs.push('Start: horizontales Scrollen');
    failures += errs.length;
    console.log(`${errs.length ? 'FEHLER' : 'ok    '} Fahrer: ausgeschriebene Tour (Pop-up, Ansehen, Übernehmen, Tour geladen)` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
    await ctx.close();
  }
  // --- Einrichtung: Bäckerei zentral hinterlegt -> nur Heimadresse ---
  {
    const errs = [];
    const { ctx, page } = await open(390, 844, errs, true, { level: 'interact', userId: 'u_neu', seed: { 'config/app': Object.assign({}, A1_CENTRAL, { start: { label: 'Backstube Test', address: 'Bäckereiweg 1, 5300 Hallwang' } }) } });
    const { step } = stepper(page, errs);
    await step('Einrichtung ohne Bäckerei-Feld, Navigation zur zentralen Adresse', async () => {
      await page.evaluate(() => App.actions.setSettings({ setupDone: false, guideSeen: true })); await page.waitForTimeout(400);
      await page.waitForSelector('#setup-home', { timeout: 5000 });
      if (await page.locator('#setup-start').count()) throw new Error('Feld „Startadresse (Bäckerei)“ trotz zentraler Adresse');
      await page.fill('#setup-home', 'Heimweg 2, 5300 Hallwang'); await page.locator('section[aria-labelledby=setup-h] button:has-text("Speichern")').click(); await page.waitForTimeout(300);
      const st = await page.evaluate(() => { const s = App.store.getState(); return { own: s.settings.start.address, eff: App.sel.eff(s).start.address, home: s.settings.home.address, done: s.settings.setupDone }; });
      if (st.own || st.eff !== 'Bäckereiweg 1, 5300 Hallwang' || st.home !== 'Heimweg 2, 5300 Hallwang' || !st.done) throw new Error(JSON.stringify(st));
    });
    failures += errs.length;
    console.log(`${errs.length ? 'FEHLER' : 'ok    '} Einrichtung: Bäckerei zentral, nur Heimadresse` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
    await ctx.close();
  }
  // --- Admin ohne Fahrerkonto: kein Pop-up, nur die Zeile ---
  {
    const errs = [];
    const { ctx, page } = await open(390, 844, errs, true, { level: 'owner', userId: 'u_chef', seed: T({ ['uebergabe/' + TODAY + '_tourost']: HV, ['listen/' + TODAY + '_tourost']: LIST }) });
    const { step, text } = stepper(page, errs);
    await step('Admin ohne Fahrerkonto: Zeile ja, Pop-up nein', async () => {
      await page.waitForSelector('[data-offer]', { timeout: 8000 });
      if (!/Tour Ost ist offen/.test(await text('[data-offer]'))) throw new Error('Zeile fehlt');
      await page.waitForTimeout(800);
      if (await page.locator('[role=dialog]').count()) throw new Error('Pop-up beim Admin ohne Fahrerkonto');
      await page.locator('[data-offer] [data-act=offer-view]').click(); await page.waitForSelector('#drv-offer', { timeout: 3000 });
    });
    failures += errs.length;
    console.log(`${errs.length ? 'FEHLER' : 'ok    '} Admin ohne Fahrerkonto: offene Tour nur als Zeile` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
    await ctx.close();
  }
  // --- Tour löschen am Start: nicht gestartete eigene Tour weg, Tagesstand weg, nicht ins Fahrtenbuch ---
  {
    const errs = [];
    const { ctx, page } = await open(390, 844, errs, true, { level: 'interact', userId: 'u_fahrer', seed: T({}) });
    const { step } = stepper(page, errs);
    await page.evaluate(() => App.actions.loadSampleTour()); await page.waitForTimeout(300);
    await page.evaluate(() => { const t = JSON.parse(JSON.stringify(App.store.getState().tour)); t.sample = false; t.title = 'Eigene Tour'; App.store.setState({ tour: t }); }); await page.waitForTimeout(400);
    await page.evaluate(() => App.actions.go('start')); await page.waitForTimeout(400);
    await step('Knopf „Tour löschen“ in der Tour-Karte, mit Rückfrage', async () => {
      await page.waitForFunction(() => [...__mockClaude.db._docs.keys()].some(k => /^status\/.*_eigenetour$/.test(k)), null, { timeout: 4000 });
      await page.waitForSelector('#tour-delete', { timeout: 4000 });
      await page.locator('#tour-delete').click(); await page.waitForSelector('[role=dialog]', { timeout: 3000 });
      await page.locator('[role=dialog] button:has-text("Tour löschen")').click(); await page.waitForTimeout(600);
      const r = await page.evaluate(() => { const s = App.store.getState(); return { tour: !!s.tour, hist: s.history.length, last: !!s.lastTour, screen: s.screen, st: [...__mockClaude.db._docs.keys()].filter(k => /^status\//.test(k)) }; });
      if (r.tour || r.hist || r.last || r.screen !== 'start' || r.st.length) throw new Error(JSON.stringify(r));
      if (await page.locator('#tour-delete').count()) throw new Error('Knopf noch da');
    });
    failures += errs.length;
    console.log(`${errs.length ? 'FEHLER' : 'ok    '} Tour löschen am Start` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
    await ctx.close();
  }
  // --- Übernommen, aber eigene Tour läuft: Karte „Laden“ ---
  {
    const errs = [];
    const { ctx, page } = await open(390, 844, errs, true, { level: 'interact', userId: 'u_fahrer', seed: T({ ['uebergabe/' + TODAY + '_tourost']: Object.assign({}, HV, { state: 'vergeben', to: 'f1', toName: 'Fahrer A', toUid: 'u_fahrer', takenAt: NOW }), ['listen/' + TODAY + '_tourost']: LIST }) });
    const { step, text } = stepper(page, errs);
    await page.evaluate(() => App.actions.loadSampleTour()); await page.waitForTimeout(300);
    await page.evaluate(() => { const t = JSON.parse(JSON.stringify(App.store.getState().tour)); t.sample = false; App.store.setState({ tour: t }); }); await page.waitForTimeout(300);
    await page.evaluate(() => App.actions.go('start')); await page.waitForTimeout(500);
    await step('Karte „Übernommene Tour“, Laden bei laufender Tour', async () => {
      await page.waitForSelector('#drv-takeover', { timeout: 6000 });
      if (!/Übernommene Tour Tour Ost/.test(await text('#drv-takeover'))) throw new Error(await text('#drv-takeover'));
      await page.locator('#drv-takeover-load').click(); await page.waitForTimeout(500);
      if (!/eigene Tour/.test(await text('.toasts'))) throw new Error('Hinweis „busy“: ' + await text('.toasts'));
    });
    await step('Danach: eigene Tour fertig, Laden klappt', async () => {
      await page.evaluate(() => { const t = JSON.parse(JSON.stringify(App.store.getState().tour)); t.phase = 'fertig'; t.finishedAt = Date.now(); App.store.setState({ tour: t }); }); await page.waitForTimeout(400);
      await page.locator('#drv-takeover-load').click();
      await page.waitForFunction(() => App.store.getState().tour && App.store.getState().tour.title === 'Tour Ost', null, { timeout: 8000 });
    });
    failures += errs.length;
    console.log(`${errs.length ? 'FEHLER' : 'ok    '} Fahrer: übernommene Tour laden (erst busy, dann geladen)` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
    await ctx.close();
  }
  // --- Tour abgeben, zurückziehen, Abrechnung im Fahrtenbuch ---
  {
    const errs = [];
    const { ctx, page } = await open(390, 844, errs, true, { level: 'interact', userId: 'u_fahrer', seed: T({ 'auszug/u_fahrer': AUSZUG }) });
    const { step, text } = stepper(page, errs);
    const doc = k => page.evaluate(k => { const d = __mockClaude.db._docs.get(k); return d ? JSON.parse(JSON.stringify(d)) : null; }, k);
    await page.waitForTimeout(800);
    await step('Menü „Tour abgeben“: eigene Tour vorgewählt', async () => {
      await page.locator('#menu').click(); await page.locator('#menu-giveaway').click(); await page.waitForSelector('#drv-give', { timeout: 3000 });
      if ((await page.locator('#drv-give-tour').inputValue()) !== 'tourwest') throw new Error('Vorwahl: ' + await page.locator('#drv-give-tour').inputValue());
      await page.locator('[role=dialog] .seg button', { hasText: 'Urlaub' }).click(); await page.fill('#drv-give-note', 'Test');
      await page.locator('#drv-give-go').click(); await page.waitForTimeout(800);
      const h = await doc('uebergabe/' + TODAY + '_tourwest');
      if (!h || h.state !== 'offen' || h.cause !== 'abgabe' || h.reason !== 'urlaub' || h.from !== 'f1' || h.fromUid !== 'u_fahrer') throw new Error(JSON.stringify(h));
      if (await page.locator('[role=dialog]').count()) throw new Error('Blatt bleibt offen');
    });
    await step('Abgegebene Tour: Zustand, Zurückziehen', async () => {
      await page.waitForSelector('#drv-gives', { timeout: 4000 });
      if (!/Tour West/.test(await text('#drv-gives')) || !/noch nicht ausgeschrieben/.test(await text('#drv-gives'))) throw new Error(await text('#drv-gives'));
      await page.locator('#drv-gives [data-act=withdraw]').click(); await page.waitForTimeout(800);
      if (await doc('uebergabe/' + TODAY + '_tourwest')) throw new Error('nicht zurückgezogen');
      if (await page.locator('#drv-gives').count()) throw new Error('Karte bleibt');
    });
    await step('Fahrtenbuch: Abrechnungen', async () => {
      await page.evaluate(() => App.actions.go('fahrtenbuch')); await page.waitForSelector('#drv-statements', { timeout: 4000 });
      const t = await text('#drv-statements');
      if (!/Abrechnungen/.test(t) || !/46,80 €/.test(t) || !/1 Touren|1 Tour/.test(t)) throw new Error(t);
      await page.locator('#drv-statements [data-act=stmt-toggle]').click(); await page.waitForTimeout(200);
      const t2 = await text('#drv-statements');
      if (!/Softwaregebühr/.test(t2) || !/Reklamation 3 × Semmel/.test(t2) || !/-2,00 €/.test(t2)) throw new Error(t2);
      const m = await metrics(page); if (m.sw > m.cw + 1) errs.push('Fahrtenbuch: horizontales Scrollen');
    });
    failures += errs.length;
    console.log(`${errs.length ? 'FEHLER' : 'ok    '} Fahrer: Tour abgeben, zurückziehen, Abrechnung im Fahrtenbuch` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
    await ctx.close();
  }
  // --- „Wer bist du?“ ---
  {
    const errs = [];
    const { ctx, page } = await open(390, 844, errs, true, { level: 'interact', userId: 'u_neu', seed: T() });
    const { step, text } = stepper(page, errs);
    const doc = k => page.evaluate(k => { const d = __mockClaude.db._docs.get(k); return d ? JSON.parse(JSON.stringify(d)) : null; }, k);
    await step('Karte „Wer bist du?“, Anfrage, Wartet auf Bestätigung', async () => {
      await page.waitForSelector('#drv-claim', { timeout: 6000 });
      const t = await text('#drv-claim');
      if (!/Fahrer B/.test(t) || !/Fahrer C/.test(t) || /Fahrer A/.test(t)) throw new Error('Namen: ' + t);
      await page.locator('#drv-claim [data-act=claim]', { hasText: 'Fahrer B' }).click(); await page.waitForTimeout(800);
      const c = await doc('claims/u_neu');
      if (!c || c.fahrerId !== 'f2') throw new Error(JSON.stringify(c));
      await page.waitForSelector('#drv-claim-pending', { timeout: 4000 });
      if (!/Wartet auf Bestätigung/.test(await text('#drv-claim-pending')) || await page.locator('#drv-claim').count()) throw new Error('Zustand nach Anfrage');
    });
    failures += errs.length;
    console.log(`${errs.length ? 'FEHLER' : 'ok    '} Fahrer: „Wer bist du?“ (Anfrage und Wartezustand)` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
    await ctx.close();
  }
}

// ---- Führung: alle 26 Schritte vor und zurück, Beenden an beliebiger Stelle, kein Schreiben, kein Claude ----
const GUIDE_STEPS = 26;
async function guideCheck(page, i) {
  return page.evaluate(i => {
    const bad = [];
    const g = document.querySelector('.guide');
    if (!g) return ['Führung nicht sichtbar'];
    const vw = innerWidth, vh = innerHeight;
    const S = App.guide.STEPS[i];
    if (+g.dataset.step !== i) bad.push('Schritt ' + g.dataset.step + ' statt ' + i);
    if (g.dataset.ready !== 'true') bad.push('nicht fertig gemessen');
    const bubble = g.querySelector('.guide-bubble'), br = bubble.getBoundingClientRect();
    if (!new RegExp('Schritt ' + (i + 1) + ' von ' + App.guide.count, 'i').test(bubble.innerText)) bad.push('Zähler fehlt');
    if (br.left < -0.5 || br.top < -0.5 || br.right > vw + 0.5 || br.bottom > vh + 0.5) bad.push(`Sprechblase außerhalb: ${Math.round(br.left)},${Math.round(br.top)} ${Math.round(br.right)},${Math.round(br.bottom)} (${vw}x${vh})`);
    if (br.width > 360.5) bad.push('Sprechblase breiter als 360: ' + br.width);
    for (const q of ['.g-title', '.g-text', '.g-foot']) { const r = bubble.querySelector(q).getBoundingClientRect(); if (r.bottom > br.bottom + 0.5 || r.right > br.right + 0.5) bad.push('Inhalt ragt aus der Sprechblase: ' + q); }
    const de = document.documentElement;
    if (de.scrollWidth > de.clientWidth + 1) bad.push(`horizontales Scrollen ${de.scrollWidth} > ${de.clientWidth}`);
    if (document.querySelector('.ui-error')) bad.push('Fehlerkasten sichtbar');
    if (!document.querySelector('.shell').inert || !document.querySelector('.sheet-host').inert) bad.push('App darunter nicht inert');
    if (S.target) {
      const els = [...document.querySelectorAll('[data-guide="' + S.target + '"]')].filter(e => !e.closest('.guide'));
      if (!els.length) bad.push('Ziel fehlt: ' + S.target);
      if (g.dataset.found !== 'true') bad.push('Ziel nicht gefunden (Sprechblase mittig)');
      const h = g.querySelector('.guide-hole'), hr = h.getBoundingClientRect();
      if (hr.width < 4 || hr.height < 4) bad.push('Loch leer');
      if (hr.left < -0.5 || hr.top < -0.5 || hr.right > vw + 0.5 || hr.bottom > vh + 0.5) bad.push('Loch außerhalb');
      // das Loch liegt auf dem Ziel
      if (els.length) {
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        els.forEach(e => { const r = e.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); });
        const cx0 = Math.max(0, x0), cy0 = Math.max(0, y0), cx1 = Math.min(vw, x1), cy1 = Math.min(vh, y1);
        if (hr.left > cx0 + 1 || hr.top > cy0 + 1 || hr.right < cx1 - 1 || hr.bottom < cy1 - 1) bad.push(`Loch deckt das Ziel nicht (Ziel ${Math.round(x0)},${Math.round(y0)},${Math.round(x1)},${Math.round(y1)})`);
        // Ziele, die höher sind als der Bildschirm (Kartei, Produktraster), müssen wenigstens oben beginnen
        const tall = y1 - y0 > vh - 80;
        if (!tall && (y1 > vh + 1 || y0 < -1)) bad.push(`Ziel nicht ganz sichtbar: ${Math.round(y0)}..${Math.round(y1)} von ${vh}`);
        if (tall && (y0 < -1 || y0 > vh / 3)) bad.push(`Hohes Ziel beginnt nicht oben: ${Math.round(y0)}`);
        // Ziel nicht hinter Kopfleiste oder Leiste unten verborgen
        const tb = document.querySelector('.topbar');
        if (tb && !els.some(e => e.closest('.topbar,.modebar')) && cy0 < tb.getBoundingClientRect().bottom - 1 && y1 - y0 < vh * 0.5) bad.push('Ziel hinter der Kopfleiste');
      }
      // verdeckt die Sprechblase das Ziel?
      const hh = hr.height;
      const ox = Math.min(br.right, hr.right) - Math.max(br.left, hr.left), oy = Math.min(br.bottom, hr.bottom) - Math.max(br.top, hr.top);
      if (ox > 2 && oy > 2 && hh <= vh / 2) bad.push('Sprechblase verdeckt das Ziel');
      // Tipps auf das Ziel landen in der Führung, nicht in der App
      const tx = hr.left + hr.width / 2, ty = hr.top + hr.height / 2;
      const top = document.elementFromPoint(tx, ty);
      if (top && !top.closest('.guide')) bad.push('Tipp aufs Ziel erreicht die App');
    } else if (g.querySelector('.guide-hole').getBoundingClientRect().width > 1) bad.push('Loch trotz fehlendem Ziel');
    return bad;
  }, i);
}
async function guideRun(w, h, dark, cfg, label) {
  const errs = [];
  const { ctx, page } = await open(w, h, errs, dark, cfg);
  const wc = () => page.evaluate(() => (globalThis.__mockClaude ? { w: __mockClaude.writes.length, c: __mockClaude.calls.length, u: __mockClaude.uploads.length } : null));
  await page.evaluate(t => App.actions.setSettings({ theme: t }), dark ? 'dark' : 'light');
  await page.evaluate(() => App.store.flush());
  const ready = i => page.waitForFunction(i => { const g = document.querySelector('.guide'); return g && +g.dataset.step === i && g.dataset.ready === 'true'; }, i, { timeout: 5000 });
  const check = async (i, where) => {
    try { await ready(i); } catch { errs.push(`${where} Schritt ${i + 1}: nicht bereit`); }
    // das Loch gleitet noch: warten, bis es steht
    for (let k = 0; k < 10; k++) {
      const r1 = await page.evaluate(() => JSON.stringify(document.querySelector('.guide-hole').getBoundingClientRect()));
      await page.waitForTimeout(110);
      if (r1 === await page.evaluate(() => JSON.stringify(document.querySelector('.guide-hole').getBoundingClientRect()))) break;
    }
    const bad = await guideCheck(page, i);
    bad.forEach(b => errs.push(`${where} Schritt ${i + 1}: ${b}`));
  };
  await page.evaluate(() => App.guide.start());
  await check(0, 'vor');
  const focus = await page.evaluate(() => document.activeElement && document.activeElement.id);
  if (focus !== 'guide-next') errs.push('Fokus nicht auf „Weiter“: ' + focus);
  for (let i = 1; i < GUIDE_STEPS; i++) { await page.locator('#guide-next').click(); await check(i, 'vor'); }
  if ((await page.locator('#guide-next').innerText()).trim() !== 'Fertig') errs.push('Letzter Schritt: Knopf heißt nicht „Fertig“');
  for (let i = GUIDE_STEPS - 2; i >= 0; i--) { await page.locator('#guide-prev').click(); await check(i, 'zurück'); }
  if (await page.locator('#guide-prev').count()) errs.push('Schritt 1 hat „Zurück“');
  const before = await wc();
  if (before && (before.w || before.c || before.u)) errs.push('Während der Führung: Schreibvorgänge/Claude-Aufrufe ' + JSON.stringify(before));
  const flagged = await page.evaluate(() => ({ demo: App.store.getState().demo, canPush: App.platform.canPush(), ls: JSON.parse(localStorage.getItem('fruehtour-v1') || '{}').tour }));
  if (!flagged.demo || flagged.canPush) errs.push('Vorführmodus nicht aktiv oder canPush wahr');
  if (flagged.ls) errs.push('Während der Führung steht eine Tour im Speicher');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ g: !!document.querySelector('.guide'), demo: App.store.getState().demo, inert: document.querySelector('.shell').inert }));
  if (after.g || after.demo || after.inert) errs.push('Esc beendet die Führung nicht: ' + JSON.stringify(after));
  const fin = await wc();
  if (fin && (fin.w || fin.c || fin.u)) errs.push('Nach der Führung: Schreibvorgänge/Claude-Aufrufe ' + JSON.stringify(fin));
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Führung ${w}x${h} ${dark ? 'dunkel' : 'hell'}${cfg && cfg.level ? ' Stufe ' + cfg.level : ''} (${GUIDE_STEPS} Schritte vor und zurück)` + (errs.length ? '\n   ' + errs.slice(0, 25).join('\n   ') : ''));
  await ctx.close();
}
{
  const runs = flag('quick') ? [[390, 844, true, 'owner']] : [[390, 844, true, 'owner'], [360, 740, false, 'view'], [390, 844, false, 'view'], [360, 740, true, 'owner']];
  for (const [w, h, dark, level] of runs) await guideRun(w, h, dark, mock ? { level, seed: SEED } : {}, level);
}

// ---- Führung: Beenden an beliebiger Stelle stellt den Zustand her; Einstiege ----
{
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, true, { level: 'owner', seed: SEED });
  const snap = () => page.evaluate(() => {
    App.store.flush();
    const s = JSON.parse(JSON.stringify(App.store.getState())); delete s.settings.guideSeen;
    const ls = JSON.parse(localStorage.getItem('fruehtour-v1') || 'null'); if (ls) { delete ls.savedAt; delete ls.settings.guideSeen; }
    return JSON.stringify({ s, ls, h: localStorage.getItem('fruehtour-hilfen-v1'), p: localStorage.getItem('fruehtour-produkte-v1'), c: localStorage.getItem('fruehtour-central-v1') });
  });
  const wcz = () => page.evaluate(() => globalThis.__mockClaude ? __mockClaude.writes.length + __mockClaude.calls.length : 0);
  // Einstieg: Karte am Start, „Später“
  await page.waitForSelector('#guide-card', { timeout: 3000 }).catch(() => errs.push('Karte „Neu hier?“ fehlt'));
  await page.locator('#guide-later').click(); await page.waitForTimeout(250);
  if (await page.locator('#guide-card').count()) errs.push('Karte nach „Später“ noch da');
  if (!(await page.evaluate(() => App.store.getState().settings.guideSeen))) errs.push('„Später“ setzt guideSeen nicht');
  await page.evaluate(async () => { await App.actions.loadSampleTour(); App.actions.setPhase('fahren'); App.actions.markDone(App.store.getState().tour.stops[0].id); App.actions.setSettings({ name: 'Echt', navApp: 'waze' }); App.actions.go('fahren'); });
  await page.waitForTimeout(400);
  await page.evaluate(() => { App.actions.go('start'); }); await page.waitForTimeout(250);
  const w0 = await wcz();
  for (const stop of [0, 4, 8, 13, 21, 24]) {
    const a = await snap();
    await page.evaluate(() => App.guide.start());
    await page.evaluate(i => App.guide.goStep(i), stop);
    await page.waitForFunction(i => { const g = document.querySelector('.guide'); return g && +g.dataset.step === i && g.dataset.ready === 'true'; }, stop, { timeout: 5000 }).catch(() => errs.push('Schritt ' + (stop + 1) + ' nicht bereit'));
    // Tastatur: Pfeil rechts und links
    await page.keyboard.press('ArrowRight'); await page.waitForTimeout(150);
    await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150);
    if ((await page.evaluate(() => +document.querySelector('.guide').dataset.step)) !== stop) errs.push('Pfeiltasten blättern nicht: Schritt ' + (stop + 1));
    const during = await page.evaluate(() => ({ ls: localStorage.getItem('fruehtour-v1'), demo: App.store.getState().demo }));
    const lsDuring = JSON.parse(during.ls); delete lsDuring.savedAt; delete lsDuring.settings.guideSeen;
    const lsBefore = JSON.parse(JSON.parse(a).ls ? JSON.stringify(JSON.parse(a).ls) : 'null');
    if (JSON.stringify(lsDuring) !== JSON.stringify(lsBefore)) errs.push('Speicher während der Führung (Schritt ' + (stop + 1) + ') verändert');
    if (stop % 2) await page.locator('#guide-close').click(); else await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const b = await snap();
    if (a !== b) {
      const x = JSON.parse(a), y = JSON.parse(b);
      const diff = Object.keys(x.s).filter(k => JSON.stringify(x.s[k]) !== JSON.stringify(y.s[k]));
      errs.push(`Beenden bei Schritt ${stop + 1} stellt den Zustand nicht her: ${diff.join(', ') || (x.ls !== y.ls ? 'Speicher' : 'Kartei/Produkte/Vorgaben')}`);
    }
    if (await page.locator('.guide, [role=dialog]').count()) errs.push('Nach dem Beenden bleibt ein Dialog stehen');
  }
  if ((await wcz()) !== w0) errs.push('Schreibvorgänge oder Claude-Aufrufe während der Führungen');
  // Einstiege: nach der Führung nur noch im Menü (Start bleibt aufgeräumt), Beispiel-Tour ebenfalls im Menü
  await page.evaluate(() => App.actions.go('start')); await page.waitForTimeout(250);
  if (await page.locator('#guide-open, #sample, #guide-card').count()) errs.push('Start zeigt nach der Führung noch „Führung“/„Beispiel-Tour“');
  await page.locator('#menu').click(); await page.waitForTimeout(250);
  await page.locator('#menu-sample').click(); await page.waitForTimeout(400);
  // es läuft noch eine Tour: erst Rückfrage, dann laden
  if (!(await page.locator('[role=dialog] button:has-text("Beispiel laden")').count())) errs.push('Beispiel-Tour aus dem Menü ersetzt laufende Tour ohne Rückfrage');
  else { await page.locator('[role=dialog] button:has-text("Beispiel laden")').click(); await page.waitForTimeout(400); }
  if (!(await page.evaluate(() => { const s = App.store.getState(); return s.screen === 'pruefen' && s.tour && s.tour.sample; }))) errs.push('Menüpunkt „Beispiel-Tour laden“ lädt nichts');
  await page.evaluate(() => { App.actions.discardTour(); App.actions.go('start'); }); await page.waitForTimeout(300);
  await page.locator('#menu').click(); await page.waitForTimeout(250);
  await page.locator('#menu-guide').click(); await page.waitForSelector('.guide', { timeout: 3000 }).catch(() => errs.push('Menüpunkt „Führung“ öffnet nichts'));
  await page.locator('#guide-close').click(); await page.waitForTimeout(250);
  // Bildnachweis
  await page.evaluate(() => App.actions.go('einstellungen')); await page.waitForTimeout(250);
  await page.locator('#credits-open').click(); await page.waitForTimeout(250);
  const credits = await page.locator('[role=dialog]').innerText();
  for (const w of ['Kobako', 'CC BY-SA 2.5', 'zugeschnitten und verkleinert', 'Brücke-Osteuropa', 'CC0']) if (!credits.includes(w)) errs.push('Bildnachweis ohne „' + w + '“');
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Führung: Beenden an beliebiger Stelle, Tastatur, Einstiege, Bildnachweis` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

await browser.close();
if (srv) srv.close();
console.log(failures ? `\n${failures} Fehler` : '\nAlles in Ordnung');
process.exit(failures ? 1 : 0);
