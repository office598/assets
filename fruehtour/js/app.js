(function (root) {
  const App = root.App = root.App || {};
  const { html, render, useEffect, useRef } = App.lib;
  const tr = (k, v) => App.i18n.t(k, v); // Text in der gewählten Sprache; der deutsche Text ist der Schlüssel
  const trMark = App.i18n.mark;          // nur kennzeichnen (feste Listen am Dateianfang), übersetzt wird beim Zeichnen mit tr(wert)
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

  const TITLES = { start: trMark('Frühtour'), einlesen: trMark('Liste einlesen'), pruefen: trMark('Prüfen'), packen: trMark('Packen'), fahren: trMark('Fahren'), fertig: trMark('Fertig'), hilfen: trMark('Kundenkartei'), einstellungen: trMark('Einstellungen'), admin: trMark('Admin-Bereich'), produkte: trMark('Produkte'), fahrtenbuch: trMark('Fahrtenbuch') };
  const BACK = { einlesen: 'start', pruefen: 'start', packen: 'pruefen', fahren: 'packen', fertig: 'fahren' };
  const SIDE = ['hilfen', 'einstellungen', 'admin', 'produkte', 'fahrtenbuch'];
  let lastMain = 'start'; // wohin „Zurück“ aus den Nebenbildschirmen führt

  function Menu({ close }) {
    const s = App.useStore();
    const go = sc => { close(); App.actions.go(sc); };
    return html`<${U.Sheet} title=${tr('Menü')} onClose=${close}><div class="menu-list">
      <button type="button" class="btn block" onClick=${() => go('start')}><${Icon} n="home" />${tr('Start')}</button>
      <button type="button" class="btn block" id="menu-fahrtenbuch" onClick=${() => go('fahrtenbuch')}><${Icon} n="book" />${tr('Fahrtenbuch')}</button>
      ${!s.demo && App.sel.mayWrite(s) && s.tourList && s.tourList.list.length ? html`<button type="button" class="btn block" id="menu-giveaway" onClick=${() => { close(); U.showSheet(V.GiveAwaySheet, {}); }}><${Icon} n="door" />${tr('Tour abgeben')}</button>` : null}
      <button type="button" class="btn block" id="menu-settings" onClick=${() => go('einstellungen')}><${Icon} n="settings" />${tr('Einstellungen')}</button>
      ${s.demo ? null : html`<button type="button" class="btn block" id="menu-sample" onClick=${() => { close(); V.loadSample(s.tour); }}><${Icon} n="list" />${tr('Beispiel-Tour laden')}</button>`}
      <button type="button" class="btn block" id="menu-guide" onClick=${() => { close(); if (!App.guide.start()) U.toast(tr('Warte, bis das Einlesen fertig ist.')); }}><${Icon} n="play" />${tr('Führung')}</button></div></${U.Sheet}>`;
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
    const title = screen === 'pruefen' && tour ? trMark('Prüfen') : TITLES[screen] || 'Frühtour';
    return html`<header class="topbar"><div class="wrap">
      ${back ? html`<button type="button" class="ib" aria-label=${screen === 'fahren' ? tr('Zurück zum Packen') : tr('Zurück')} id="back" onClick=${goBack}><${Icon} n="chevL" size=${28} /></button>` : null}
      <h1>${tr(title)}</h1>
      <button type="button" class="ib" aria-label=${tr('Menü')} id="menu" onClick=${() => U.showSheet(Menu, {})}><${Icon} n="menu" size=${28} /></button>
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
    App.i18n.set(App.i18n.resolve(App.store.getState().settings.lang));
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
