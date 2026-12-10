// Sprachprüfung ohne Browser. node tools/i18n-check.mjs [--files a.js,b.js] [--lang en] [--template hu]
// 1. Jeder Text, der im Code mit tr('…'), trMark('…') oder plural(n, '…', '…') steht, braucht eine Übersetzung.
// 2. In den Ansichten darf kein sichtbarer Text mehr ohne tr() stehen (Textknoten, aria-label, placeholder, …).
// 3. Platzhalter wie {n} müssen in Schlüssel und Übersetzung dieselben sein.
// 4. tr() darf nicht schon beim Laden der Datei laufen (dann stünde die Sprache noch nicht fest).
// --template hu  gibt eine Vorlage für eine neue Sprache aus (alle Schlüssel, Englisch als Hilfe).
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };

// Dateien mit Texten für Fahrer. Der Admin-Bereich (views-admin) bleibt vorerst deutsch.
const VIEWS = ['app.js', 'ui.js', 'views.js', 'views-fahren.js', 'views-produkte.js', 'guide.js'];
const CORE = ['model.js', 'store.js', 'extract.js', 'pdfparse.js', 'platform.js', 'maps.js', 'demo.js'];
const only = opt('files', '');
const files = only ? only.split(',').map(s => s.trim()).filter(Boolean) : VIEWS.concat(CORE);
const lang = opt('lang', 'en');
const template = opt('template', '');

// Sichtbare Texte, die in jeder Sprache gleich bleiben
const SAME = new Set(['Google Maps', 'Waze', 'WhatsApp', 'Claude', 'PDF', 'OK', 'km', 'Deutsch', 'English', 'Frühtour', 'Sprache · Language', 'Sprache · Language']);
const TEXT_ATTRS = new Set(['aria-label', 'placeholder', 'title', 'label', 'alt', 'hint', 'ok', 'cancel']);
const TEXT_PROPS = new Set(['title', 'text', 'ok', 'cancel', 'label', 'hint', 'placeholder', 'note']);
const LETTERS = /[A-Za-zÄÖÜäöüß]{2,}/;
const isText = s => LETTERS.test(s) && !SAME.has(s.trim());

globalThis.App = globalThis.App || {};
await import(path.join(ROOT, 'js', 'i18n.js'));
const I = globalThis.App.i18n;
const langDir = path.join(ROOT, 'js', 'lang');
for (const f of fs.existsSync(langDir) ? fs.readdirSync(langDir).sort() : []) if (f.endsWith('.js')) await import(path.join(langDir, f));

const used = new Map();   // Schlüssel -> ['datei:zeile', …]
const errors = [], warns = [];
const note = (key, where) => { if (!used.has(key)) used.set(key, []); used.get(key).push(where); };
const lit = n => n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text : null;
const calleeName = n => ts.isIdentifier(n) ? n.text : ts.isPropertyAccessExpression(n) ? n.name.text : '';

