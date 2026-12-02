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

  const TITLES = { start: 'Frühtour', einlesen: 'Liste einlesen', pruefen: 'Prüfen', packen: 'Packen', fahren: 'Fahren', fertig: 'Fertig', hilfen: 'Zugangshilfen', einstellungen: 'Einstellungen' };
  const BACK = { einlesen: 'start', pruefen: 'start', packen: 'pruefen', fahren: 'start', fertig: 'fahren' };
  let lastMain = 'start'; // wohin „Zurück“ aus Zugangshilfen/Einstellungen führt
  let interacted = false;

  function Menu({ close }) {
    const go = sc => { close(); App.actions.go(sc); };
    return html`<${U.Sheet} title="Menü" onClose=${close}><div class="menu-list">
      <button type="button" class="btn block" onClick=${() => go('start')}><${Icon} n="home" />Start</button>
      <button type="button" class="btn block" id="menu-hilfen" onClick=${() => go('hilfen')}><${Icon} n="key" />Zugangshilfen</button>
      <button type="button" class="btn block" id="menu-settings" onClick=${() => go('einstellungen')}><${Icon} n="settings" />Einstellungen</button></div></${U.Sheet}>`;
  }

  function TopBar({ screen, tour }) {
    const side = screen === 'hilfen' || screen === 'einstellungen';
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

  function Screen({ s }) {
    const m = { start: V.Start, einlesen: V.Einlesen, pruefen: V.Pruefen, packen: V.Packen, fahren: V.Fahren, fertig: V.Fertig, hilfen: V.Hilfen, einstellungen: V.Einstellungen };
    const C = m[s.screen] || V.Start;
    return html`<${C} s=${s} key=${s.screen} />`;
  }

  function Root() {
    const s = App.useStore();
    const screen = s.screen || 'start';
    if (screen !== 'hilfen' && screen !== 'einstellungen') lastMain = screen;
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

    return html`<${U.Boundary}><div class="shell">
      <${TopBar} screen=${screen} tour=${s.tour} />
      <main id="main"><${U.Boundary}><${Screen} s=${s} /></${U.Boundary}></main>
    </div><${U.SheetHost} /><${U.ToastHost} /></${U.Boundary}>`;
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
