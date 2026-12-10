(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect, useLayoutEffect, useRef, Component } = App.lib;
  const U = App.ui; const V = App.views; const D = App.demo;
  const { Icon, Progress } = U;
  const tr = (k, v) => App.i18n.t(k, v); const trMark = App.i18n.mark;
  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) });

  // =====================================================================
  // Schritte (Texte nach PLAN 9.4). Jeder Schritt stellt seinen Stand mit guideSet selbst her.
  // =====================================================================
  let real = null;        // echte Fähigkeiten und Vorgaben vom Start der Führung
  let stageNow = null;    // welcher Stand der Beispiel-Tour gerade im Zustand liegt
  let entered = -1;       // zuletzt betretener Schritt
  let returnFocus = null;

  function caps(admin) {
    const rc = (real && real.caps) || {};
    return { sample: true, images: true, maxImages: 2, db: true, canWrite: true, writeRefused: false, isAdmin: admin ? true : !!rc.isAdmin };
  }
  // Ein Admin sieht in der Führung seine echten zentralen Vorgaben (fehlende Sätze aus dem Beispiel), sonst Beispielwerte
  function centralFor() {
    const sample = D.central(Date.now());
    const rc = real && real.central, isAdmin = !!(real && real.caps && real.caps.isAdmin);
    if (!isAdmin || !rc) return sample;
    const pay = Object.assign({}, rc.pay);
    if (pay.perPiece == null) pay.perPiece = sample.pay.perPiece;
    if (pay.minPerTour == null) pay.minPerTour = sample.pay.minPerTour;
    return Object.assign({}, rc, { pay });
  }
  function basePatch() {
    const now = Date.now();
    return {
      settings: D.settings(now), products: D.products(now), helps: D.helps(now), central: centralFor(),
      reports: D.reports(now), reportsState: 'bereit', history: D.history(now), lastTour: null,
      tourList: D.tourList(now), dayStatus: D.dayStatus(now), dayStatusState: 'bereit', dayDate: App.model.todayISO(new Date(now)),
      import: { pages: [], running: false, error: '', progress: '' }
    };
  }
  // stage: Stand der Beispiel-Tour ('none' = keine Tour); o: { screen, admin, tab, adminTab }
  function setStage(stage, o) {
    const patch = { caps: caps(!!o.admin), screen: o.screen, guideView: o.tab ? { packTab: o.tab } : null };
    if (o.adminTab) patch.adminTab = o.adminTab;
    if (stage !== stageNow) { patch.tour = stage === 'none' ? null : D.tourStage(stage, Date.now()); stageNow = stage; }
    A.guideSet(patch);
  }
  const at = (stage, screen, extra) => () => setStage(stage, Object.assign({ screen }, extra || {}));

  const STEPS = [
    { ch: trMark('Start'), title: trMark('Willkommen bei Frühtour'), target: '',
      text: trMark('Frühtour begleitet die Zustelltour von der Liste bis nach Hause. Diese Führung zeigt dir alle Funktionen an einer erfundenen Beispiel-Tour. An deinen eigenen Daten ändert sie nichts.'),
      enter: at('none', 'start') },
    { ch: trMark('Start'), title: trMark('Am Anfang steht die Liste'), target: 'start-read',
      text: trMark('Jede Tour beginnt hier: die Ausfahrliste fotografieren oder als Screenshot oder PDF laden.'),
      enter: at('none', 'start') },
    { ch: trMark('Einlesen'), title: trMark('Foto, Screenshot oder PDF'), target: 'einlesen-add',
      text: trMark('Mehrere Seiten gehen auf einmal. Claude liest daraus Tour, Stopps, Adressen, Ablagehinweise und Artikel. Die Bilder gehen nur zum Auslesen an Claude; die fertige Tour liegt danach allein auf dem Handy.'),
      enter: at('none', 'einlesen') },
    { ch: trMark('Prüfen'), title: trMark('Die App zählt nach'), target: 'pruefen-check',
      text: trMark('Stimmt die gelesene Stückzahl mit der Summenliste am Zettel überein? Dann steht oben „Stückzahl stimmt“. Abweichungen und fehlende Stoppnummern fallen sofort auf.'),
      enter: at('pruefen', 'pruefen') },
    { ch: trMark('Prüfen'), title: trMark('Jeder Stopp lässt sich ändern'), target: 'stops-first',
      text: trMark('Antippen öffnet den Stopp zum Bearbeiten: Adresse, Name, Hinweis und Artikel. Stopps lassen sich auch von Hand ergänzen.'),
      enter: at('pruefen', 'pruefen') },
    { ch: trMark('Prüfen'), title: trMark('Reihenfolge'), target: 'pruefen-suggest',
      text: trMark('Gefahren wird wie auf der Liste. Wer mag, lässt sich eine Reihenfolge nach Orten vorschlagen – mit Start bei der Bäckerei und Ende nahe der eigenen Heimadresse. Das ist noch ein Versuch (Beta).'),
      enter: at('pruefen', 'pruefen') },
    { ch: trMark('Packen'), title: trMark('Übersicht'), target: 'load-first',
      text: trMark('Alle Artikel der Tour auf einen Blick, mit Stückzahl. Praktisch für alle, die zuerst alles zusammensuchen.'),
      enter: at('packen', 'packen', { tab: 'lade' }) },
    { ch: trMark('Packen'), title: trMark('Produktbilder'), target: 'thumb-semmel',
      text: trMark('Neue Fahrer kennen die Namen oft noch nicht. Ein Tipp auf das Bild zeigt, wie das Produkt aussieht.'),
      enter: at('packen', 'packen', { tab: 'lade' }) },
    { ch: trMark('Packen'), title: trMark('Foto und Beschreibung'), target: 'product-sheet',
      text: trMark('Fotos und Beschreibungen legt der Admin einmal zentral an. Danach sieht sie jeder Fahrer automatisch.'),
      enter: () => { setStage('packen', { screen: 'packen', tab: 'lade' }); V.openProduct('semmel', 'Semmel', false); } },
    { ch: trMark('Packen'), title: trMark('Ein Sackerl je Stopp'), target: 'sack-first',
      text: trMark('Für jeden Kunden steht da, was ins Sackerl gehört. Abhaken, und das Sackerl ist fertig. Mehr als ein Sackerl? Darunter die Anzahl antippen – sie steht dann beim Stopp.'),
      enter: at('packen', 'packen', { tab: 'sack' }) },
    { ch: trMark('Packen'), title: trMark('Tour starten'), target: 'start-tour',
      text: trMark('Ein Tipp, und Google Maps führt zum ersten Stopp. Wer lieber Apple Karten oder Waze nimmt, stellt das in den Einstellungen um.'),
      enter: at('packen', 'packen', { tab: 'sack' }) },
    { ch: trMark('Fahren'), title: trMark('Immer der nächste Stopp'), target: 'stopcard',
      text: trMark('Groß und auch nachts gut lesbar: Stoppnummer, Adresse, Name und der Ablagehinweis des Kunden. Was im Sackerl ist, lässt sich bei Bedarf aufklappen.'),
      enter: at('fahren', 'fahren') },
    { ch: trMark('Fahren'), title: trMark('Hilfe für schwierige Adressen'), target: 'help',
      text: trMark('Keine Hausnummer, kein Name an der Klingel, Adresse zu neu für Google? Beschreibung, Code und Fotos aus der Kundenkartei stehen direkt beim Stopp. Neue Hinweise melden die Fahrer mit einem Tipp, der Admin übernimmt sie in die Kartei.'),
      enter: at('fahren', 'fahren') },
    { ch: trMark('Fahren'), title: trMark('Zugestellt & weiter'), target: 'main',
      text: trMark('Ein Tipp verbucht den Stopp und öffnet die Navigation zum nächsten. So geht es nahtlos weiter, auch bei 40 Stopps und mehr.'),
      enter: at('fahren', 'fahren') },
    { ch: trMark('Fahren'), title: trMark('Oder in 10er-Etappen'), target: 'mode',
      text: trMark('Google Maps nimmt höchstens 10 Stopps auf einmal. Die App teilt die Tour deshalb in Etappen und übergibt die nächste, sobald eine geschafft ist.'),
      enter: at('etappen', 'fahren') },
    { ch: trMark('Fahren'), title: trMark('Melden und Navigation'), target: 'pair',
      text: trMark('Niemand da, Adresse nicht gefunden oder ein Hinweis für die Kollegen: „Melden“ schickt das in zwei Tipps an den Admin – auch wenn trotzdem zugestellt wurde. Der grüne Knopf startet die Navigation zum Stopp noch einmal.'),
      enter: at('fahren', 'fahren') },
    { ch: trMark('Fahren'), title: trMark('Die Zeit im Blick'), target: 'drive-head',
      text: trMark('Oben stehen Fortschritt und das voraussichtliche Ende – im Vergleich zum Lieferschluss.'),
      enter: at('fahren', 'fahren') },
    { ch: trMark('Fertig'), title: trMark('Tour fertig'), target: 'fertig-tiles',
      text: trMark('Erledigte und nicht zugestellte Stopps, Dauer und Kilometer. Dazu der Verdienst netto mit der Rechnung: Stück mal Vergütung, mindestens der Mindestbetrag.'),
      enter: at('fertig', 'fertig') },
    { ch: trMark('Fertig'), title: trMark('Meldungen weitergeben'), target: 'fertig-reports',
      text: trMark('Alle Meldungen der Tour auf einen Blick. Sie landen beim Admin und gehen zusätzlich mit einem Tipp als fertige Nachricht per WhatsApp hinaus.'),
      enter: at('fertig', 'fertig') },
    { ch: trMark('Fahrtenbuch'), title: trMark('Fahrtenbuch'), target: 'month-sums',
      text: trMark('Jede abgeschlossene Tour zählt mit: Touren, Stück, Kilometer, Stunden und Verdienst je Monat. Kundendaten werden dafür nicht aufgehoben.'),
      enter: at('fertig', 'fahrtenbuch') },
    { ch: trMark('Admin'), title: trMark('Der Admin-Bereich'), target: 'admin-entry',
      text: trMark('Diesen Knopf sehen nur Admins, und nur auf der Startseite. Nach der Anmeldung liegt dahinter alles, was zentral für alle Fahrer gepflegt wird.'),
      enter: at('fertig', 'start', { admin: true }) },
    { ch: trMark('Admin'), title: trMark('Heute'), target: 'heute-board',
      text: trMark('Welche Tour ist da, wer packt, wer ist bei welchem Stopp – und welche fehlt noch. Nach der eingestellten Uhrzeit sind fehlende Touren rot markiert.'),
      enter: at('fertig', 'admin', { admin: true, adminTab: 'heute' }) },
    { ch: trMark('Admin'), title: trMark('Meldungen'), target: 'report-first',
      text: trMark('Jede Meldung erscheint hier mit Stopp, Adresse, Grund und Fahrer. Hinweise wandern mit einem Tipp in die Kundenkartei.'),
      enter: at('fertig', 'admin', { admin: true, adminTab: 'meldungen' }) },
    { ch: trMark('Admin'), title: trMark('Kundenkartei'), target: 'kartei-list',
      text: trMark('Hinweise, Codes und Fotos zu jeder Adresse, zentral gepflegt. Sie hängen sich automatisch an jede neue Liste, in der die Adresse vorkommt.'),
      enter: at('fertig', 'admin', { admin: true, adminTab: 'kartei' }) },
    { ch: trMark('Admin'), title: trMark('Produkte'), target: 'prod-count',
      text: trMark('Der Katalog mit Fotos und Beschreibungen. Oben steht, bei wie vielen Produkten noch ein Foto fehlt.'),
      enter: at('fertig', 'admin', { admin: true, adminTab: 'produkte' }) },
    { ch: trMark('Admin'), title: trMark('Zentrale Vorgaben'), target: 'zentral-form',
      text: trMark('Startadresse der Bäckerei, Vergütung je Stück und Mindestbetrag gelten für alle Fahrer, die nichts Eigenes eingestellt haben.'),
      enter: at('fertig', 'admin', { admin: true, adminTab: 'zentral' }) },
    { ch: trMark('Ende'), title: trMark('Das war die Führung'), target: '',
      text: trMark('Zum Ausprobieren: am Start „Beispiel-Tour laden“ und einfach durchklicken. Die Führung findest du jederzeit im Menü.'),
      enter: at('none', 'start') }
  ];
  const N = STEPS.length;

  function enter(i) {
    if (entered === i || !STEPS[i]) return;
    entered = i;
    U.closeSheets();
    STEPS[i].enter();
  }
  function goStep(i) {
    if (i < 0 || i >= N) return;
    enter(i);
    A.guideGo(i);
  }
  function start() {
    let prev = null; try { prev = document.activeElement; } catch (e) { prev = null; }
    if (!A.guideStart()) return false;
    returnFocus = prev;
    real = App.store.guideReal();
    stageNow = null; entered = -1;
    A.guideSet(basePatch());
    enter(0);
    return true;
  }
  function end() {
    U.closeSheets();
    A.guideEnd();
    real = null; stageNow = null; entered = -1;
    const f = returnFocus; returnFocus = null;
    setTimeout(() => { try { if (f && f.isConnected && f.focus) f.focus(); } catch (e) { /* egal */ } }, 50);
  }

  // =====================================================================
  // Messen
  // =====================================================================
  function targets(name) {
    if (!name) return [];
    return Array.from(document.querySelectorAll('[data-guide="' + name + '"]'))
      .filter(el => !el.closest('.guide') && el.getClientRects().length > 0);
  }
  function unionRect(els) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    els.forEach(el => { const r = el.getBoundingClientRect(); x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom); });
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function inFixed(el) {
    for (let n = el; n && n !== document.body && n.nodeType === 1; n = n.parentElement) {
      const p = getComputedStyle(n).position;
      if (p === 'fixed' || p === 'sticky') return true;
    }
    return false;
  }
  // Ziel in die Mitte scrollen, sofern darüber oder darunter noch Platz für die Sprechblase bleibt. Sonst mit der
  // Oberkante unter die Kopfleiste, damit die Sprechblase darunter Platz hat (ist beides zu groß: Oberkante oben).
  function scrollToTarget(els, bubbleH) {
    if (els.some(inFixed)) return;
    const r = unionRect(els), vh = root.innerHeight;
    const tb = document.querySelector('.topbar');
    const top = (tb ? tb.getBoundingClientRect().bottom : 0) + 12;
    const need = bubbleH + 14 + 12;
    const c = (vh - r.h) / 2;
    const roomy = r.h <= vh * 0.5 && (c - top >= need || vh - (c + r.h) >= need);
    const want = roomy ? c : top;
    const delta = r.y - want;
    if (Math.abs(delta) > 1) { try { root.scrollBy(0, delta); } catch (e) { /* egal */ } }
  }
  function holeOf(rect, vw, vh) {
    const x0 = Math.max(0, rect.x - 8), y0 = Math.max(0, rect.y - 8), x1 = Math.min(vw, rect.x + rect.w + 8), y1 = Math.min(vh, rect.y + rect.h + 8);
    return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
  }
  // Platz der Sprechblase: unter dem Ziel, sonst darüber, sonst am gegenüberliegenden Rand
  function place(vw, vh, hole, bw, bh, ins) {
    const gutter = Math.max(16, ins.l), gutterR = Math.max(16, ins.r), gap = 14;
    const topMin = 12 + ins.t, botMax = vh - 12 - ins.b;
    const bwEff = Math.min(bw, vw - gutter - gutterR);
    if (!hole) return { x: Math.round((vw - bwEff) / 2), y: Math.max(topMin, Math.round((vh - bh) / 2)), w: bwEff, side: 'none', arrowX: 0 };
    const cx = hole.x + hole.w / 2;
    const x = Math.round(Math.max(gutter, Math.min(vw - gutterR - bwEff, cx - bwEff / 2)));
    let y, side;
    if (hole.y + hole.h + gap + bh <= botMax) { y = hole.y + hole.h + gap; side = 'below'; }
    else if (hole.y - gap - bh >= topMin) { y = hole.y - gap - bh; side = 'above'; }
    else {
      // dockt am gegenüberliegenden Rand; bei sehr hohen Zielen zählt, wo es beginnt (dort steht meist das Wichtigste)
      side = 'dock';
      y = (hole.y + Math.min(hole.h, vh * 0.5) / 2 < vh / 2) ? botMax - bh : topMin;
    }
    y = Math.round(Math.max(topMin, Math.min(botMax - bh, y)));
    return { x, y, w: bwEff, side, arrowX: Math.round(Math.max(22, Math.min(bwEff - 22, cx - x))) };
  }
  function insets(el) {
    try { const cs = getComputedStyle(el); return { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 }; } catch (e) { return { t: 0, r: 0, b: 0, l: 0 }; }
  }
  const sameRect = (a, b) => a === b || (a && b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5);

  // =====================================================================
  // Oberfläche
  // =====================================================================
  class GuideBoundary extends Component {
    constructor(p) { super(p); this.state = { err: false }; }
    componentDidCatch(err) { this.setState({ err: true }); try { console.error(err); } catch (e) { /* egal */ } setTimeout(end, 0); }
    render() { return this.state.err ? null : this.props.children; }
  }

  function Bubble({ s }) {
    const i = Math.max(0, Math.min(N - 1, s.guide.i));
    const step = STEPS[i];
    const guideRef = useRef(null), bubbleRef = useRef(null), nextRef = useRef(null), holeRef = useRef(null);
    const [m, setM] = useState({ i: -1, rect: null, found: false, ready: false });
    const [vp, setVp] = useState({ w: root.innerWidth, h: root.innerHeight });
    const [bh, setBh] = useState(220);

    // Schritt betreten (auch wenn der Zustand von außen gewechselt wurde) und messen
    useEffect(() => {
      enter(i);
      let alive = true, timer = null, scrolled = false, rescrolled = false, foundAt = 0;
      const bubbleH = () => (bubbleRef.current ? bubbleRef.current.offsetHeight : 240);
      const t0 = Date.now();
      const poll = () => {
        if (!alive) return;
        if (!step.target) { setM({ i, rect: null, found: true, ready: true }); return; }
        const els = targets(step.target);
        if (!els.length) {
          const missing = Date.now() - t0 > 1500;
          setM(p => (p.i === i && !p.found && p.ready === missing) ? p : { i, rect: missing ? null : p.rect, found: false, ready: missing });
          timer = setTimeout(poll, missing ? 250 : 50);
          return;
        }
        if (!scrolled) { scrolled = true; scrollToTarget(els, bubbleH()); }
        if (!foundAt) foundAt = Date.now();
        const settled = Date.now() - foundAt > 400;
        // nach dem Zeichnen setzt die App beim Bildschirmwechsel nach oben zurück: darum zum Schluss nochmal ausrichten
        if (settled && !rescrolled) { rescrolled = true; scrollToTarget(els, bubbleH()); }
        const rect = unionRect(els);
        setM(p => (p.i === i && p.found && p.ready === settled && sameRect(p.rect, rect)) ? p : { i, rect, found: true, ready: settled });
        if (!settled) timer = setTimeout(poll, 60);
      };
      // bis das neue Ziel da ist, bleibt das Loch am alten Platz und gleitet dann hinüber
      setM(p => p.i === i ? p : { i, rect: step.target ? p.rect : null, found: false, ready: false });
      poll();
      // neu messen bei Größenänderung und beim Scrollen
      let raf = 0, snapTimer = null;
      const remeasure = () => {
        if (raf) return;
        raf = root.requestAnimationFrame(() => {
          raf = 0;
          if (!alive) return;
          setVp({ w: root.innerWidth, h: root.innerHeight });
          const els = targets(step.target);
          if (els.length) { const rect = unionRect(els); setM(p => (p.i === i && p.found && sameRect(p.rect, rect)) ? p : { i, rect, found: true, ready: p.i === i ? p.ready : false }); }
        });
        if (holeRef.current) { holeRef.current.setAttribute('data-snap', ''); clearTimeout(snapTimer); snapTimer = setTimeout(() => { if (holeRef.current) holeRef.current.removeAttribute('data-snap'); }, 150); }
      };
      root.addEventListener('resize', remeasure);
      root.addEventListener('scroll', remeasure, true);
      return () => { alive = false; clearTimeout(timer); clearTimeout(snapTimer); if (raf) root.cancelAnimationFrame(raf); root.removeEventListener('resize', remeasure); root.removeEventListener('scroll', remeasure, true); };
    }, [i]);

    // Höhe der Sprechblase
    useLayoutEffect(() => {
      const el = bubbleRef.current; if (!el) return;
      const h = el.offsetHeight; if (h && Math.abs(h - bh) > 0.5) setBh(h);
    });

    // Tastatur und Fokus
    useEffect(() => {
      const onKey = e => {
        if (e.key === 'Escape') { e.preventDefault(); end(); }
        else if (e.key === 'ArrowRight' && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); const k = App.store.getState().guide; if (k && k.i < N - 1) goStep(k.i + 1); }
        else if (e.key === 'ArrowLeft' && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); const k = App.store.getState().guide; if (k && k.i > 0) goStep(k.i - 1); }
        else if (e.key === 'Tab') {
          const b = bubbleRef.current; if (!b) return;
          const f = Array.from(b.querySelectorAll('button:not([disabled])'));
          if (!f.length) return;
          const first = f[0], last = f[f.length - 1], a = document.activeElement;
          if (!b.contains(a)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
          else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); }
        }
      };
      const onFocusIn = e => { const b = bubbleRef.current; if (b && !b.contains(e.target) && nextRef.current) nextRef.current.focus(); };
      document.addEventListener('keydown', onKey);
      document.addEventListener('focusin', onFocusIn);
      const t = setTimeout(() => { if (nextRef.current) nextRef.current.focus(); }, 60);
      return () => { clearTimeout(t); document.removeEventListener('keydown', onKey); document.removeEventListener('focusin', onFocusIn); };
    }, []);
    useEffect(() => { if (nextRef.current && (!document.activeElement || !bubbleRef.current || !bubbleRef.current.contains(document.activeElement))) nextRef.current.focus(); }, [i]);

    const cur = m.i === i ? m : { rect: m.rect, found: false, ready: false };
    const ins = guideRef.current ? insets(guideRef.current) : { t: 0, r: 0, b: 0, l: 0 };
    const hole = cur.rect ? holeOf(cur.rect, vp.w, vp.h) : null;
    const pos = place(vp.w, vp.h, hole, 360, bh, ins);
    const last = i === N - 1;
    const hs = hole ? { left: hole.x + 'px', top: hole.y + 'px', width: hole.w + 'px', height: hole.h + 'px' }
      : { left: Math.round(vp.w / 2) + 'px', top: Math.round(vp.h / 2) + 'px', width: '0px', height: '0px' };
    return html`<div class="guide" ref=${guideRef} data-step=${i} data-ready=${cur.ready ? 'true' : 'false'} data-found=${cur.found || !step.target ? 'true' : 'false'}>
      <div class="guide-catch" aria-hidden="true"></div>
      <div class=${'guide-hole' + (hole ? '' : ' none')} ref=${holeRef} style=${hs} aria-hidden="true"></div>
      <div class=${'guide-bubble side-' + pos.side} ref=${bubbleRef} role="dialog" aria-modal="true" aria-labelledby="guide-title" aria-describedby="guide-text"
        style=${{ left: pos.x + 'px', top: pos.y + 'px', width: pos.w + 'px' }}>
        ${pos.side === 'below' || pos.side === 'above' ? html`<span class="guide-arrow" style=${{ left: pos.arrowX + 'px' }}></span>` : null}
        <div class="g-head"><span class="g-meta">${tr('{ch} · Schritt {i} von {n}', { ch: tr(step.ch), i: i + 1, n: N })}</span>
          <button type="button" class="ib g-close" id="guide-close" aria-label=${tr('Führung beenden')} title=${tr('Führung beenden')} onClick=${end}><${Icon} n="x" size=${24} /></button></div>
        <${Progress} value=${(i + 1) / N * 100} label=${tr('Fortschritt der Führung')} />
        <h2 class="g-title" id="guide-title">${tr(step.title)}</h2>
        <p class="g-text" id="guide-text">${tr(step.text)}</p>
        <div class="g-foot">
          ${i > 0 ? html`<button type="button" class="btn" key="prev" id="guide-prev" onClick=${() => goStep(i - 1)}>${tr('Zurück')}</button>` : html`<span key="gap"></span>`}
          <button type="button" class="btn primary" key="next" id="guide-next" ref=${nextRef} onClick=${() => (last ? end() : goStep(i + 1))}>${last ? tr('Fertig') : tr('Weiter')}</button>
        </div>
      </div></div>`;
  }
  function Overlay({ s }) { return html`<${GuideBoundary}><${Bubble} s=${s} /></${GuideBoundary}>`; }

  // =====================================================================
  // Bildnachweis (Einstellungen)
  // =====================================================================
  function CreditsSheet({ close }) {
    return html`<${U.Sheet} title=${tr('Bildnachweis')} onClose=${close}>
      <p class="muted" style="margin:0 0 12px">${tr('Die Beispielfotos der Führung stammen von Wikimedia Commons, zugeschnitten und verkleinert.')}</p>
      <ul class="credits">${D.CREDITS.map(c => html`<li key=${c.file}>
        <div class="num" style="font-size:19px">${c.name}</div>
        <div>${c.title}</div>
        <div class="muted" style="font-size:16px">${tr('Urheber: {author} · Lizenz: {license}', { author: c.author, license: c.license })}${c.standIn ? tr(' · Ersatzbild, zeigt ähnliches Gebäck') : ''}</div>
        <a class="credit-link" href=${c.source} target="_blank" rel="noopener">${tr('Quelle auf Wikimedia Commons')}</a></li>`)}</ul></${U.Sheet}>`;
  }
  V.CreditsSheet = CreditsSheet;

  App.guide = { STEPS, start, end, goStep, enter, Overlay, count: N };
})(typeof window !== 'undefined' ? window : globalThis);
