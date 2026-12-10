// Screenshot. node tools/shot.mjs --port 4200 --screen start --out datei.png [--width 390 --height 844] [--dark|--light] [--mock] [--full] [--eval "JS"]
// Mock-Hebel: --level owner|admin|interact|view, --seed datei.json (Datenbank vorbelegen), --user u_x.
// --eval läuft nach dem Start (darf Promise zurückgeben); --screen wechselt danach mit App.actions.go.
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
const screen = opt('screen', '');
const out = opt('out', 'shot.png');
const width = Number(opt('width', 390)), height = Number(opt('height', 844));
const evalJs = opt('eval', '');
const theme = flag('dark') ? 'dark' : flag('light') ? 'light' : '';

let srv = null;
try { srv = await listen(port); } catch { /* läuft schon */ }
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, colorScheme: theme === 'dark' ? 'dark' : 'light', locale: 'de-AT' });
const page = await ctx.newPage();
if (flag('mock')) {
  const cfg = {};
  if (opt('level', '')) cfg.level = opt('level');
  if (opt('user', '')) cfg.userId = opt('user');
  if (opt('seed', '')) cfg.seed = JSON.parse((await import('node:fs')).readFileSync(opt('seed'), 'utf8'));
  await page.addInitScript(c => { globalThis.__mockClaudeConfig = c; }, cfg);
}
if (flag('mock')) await page.addInitScript({ path: path.join(HERE, 'mock-claude.js') });
page.on('pageerror', e => console.error('PAGEERROR', e.message));
page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) console.error('CONSOLE', m.text()); });
await page.goto(`http://127.0.0.1:${port}/`);
await page.waitForSelector('#app *', { timeout: 8000 });
if (flag('mock')) await page.waitForFunction(() => window.App && App.store.getState().caps.ready, null, { timeout: 12000 }).catch(() => console.error('caps nicht bereit'));
if (theme) await page.evaluate(t => App.actions.setSettings({ theme: t }), theme);
if (evalJs) await page.evaluate(evalJs);
if (screen) await page.evaluate(s => { if (s === 'admin') App.actions.adminLogin('Test', 'Test'); App.actions.go(s); }, screen); // Admin-Bereich: vorläufige Anmeldung vorab
await page.waitForTimeout(600);
await page.screenshot({ path: out, fullPage: flag('full') });
console.log('Gespeichert:', out);
await browser.close();
if (srv) srv.close();
