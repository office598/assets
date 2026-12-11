(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect, useRef, Component } = App.lib;
  const tr = (k, v) => App.i18n.t(k, v); // Text in der gewählten Sprache; der deutsche Text ist der Schlüssel
  const trMark = App.i18n.mark;          // nur kennzeichnen (feste Listen am Dateianfang), übersetzt wird beim Zeichnen mit tr(wert)

  // ---------- Icons (24er Raster, Linie 2) ----------
  const P = {
    camera: '<path d="M3.5 8.5h3.2l1.6-2.6h7.4l1.6 2.6h3.2v11h-17z"/><circle cx="12" cy="13.5" r="3.6"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M3.5 17.5l5-4.5 4 3.5 3-2.5 5 4"/>',
    play: '<path d="M8 5.5v13l11-6.5z"/>',
    file: '<path d="M6 3.5h8l4 4v13H6z"/><path d="M14 3.5v4h4"/><path d="M9 13h6M9 16.5h6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    chevR: '<path d="M9 5l7 7-7 7"/>', chevL: '<path d="M15 5l-7 7 7 7"/>',
    chevD: '<path d="M5 9l7 7 7-7"/>', chevU: '<path d="M5 15l7-7 7 7"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
    updown: '<path d="M7.5 20V4M3.5 8l4-4 4 4M16.5 4v16M12.5 16l4 4 4-4"/>',
    nav: '<path d="M12 3l7.5 17.5L12 16.5 4.5 20.5z"/>',
    pin: '<path d="M12 21s-7-6-7-11a7 7 0 0114 0c0 5-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    alert: '<path d="M12 3.5l9.5 16.5h-19z"/><path d="M12 10v4.5M12 17.4v.2"/>',
    speaker: '<path d="M4 9.5v5h4l5 4v-13l-5 4z"/><path d="M16 9a4 4 0 010 6M18.6 6.4a8 8 0 010 11.2"/>',
    list: '<path d="M8.5 6h12M8.5 12h12M8.5 18h12M3.8 6h.2M3.8 12h.2M3.8 18h.2"/>',
    settings: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.4"/><circle cx="8" cy="17" r="2.4"/>',
    home: '<path d="M4 11l8-7 8 7v9.5H4z"/><path d="M10 20.5v-6h4v6"/>',
    bag: '<path d="M5.5 8h13l-1 12.5h-11z"/><path d="M9 8V6.5a3 3 0 016 0V8"/>',
    door: '<path d="M6.5 20.5v-17h11v17M3.5 20.5h17"/><path d="M14.5 12v.2"/>',
    undo: '<path d="M9 5L4 10l5 5"/><path d="M4 10h9a6 6 0 010 11h-3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
    key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3M14 9l2 2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5.5l3.5 2"/>',
    route: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M8.5 18H15a3.2 3.2 0 000-6.4H9A3.2 3.2 0 019 5.2h6.5"/>',
    menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.2"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    spin: '<path d="M12 3.5a8.5 8.5 0 108.5 8.5"/>',
    book: '<path d="M5 4.5h11a3 3 0 013 3v12H8a3 3 0 01-3-3z"/><path d="M5 16.5a3 3 0 013-3h11M9 8h6"/>',
    shield: '<path d="M12 3.5l7 2.8v5.2c0 4.3-3 7.6-7 9-4-1.4-7-4.7-7-9V6.3z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    msg: '<path d="M4 5.5h16v11H11l-4.5 3.5v-3.5H4z"/><path d="M8 10h8M8 13h5"/>',
    box: '<path d="M3.5 7.5L12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5L12 11.5l8.5-4M12 11.5v9"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>',
    phone: '<path d="M7 3.5h3l1.5 4-2 1.3a11 11 0 005.7 5.7l1.3-2 4 1.5v3a2 2 0 01-2 2A15 15 0 013.5 5.5a2 2 0 013.5-2z"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    euro: '<path d="M17.5 6.5A6.5 6.5 0 007 9.5v5a6.5 6.5 0 0010.5 3M4.5 10.5h9M4.5 13.5h9"/>',
    users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19.5c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5"/><path d="M16 5.5a3 3 0 010 6M17.5 14.3c2 .5 3.5 2.3 3.5 5.2"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5v-2a2 2 0 00-2-2h-7a2 2 0 00-2 2v7a2 2 0 002 2h2"/>'
  };
  function Icon({ n, size = 24, cls = '' }) {
    return html`<svg class=${cls} width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" dangerouslySetInnerHTML=${{ __html: P[n] || '' }}></svg>`;
  }

  // ---------- kleine Bausteine ----------
  function Chip({ tone = '', icon, children }) {
    return html`<span class=${'chip ' + tone}>${icon ? html`<${Icon} n=${icon} size=${16} />` : null}${children}</span>`;
  }
  function Note({ tone = '', icon, guide, children }) {
    return html`<div class=${'note ' + tone} role=${tone === 'bad' ? 'alert' : undefined} data-guide=${guide}>${icon ? html`<${Icon} n=${icon} size=${22} />` : null}<div class="grow">${children}</div></div>`;
  }
  function Progress({ value, tone = '', label }) {
    const v = Math.max(0, Math.min(100, Math.round(value)));
    return html`<div class=${'progress ' + tone} role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${v} aria-label=${label || tr('Fortschritt')}><i style=${{ width: v + '%' }}></i></div>`;
  }
  function Field({ id, label, hint, children }) {
    return html`<div class="field"><label for=${id}>${label}</label>${children}${hint ? html`<div class="hint">${hint}</div>` : null}</div>`;
  }
  function Seg({ value, options, onChange, label, cls = '' }) {
    return html`<div class=${'seg ' + cls} role="group" aria-label=${label}>${options.map(o => html`<button type="button" key=${o.value} aria-pressed=${value === o.value ? 'true' : 'false'} onClick=${() => onChange(o.value)}>${o.label}</button>`)}</div>`;
  }
  // Zahl-Eingabe: der Text bleibt lokal, erst beim Verlassen des Feldes wird übernommen (onCommit bekommt Zahl oder null)
  function NumInput({ id, value, placeholder, onCommit, label, money }) {
    const fmt = money ? moneyIn : numIn;
    const [t, setT] = useState(fmt(value));
    const focus = useRef(false);
    useEffect(() => { if (!focus.current) setT(fmt(value)); }, [value]);
    const commit = () => {
      focus.current = false;
      const n = App.model.parseMoney(t);
      setT(fmt(n));
      onCommit(n);
    };
    return html`<input class="input" id=${id} inputmode="decimal" autocomplete="off" aria-label=${label} placeholder=${placeholder || ''} value=${t}
      onFocus=${() => { focus.current = true; }} onInput=${e => setT(e.target.value)} onBlur=${commit} onKeyDown=${e => { if (e.key === 'Enter') e.target.blur(); }} />`;
  }
  function CheckRow({ checked, onToggle, qty, children, id }) {
    return html`<button type="button" id=${id} class="check" role="checkbox" aria-checked=${checked ? 'true' : 'false'} onClick=${onToggle}>
      <span class="box">${checked ? html`<${Icon} n="check" size=${22} />` : null}</span>
      ${qty != null ? html`<span class="qty">${qty} ×</span>` : null}
      <span class="txt">${children}</span></button>`;
  }

  // ---------- Sheets und Bestätigungen ----------
  let sheets = []; const sheetSubs = new Set();
  function emitSheets() { sheetSubs.forEach(f => f(sheets.slice())); }
  let sheetSeq = 0;
  function showSheet(comp, props) {
    const id = ++sheetSeq;
    const close = () => { sheets = sheets.filter(s => s.id !== id); emitSheets(); };
    sheets = sheets.concat([{ id, comp, props: props || {}, close }]);
    emitSheets();
    return close;
  }
  // alle offenen Blätter schließen (die Führung braucht das beim Schrittwechsel)
  function closeSheets() { if (sheets.length) { sheets = []; emitSheets(); } }
  function Sheet({ title, onClose, children, foot, mid, guide }) {
    const ref = useRef(null);
    useEffect(() => {
      const prev = document.activeElement;
      const onKey = e => { if (e.key === 'Escape') onClose && onClose(); };
      document.addEventListener('keydown', onKey);
      const first = ref.current && ref.current.querySelector('input:not([type=file]),textarea,select,button.primary,.sheet-body button');
      if (first && !mid) { /* kein automatisches Fokussieren: Tastatur bleibt zu */ }
      return () => { document.removeEventListener('keydown', onKey); try { prev && prev.focus && prev.focus(); } catch (e) { /* egal */ } };
    }, []);
    return html`<div class=${'shade' + (mid ? ' mid' : '')} onClick=${e => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label=${title} ref=${ref} data-guide=${guide}>
        <div class="sheet-head"><h2>${title}</h2><button type="button" class="ib" aria-label=${tr('Schließen')} onClick=${onClose}><${Icon} n="x" /></button></div>
        <div class="sheet-body">${children}</div>
        ${foot ? html`<div class="sheet-foot">${foot}</div>` : null}
      </div></div>`;
  }
  function ConfirmSheet({ close, opts, done }) {
    const fin = v => { close(); done(v); };
    return html`<${Sheet} title=${opts.title} mid=${true} onClose=${() => fin(false)}
      foot=${html`<button type="button" class="btn" onClick=${() => fin(false)}>${opts.cancel || tr('Abbrechen')}</button>
        <button type="button" class=${'btn ' + (opts.danger ? 'danger' : 'primary')} style=${opts.danger ? { background: 'var(--bad)', color: 'var(--surface)', borderColor: 'var(--bad)' } : { minHeight: '48px', fontSize: '19px' }} onClick=${() => fin(true)}>${opts.ok || 'OK'}</button>`}>
      <p style="font-size:18px;margin:0">${opts.text}</p></${Sheet}>`;
  }
  function confirm(opts) {
    return new Promise(res => { showSheet(ConfirmSheet, { opts, done: res }); });
  }
  function SheetHost() {
    const [list, setList] = useState(sheets);
    useEffect(() => { sheetSubs.add(setList); return () => sheetSubs.delete(setList); }, []);
    useEffect(() => {
      try { document.body.style.overflow = list.length ? 'hidden' : ''; } catch (e) { /* egal */ }
    }, [list.length]);
    return html`${list.map(s => html`<${s.comp} key=${s.id} close=${s.close} ...${s.props} />`)}`;
  }

  // ---------- Hinweise (Toast) ----------
  let toasts = []; const toastSubs = new Set(); let toastSeq = 0;
  function toast(text, o) {
    o = o || {};
    const id = ++toastSeq;
    const t = { id, text, label: o.label, run: o.run, bad: !!o.bad };
    toasts = toasts.concat([t]).slice(-2);
    toastSubs.forEach(f => f(toasts.slice()));
    setTimeout(() => dismiss(id), o.ms || (o.label ? 7000 : 3500));
  }
  function dismiss(id) { toasts = toasts.filter(t => t.id !== id); toastSubs.forEach(f => f(toasts.slice())); }
  function ToastHost() {
    const [list, setList] = useState(toasts);
    useEffect(() => { toastSubs.add(setList); return () => toastSubs.delete(setList); }, []);
    return html`<div class="toasts" role="status" aria-live="polite">${list.map(t => html`<div class=${'toast' + (t.bad ? ' bad' : '')} key=${t.id}>
      <span class="grow">${t.text}</span>
      ${t.label ? html`<button type="button" onClick=${() => { dismiss(t.id); t.run && t.run(); }}>${t.label}</button>` : null}</div>`)}</div>`;
  }

  // ---------- Fehlergrenze ----------
  class Boundary extends Component {
    constructor(p) { super(p); this.state = { err: null }; }
    componentDidCatch(err) { this.setState({ err }); try { console.error(err); } catch (e) { /* egal */ } }
    render() {
      if (!this.state.err) return this.props.children;
      const msg = String((this.state.err && (this.state.err.stack || this.state.err.message)) || this.state.err);
      return html`<div class="wrap"><div class="errbox ui-error" role="alert"><h2 class="h3">${tr('Da ist etwas schiefgegangen')}</h2>
        <p>${tr('Deine Tour ist auf dem Gerät gespeichert. Versuch es nochmal oder geh zurück zum Start.')}</p>
        <div class="row wrapr"><button type="button" class="btn" onClick=${() => this.setState({ err: null })}>${tr('Nochmal versuchen')}</button>
        <button type="button" class="btn" onClick=${() => { this.setState({ err: null }); try { App.actions.go('start'); } catch (e) { /* egal */ } }}>${tr('Zum Start')}</button></div>
        <pre>${msg.slice(0, 600)}</pre></div></div>`;
    }
  }

  // ---------- Formatierung ----------
  function fmtDate(d) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || '');
    if (!m) return d || '';
    return m[3] + '.' + m[2] + '.' + m[1];
  }
  function fmtDateShort(d) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''); return m ? m[3] + '.' + m[2] + '.' : (d || ''); }
  function fmtTime(ts) {
    const d = ts instanceof Date ? ts : new Date(ts);
    if (isNaN(d)) return '';
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function fmtDur(ms) {
    const min = Math.max(0, Math.round(ms / 60000));
    return min >= 60 ? Math.floor(min / 60) + ' ' + tr('Std.') + ' ' + String(min % 60).padStart(2, '0') + ' ' + tr('Min.') : min + ' ' + tr('Min.');
  }
  const MONTHS = [trMark('Jänner'), trMark('Februar'), trMark('März'), trMark('April'), trMark('Mai'), trMark('Juni'), trMark('Juli'), trMark('August'), trMark('September'), trMark('Oktober'), trMark('November'), trMark('Dezember')];
  function fmtMonth(ym) { const m = /^(\d{4})-(\d{2})$/.exec(ym || ''); return m ? (MONTHS[+m[2] - 1] ? tr(MONTHS[+m[2] - 1]) : m[2]) + ' ' + m[1] : (ym || ''); }
  function fmtHM(min) { if (typeof min !== 'number' || !isFinite(min)) return '–'; const m = Math.max(0, Math.round(min)); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') + ' h'; }
  // Zahl für ein Eingabefeld: 0.5 -> "0,5"
  function numIn(n) { return typeof n === 'number' && isFinite(n) ? String(n).replace('.', ',') : ''; }
  // Geldbetrag fürs Eingabefeld: 0.5 -> "0,50", 40 -> "40", 0.375 -> "0,375"
  function moneyIn(n) {
    if (typeof n !== 'number' || !isFinite(n)) return '';
    if (n % 1 === 0) return String(n);
    const two = Math.round(n * 100) / 100;
    return (two === n ? n.toFixed(2) : String(n)).replace('.', ',');
  }
  function plural(n, one, many) { return App.i18n.plural(n, one, many); }

  App.ui = { Icon, Chip, Note, Progress, Field, Seg, NumInput, CheckRow, Sheet, showSheet, closeSheets, confirm, SheetHost, toast, ToastHost, Boundary, fmtDate, fmtDateShort, fmtTime, fmtDur, fmtMonth, fmtHM, numIn, moneyIn, plural };
})(typeof window !== 'undefined' ? window : globalThis);