function scan(file) {
  const full = path.join(ROOT, 'js', file);
  const src = fs.readFileSync(full, 'utf8');
  const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const view = VIEWS.includes(file);
  const at = n => file + ':' + (sf.getLineAndCharacterOfPosition(n.getStart ? n.getStart(sf) : n).line + 1);
  const inTr = new Set(); // Zeichenketten, die schon in tr()/trMark()/plural() stehen

  function template(node) {
    // Textknoten und feste Attributwerte in html`…`: kleine Zustandsmaschine über alle Teile
    const tpl = node.template;
    const parts = ts.isNoSubstitutionTemplateLiteral(tpl) ? [tpl] : [tpl.head].concat(tpl.templateSpans.map(s => s.literal));
    let inTag = false, quote = '';
    for (const p of parts) {
      const s = p.text; let buf = ''; let tagBuf = '';
      const flushText = () => { const x = buf.replace(/\s+/g, ' ').trim(); if (x && isText(x)) errors.push(`${at(p)} Text ohne tr(): „${x.slice(0, 70)}“`); buf = ''; };
      const flushTag = () => {
        const re = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; let m;
        while ((m = re.exec(tagBuf))) { const v = m[2] != null ? m[2] : m[3]; if (TEXT_ATTRS.has(m[1]) && isText(v)) errors.push(`${at(p)} ${m[1]} ohne tr(): „${v.slice(0, 70)}“`); }
        tagBuf = '';
      };
      for (const ch of s) {
        if (inTag) {
          tagBuf += ch;
          if (quote) { if (ch === quote) quote = ''; }
          else if (ch === '"' || ch === "'") quote = ch;
          else if (ch === '>') { inTag = false; flushTag(); }
        } else if (ch === '<') { flushText(); inTag = true; tagBuf = '<'; }
        else buf += ch;
      }
      if (inTag) flushTag(); else flushText();
    }
  }

  function walk(n) {
    if (ts.isCallExpression(n)) {
      const name = calleeName(n.expression);
      if (name === 'tr' || name === 'trMark') {
        // tr() darf erst beim Zeichnen laufen: außerhalb der Dateihülle muss noch eine Funktion darum liegen
        if (name === 'tr') { let depth = 0; for (let p = n.parent; p; p = p.parent) if (ts.isFunctionLike(p)) depth++; if (depth < 2) errors.push(`${at(n)} tr() läuft schon beim Laden der Datei – hier trMark() nehmen`); }
        const k = lit(n.arguments[0]);
        if (k != null) { note(k, at(n)); inTr.add(n.arguments[0]); }
        else if (name === 'trMark') errors.push(`${at(n)} trMark() braucht einen festen Text`);
      } else if (name === 'plural') {
        [n.arguments[1], n.arguments[2]].forEach(a => { const k = lit(a); if (k != null) { note(k, at(n)); inTr.add(a); } });
      } else if (view && name === 'toast') {
        const k = lit(n.arguments[0]); if (k != null && isText(k)) errors.push(`${at(n)} toast ohne tr(): „${k.slice(0, 70)}“`);
      }
    }
    if (ts.isTaggedTemplateExpression(n) && n.tag.getText(sf) === 'html') template(n);
    if (view && ts.isPropertyAssignment(n) && TEXT_PROPS.has(n.name.getText(sf))) {
      const k = lit(n.initializer); if (k != null && isText(k) && /[A-ZÄÖÜ ]|[äöüß]/.test(k)) errors.push(`${at(n)} ${n.name.getText(sf)}: ohne tr(): „${k.slice(0, 70)}“`);
    }
    ts.forEachChild(n, walk);
    // übrige Zeichenketten in Ansichten, die nach Text aussehen (nur Hinweis)
    if (view && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && !inTr.has(n) && !ts.isTaggedTemplateExpression(n.parent)) {
      const k = n.text;
      const looks = (/[A-ZÄÖÜ][a-zäöüß]{2,}/.test(k) || /[äöüß]/.test(k) || /^ [a-zäöü]{3,}|[a-zäöü]{3,} $/.test(k)) && !/^[A-Z0-9_]+$/.test(k);
      const p = n.parent;
      const skip = SAME.has(k.trim()) || /^(M|L|H|Z|C)[\d .,-]/.test(k) || k.includes('<path') || k.includes('<circle') || k.includes('<rect') ||
        (ts.isPropertyAssignment(p) && TEXT_PROPS.has(p.name.getText(sf))) ||
        (ts.isCallExpression(p) && ['toast', 'addEventListener', 'removeEventListener', 'querySelector', 'querySelectorAll', 'getElementById', 'setProperty', 'removeProperty', 'go', 'includes', 'indexOf'].includes(calleeName(p.expression))) ||
        (ts.isBinaryExpression(p) && [ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken].includes(p.operatorToken.kind)) ||
        ts.isCaseClause(p);
      if (looks && !skip) warns.push(`${at(n)} sieht nach Text aus: „${k.slice(0, 70)}“`);
    }
  }
  walk(sf);
}
for (const f of files) scan(f);

if (template) {
  const keys = [...used.keys()].sort((a, b) => a.localeCompare(b, 'de'));
  const q = s => "'" + String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n') + "'";
  console.log(`// Frühtour – Sprache „${template}“. Schlüssel = deutscher Text, Wert = Übersetzung. Kommentar = Englisch als Hilfe.`);
  console.log(`// In js/i18n.js bei LANGS eintragen und in index.html laden.`);
  console.log(`(function (root) {\n  root.App.i18n.add(${q(template)}, {`);
  I.set('en');
  for (const k of keys) console.log(`    ${q(k)}: '', // ${I.has('en', k) ? I.t(k).replace(/\n/g, ' ') : ''}`);
  console.log(`  });\n})(typeof window !== 'undefined' ? window : globalThis);`);
  process.exit(0);
}

// Übersetzungen prüfen
const ph = s => (String(s).match(/\{\w+\}/g) || []).slice().sort().join(',');
let missing = 0;
for (const [k, where] of used) {
  if (!I.has(lang, k)) { missing++; errors.push(`${where[0]} keine Übersetzung (${lang}) für: „${k.slice(0, 90)}“`); continue; }
  I.set(lang); const v = I.t(k); I.set('de');
  if (ph(k.replace(/##[^#]*$/, '')) !== ph(v)) errors.push(`${where[0]} Platzhalter verschieden: „${k.slice(0, 60)}“ -> „${v.slice(0, 60)}“`);
}
if (!only) for (const k of I.keys(lang)) if (!used.has(k)) warns.push(`Eintrag wird nicht benutzt (${lang}): „${k.slice(0, 80)}“`);

if (warns.length) console.log('Hinweise (' + warns.length + '):\n  ' + warns.join('\n  '));
if (errors.length) console.log('Fehler (' + errors.length + '):\n  ' + errors.join('\n  '));
console.log(`${files.length} Dateien, ${used.size} Texte, ${missing} ohne Übersetzung, ${errors.length} Fehler, ${warns.length} Hinweise`);
process.exit(errors.length ? 1 : 0);
