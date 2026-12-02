// Rauchtest. node tools/smoke.mjs [--port 4200] [--mock] [--eval "JS"] [--quick]
// Prüft alle Bildschirme (390, 360, 1280 breit), dann die Beispiel-Tour von Start bis Fertig über die Oberfläche.
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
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
const SCREENS = ['start', 'einlesen', 'pruefen', 'packen', 'fahren', 'fertig', 'hilfen', 'einstellungen'];
const ignore = t => /fonts\.g|fonts\.gstatic|ERR_NAME|ERR_INTERNET|ERR_CONNECTION|ERR_PROXY|ERR_TUNNEL|ERR_FAILED|Failed to load resource/.test(t);

let srv = null;
try { srv = await listen(port); } catch { /* läuft schon */ }
const browser = await chromium.launch();
let failures = 0;

async function open(w, h, errs, dark) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, colorScheme: dark ? 'dark' : 'light' });
  if (mock) await ctx.addInitScript({ path: path.join(HERE, 'mock-claude.js') });
  // Navigations-Links nicht wirklich laden
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !ignore(m.text())) errs.push('console: ' + m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.waitForSelector('#app *', { timeout: 8000 }).catch(() => errs.push('App nicht gemountet'));
  if (mock) await page.waitForFunction(() => App.store.getState().caps.ready, null, { timeout: 12000 }).catch(() => errs.push('caps nicht bereit'));
  if (evalJs) await page.evaluate(evalJs);
  return { ctx, page };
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
  const { ctx, page } = await open(w, h, errs, false);
  for (const s of SCREENS) {
    const before = errs.length;
    await page.evaluate(async s => {
      const A = App.actions;
      if (!['start', 'einlesen', 'hilfen', 'einstellungen'].includes(s) && !App.store.getState().tour) await A.loadSampleTour();
      if (s === 'fertig' || s === 'fahren') A.setPhase(s);
      A.go(s);
    }, s);
    await page.waitForTimeout(250);
    const m = await metrics(page);
    if (m.sw > m.cw + 1) errs.push(`horizontales Scrollen: ${m.sw} > ${m.cw}`);
    if (m.boundary) errs.push('Fehlerkasten (.ui-error) sichtbar');
    if (m.txt.trim().length < 20) errs.push('Seite praktisch leer');
    if (m.small.length) console.log(`   Hinweis kleine Tippflächen (${s}): ${m.small.slice(0, 4).join('; ')}`);
    const bad = errs.slice(before);
    failures += bad.length;
    console.log(`${bad.length ? 'FEHLER' : 'ok    '} ${w}x${h} ${s}` + (bad.length ? '\n   ' + bad.join('\n   ') : ''));
  }
  await ctx.close();
}

// ---- Geschichte: Beispiel-Tour von Start bis Fertig über die Oberfläche ----
{
  const errs = [];
  const { ctx, page } = await open(390, 844, errs, true);
  const step = async (name, fn) => { try { await fn(); } catch (e) { errs.push(name + ': ' + String(e.message).split('\n')[0]); } };
  const click = async (name, sel) => step(name, async () => { await page.locator(sel).first().click({ timeout: 4000 }); await page.waitForTimeout(150); });
  const scr = () => page.evaluate(() => App.store.getState().screen);
  const expect = async s => { const c = await scr(); if (c !== s) errs.push(`Bildschirm ${c}, erwartet ${s}`); };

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
  await click('Ladeliste abhaken', '.check >> nth=0');
  await click('Sackerl', '.seg button:has-text("Sackerl")');
  await click('Tour starten', 'button:has-text("Tour starten")'); await expect('fahren');
  const total = await page.evaluate(() => App.sel.progress(App.store.getState().tour).total);
  let guard = 0, sawEtappe = false;
  for (let i = 0; i < total && guard++ < 40; i++) {
    const a = page.locator('[data-role=done]').first();
    const n = await a.count();
    if (!n) { errs.push('Hauptknopf fehlt bei Stopp ' + i); break; }
    const tag = await a.evaluate(e => e.tagName), href = await a.getAttribute('href'), tgt = await a.getAttribute('target');
    if (i < total - 1 && tag !== 'A') errs.push('Hauptknopf kein Link bei Stopp ' + i);
    if (tag === 'A' && !/^https?:\/\//.test(href || '')) errs.push('Hauptknopf ohne Link bei Stopp ' + i + ': ' + href);
    if (tag === 'A' && tgt !== '_blank') errs.push('target fehlt');
    if (i === 2) { // Etappen-Umschalter einmal berühren
      await step('Etappe', async () => { await page.evaluate(() => [...document.querySelectorAll('.seg button')].find(b => /10er/.test(b.textContent)).click()); await page.waitForTimeout(200); }); sawEtappe = !!(await page.locator('.etappe-band').count());
      await step('Einzeln', async () => { await page.evaluate(() => [...document.querySelectorAll('.seg button')].find(b => /Einzeln/.test(b.textContent)).click()); await page.waitForTimeout(200); });
    }
    await a.click({ timeout: 4000, noWaitAfter: true }).catch(e => errs.push('Klick: ' + e.message.split('\n')[0]));
    await page.waitForTimeout(120);
    for (const p of ctx.pages()) if (p !== page) await p.close().catch(() => {});
  }
  if (!sawEtappe) errs.push('Etappenband fehlt');
  await page.waitForTimeout(300);
  await expect('fertig');
  const t = await page.evaluate(() => document.getElementById('app').innerText);
  if (!/Nach Hause navigieren|Tour abschließen/.test(t)) errs.push('Fertig-Bildschirm unvollständig');
  await click('Tour abschließen', 'button:has-text("Tour abschließen")');
  await step('Bestätigen', async () => { const b = page.locator('[role=dialog] button:has-text("Abschließen")'); if (await b.count()) await b.first().click(); });
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({ tour: !!App.store.getState().tour, last: !!App.store.getState().lastTour, screen: App.store.getState().screen }));
  if (after.tour) errs.push('Tour nach Abschluss noch da');
  failures += errs.length;
  console.log(`${errs.length ? 'FEHLER' : 'ok    '} Geschichte Start bis Fertig${mock ? ' (mit Claude-Ersatz)' : ' (ohne Claude)'}` + (errs.length ? '\n   ' + errs.join('\n   ') : ''));
  await ctx.close();
}

await browser.close();
if (srv) srv.close();
console.log(failures ? `\n${failures} Fehler` : '\nAlles in Ordnung');
process.exit(failures ? 1 : 0);
