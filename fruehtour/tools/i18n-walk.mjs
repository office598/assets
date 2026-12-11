// Sprachprüfung im Browser. node tools/i18n-walk.mjs [--port 4310] [--lang xx|en|de] [--width 390] [--do "schritte"] [--shots ordner]
// --lang xx (Vorgabe): Prüfsprache. Jeder Text aus tr() steht in ⟦Klammern⟧. Ausgegeben wird, was sichtbar ist und
//   keine Klammern hat: entweder Daten (Namen, Adressen, Artikel – in Ordnung) oder ein vergessener Text.
// --lang en: gibt alle sichtbaren Texte je Schritt aus, zum Gegenlesen. Mit --shots auch Bilder.
//   Dazu je Schritt: Seite breiter als der Bildschirm? Texte in Knöpfen abgeschnitten? (--quiet: nur diese Befunde)
// --seed datei.json [--level interact] [--user u_fahrer]: Datenbank-Vorgaben für den Mock.
// --do: eigene Schritte, mit ; getrennt:  sample | go:<bildschirm> | phase:<phase> | click:<selektor> | eval:<js> | wait:<ms> | close | scan:<name>
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { listen } from './serve.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
const port = Number(opt('port', 4310));
const lang = opt('lang', 'xx');
const shots = opt('shots', '');
const width = Number(opt('width', 390));
const quiet = args.includes('--quiet');
const DEFAULT = [
  'go:start', 'scan:start', 'click:#menu', 'scan:menue', 'close',
  'go:einstellungen', 'scan:einstellungen',
  'go:einlesen', 'scan:einlesen',
  'sample', 'go:pruefen', 'scan:pruefen',
  'phase:packen', 'go:packen', 'scan:packen',
  'eval:App.actions.startTour && App.actions.startTour()', 'phase:fahren', 'go:fahren', 'scan:fahren',
  'click:#open-list', 'scan:fahren-liste', 'close',
  'click:#problem', 'scan:fahren-melden', 'close',
  'click:#stop-next', 'scan:fahren-ansicht', 'click:#peek-back',
  'phase:fertig', 'go:fertig', 'scan:fertig',
  'go:fahrtenbuch', 'scan:fahrtenbuch',
  'go:start', 'scan:start-mit-tour'
].join(';');
const steps = opt('do', DEFAULT).split(';').map(s => s.trim()).filter(Boolean);

let srv = null;
try { srv = await listen(port); } catch { /* läuft schon */ }
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: shots ? 2 : 1, locale: 'de-AT' });
await ctx.addInitScript(c => { globalThis.__mockClaudeConfig = c; }, opt('seed', '') ? { level: opt('level', 'interact'), userId: opt('user', 'u_fahrer'), seed: JSON.parse(fs.readFileSync(opt('seed', ''), 'utf8')) } : {});
await ctx.addInitScript({ path: path.join(HERE, 'mock-claude.js') });
await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, r => r.abort());
const page = await ctx.newPage();
const errs = [];
page.on('pageerror', e => errs.push('pageerror: ' + e.message));
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForSelector('#app *', { timeout: 8000 });
await page.waitForFunction(() => App.store.getState().caps.ready, null, { timeout: 12000 }).catch(() => {});
await page.evaluate(l => { App.i18n.force(l); App.actions.setSettings({ guideSeen: true }); }, lang);
if (shots) fs.mkdirSync(shots, { recursive: true });

