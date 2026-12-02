// Rauchtest. node tools/smoke.mjs [--port 4200] [--mock] [--eval "JS"] [--quick]
// Prüft alle Bildschirme (390, 360, 1280 breit), dann die Beispiel-Tour von Start bis Fertig über die Oberfläche.
import { createRequire } from 'node:module';
import path from 'node:path';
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
const sizes = flag('quick') ? [[390, 844]] : [[390, 844], [360, 740], [1280, 800]];
const SCREENS = ['start', 'einlesen', 'pruefen', 'packen', 'fahren', 'fertig', 'hilfen', 'einstellungen', 'produkte', 'fahrtenbuch', 'admin:meldungen', 'admin:kartei', 'admin:produkte', 'admin:zentral'];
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
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' });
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
      A.go(s);
    }, [s, tab]);
    await page.waitForTimeout(300);
    const m = await metrics(page);
    if (m.sw > m.cw + 1) errs.push(`horizontales Scrollen: ${m.sw} > ${m.cw}`);
    if (m.boundary) errs.push('Fehlerkasten (.ui-error) sichtbar');
    if (m.txt.trim().length < 20) errs.push('Seite praktisch leer');
    if (s === 'admin' && (await page.evaluate(() => App.store.getState().screen)) !== 'admin') errs.push('Admin-Bildschirm nicht erreicht');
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
  if (mock && !hasRead) errs.push('Mit Claude fehlt „Liste einlesen“');
  if (!mock && hasRead) errs.push('Ohne Claude sollte „Liste einlesen“ fehlen');
  if (!/Beispiel-Tour laden/.test(lbl)) errs.push('„Beispiel-Tour laden“ fehlt');
  if (!/von Hand/.test(lbl)) errs.push('Handeingabe fehlt');
  await click('Beispiel laden', 'button:has-text("Beispiel-Tour laden")'); await expect('pruefen');
  await click('Prüfen: Stopp öffnen', '.list .item >> nth=0');
  await step('Sheet', async () => { await page.waitForSelector('[role=dialog] #edit-address', { timeout: 3000 }); });
  await click('Sheet schließen', '[role=dialog] button[aria-label="Schließen"]');
  await click('Weiter zum Packen', 'button:has-text("Weiter zum Packen")'); await expect('packen');
  await click('Ladeliste abhaken', '.checkrow .check >> nth=0');
  await step('Vorschaubild-Knopf nicht im Abhak-Knopf', async () => { const n = await page.locator('.check .pthumb, button button').count(); if (n) throw new Error('Knopf im Knopf'); });
  await click('Sackerl', '.seg button:has-text("Sackerl")');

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

  // Problem: danach ist der Hauptknopf „Navigation starten“ für den dann aktuellen Stopp
  await step('Problem', async () => {
    await page.locator('#problem').click(); await page.waitForTimeout(200);
    await page.locator('[role=dialog] button:has-text("Kein Zugang")').click(); await page.waitForTimeout(500);
    const toast = await text('.toasts');
    if (!/Problem (gemeldet|gespeichert)/.test(toast)) throw new Error('Hinweis fehlt: ' + toast);
    const nav = page.locator('[data-role=nav]'); await nav.waitFor({ timeout: 3000 });
    const want = await urlOf('cur');
    opened.length = 0;
    await nav.click({ noWaitAfter: true }); await page.waitForTimeout(400);
    if (opened[0] !== want) throw new Error('Navigation nach Problem öffnete ' + JSON.stringify(opened));
  });
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});

  // Etappen-Modus
  let sawEtappe = false;
  await step('Etappe', async () => {
    await page.evaluate(() => [...document.querySelectorAll('.seg button')].find(b => /10er/.test(b.textContent)).click()); await page.waitForTimeout(250);
    sawEtappe = !!(await page.locator('.etappe-band').count());
    const et = await page.evaluate(() => { const s = App.store.getState(); const e = App.sel.etappe(s); return { url: e.url, opened: e.opened }; });
    const main = page.locator('[data-role=etappe]'); await main.waitFor({ timeout: 3000 });
    if (!/Etappe in Google Maps öffnen/.test(await main.innerText())) throw new Error('Text ' + await main.innerText());
    opened.length = 0;
    await main.click({ noWaitAfter: true }); await page.waitForTimeout(400);
    if (opened[0] !== et.url) throw new Error('Etappe öffnete ' + JSON.stringify(opened));
    await page.waitForFunction(() => App.sel.etappe(App.store.getState()).opened, null, { timeout: 2000 });
    await page.evaluate(() => [...document.querySelectorAll('.seg button')].find(b => /Einzeln/.test(b.textContent)).click()); await page.waitForTimeout(250);
  });
  for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});
  if (!sawEtappe) errs.push('Etappenband fehlt');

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
  for (const w of ['Kilometer', 'Stück', 'Verdienst', 'Probleme', 'Dauer', 'Per WhatsApp schicken']) if (!t.includes(w)) errs.push('Fertig: „' + w + '“ fehlt');
  await step('WhatsApp-Link', async () => { const h = await page.locator('a:has-text("Per WhatsApp schicken")').getAttribute('href'); if (!/^https:\/\/wa\.me\//.test(h)) throw new Error(h); });
  if (!/gemeldet|nicht gesendet/.test(t)) errs.push('Sendestatus fehlt');
  // Kilometer eintragen
  await click('Kilometer-Kachel', '#km-tile');
  await step('Kilometer speichern', async () => {
    await page.fill('#km-input', '70,5'); await page.locator('[role=dialog] button:has-text("Speichern")').click(); await page.waitForTimeout(300);
    const km = await page.evaluate(() => App.store.getState().tour.kmDriven);
    if (km !== 70.5) throw new Error('kmDriven ' + km);
    if (!/70,5 km/.test(await text('#km-tile')) || !/eingegeben/.test(await text('#km-tile'))) throw new Error('Kachel: ' + await text('#km-tile'));
  });
  // Vergütung eintragen
  await click('Vergütung eintragen', '#earn-tile'); await expect('einstellungen');
  await step('Vergütung', async () => {
    await page.fill('#set-pp', '0,5'); await page.locator('#set-min').click(); await page.fill('#set-min', '40'); await page.locator('#set-pp').click(); await page.waitForTimeout(200);
    const pay = await page.evaluate(() => App.store.getState().settings.pay);
    if (pay.perPiece !== 0.5 || pay.minPerTour !== 40) throw new Error(JSON.stringify(pay));
    if ((await page.inputValue('#set-pp')) !== '0,5') throw new Error('Feld: ' + await page.inputValue('#set-pp'));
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

// ---- Stufe „view“: nur lesen ----
if (mock) {
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, true, { level: 'view', seed: SEED });
  const { step, click, expect } = stepper(page, errs);
  await step('kein Admin-Umschalter', async () => {
    if (await page.locator('#modebar').count()) throw new Error('Umschalter sichtbar');
    await page.locator('#menu').click(); await page.waitForTimeout(250);
    if (await page.locator('#menu-admin').count()) throw new Error('Menüpunkt Admin sichtbar');
    if (!(await page.locator('#menu-produkte').count()) || !(await page.locator('#menu-fahrtenbuch').count())) throw new Error('Menüpunkte fehlen');
    await page.locator('[role=dialog] button[aria-label="Schließen"]').click();
    await page.evaluate(() => App.actions.go('admin')); await page.waitForTimeout(200);
  });
  await expect('start');
  await click('Beispiel laden', 'button:has-text("Beispiel-Tour laden")');
  await page.evaluate(() => { App.actions.setPhase('fahren'); App.actions.go('fahren'); }); await page.waitForTimeout(300);
  await click('Hilfe ergänzen', '#help-edit');
  await step('Hilfe bleibt auf dem Gerät', async () => {
    await page.waitForSelector('#help-text', { timeout: 3000 });
    await page.fill('#help-text', 'Hintere Tür'); await page.locator('[role=dialog] button:has-text("Speichern")').click(); await page.waitForTimeout(600);
    await page.locator('#help-edit').click(); await page.waitForSelector('#help-text', { timeout: 3000 });
    if (!/nur lesen/.test(await page.locator('[role=dialog]').innerText())) throw new Error('Nur-lesen-Hinweis fehlt');
    await page.locator('[role=dialog] button:has-text("Abbrechen")').click(); await page.waitForTimeout(200);
    const r = await page.evaluate(() => { const s = App.store.getState(); const k = App.sel.currentStop(s.tour).helpKey; return { h: s.helps[k], writes: __mockClaude.writes.length }; });
    if (!r.h || r.h.text !== 'Hintere Tür') throw new Error('Hilfe nicht lokal gespeichert');
    if (r.writes !== 0) throw new Error('Schreibvorgänge: ' + r.writes);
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
  const { step, click, expect, text } = stepper(page, errs);
  const wrote = re => page.evaluate(s => __mockClaude.writes.some(w => new RegExp(s).test(w.path)), re.source);
  await step('Admin-Umschalter', async () => { await page.waitForSelector('#modebar', { timeout: 3000 }); });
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
  await click('Admin', '#mode-admin'); await expect('admin');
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
  await step('Problem melden', async () => {
    await page.evaluate(async () => { await App.actions.loadSampleTour(); App.actions.startDriving(); }); await page.waitForTimeout(400);
    await page.locator('#problem').click(); await page.waitForTimeout(200);
    await page.locator('[role=dialog] button:has-text("Adresse nicht gefunden")').click(); await page.waitForTimeout(700);
    if (!/Problem gemeldet/.test(await text('.toasts'))) throw new Error('Hinweis: ' + await text('.toasts'));
  });
  await step('Meldung im Admin', async () => {
    await page.evaluate(() => { App.actions.go('start'); }); await page.waitForTimeout(300);
    const badge = await text('#mode-admin'); if (!/1/.test(badge)) throw new Error('Zahl am Umschalter fehlt: ' + badge);
    await page.locator('#mode-admin').click(); await page.evaluate(() => App.actions.setAdminTab('meldungen')); await page.waitForTimeout(400);
    const card = page.locator('.report', { hasText: 'Adresse nicht gefunden' });
    await card.waitFor({ timeout: 4000 });
    if (!/Beispiel-Tour/.test(await card.innerText())) throw new Error('Chip Beispiel-Tour fehlt');
    await card.locator('[data-act=toggle]').click(); await page.waitForTimeout(500);
    await page.waitForFunction(() => App.store.getState().reports.some(r => r.reason === 'Adresse nicht gefunden' && r.status === 'erledigt'), null, { timeout: 4000 });
    await page.locator('#rep-filter').click(); await page.waitForTimeout(200);
    if (!/erledigt/.test(await text('main'))) throw new Error('erledigt nicht sichtbar');
  });
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Stufe owner (Produkt, Kartei, Zentral, Meldung)` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

await browser.close();
if (srv) srv.close();
console.log(failures ? `\n${failures} Fehler` : '\nAlles in Ordnung');
process.exit(failures ? 1 : 0);
