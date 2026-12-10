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
  const BACK = { einlesen: 'start', pruefen: 'start', packen: 'pruefen', fahren: 'packen', fertig: 'fahren' };
  const SIDE = ['hilfen', 'einstellungen', 'admin', 'produkte', 'fahrtenbuch'];
  let lastMain = 'start'; // wohin „Zurück“ aus den Nebenbildschirmen führt

  function Menu({ close }) {
    const s = App.useStore();
    const go = sc => { close(); App.actions.go(sc); };
    return html`<${U.Sheet} title="Menü" onClose=${close}><div class="menu-list">
      <button type="button" class="btn block" onClick=${() => go('start')}><${Icon} n="home" />Start</button>
      <button type="button" class="btn block" id="menu-fahrtenbuch" onClick=${() => go('fahrtenbuch')}><${Icon} n="book" />Fahrtenbuch</button>
      <button type="button" class="btn block" id="menu-settings" onClick=${() => go('einstellungen')}><${Icon} n="settings" />Einstellungen</button>
      <button type="button" class="btn block" id="menu-guide" onClick=${() => { close(); if (!App.guide.start()) U.toast('Warte, bis das Einlesen fertig ist.'); }}><${Icon} n="play" />Führung</button></div></${U.Sheet}>`;
  }

  function TopBar({ screen, tour }) {
    const side = SIDE.indexOf(screen) >= 0;
    const back = side ? lastMain : BACK[screen];
    const goBack = () => {
      // Vom Fahren geht es zurück zum Packen, der Stand der Stopps bleibt
      if (screen === 'fahren') { App.actions.backToPacking(); return; }
      if (screen === 'packen') App.actions.setPhase('pruefen');
      App.actions.go(back || 'start');
    };
    const title = screen === 'pruefen' && tour ? 'Prüfen' : TITLES[screen] || 'Frühtour';
    return html`<header class="topbar"><div class="wrap">
      ${back ? html`<button type="button" class="ib" aria-label=${screen === 'fahren' ? 'Zurück zum Packen' : 'Zurück'} id="back" onClick=${goBack}><${Icon} n="chevL" size=${28} /></button>` : null}
      <h1>${title}</h1>
      <button type="button" class="ib" aria-label="Menü" id="menu" onClick=${() => U.showSheet(Menu, {})}><${Icon} n="menu" size=${28} /></button>
    </div></header>`;
  }

  function Screen({ s }) {
    const m = { start: V.Start, einlesen: V.Einlesen, pruefen: V.Pruefen, packen: V.Packen, fahren: V.Fahren, fertig: V.Fertig, hilfen: V.Hilfen, einstellungen: V.Einstellungen, admin: V.Admin, produkte: V.Produkte, fahrtenbuch: V.Fahrtenbuch };
    // gesperrt (und keine Führung): kein Admin-Inhalt, sondern der Start
    const locked = s.screen === 'admin' && !(s.caps && s.caps.isAdmin && (s.adminUnlocked || s.demo));
    const C = locked ? V.Start : (m[s.screen] || V.Start);
    return html`<${C} s=${s} key=${locked ? 'start' : s.screen} />`;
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

    // Bildschirm wach halten beim Packen und Fahren: da liegt das Handy oft länger unberührt daneben
    useEffect(() => {
      try {
        if ((screen === 'fahren' || screen === 'packen') && App.platform && App.platform.wakeLock) App.platform.wakeLock.request();
        else if (App.platform && App.platform.wakeLock) App.platform.wakeLock.release();
      } catch (e) { /* egal */ }
    }, [screen]);

    return html`<${U.Boundary}><div class="shell" inert=${!!s.demo}>
      <${TopBar} screen=${screen} tour=${s.tour} />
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


    // Seite wird wieder sichtbar: Darstellung prüfen
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      applyTheme(App.store.getState().settings.theme);
    });
  }

  App.mount = mount;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})(typeof window !== 'undefined' ? window : globalThis);