const scan = (mode) => page.evaluate((mode) => {
  const vis = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const n = w.currentNode; const p = n.parentElement; if (!p || /^(SCRIPT|STYLE)$/.test(p.tagName) || !vis(p)) continue; const t = n.nodeValue.replace(/\s+/g, ' ').trim(); if (t) out.push(t); }
  document.querySelectorAll('[aria-label],[placeholder],[title],[alt]').forEach(el => { if (!vis(el)) return; ['aria-label', 'placeholder', 'title', 'alt'].forEach(a => { const v = el.getAttribute(a); if (v && v.trim()) out.push(a + '=' + v.trim()); }); });
  if (mode !== 'xx') return [...new Set(out)];
  // Daten aus dem Zustand kennen (Tour, Kartei, Einstellungen): die dürfen ohne Klammern stehen
  const data = new Set();
  const collect = v => { if (typeof v === 'string') { if (v.trim().length >= 3) data.add(v.trim()); } else if (Array.isArray(v)) v.forEach(collect); else if (v && typeof v === 'object') Object.keys(v).forEach(k => collect(v[k])); };
  const st = App.store.getState();
  [st.tour, st.helps, st.settings, st.history, st.lastTour, st.central, st.products, st.team, st.handovers, st.lists, st.statement, st.claims].forEach(collect);
  const known = [...data].sort((a, b) => b.length - a.length);
  const bad = [];
  for (const raw of out) {
    let t = raw, prev;
    do { prev = t; t = t.replace(/⟦[^⟦⟧]*⟧/g, ' '); } while (t !== prev);
    for (const d of known) if (t.includes(d)) t = t.split(d).join(' ');
    t = t.replace(/^(aria-label|placeholder|title|alt)=/, '').replace(/Sprache · Language|Frühtour/g, " ").replace(/\b(Google Maps|Waze|WhatsApp|Claude|PDF|Deutsch|English|km)\b/g, ' ');
    if (/[A-Za-zÄÖÜäöüß]{2,}/.test(t)) bad.push(raw.length > 110 ? raw.slice(0, 110) + '…' : raw);
  }
  return [...new Set(bad)];
}, mode);

// Passt der Text in dieser Sprache? Seite zu breit, Text in Knopf oder Marke abgeschnitten
const fit = () => page.evaluate(() => {
  const de = document.documentElement; const cut = [];
  document.querySelectorAll('button, a.btn, .chip, h1, h2, h3, label, .seg > button').forEach(el => {
    if (!el.getClientRects().length) return;
    if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2) cut.push((el.id ? '#' + el.id + ' ' : '') + (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40));
  });
  return { sw: de.scrollWidth, cw: de.clientWidth, cut: [...new Set(cut)] };
});
let total = 0, n = 0, tight = 0;
for (const s of steps) {
  const i = s.indexOf(':'); const cmd = i < 0 ? s : s.slice(0, i); const arg = i < 0 ? '' : s.slice(i + 1);
  try {
    if (cmd === 'sample') await page.evaluate(() => App.actions.loadSampleTour());
    else if (cmd === 'go') await page.evaluate(a => App.actions.go(a), arg);
    else if (cmd === 'phase') await page.evaluate(a => App.actions.setPhase(a), arg);
    else if (cmd === 'click') await page.locator(arg).first().click({ timeout: 4000 });
    else if (cmd === 'eval') await page.evaluate(arg);
    else if (cmd === 'wait') await page.waitForTimeout(Number(arg) || 300);
    else if (cmd === 'close') await page.evaluate(() => App.ui.closeSheets());
    else if (cmd === 'scan') {
      await page.waitForTimeout(350);
      const list = await scan(lang);
      if (shots) await page.screenshot({ path: path.join(shots, String(++n).padStart(2, '0') + '-' + arg + '.png') });
      if (lang === 'xx') { total += list.length; console.log((list.length ? 'OFFEN ' : 'ok    ') + arg + (list.length ? '\n   ' + list.join('\n   ') : '')); }
      else if (!quiet) console.log('== ' + arg + '\n   ' + list.join('\n   '));
      const f = await fit();
      if (f.sw > f.cw + 1) { tight++; console.log(`BREIT ${arg}: Seite ${f.sw} > ${f.cw}`); }
      if (f.cut.length) { tight += f.cut.length; console.log(`ENG   ${arg}: ` + f.cut.join(' | ')); }
      continue;
    }
    await page.waitForTimeout(250);
  } catch (e) { errs.push(s + ': ' + String(e.message).split('\n')[0]); }
}
if (errs.length) console.log('Fehler beim Ablauf:\n   ' + errs.join('\n   '));
console.log(tight ? `${tight} Stellen zu eng bei ${width} px` : `Platz reicht bei ${width} px`);
if (lang === 'xx') console.log(total ? `${total} Texte ohne Klammern (Daten sind in Ordnung, alles andere fehlt noch)` : 'Alles in Klammern');
await browser.close();
if (srv) srv.close();
process.exit(errs.length ? 1 : 0);
