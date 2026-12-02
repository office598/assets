(function (root) {
  const App = root.App = root.App || {};
  const { html, render, useEffect, useRef } = App.lib;
  const U = App.ui; const V = App.views;
  const { Icon } = U;

  // ---------- Darstellung ----------
  function resolveTheme(pref, now) {
    if (pref === 'light' || pref === 'dark') return pref;
    const h = (now || new Date()).getHours();
    return (h >= 19 || h < 7) ? 'dark' : 'light';
  }
  function applyTheme(pref) {
    try { document.documentElement.dataset.appTheme = resolveTheme(pref); } catch (e) { /* egal */ }
  }
  App.resolveTheme = resolveTheme;

  const TITLES = { start: 'Frühtour', einlesen: 'Liste einlesen', pruefen: 'Prüfen', packen: 'Packen', fahren: 'Fahren', fertig: 'Fertig', hilfen: 'Kundenkartei', einstellungen: 'Einstellungen', admin: 'Admin-Bereich', produkte: 'Produkte', fahrtenbuch: 'Fahrtenbuch' };
  const BACK = { einlesen: 'start', pruefen: 'start', packen: 'pruefen', fahren: 'start', fertig: 'fahren' };
  const SIDE = ['hilfen', 'einstellungen', 'admin', 'produkte', 'fahrtenbuch'];
  let lastMain = 'start'; // wohin „Zurück“ aus den Nebenbildschirmen führt
  let interacted = false;

  function Menu({ close }) {
    const s = App.useStore();
    const go = sc => { close(); App.actions.go(sc); };
    return html`<${U.Sheet} title="Menü" onClose=${close}><div class="menu-list">
      <button type="button" class="btn block" onClick=${() => go('start')}><${Icon} n="home" />Start</button>
      <button type="button" class="btn block" id="menu-produkte" onClick=${() => go('produkte')}><${Icon} n="bag" />Produkte</button>
      <button type="button" class="btn block" id="menu-hilfen" onClick=${() => go('hilfen')}><${Icon} n="key" />Kundenkartei</button>
      <button type="button" class="btn block" id="menu-fahrtenbuch" onClick=${() => go('fahrtenbuch')}><${Icon} n="book" />Fahrtenbuch</button>
      <button type="button" class="btn block" id="menu-settings" onClick=${() => go('einstellungen')}><${Icon} n="settings" />Einstellungen</button>
      <button type="button" class="btn block" id="menu-guide" onClick=${() => { close(); if (!App.guide.start()) U.toast('Warte, bis das Einlesen fertig ist.'); }}><${Icon} n="play" />Führung</button>
      ${s.caps && s.caps.isAdmin ? html`<button type="button" class="btn block" id="menu-admin" onClick=${() => go('admin')}><${Icon} n="shield" />Admin-Bereich</button>` : null}</div></${U.Sheet}>`;
  }

  function TopBar({ screen, tour }) {
    const side = SIDE.indexOf(screen) >= 0;
    const back = side ? lastMain : BACK[screen];
    const goBack = () => {
      if (screen === 'packen') App.actions.setPhase('pruefen');
      App.actions.go(back || 'start');
    };
    const title = screen === 'pruefen' && tour ? 'Prüfen' : TITLES[screen] || 'Frühtour';
    return html`<header class="topbar"><div class="wrap">
      ${back ? html`<button type="button" class="ib" aria-label="Zurück" id="back" onClick=${goBack}><${Icon} n="chevL" size=${28} /></button>` : null}
      <h1>${title}</h1>
      <button type="button" class="ib" aria-label="Menü" id="menu" onClick=${() => U.showSheet(Menu, {})}><${Icon} n="menu" size=${28} /></button>
    </div></header>`;
  }

  // Zweite Zeile nur für Admins: Fahrer | Admin
  function ModeBar({ screen, open }) {
    const adminMode = screen === 'admin';
    return html`<div class="modebar"><div class="wrap"><div class="seg slim" role="group" aria-label="Ansicht" id="modebar" data-guide="modebar">
      <button type="button" id="mode-driver" aria-pressed=${!adminMode ? 'true' : 'false'} onClick=${() => { if (adminMode) App.actions.go(lastMain); }}>Fahrer</button>
      <button type="button" id="mode-admin" aria-pressed=${adminMode ? 'true' : 'false'} onClick=${() => App.actions.go('admin')}>Admin${open > 0 ? html`<span class="badge" aria-label=${open + ' offene Meldungen'}>${open}</span>` : null}</button>
    </div></div></div>`;
  }

  function Screen({ s }) {
    const m = { start: V.Start, einlesen: V.Einlesen, pruefen: V.Pruefen, packen: V.Packen, fahren: V.Fahren, fertig: V.Fertig, hilfen: V.Hilfen, einstellungen: V.Einstellungen, admin: V.Admin, produkte: V.Produkte, fahrtenbuch: V.Fahrtenbuch };
    const C = m[s.screen] || V.Start;
    return html`<${C} s=${s} key=${s.screen} />`;
  }

  function Root() {
    const s = App.useStore();
    const screen = s.screen || 'start';
    if (SIDE.indexOf(screen) < 0) lastMain = screen;
    const prevScreen = useRef(screen);

    // Darstellung: sofort und alle paar Minuten neu bestimmen
    useEffect(() => {
      applyTheme(s.settings.theme);
      const t = setInterval(() => applyTheme(App.store.getState().settings.theme), 180000);
      return () => clearInterval(t);
    }, [s.settings.theme]);

    // Seitentitel nach oben scrollen bei Bildschirmwechsel
    useEffect(() => {
      if (prevScreen.current !== screen) { prevScreen.current = screen; try { root.scrollTo(0, 0); } catch (e) { /* egal */ } }
    }, [screen]);

    // Bildschirm wach halten beim Fahren
    useEffect(() => {
      try {
        if (screen === 'fahren' && App.platform && App.platform.wakeLock) App.platform.wakeLock.request();
        else if (App.platform && App.platform.wakeLock) App.platform.wakeLock.release();
      } catch (e) { /* egal */ }
    }, [screen]);

    return html`<${U.Boundary}><div class="shell" inert=${!!s.demo}>
      <${TopBar} screen=${screen} tour=${s.tour} />
      ${s.caps && s.caps.isAdmin && screen !== 'fahren' ? html`<${ModeBar} screen=${screen} open=${App.sel.openReports(s)} />` : null}
      <main id="main"><${U.Boundary}><${Screen} s=${s} /></${U.Boundary}></main>
    </div><div class="sheet-host" inert=${!!s.demo}><${U.SheetHost} /></div><${U.ToastHost} />
    ${s.demo && s.guide ? html`<${App.guide.Overlay} s=${s} />` : null}</${U.Boundary}>`;
  }

  function mount() {
    const el = document.getElementById('app');
    if (!el) return;
    try { document.documentElement.lang = 'de'; } catch (e) { /* egal */ }
    applyTheme(App.store.getState().settings.theme);
    render(html`<${Root} />`, el);

    // Erste Berührung merken, erst danach darf vorgelesen werden
    const mark = () => { interacted = true; };
    ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, mark, { passive: true, once: true }));

    // Seite wird wieder sichtbar: Darstellung prüfen, aktuellen Stopp einmal vorlesen
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      const s = App.store.getState();
      applyTheme(s.settings.theme);
      if (!interacted || !s.settings.speak || s.screen !== 'fahren' || !s.tour) return;
      try {
        const cur = App.sel.currentStop(s.tour);
        if (cur) App.actions.speak(App.sel.speakText(s, cur));
      } catch (e) { /* egal */ }
    });
  }

  App.mount = mount;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})(typeof window !== 'undefined' ? window : globalThis);
