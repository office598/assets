(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect, useRef } = App.lib;
  const U = App.ui;
  const { Icon, Chip, Note, Progress, Field, Seg, CheckRow, Sheet } = U;
  const V = App.views = App.views || {};
  const tr = (k, v) => App.i18n.t(k, v); // Text in der gewählten Sprache; der deutsche Text ist der Schlüssel
  const trMark = App.i18n.mark;          // nur kennzeichnen (feste Listen am Dateianfang), übersetzt wird beim Zeichnen mit tr(wert)

  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) }); // späte Bindung an App.actions
  const SEL = new Proxy({}, { get: (_, k) => (...a) => App.sel[k](...a) });
  const getState = () => App.store.getState();
  const canClaude = s => !!(s.caps && s.caps.sample && s.caps.images); // Fotos und Kamera lesen nur mit Claude
  const canRead = () => true; // PDFs liest die App selbst, Einlesen gibt es also immer
  const PHASE_SCREEN = { pruefen: 'pruefen', packen: 'packen', fahren: 'fahren', fertig: 'fertig' };
  const num = v => (typeof v === 'number' && isFinite(v)) ? v : 0;
  V.canRead = canRead; V.canClaude = canClaude;

  function NavLink({ href, icon = 'nav', cls = 'btn block', children, onClick }) {
    return html`<a class=${cls} href=${href} target="_blank" rel="noopener" onClick=${onClick}><${Icon} n=${icon} />${children}</a>`;
  }
  function Bar({ children, cls = '' }) {
    const ref = useRef(null);
    useEffect(() => {
      const set = () => { try { if (ref.current) document.documentElement.style.setProperty('--bar-h', ref.current.offsetHeight + 'px'); } catch (e) { /* egal */ } };
      set();
      let ro = null;
      try { if (root.ResizeObserver && ref.current) { ro = new root.ResizeObserver(set); ro.observe(ref.current); } } catch (e) { /* egal */ }
      return () => { try { ro && ro.disconnect(); document.documentElement.style.removeProperty('--bar-h'); } catch (e) { /* egal */ } };
    }, []);
    return html`<div class=${'bar ' + cls} ref=${ref}><div class="wrap">${children}</div></div>`;
  }
  // Sprache umschalten. Die Namen stehen immer in der eigenen Sprache, damit sie jeder findet.
  function LangSwitch({ id }) {
    const I = App.i18n;
    return html`<div class="langrow" id=${id}><${Icon} n="globe" size=${22} />
      <${Seg} cls="grow" label="Sprache · Language" value=${I.get()} onChange=${v => A.setSettings({ lang: v })} options=${I.langs.map(l => ({ value: l.code, label: l.name }))} /></div>`;
  }
  V.Bar = Bar; V.NavLink = NavLink; V.LangSwitch = LangSwitch;

  // ===================================================================== Admin-Anmeldung (vorläufig)
  function AdminLoginSheet({ close }) {
    const [user, setUser] = useState('');
    const [pass, setPass] = useState('');
    const [err, setErr] = useState('');
    const submit = () => {
      if (A.adminLogin(user, pass)) { close(); A.go('admin'); }
      else setErr(tr('Benutzer oder Passwort stimmt nicht.'));
    };
    return html`<${Sheet} title=${tr('Admin-Anmeldung')} onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>${tr('Abbrechen')}</button><button type="button" class="btn primary" id="admin-login" style=${{ minHeight: '56px', fontSize: '20px' }} onClick=${submit}>${tr('Anmelden')}</button>`}>
      <div class="stack-s">
        <${Field} id="admin-user" label=${tr('Benutzer')}><input class="input" id="admin-user" autocapitalize="off" autocomplete="off" spellcheck=${false} value=${user} onInput=${e => { setUser(e.target.value); setErr(''); }} /></${Field}>
        <${Field} id="admin-pass" label=${tr('Passwort')} hint=${err ? html`<span role="alert" style="color:var(--bad);font-weight:600">${err}</span>` : null}><input class="input" id="admin-pass" type="password" autocomplete="off" value=${pass} onInput=${e => { setPass(e.target.value); setErr(''); }} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} /></${Field}>
      </div></${Sheet}>`;
  }

  // ===================================================================== Admin 1: Zuordnung, Ausschreibung, Übernahme (PLAN 11.2, 11.4, 11.7)
  const shownOffers = new Set(); // das Blatt zu einer Ausschreibung erscheint nur einmal pro Seitenaufruf
  const offerWhy = h => h.cause === 'nicht_erschienen' ? tr('Der Fahrer ist noch nicht da.') : h.cause === 'admin' ? tr('Der Admin sucht jemanden für die Tour.')
    : h.reason === 'krank' ? tr('Ein Kollege ist krank.') : h.reason === 'urlaub' ? tr('Ein Kollege hat Urlaub.') : tr('Ein Kollege gibt die Tour ab.');
  // Ergebnis von loadTakeover -> Text
  const loadMsg = reason => reason === 'busy' ? tr('Du hast gerade eine eigene Tour. Lade die übernommene Tour, sobald deine fertig ist.')
    : reason === 'no_list' ? tr('Hol dir die Liste wie gewohnt als PDF und lies sie ein.')
    : reason === 'gone' || reason === 'forbidden' ? tr('Diese Tour ist nicht für dich da.') : tr('Die Liste konnte nicht geladen werden. Versuch es nochmal.');
  const acceptMsg = reason => reason === 'taken' ? tr('Jemand anderer war schneller.') : reason === 'gone' ? tr('Die Tour ist nicht mehr offen.')
    : reason === 'refused' ? tr('Du darfst hier nicht zentral speichern.') : tr('Das hat nicht geklappt.');

  function OfferSheet({ close, id }) {
    const s = App.useStore();
    const h = s.handovers && s.handovers[id];
    const [busy, setBusy] = useState(false);
    const [msg, setMsg] = useState(null);
    const open = !!h && h.state === 'ausgeschrieben' && !h.to;
    const lst = s.lists && s.lists[id];
    const title = (h && h.title) || '';
    const accept = async () => {
      if (busy) return; setBusy(true);
      try {
        const r = await A.acceptOffer(id);
        if (r && r.ok) {
          const l = r.load || {};
          if (l.ok) { close(); U.toast(tr('{tour} geladen. Gute Fahrt!', { tour: title })); return; }
          setMsg({ tone: 'warn', text: tr('Du hast {tour} übernommen.', { tour: title }) + ' ' + loadMsg(l.reason) });
        } else setMsg({ tone: 'bad', text: acceptMsg(r && r.reason) });
      } finally { setBusy(false); }
    };
    const no = () => { A.dismissOffer(id); close(); };
    const foot = msg || !open
      ? html`<button type="button" class="btn primary" id="drv-offer-ok" style=${{ minHeight: '56px', fontSize: '20px' }} onClick=${close}>${tr('OK')}</button>`
      : html`<button type="button" class="btn" id="drv-offer-no" disabled=${busy} onClick=${no}>${tr('Nein danke')}</button>
        <button type="button" class="btn primary" id="drv-offer-yes" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy} onClick=${accept}>${tr('Übernehmen##Tour')}</button>`;
    return html`<${Sheet} title=${open && !msg ? tr('{tour} ist offen – übernehmen?', { tour: title }) : (title || tr('Offene Tour'))} onClose=${close} foot=${foot}>
      <div class="stack-s" id="drv-offer">
        ${msg ? html`<${Note} tone=${msg.tone} icon=${msg.tone === 'bad' ? 'alert' : 'info'}>${msg.text}</${Note}>`
          : !open ? html`<${Note} icon="info">${tr('Die Tour ist nicht mehr offen.')}</${Note}>`
          : html`<p style="font-size:19px;margin:0">${offerWhy(h)}</p>
            ${lst ? html`<div class="row wrapr" style="gap:6px"><${Chip} tone="info">${U.plural(lst.stops || 0, 'Stopp', 'Stopps')}</${Chip}><${Chip} tone="info">${tr('{n} Stück', { n: lst.pieces || 0 })}</${Chip}></div>`
              : html`<p class="muted" style="margin:0">${tr('Die Liste bekommst du nach dem Übernehmen.')}</p>`}`}
      </div></${Sheet}>`;
  }

  // Fahrer gibt eine Tour ab (Menü „Tour abgeben“)
  function GiveAwaySheet({ close }) {
    const s = App.useStore();
    const M = App.model;
    const tours = (s.tourList && s.tourList.list) || [];
    const me = SEL.me(s);
    const today = M.todayISO(), tomorrow = M.addDays(today, 1);
    const mineFor = d => { if (!me.fahrer) return ''; const p = SEL.plan(s, d); return Object.keys(p).filter(k => p[k].fahrerId === me.fahrer.id)[0] || ''; };
    const [day, setDay] = useState('heute');
    const [other, setOther] = useState(M.addDays(today, 2));
    const [tourKey, setTourKey] = useState(() => mineFor(today));
    const [picked, setPicked] = useState(false);
    const [reason, setReason] = useState('krank');
    const [note, setNote] = useState('');
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const dateOf = d => d === 'heute' ? today : d === 'morgen' ? tomorrow : other;
    const date = dateOf(day);
    const pickDay = d => { setDay(d); setErr(''); if (!picked) setTourKey(mineFor(dateOf(d))); };
    const WHY = { krank: tr('Krank'), urlaub: tr('Urlaub'), sonstiges: tr('Sonstiges') };
    const FAIL = { exists: tr('Für diese Tour gibt es an dem Tag schon eine Abgabe.'), invalid: tr('Das Datum liegt in der Vergangenheit.'), no_tour: tr('Diese Tour gibt es nicht in der Liste.'), forbidden: tr('Du darfst hier nicht zentral speichern.'), busy: tr('Gerade ist jemand anderer dran. Versuch es gleich nochmal.') };
    const go = async () => {
      if (!tourKey) { setErr(tr('Bitte eine Tour wählen.')); return; }
      if (!M.isISO(date)) { setErr(tr('Bitte ein Datum wählen.')); return; }
      if (busy) return; setBusy(true);
      try {
        const r = await A.giveAwayTour({ date, tourKey, reason, note: note.trim() });
        if (r && r.ok) { close(); U.toast(tr('Tour abgegeben. Der Admin sieht es.')); }
        else setErr(FAIL[r && r.reason] || tr('Das hat nicht geklappt.'));
      } finally { setBusy(false); }
    };
    return html`<${Sheet} title=${tr('Tour abgeben')} onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>${tr('Abbrechen')}</button><button type="button" class="btn primary" id="drv-give-go" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy} onClick=${go}>${tr('Abgeben')}</button>`}>
      <div class="stack-s" id="drv-give">
        <${Field} id="drv-give-tour" label=${tr('Tour##Auswahl')}><select class="select" id="drv-give-tour" value=${tourKey} onChange=${e => { setTourKey(e.target.value); setPicked(true); setErr(''); }}>
          <option value="">${tr('bitte wählen')}</option>${tours.map(t => html`<option key=${t.key} value=${t.key}>${t.name}</option>`)}</select></${Field}>
        <div class="field"><span class="lbl">${tr('Tag')}</span><${Seg} cls="compact" label=${tr('Tag')} value=${day} onChange=${pickDay} options=${[{ value: 'heute', label: tr('Heute') }, { value: 'morgen', label: tr('Morgen') }, { value: 'datum', label: tr('Datum') }]} /></div>
        ${day === 'datum' ? html`<${Field} id="drv-give-date" label=${tr('Datum')}><input class="input" id="drv-give-date" type="date" min=${today} value=${other} onInput=${e => { setOther(e.target.value); setErr(''); }} /></${Field}>` : null}
        <div class="field"><span class="lbl">${tr('Grund')}</span><${Seg} cls="compact" label=${tr('Grund')} value=${reason} onChange=${setReason} options=${Object.keys(WHY).map(k => ({ value: k, label: WHY[k] }))} /></div>
        <${Field} id="drv-give-note" label=${tr('Notiz (optional)')}><input class="input" id="drv-give-note" maxlength="300" autocomplete="off" value=${note} onInput=${e => setNote(e.target.value)} /></${Field}>
        ${err ? html`<${Note} tone="bad" icon="alert">${err}</${Note}>` : null}
      </div></${Sheet}>`;
  }
  V.GiveAwaySheet = GiveAwaySheet;
  // Beispiel-Tour laden (Start für neue Geräte, sonst Menü); eine laufende Tour erst nach Rückfrage ersetzen
  V.loadSample = async function (tour) {
    if (tour && !(await U.confirm({ title: tr('Beispiel laden?'), text: tr('Die aktuelle Tour wird vom Gerät gelöscht.'), ok: tr('Beispiel laden'), danger: true }))) return;
    await App.actions.loadSampleTour(); App.actions.go('pruefen');
  };

  // Karten am Start: Zuordnung, offene Touren, Übernahme, eigene Abgaben
  function DriverBoard({ s }) {
    const me = SEL.me(s);
    const offers = SEL.openOffers(s);
    const mt = SEL.myTakeover(s);
    const mine = SEL.takenFromMe(s);
    const today = App.model.todayISO();
    const gives = SEL.myGiveAways(s).filter(h => h.date >= today);
    const free = s.team ? s.team.list.filter(f => f.active && !f.uid) : [];
    const [busy, setBusy] = useState('');
    const key = offers.map(o => o.id).join('|');
    // Das Fenster springt nur bei Fahrern auf; ein Admin ohne Fahrerkonto sieht nur die Zeile
    const pop = !!me.fahrer || !(s.caps && s.caps.isAdmin);
    useEffect(() => {
      if (!pop) return;
      const o = offers.filter(x => !shownOffers.has(x.id))[0];
      if (o) { shownOffers.add(o.id); U.showSheet(OfferSheet, { id: o.id }); }
    }, [key, pop]);
    const claim = async f => {
      if (busy) return; setBusy(f.id);
      try { const ok = await A.claimDriver(f.id); U.toast(ok ? tr('Angefragt. Der Admin muss es bestätigen.') : tr('Das hat nicht geklappt.'), ok ? {} : { bad: true }); } finally { setBusy(''); }
    };
    const load = async () => {
      if (busy) return; setBusy('load');
      try { const r = await A.loadTakeover(mt.handover.id); if (r && r.ok) U.toast(tr('Tour geladen')); else U.toast(loadMsg(r && r.reason), { bad: !(r && (r.reason === 'busy' || r.reason === 'no_list')), ms: 7000 }); } finally { setBusy(''); }
    };
    const withdraw = async h => {
      if (busy) return; setBusy(h.id);
      try { const r = await A.withdrawGiveAway(h.id); U.toast(r && r.ok ? tr('Zurückgezogen') : tr('Das hat nicht geklappt.'), r && r.ok ? {} : { bad: true }); } finally { setBusy(''); }
    };
    const giveState = h => h.state === 'vergeben' ? tr('Übernommen von {name}', { name: h.toName }) : h.state === 'ausgeschrieben' ? tr('Ausgeschrieben, noch niemand übernommen') : tr('Abgegeben, noch nicht ausgeschrieben');
    const parts = [];
    offers.forEach(h => parts.push(html`<section class="panel stack-s" key=${'o' + h.id} data-offer=${h.id}>
      <div class="row"><span class="grow" style="font-weight:600">${tr('{tour} ist offen', { tour: h.title })}</span>
        <button type="button" class="btn small" data-act="offer-view" onClick=${() => U.showSheet(OfferSheet, { id: h.id })}>${tr('Ansehen')}</button></div></section>`));
    if (mt && !mt.loaded) parts.push(html`<section class="panel stack-s" key="takeover" id="drv-takeover">
      <div class="label">${tr('Übernommen')}</div><h2 class="h3">${tr('Übernommene Tour {title}', { title: mt.handover.title })}</h2>
      <p class="muted" style="margin:0">${mt.list ? tr('Die Liste liegt bereit.') : tr('Die Liste wird geholt, sobald du auf „Laden“ tippst.')}</p>
      <button type="button" class="btn primary block" id="drv-takeover-load" disabled=${busy === 'load'} onClick=${load}>${tr('Laden')}</button></section>`);
    mine.forEach(h => parts.push(html`<${Note} icon="info" key=${'m' + h.id}>${tr('Deine Tour {title} hat heute {name} übernommen.', { title: h.title, name: h.toName })}</${Note}>`));
    if (me.canClaim && free.length) parts.push(html`<section class="panel stack-s" key="claim" id="drv-claim"><h2 class="h3">${tr('Wer bist du?')}</h2>
      <p class="muted" style="margin:0">${tr('Tipp auf deinen Namen. Der Admin bestätigt das einmal.')}</p>
      ${free.map(f => html`<button type="button" class="btn block" key=${f.id} data-act="claim" data-id=${f.id} disabled=${!!busy} onClick=${() => claim(f)}>${f.name}</button>`)}</section>`);
    else if (me.pending && s.team && SEL.mayWrite(s)) parts.push(html`<section class="panel stack-s" key="pending" id="drv-claim-pending"><div class="row wrapr" style="gap:8px"><${Chip} tone="warn" icon="clock">${tr('Wartet auf Bestätigung')}</${Chip}></div>
      <p class="muted" style="margin:0">${tr('Du hast {name} angefragt.', { name: SEL.fahrerName(s, s.myClaim && s.myClaim.fahrerId) || '–' })}</p></section>`);
    if (gives.length) parts.push(html`<section class="panel stack-s" key="gives" id="drv-gives"><h2 class="h3">${tr('Abgegebene Touren')}</h2>
      ${gives.map(h => html`<div class="row" key=${h.id} data-give=${h.id}><div class="grow"><div style="font-weight:600">${h.title} · ${U.fmtDateShort(h.date)}</div><div class="muted" style="font-size:16px">${giveState(h)}</div></div>
        ${h.state === 'offen' ? html`<button type="button" class="btn small" data-act="withdraw" disabled=${!!busy} onClick=${() => withdraw(h)}>${tr('Zurückziehen')}</button>` : null}</div>`)}</section>`);
    return parts.length ? html`${parts}` : null;
  }

  // ===================================================================== Start
  function Start({ s }) {
    const { settings, tour, lastTour } = s;
    const [a1, setA1] = useState(settings.start.address || '');
    const [a2, setA2] = useState(settings.home.address || '');
    const read = canRead(s);
    const prog = tour ? SEL.progress(tour) : null;
    const startUrl = SEL.eff(s).start.address ? SEL.navUrlTo(s, 'start') : '';
    // Hat der Admin die Bäckerei zentral hinterlegt, fragt die Einrichtung nur noch nach der Heimadresse
    const centralStart = !!(s.central && s.central.start && s.central.start.address);
    const saveSetup = () => {
      A.setSettings({ start: { label: settings.start.label || tr('Bäckerei'), address: a1.trim() }, home: { address: a2.trim() }, setupDone: true });
    };
    const delTour = async () => {
      const done = tour && tour.startedAt && !tour.sample;
      if (!(await U.confirm({ title: tr('Tour löschen?'), text: tr('Die aktuelle Tour wird vom Gerät gelöscht.') + (done ? ' ' + tr('Was du schon zugestellt hast, kommt ins Fahrtenbuch.') : ''), ok: tr('Tour löschen'), danger: true }))) return;
      await A.cancelTour();
      U.toast(tr('Tour gelöscht'));
    };
    const newList = async () => {
      if (tour && !(await U.confirm({ title: tr('Neue Liste?'), text: tr('Die aktuelle Tour wird vom Gerät gelöscht.'), ok: tr('Tour löschen'), danger: true }))) return;
      if (tour) await A.discardTour();
      A.go(read ? 'einlesen' : 'start');
    };
    const manual = async () => {
      if (tour && !(await U.confirm({ title: tr('Neue Tour von Hand?'), text: tr('Die aktuelle Tour wird vom Gerät gelöscht.'), ok: tr('Tour löschen'), danger: true }))) return;
      await A.newEmptyTour(); A.go('pruefen');
    };
    const sample = () => V.loadSample(tour);
    const openAdmin = () => { if (s.adminUnlocked || s.demo) A.go('admin'); else U.showSheet(AdminLoginSheet, {}); };
    const openReports = SEL.openReports(s);
    const startGuide = () => { if (!App.guide.start()) U.toast(tr('Warte, bis das Einlesen fertig ist.')); };
    return html`<div class="wrap page stack">
      ${!settings.guideSeen && !s.demo ? html`<section class="panel stack-s" aria-labelledby="guide-h" id="guide-card">
        <h2 class="h3" id="guide-h">${tr('Neu hier?')}</h2>
        <p style="margin:0">${tr('Die Führung zeigt dir in drei Minuten alle Funktionen an einer Beispiel-Tour.')}</p>
        <div class="row"><button type="button" class="btn grow" id="guide-start" onClick=${startGuide}><${Icon} n="play" />${tr('Führung starten')}</button>
        <button type="button" class="btn quiet grow" id="guide-later" onClick=${() => A.setSettings({ guideSeen: true })}>${tr('Später')}</button></div></section>` : null}
      ${s.demo ? null : html`<${DriverBoard} s=${s} />`}
      ${tour ? html`<section class="panel stack-s" aria-labelledby="cont-h">
        <div class="row"><div class="grow"><div class="label">${tr('Aktuelle Tour')}</div><h2 class="h2" id="cont-h">${tour.title || tr('Tour##Titel')}</h2>
          <div class="muted">${[U.fmtDate(tour.date), tour.depot].filter(Boolean).join(' · ')}</div></div>${tour.sample ? html`<${Chip} tone="info">${tr('Beispiel')}</${Chip}>` : null}</div>
        <${Progress} value=${prog.total ? (prog.done + prog.problems) / prog.total * 100 : 0} label=${tr('Tour-Fortschritt')} />
        <div class="muted">${tour.phase === 'fahren' ? tr('{done} von {total} Stopps erledigt', { done: prog.done, total: prog.total }) + (prog.problems ? ' · ' + tr('{n} nicht zugestellt', { n: prog.problems }) : '') : tour.phase === 'fertig' ? tr('Alle Stopps durch') : tour.phase === 'packen' ? tr('{n} Stopps · wird gepackt', { n: prog.total }) : tr('{n} Stopps · wird geprüft', { n: prog.total })}</div>
        <button type="button" class="btn primary block" id="continue" onClick=${() => A.go(PHASE_SCREEN[tour.phase] || 'pruefen')}>${tr('Tour fortsetzen')}<${Icon} n="chevR" size=${28} /></button>
        <button type="button" class="btn small quiet block" id="tour-delete" onClick=${delTour}><${Icon} n="trash" size=${22} />${tr('Tour löschen')}</button>
      </section>` : (read ? html`<button type="button" class="btn primary block" id="read" data-guide="start-read" onClick=${() => A.go('einlesen')}><${Icon} n="camera" size=${28} />${tr('Liste einlesen')}</button>` : null)}

      <div class="stack-s">
        ${tour && read ? html`<button type="button" class="btn block" onClick=${newList}><${Icon} n="camera" />${tr('Neue Liste einlesen')}</button>` : null}
        <button type="button" class="btn block" id="manual" onClick=${manual}><${Icon} n="edit" />${tr('Stopps von Hand eingeben')}</button>
        ${settings.guideSeen && !s.demo ? null : html`<button type="button" class="btn block" id="sample" onClick=${sample}><${Icon} n="list" />${tr('Beispiel-Tour laden')}</button>`}
        ${startUrl ? html`<${NavLink} href=${startUrl} cls="btn go block">${tr('Zur Bäckerei navigieren')}</${NavLink}>` : null}
      </div>

      ${!settings.setupDone ? html`<section class="panel stack-s" aria-labelledby="setup-h">
        <h2 class="h3" id="setup-h">${tr('Deine Adressen')}</h2>
        <p class="muted" style="margin:0">${tr('Damit du mit einem Tipp zur Bäckerei und nach Hause kommst. Kannst du auch später in den Einstellungen eintragen.')}</p>
        ${centralStart ? null : html`<${Field} id="setup-start" label=${tr('Startadresse (Bäckerei)')}><input class="input" id="setup-start" autocomplete="street-address" placeholder=${tr('z. B. Musterweg 3, 5300 Hallwang')} value=${a1} onInput=${e => setA1(e.target.value)} /></${Field}>`}
        <${Field} id="setup-home" label=${tr('Heimadresse')}><input class="input" id="setup-home" autocomplete="off" placeholder=${tr('Straße, PLZ Ort')} value=${a2} onInput=${e => setA2(e.target.value)} /></${Field}>
        <div class="row"><button type="button" class="btn grow" onClick=${() => A.setSettings({ setupDone: true })}>${tr('Überspringen')}</button>
        <button type="button" class="btn grow" onClick=${saveSetup}>${tr('Speichern')}</button></div></section>` : null}

      ${lastTour ? html`<button type="button" class="linkrow" id="last-tour" onClick=${() => A.go('fahrtenbuch')}><span class="grow">${tr('Letzte Tour: {tour} · {done} von {stops} erledigt', { tour: [U.fmtDateShort(lastTour.date), lastTour.title].filter(Boolean).join(' · '), done: num(lastTour.done), stops: num(lastTour.stops) })}${num(lastTour.problems) ? ', ' + tr('{n} nicht zugestellt', { n: num(lastTour.problems) }) : ''}</span><${Icon} n="chevR" size=${22} /></button>` : null}
      ${s.caps && s.caps.isAdmin ? html`<button type="button" class="btn small quiet block" id="start-admin" data-guide="admin-entry" onClick=${openAdmin}><${Icon} n="shield" size=${22} />${tr('Admin-Bereich')}${openReports > 0 ? html`<span class="badge" aria-label=${tr('{n} offene Meldungen', { n: openReports })}>${openReports}</span>` : null}</button>` : null}
      <${LangSwitch} id="start-lang" />
    </div>`;
  }

  // ===================================================================== Einlesen
  function Einlesen({ s }) {
    const imp = s.import; const pages = imp.pages || [];
    const claude = canClaude(s);
    const onFiles = e => { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) A.importAdd(f); };
    const running = imp.running;
    const done = pages.filter(p => p.status === 'fertig').length;
    const found = pages.reduce((n, p) => n + num(p.found), 0);
    const stChip = p => {
      if (p.status === 'liest') return html`<${Chip} tone="info" icon="clock">${tr('liest …')}</${Chip}>`;
      if (p.status === 'fertig') return html`<${Chip} tone="ok" icon="check">${U.plural(num(p.found), 'Stopp', 'Stopps')}</${Chip}>`;
      if (p.status === 'fehler') return html`<${Chip} tone="bad" icon="alert">${tr('Fehler')}</${Chip}>`;
      return html`<${Chip}>${tr('wartet')}</${Chip}>`;
    };
    return html`<div class="wrap page has-bar stack">
      <div class="row" data-guide="einlesen-add">
        ${claude ? html`<label class="btn filebtn grow stack-label" style="min-height:72px"><${Icon} n="image" size=${28} />${tr('Fotos / PDF')}<input type="file" id="file-any" accept="image/*,application/pdf" multiple onChange=${onFiles} disabled=${running} /></label>
        <label class="btn filebtn grow stack-label" style="min-height:72px"><${Icon} n="camera" size=${28} />${tr('Kamera')}<input type="file" id="file-cam" accept="image/*" capture="environment" onChange=${onFiles} disabled=${running} /></label>`
          : html`<label class="btn filebtn grow stack-label" style="min-height:72px"><${Icon} n="file" size=${28} />${tr('PDF wählen')}<input type="file" id="file-any" accept="application/pdf" multiple onChange=${onFiles} disabled=${running} /></label>`}
      </div>
      <${Note} icon="info">${tr('PDFs liest die App direkt auf dem Handy – ohne Claude und ohne Internet.')}</${Note}>
      ${claude ? html`<${Note} icon="info">${tr('Fotos gehen zum Auslesen an Claude. Die Tour selbst bleibt nur auf deinem Gerät.')}</${Note}>` : null}
      ${pages.length ? html`<div class="thumbs" aria-label=${tr('Seiten')}>${pages.map((p, i) => html`<div class="thumb" key=${p.id}>
          ${p.thumbUrl ? html`<img src=${p.thumbUrl} alt=${tr('Seite {n}', { n: i + 1 })} />` : html`<${Icon} n="file" size=${36} />`}
          <div class="st">${stChip(p)}</div>
          ${running ? null : html`<button type="button" class="rm" aria-label=${tr('Seite {n} entfernen', { n: i + 1 })} onClick=${() => A.importRemove(p.id)}><i><${Icon} n="x" size=${20} /></i></button>`}
        </div>`)}</div>` : html`<p class="muted">${claude ? tr('Fotografiere jede Seite der Ausfahrliste, oder wähle Screenshots oder ein PDF. Mehrere Seiten gehen zusammen.') : tr('Wähle das PDF der Ausfahrliste.')}</p>`}
      ${pages.filter(p => p.status === 'fehler' && p.error).map(p => html`<${Note} tone="bad" icon="alert" key=${p.id}>${p.error}</${Note}>`)}
      ${imp.error ? html`<${Note} tone="bad" icon="alert">${imp.error}</${Note}>` : null}
      <div class="stack-s" style="margin-top:24px">
        <button type="button" class="btn block" onClick=${async () => { await A.newEmptyTour(); A.go('pruefen'); }}><${Icon} n="edit" />${tr('Lieber von Hand eingeben')}</button>
      </div>
      <${Bar}>
        ${running ? html`<div class="row"><${Icon} n="clock" /><div class="grow" aria-live="polite" id="import-progress">${imp.progress || tr('Seite {a} von {b} · {found} erkannt', { a: Math.min(done + 1, pages.length), b: pages.length, found: U.plural(found, 'Stopp', 'Stopps') })}</div></div>
          <button type="button" class="btn block" onClick=${() => A.importCancel()}><${Icon} n="x" />${tr('Abbrechen')}</button>`
          : html`<button type="button" class="btn primary block" id="import-run" disabled=${!pages.length} onClick=${() => A.importRun()}>${tr('Auslesen')}${pages.length ? ' (' + U.plural(pages.length, 'Seite', 'Seiten') + ')' : ''}</button>`}
      </${Bar}></div>`;
  }

  // ===================================================================== Prüfen
  function StopEdit({ close, stopId }) {
    const s = App.useStore();
    const tour = s.tour; const st = tour && tour.stops.find(x => x.id === stopId);
    if (!st) return html`<${Sheet} title=${tr('Stopp##Titel')} onClose=${close}><p>${tr('Stopp nicht gefunden.')}</p></${Sheet}>`;
    const set = (k, v) => A.updateStop(stopId, { [k]: v });
    const remove = async () => {
      if (await U.confirm({ title: tr('Stopp löschen?'), text: tr('Stopp {no} ({address}) wird aus der Tour entfernt.', { no: st.no, address: st.address || tr('ohne Adresse') }), ok: tr('Löschen'), danger: true })) { A.removeStop(stopId); close(); }
    };
    return html`<${Sheet} title=${tr('Stopp {no}', { no: st.no || '' })} onClose=${close}
      foot=${html`<button type="button" class="btn danger" onClick=${remove}><${Icon} n="trash" />${tr('Löschen')}</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} onClick=${close}>${tr('Fertig')}</button>`}>
      <div class="stack-s">
        ${st.unsure ? html`<${Note} tone="warn" icon="alert">${tr('Unsicher gelesen: {text}', { text: st.unsure })}</${Note}>` : null}
        ${st.cut ? html`<${Note} tone="warn" icon="alert">${tr('Am Rand abgeschnitten. Bitte Artikel prüfen.')}</${Note}>` : null}
        <div class="row"><div style="width:96px"><${Field} id="edit-no" label=${tr('Nr.')}><input class="input" id="edit-no" inputmode="numeric" value=${st.no == null ? '' : st.no} onInput=${e => set('no', e.target.value.replace(/\D/g, '') === '' ? '' : Number(e.target.value.replace(/\D/g, '')))} /></${Field}></div>
          <div class="grow"><${Field} id="edit-address" label=${tr('Straße und Hausnummer')}><input class="input" id="edit-address" autocomplete="off" placeholder=${tr('z. B. Musterweg 3')} value=${st.address || ''} onInput=${e => set('address', e.target.value)} /></${Field}></div></div>
        ${st.address ? html`<p class="muted" id="edit-navtarget" style="margin:-4px 0 0;font-size:15px"><${Icon} n="nav" size=${18} /> ${tr('Navi bekommt: {address}', { address: App.model.fullAddress(st).replace(/, Österreich$/, '') })}</p>` : null}
        <div class="row"><div style="width:110px"><${Field} id="edit-plz" label=${tr('PLZ')}><input class="input" id="edit-plz" inputmode="numeric" value=${st.plz || ''} onInput=${e => set('plz', e.target.value)} /></${Field}></div>
          <div class="grow"><${Field} id="edit-city" label=${tr('Ort')}><input class="input" id="edit-city" value=${st.city || ''} onInput=${e => set('city', e.target.value)} /></${Field}></div></div>
        <${Field} id="edit-name" label=${tr('Name')}><input class="input" id="edit-name" value=${st.name || ''} onInput=${e => set('name', e.target.value)} /></${Field}>
        <${Field} id="edit-note" label=${tr('Ablage- oder Weghinweis')}><textarea class="textarea" id="edit-note" style="min-height:72px" value=${st.note || ''} onInput=${e => set('note', e.target.value)}></textarea></${Field}>
        <${Field} id="edit-marks" label=${tr('Vermerke')}>
          <div class="markbtns" role="group" aria-label=${tr('Vermerke')}>${['PRO', 'NEU', 'RKL', 'TRG'].map(c => { const on = (st.marks || []).includes(c);
            return html`<button type="button" key=${c} id=${'edit-mark-' + c} class="btn markbtn" aria-pressed=${on ? 'true' : 'false'}
              onClick=${() => set('marks', on ? st.marks.filter(x => x !== c) : (st.marks || []).concat(c))}>${on ? html`<${Icon} n="check" size=${20} />` : null}<b>${c}</b><span>${tr(App.model.MARKS[c].label)}</span></button>`; })}</div></${Field}>
        <h3 class="h3" style="margin-top:20px">${tr('Artikel')}</h3>
        ${(st.items || []).map((it, i) => html`<div class="row" key=${i}>
          <input class="input qty" id=${'edit-qty-' + i} inputmode="numeric" aria-label=${tr('Menge {n}', { n: i + 1 })} value=${it.qty || ''} onInput=${e => A.setItem(stopId, i, { name: it.name, qty: parseInt(e.target.value, 10) || 0 })} />
          <input class="input grow" id=${'edit-item-' + i} aria-label=${tr('Artikel {n}', { n: i + 1 })} value=${it.name || ''} onInput=${e => A.setItem(stopId, i, { name: e.target.value, qty: it.qty })} />
          <button type="button" class="ib boxed" aria-label=${tr('Artikel {n} entfernen', { n: i + 1 })} onClick=${() => A.removeItem(stopId, i)}><${Icon} n="minus" /></button></div>`)}
        <button type="button" class="btn block" onClick=${() => A.addItem(stopId)}><${Icon} n="plus" />${tr('Artikel hinzufügen')}</button>
      </div></${Sheet}>`;
  }

  // Chips für alle Vermerke eines Stopps (unbekannte Codes als schlichter Chip)
  V.MarkChips = function MarkChips({ stop }) {
    const MK = App.model.MARKS;
    return (stop.marks || []).map(c => { const m = MK[c];
      return html`<${Chip} key=${c} tone=${m ? (m.tone === 'muted' ? '' : m.tone) : ''} icon=${c === 'RKL' ? 'alert' : undefined}>${m ? tr(m.label) : c}</${Chip}>`; });
  };

  function SuggestPanel({ tour }) {
    const sg = tour.suggestion; const [open, setOpen] = useState(false);
    const byId = {}; tour.stops.forEach((x, i) => { byId[x.id] = { x, i }; });
    return html`<section class="panel stack-s" aria-labelledby="sg-h"><h3 class="h3" id="sg-h">${tr('Vorschlag für die Reihenfolge')}</h3>
      ${sg.reason ? html`<p style="margin:0">${sg.reason}</p>` : null}
      <p class="muted" style="margin:0">${sg.moved ? (sg.moved === 1 ? tr('{n} Stopp wird verschoben.', { n: sg.moved }) : tr('{n} Stopps werden verschoben.', { n: sg.moved })) : tr('Es ändert sich nichts.')}</p>
      <button type="button" class="btn quiet" aria-expanded=${open ? 'true' : 'false'} onClick=${() => setOpen(!open)}><${Icon} n=${open ? 'chevU' : 'chevD'} />${open ? tr('Vorschau schließen') : tr('Vorschau ansehen')}</button>
      ${open ? html`<ol class="list" style="padding-left:0">${sg.order.map((id, j) => { const e = byId[id]; if (!e) return null; const moved = e.i !== j;
        return html`<li key=${id} class=${moved ? 'is-moved' : ''}><div class="item" style="min-height:52px"><span class="sign plain" style="min-width:40px;height:36px;font-size:20px">${e.x.no}</span><div class="grow"><div class="t" style="font-size:18px">${e.x.address}</div><div class="s">${e.x.city}${moved ? ' · ' + tr('war Platz {n}', { n: e.i + 1 }) : ''}</div></div></div></li>`; })}</ol>` : null}
      <div class="row"><button type="button" class="btn grow" onClick=${() => A.dismissSuggestion()}>${tr('Verwerfen')}</button><button type="button" class="btn grow" style="background:var(--accent);border-color:var(--accent);color:var(--accent-ink)" onClick=${() => { A.applySuggestion(); U.toast(tr('Reihenfolge übernommen')); }}>${tr('Übernehmen')}</button></div></section>`;
  }

  // „Tour starten“ / „Gleich losfahren“: echter Link zur ersten Navigation, sonst Knopf
  function StartLink({ s, cls, id, disabled, guide, children }) {
    const url = SEL.startUrl(s);
    // Der Fahren-Bildschirm zeigt gleich danach an derselben Stelle „Zugestellt & weiter“: Doppeltipp abfangen
    const start = () => { if (V.navStarted) V.navStarted(); A.startDriving(); };
    if (url && !disabled) return html`<a class=${cls} id=${id} data-guide=${guide} href=${url} target="_blank" rel="noopener" onClick=${start}>${children}</a>`;
    return html`<button type="button" class=${cls} id=${id} data-guide=${guide} disabled=${disabled} onClick=${start}>${children}</button>`;
  }

  function Pruefen({ s }) {
    const tour = s.tour;
    const [moving, setMoving] = useState(false);
    const [busy, setBusy] = useState(false);
    if (!tour) return html`<${Empty} />`;
    const read = canClaude(s);
    const chk = SEL.totalsCheck(tour); const gaps = SEL.gaps(tour) || [];
    const pieces = SEL.tourPieces(tour);
    const rowsBad = chk.hasTotals ? chk.rows.filter(r => r.diff) : [];
    const sumList = chk.hasTotals ? chk.rows.reduce((n, r) => n + num(r.list), 0) : 0;
    const sumRead = chk.hasTotals ? chk.rows.reduce((n, r) => n + num(r.read), 0) : 0;
    const suggest = async () => { setBusy(true); try { await A.suggestOrder(); } finally { setBusy(false); } };
    const add = async afterId => {
      const id = A.addStop(afterId);
      if (id) U.showSheet(StopEdit, { stopId: id });
    };
    const flags = st => html`${V.MarkChips({ stop: st })}${(st.unsure || st.cut) ? html`<${Chip} tone="warn" icon="alert">${st.cut ? tr('abgeschnitten') : tr('prüfen')}</${Chip}>` : null}${st.address && !App.model.navStreet(st.address).hasNumber ? html`<${Chip} tone="warn" icon="alert">${tr('Hausnummer fehlt')}</${Chip}>` : null}`;
    return html`<div class="wrap page has-bar stack">
      <div>
        <h2 class="h2">${tour.title || tr('Tour##Titel')}</h2>
        ${tour.sample || tour.readBy === 'pdf' || (chk.hasTotals && rowsBad.length === 0) ? html`<div class="row wrapr" style="gap:6px;margin:4px 0">${tour.sample ? html`<${Chip} tone="info">${tr('Beispiel')}</${Chip}>` : null}${tour.readBy === 'pdf' ? html`<${Chip} tone="info" icon="file">${tr('aus PDF gelesen')}</${Chip}>` : null}${chk.hasTotals && rowsBad.length === 0 ? html`<span data-guide="pruefen-check"><${Chip} tone="ok" icon="check">${tr('Stückzahl stimmt')}</${Chip}></span>` : null}</div>` : null}
        <div class="muted">${[U.fmtDate(tour.date), tour.depot, U.plural(tour.stops.length, 'Stopp', 'Stopps'), tr('{n} Stück', { n: pieces })].filter(Boolean).join(' · ')}</div>
      </div>

      ${chk.hasTotals ? (rowsBad.length === 0 ? null
        : html`<${Note} tone="warn" icon="alert" guide="pruefen-check"><b>${tr('Stückzahl weicht ab')}</b>
            <div id="check-intro" style="margin-top:2px">${rowsBad.length === 1 ? tr('Die Summenliste oben auf dem Blatt und die Stopps passen bei einem Artikel nicht zusammen:') : tr('Die Summenliste oben auf dem Blatt und die Stopps passen bei {n} Artikeln nicht zusammen:', { n: rowsBad.length })}</div>
            <ul id="check-rows" style="margin:6px 0;padding-left:20px">${rowsBad.map(r => html`<li key=${r.key}><b>${r.name}:</b> ${tr('Summenliste {list}, bei den Stopps {read}', { list: r.list, read: r.read })}</li>`)}</ul>
            <div id="check-total">${sumRead === sumList ? tr('Insgesamt stimmt es ({n} Stück). Vermutlich wurde ein Artikelname verschieden gelesen.', { n: sumList }) : tr('Insgesamt: Summenliste {list} Stück, bei den Stopps {read}.', { list: sumList, read: sumRead })} ${rowsBad.length === 1 ? tr('Schau bei diesem Artikel auf dem Blatt nach.') : tr('Schau bei diesen Artikeln auf dem Blatt nach.')}</div></${Note}>`)
        : html`<${Note} icon="info" guide="pruefen-check">${tr('Keine Summenliste gelesen. Die Kontrolle entfällt.')}</${Note}>`}
      ${gaps.length ? html`<${Note} tone="warn" icon="alert"><b>${tr('Fehlende Nummern:')}</b> ${gaps.join(', ')}</${Note}>` : null}
      ${(rowsBad.length || gaps.length) && read && !tour.sample && (s.import.pages || []).length ? html`<button type="button" class="btn block" onClick=${() => A.reread('complex')}><${Icon} n="search" />${tr('Genauer lesen')}</button>` : null}

      ${tour.suggestError ? html`<${Note} tone="bad" icon="alert">${tour.suggestError}</${Note}>` : null}
      ${tour.suggestion ? html`<${SuggestPanel} tour=${tour} />` : null}

      <div class="row">
        <button type="button" class="btn grow small" aria-pressed=${moving ? 'true' : 'false'} style=${moving ? { borderColor: 'var(--accent)' } : null} onClick=${() => setMoving(!moving)}><${Icon} n="up" size=${20} />${moving ? tr('Fertig') : tr('Verschieben')}</button>
        <button type="button" class="btn grow small" onClick=${() => { A.resetOrder(); U.toast(tr('Reihenfolge wie auf der Liste')); }}>${tr('Wie auf der Liste')}</button>
      </div>
      ${read ? html`<button type="button" class="btn block small" id="suggest" data-guide="pruefen-suggest" disabled=${busy || tour.suggesting || tour.stops.length < 3} onClick=${suggest}><${Icon} n="route" />${(busy || tour.suggesting) ? tr('Claude denkt …') : html`${tr('Reihenfolge vorschlagen')} <${Chip} tone="info">${tr('Beta')}</${Chip}>`}</button>` : null}

      <ol class="list" aria-label=${tr('Stopps')}>${tour.stops.map((st, i) => html`<li key=${st.id} data-guide=${i < 3 ? 'stops-first' : undefined}>
        <button type="button" class="item" onClick=${() => U.showSheet(StopEdit, { stopId: st.id })} aria-label=${tr('Stopp {no} bearbeiten', { no: st.no })}>
          <span class="sign plain">${st.no}</span>
          <span class="grow"><span class="t" style="display:block">${App.model.navStreet(st.address).street || tr('Ohne Adresse')}</span>
            ${App.model.navStreet(st.address).extra ? html`<span class="s addrx" style="display:block">${App.model.navStreet(st.address).extra}</span>` : null}
            <span class="s" style="display:block">${[[st.plz, st.city].filter(Boolean).join(' '), st.name].filter(Boolean).join(' · ')}</span>
            <span class="row wrapr" style="gap:6px;margin-top:2px"><span class="s">${tr('{n} Stück', { n: SEL.pieces(st) })}</span>${flags(st)}</span></span>
          ${moving ? null : html`<${Icon} n="chevR" />`}
        </button>
        ${moving ? html`<div class="moves"><button type="button" class="ib" aria-label=${tr('Stopp {no} nach oben', { no: st.no })} disabled=${i === 0} onClick=${() => A.moveStop(st.id, -1)}><${Icon} n="up" /></button>
          <button type="button" class="ib" aria-label=${tr('Stopp {no} nach unten', { no: st.no })} disabled=${i === tour.stops.length - 1} onClick=${() => A.moveStop(st.id, 1)}><${Icon} n="down" /></button></div>` : null}
      </li>`)}</ol>
      <button type="button" class="btn block" id="add-stop" onClick=${() => add(tour.stops.length ? tour.stops[tour.stops.length - 1].id : null)}><${Icon} n="plus" />${tr('Stopp hinzufügen')}</button>

      <${Bar}>
        <button type="button" class="btn primary block" id="to-pack" disabled=${!tour.stops.length} onClick=${() => { A.setPhase('packen'); A.go('packen'); }}>${tr('Weiter zum Packen')}<${Icon} n="chevR" size=${28} /></button>
        <${StartLink} s=${s} cls="btn block small" disabled=${!tour.stops.length}>${tr('Gleich losfahren')}</${StartLink}>
      </${Bar}></div>`;
  }

  function Empty() {
    return html`<div class="wrap page stack"><p>${tr('Es gibt keine Tour auf diesem Gerät.')}</p><button type="button" class="btn primary block" onClick=${() => A.go('start')}>${tr('Zum Start')}</button></div>`;
  }
  V.Empty = Empty;

  // ===================================================================== Packen
  // Nach dem letzten Haken eines Sackerls zum nächsten offenen springen. Liegt es direkt darunter, bleibt die Zeile
  // „Sackerl 1–4“ des fertigen Stopps oben stehen, damit man die Anzahl noch antippen kann.
  const packDone = st => (st.items || []).length > 0 && st.items.every(it => it.packed);
  function packJump(stopId) {
    setTimeout(() => {
      try {
        const cards = Array.from(document.querySelectorAll('section[data-pack-stop]'));
        const i = cards.findIndex(c => c.getAttribute('data-pack-stop') === stopId);
        if (i < 0) return;
        let j = i + 1;
        while (j < cards.length && cards[j].getAttribute('data-done') === '1') j++;
        if (j >= cards.length) return;
        const target = j === i + 1 ? (cards[i].querySelector('.bagsrow') || cards[j]) : cards[j];
        const bar = document.querySelector('.topbar');
        const top = bar ? bar.getBoundingClientRect().bottom : 0;
        const y = window.scrollY + target.getBoundingClientRect().top - top - 10;
        const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: Math.max(0, y), behavior: calm ? 'auto' : 'smooth' });
      } catch (e) { /* egal */ }
    }, 250);
  }
  const NOTE_ICON = { PRO: 'file', NEU: 'bag', RKL: 'alert' };
  const NOTE_RANK = ['RKL', 'NEU', 'PRO'];

  function Packen({ s }) {
    const tour = s.tour; const [ownTab, setTab] = useState('sack');
    // In der Führung bestimmt sie den Reiter
    const tab = s.demo && s.guideView && s.guideView.packTab ? s.guideView.packTab : ownTab;
    if (!tour) return html`<${Empty} />`;
    const load = SEL.loadList(tour) || [];
    let total = 0, packed = 0;
    tour.stops.forEach(st => (st.items || []).forEach(it => { total++; if (it.packed) packed++; }));
    const extra = App.model.packSummary(tour);
    const pieces = load.reduce((n, l) => n + (Number(l.qty) || 0), 0);
    // Wer von hinten packt, hat Stopp 1 oben in der Kiste. Gilt nur für die Anzeige, bleibt am Gerät gemerkt.
    const rev = !!s.settings.packReverse;
    const stops = rev ? tour.stops.slice().reverse() : tour.stops;
    // Aktion ausführen; wird der Stopp dadurch fertig, weiterspringen (nicht in der Führung)
    const act = (st, fn) => {
      const was = packDone(st);
      fn();
      const cur = ((getState().tour || {}).stops || []).filter(x => x.id === st.id)[0];
      if (!was && cur && packDone(cur) && !s.demo) packJump(st.id);
    };
    const started = tour.stops.some(st => st.status !== 'open');
    return html`<div class="wrap page has-bar stack">
      <${Seg} label=${tr('Ansicht')} value=${tab} onChange=${setTab} options=${[{ value: 'sack', label: tr('Sackerl') }, { value: 'lade', label: tr('Übersicht') }]} />
      ${extra.length ? html`<div class="packtask" id="load-extra" role="note"><b>${tr('Mitnehmen:')}</b> ${extra.join(' · ')}</div>` : null}
      ${tab === 'lade' ? html`<div class="stack-s"><div class="row"><span class="grow" style="font-weight:600">${tr('{n} Artikel · {pieces} Stück', { n: load.length, pieces })}</span></div></div>`
        : html`<div class="stack-s"><div class="row"><span class="grow" style="font-weight:600">${tr('{packed} von {total} Positionen gepackt', { packed, total })}</span></div><${Progress} value=${total ? packed / total * 100 : 0} tone="ok" />
          ${stops.length > 1 ? html`<button type="button" class="btn small block choice" id="pack-order" aria-pressed=${rev ? 'true' : 'false'} onClick=${() => A.setSettings({ packReverse: !rev })}><${Icon} n="updown" size=${22} />${tr('Reihenfolge umkehren')}</button>` : null}
          ${rev && stops.length > 1 ? html`<div class="muted" id="pack-order-hint" style="font-size:16px">${tr('Letzter Stopp zuerst. So liegt Stopp {no} oben in der Kiste.', { no: tour.stops[0].no })}</div>` : null}</div>`}
      ${tab === 'lade' ? html`<div class="stack-s">${load.map((l, i) => html`<${V.ArticleRow} key=${l.key} s=${s} guide=${i < 3 ? 'load-first' : undefined} qty=${l.qty} name=${l.name} />`)}
          ${!load.length ? html`<p class="muted">${tr('Keine Artikel in dieser Tour.')}</p>` : null}</div>`
        : html`<div class="stack">${stops.map((st, si) => { const all = packDone(st);
          const notes = App.model.packNotes(st);
          const top = NOTE_RANK.filter(c => notes.some(n => n.code === c))[0];
          return html`<section class=${'panel stack-s' + (top ? ' marked m-' + top : '')} key=${st.id} data-pack-stop=${st.id} data-done=${all ? '1' : '0'} data-guide=${si === 0 ? 'sack-first' : undefined} aria-label=${tr('Sackerl Stopp {no}', { no: st.no })}>
            <div class="row"><span class=${'sign' + (all ? ' done' : '')}>${st.no}</span><div class="grow"><div class="num" style="font-size:22px;line-height:1.1">${st.address}</div><div class="muted" style="font-size:16px">${[st.city, st.name].filter(Boolean).join(' · ')}</div>
              </div></div>
            ${notes.map(n => html`<div class=${'packnote m-' + n.code} key=${n.code} role="note"><${Icon} n=${NOTE_ICON[n.code] || 'info'} size=${26} /><span><b>${tr(n.label)}</b> – ${tr(n.text)}</span></div>`)}
            ${(st.items || []).map((it, i) => html`<${V.ArticleRow} key=${i} s=${s} checked=${!!it.packed} qty=${it.qty} name=${it.name} onToggle=${() => act(st, () => A.togglePacked(st.id, i))} />`)}
            <button type="button" class="btn block small" data-role="pack-all" disabled=${all} onClick=${() => act(st, () => A.packAll(st.id, true))}><${Icon} n="check" />${tr('Alles gepackt')}</button>
            <div class="bagsrow"><span class="lbl">${tr('Sackerl')}<small>${tr('Stopp {no}', { no: st.no })}</small></span>
              <div class="seg" role="group" data-role="bags" aria-label=${tr('Anzahl Sackerl Stopp {no}', { no: st.no })}>${[1, 2, 3, 4].map(n => html`<button type="button" key=${n} data-bags=${n} aria-pressed=${(st.bags || 1) === n ? 'true' : 'false'} onClick=${() => A.setBags(st.id, n)}>${n}</button>`)}</div></div>
          </section>`; })}</div>`}
      <${Bar}><${StartLink} s=${s} cls="btn primary block" id="start-tour" guide="start-tour">${started ? tr('Weiterfahren') : tr('Tour starten')}<${Icon} n="chevR" size=${28} /></${StartLink}></${Bar}>
    </div>`;
  }

  // ===================================================================== Fertig
  function KmSheet({ close }) {
    const s = App.useStore(); const d = SEL.distance(s.tour);
    const [t, setT] = useState(U.numIn(d.km));
    const bad = t.trim() !== '' && App.model.parseMoney(t) == null;
    const save = () => { A.setKm(t.trim() === '' ? null : t); close(); };
    return html`<${Sheet} title=${tr('Gefahrene Kilometer')} mid=${true} onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>${tr('Abbrechen')}</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${bad} onClick=${save}>${tr('Speichern')}</button>`}>
      <${Field} id="km-input" label=${tr('Gefahrene Kilometer')} hint=${bad ? tr('So nicht lesbar. Beispiel: 63,5') : d.source === 'liste' ? tr('Vorbelegt mit dem Wert aus der Liste.') : tr('Leer lassen, um den Wert aus der Liste zu nehmen.')}><input class="input" id="km-input" inputmode="decimal" autocomplete="off" value=${t} onInput=${e => setT(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && !bad) save(); }} /></${Field}></${Sheet}>`;
  }

  function Fertig({ s }) {
    const tour = s.tour;
    const [busy, setBusy] = useState(false);
    if (!tour) return html`<${Empty} />`;
    const M = App.model;
    const prog = SEL.progress(tour);
    const reps = SEL.tourReports(tour);
    const min = SEL.duration(tour);
    const dist = SEL.distance(tour);
    const er = SEL.earnings(s);
    const unsent = SEL.unsentReports(tour);
    const share = reps.length ? SEL.problemShare(s) : { url: '' };
    const homeUrl = s.settings.home.address ? SEL.navUrlTo(s, 'home') : '';
    const finish = async (next) => {
      if (!(await U.confirm({ title: tr('Tour abschließen?'), text: tr('Die Kundendaten dieser Tour werden vom Gerät gelöscht. Nur eine kurze Zusammenfassung bleibt.'), ok: tr('Abschließen'), danger: true }))) return;
      await A.discardTour();
      A.go(next && canRead(getState()) ? 'einlesen' : 'start');
    };
    const retry = async () => {
      setBusy(true);
      try {
        const r = await A.retryReports();
        U.toast(r.failed ? (r.sent ? tr('{sent} gesendet, {failed} nicht', { sent: r.sent, failed: r.failed }) : tr('Das Senden hat nicht geklappt.')) : (r.sent ? tr('Gesendet') : tr('Nichts zu senden')), r.failed ? { bad: true } : {});
      } finally { setBusy(false); }
    };
    const kmSource = dist.source === 'liste' ? tr('laut Liste') : dist.source === 'eingabe' ? tr('eingegeben') : tr('eintragen');
    return html`<div class="wrap page stack">
      <div class="row"><span class="sign done" style="min-width:64px;height:64px"><${Icon} n="check" size=${40} /></span><div><h2 class="h2">${tr('Tour fertig')}</h2><div class="muted">${[tour.title, U.fmtDate(tour.date)].filter(Boolean).join(' · ')}</div></div></div>
      <div class="summary" data-guide="fertig-tiles"><div><div class="v">${prog.done}</div><div class="k">${tr('erledigt')}</div></div><div><div class="v" style=${prog.problems ? { color: 'var(--bad)' } : null}>${prog.problems}</div><div class="k">${tr('nicht zugestellt')}</div></div><div><div class="v">${er.pieces}</div><div class="k">${tr('Stück')}</div></div></div>
      <div class="summary two" data-guide="fertig-tiles">
        <div><div class="v">${min == null ? '–' : U.fmtHM(min)}</div><div class="k">${tr('Dauer')}</div></div>
        <button type="button" id="km-tile" onClick=${() => U.showSheet(KmSheet, {})}><div class="v">${dist.km == null ? '–' : M.fmtKm(dist.km)}</div><div class="k">${tr('Kilometer')} · <span class="k2 link">${kmSource}</span></div></button>
        ${er.known ? html`<div class="wide" id="earn-tile"><div class="v">${M.fmtMoney(er.total)}</div><div class="k">${tr('Verdienst netto')}</div>
            <div class="k2" id="earn-calc">${tr('{n} Stück × {rate} = {sum}', { n: er.pieces, rate: M.fmtMoney(er.perPiece), sum: M.fmtMoney(er.raw) })}${er.minApplied ? ' · ' + tr('Mindestbetrag {min}', { min: M.fmtMoney(er.min) }) : ''}</div></div>`
          : html`<div class="wide" id="earn-tile"><div class="v">–</div><div class="k">${tr('Verdienst netto')}</div><div class="k2">${tr('Die Vergütung legt der Admin fest.')}</div></div>`}
      </div>
      ${tour.sample ? html`<p class="muted" style="margin:0;font-size:16px">${tr('Das ist eine Beispiel-Tour. Sie kommt nicht ins Fahrtenbuch.')}</p>` : null}
      ${reps.length ? html`<section class="stack-s" data-guide="fertig-reports"><h3 class="h3">${tr('Meldungen dieser Tour')}</h3><ul class="list" id="report-list">${reps.map(st => { const r = st.report; return html`<li key=${st.id}><div class="item" style="cursor:default"><span class=${'sign ' + (st.status === 'problem' ? 'bad' : st.status === 'done' ? 'done' : 'plain')}>${st.no}</span><div class="grow"><div class="t">${st.address}</div><div class="s">${[tr(r.reason), r.text].filter(Boolean).join(': ') || tr('Hinweis')}</div>
          <div class="row wrapr" style="gap:6px;margin-top:4px">${r.delivered === true ? html`<${Chip} tone="ok" icon="check">${tr('zugestellt')}</${Chip}>` : r.delivered === false ? html`<${Chip} tone="bad" icon="alert">${tr('nicht zugestellt')}</${Chip}>` : null}${r.sent ? html`<${Chip} tone="info" icon="msg">${tr('gemeldet')}</${Chip}>` : html`<${Chip} tone="warn" icon="alert">${tr('nicht gesendet')}</${Chip}>`}</div>
          ${st.status === 'problem' ? html`<button type="button" class="btn small" data-act="delivered" style="margin-top:8px" onClick=${() => { A.markDelivered(st.id); U.toast(tr('Stopp {no}: doch zugestellt', { no: st.no })); }}><${Icon} n="check" size=${22} />${tr('Doch zugestellt')}</button>` : null}</div></div></li>`; })}</ul>
        ${unsent.length ? (SEL.mayWrite(s)
          ? html`<${Note} tone="warn" icon="alert">${unsent.length === 1 ? tr('{n} Meldung ist noch nicht beim Admin angekommen.', { n: unsent.length }) : tr('{n} Meldungen sind noch nicht beim Admin angekommen.', { n: unsent.length })}<div style="margin-top:8px"><button type="button" class="btn small" id="retry" disabled=${busy} onClick=${retry}><${Icon} n="undo" size=${22} />${tr('Nochmal senden')}</button></div></${Note}>`
          : html`<${Note} tone="warn" icon="alert">${tr('Mit diesem Konto kannst du nicht zentral melden. Schick die Meldungen per WhatsApp.')}</${Note}>`) : null}
        ${share.url ? html`<${NavLink} href=${share.url} icon="msg" cls="btn block">${tr('Per WhatsApp schicken')}</${NavLink}>` : null}</section>` : null}
      <div class="stack-s">
        ${homeUrl ? html`<${NavLink} href=${homeUrl} cls="btn primary go block">${tr('Nach Hause navigieren')}</${NavLink}>` : html`<${Note} icon="info">${tr('Trag in den Einstellungen deine Heimadresse ein, dann navigierst du von hier nach Hause.')}</${Note}>`}
        <button type="button" class="btn block" id="finish" onClick=${() => finish(false)}><${Icon} n="check" />${tr('Tour abschließen')}</button>
        <button type="button" class="btn block" onClick=${() => finish(true)}><${Icon} n="plus" />${tr('Neue Liste')}</button>
        <button type="button" class="btn quiet block" onClick=${() => { A.setPhase('fahren'); A.go('fahren'); }}>${tr('Zurück zur Tour')}</button>
      </div></div>`;
  }

  // ===================================================================== Fahrtenbuch
  function entryMonth(h) {
    if (/^\d{4}-\d{2}/.test(h.date || '')) return h.date.slice(0, 7);
    const ts = h.finishedAt || h.startedAt;
    return ts ? App.model.todayISO(new Date(ts)).slice(0, 7) : '';
  }
  // Abgeschlossene Abrechnungen aus auszug/<uid> (PLAN 11.6, 11.7)
  function StatementSection({ s }) {
    const st = s.statement;
    const list = st && st.months ? Object.keys(st.months).sort().reverse() : [];
    const [open, setOpen] = useState('');
    if (!list.length) return null;
    const M = App.model;
    return html`<section class="stack-s" id="drv-statements"><h3 class="h3">${tr('Abrechnungen')}</h3>
      <p class="hint" style="margin-top:0">${tr('Vom Admin abgeschlossene Monate.')}</p>
      ${list.map(ym => { const a = st.months[ym]; const on = open === ym; return html`<div class="panel stack-s" key=${ym} data-month=${ym}>
        <button type="button" class="stmt-head" data-act="stmt-toggle" aria-expanded=${on ? 'true' : 'false'} onClick=${() => setOpen(on ? '' : ym)}>
          <span class="grow"><span class="stmt-m">${U.fmtMonth(ym)}</span><span class="muted stmt-s">${(a.tours === 1 ? tr('1 Tour · {pieces} Stück', { pieces: a.pieces }) : tr('{n} Touren · {pieces} Stück', { n: a.tours, pieces: a.pieces }))}</span></span>
          <span class="stmt-t">${M.fmtMoney(a.total)}</span><${Icon} n=${on ? 'chevU' : 'chevD'} size=${22} /></button>
        ${on ? html`<ul class="lines">${(a.lines || []).map((l, i) => html`<li key=${i}><span class="ld">${l.date ? U.fmtDateShort(l.date) : ''}</span><span class="lt">${l.text}</span><span class=${'la' + (l.amount < 0 ? ' neg' : '')}>${M.fmtMoney(l.amount)}</span></li>`)}</ul>` : null}</div>`; })}</section>`;
  }
  function Fahrtenbuch({ s }) {
    const M = App.model;
    const months = SEL.months(s);
    const [sel, setSel] = useState('');
    const ym = months.indexOf(sel) >= 0 ? sel : (months[0] || '');
    const i = months.indexOf(ym);
    if (!months.length) return html`<div class="wrap page stack"><${Note} icon="info">${tr('Hier erscheinen deine abgeschlossenen Touren. Beispiel-Touren zählen nicht.')}</${Note}><${StatementSection} s=${s} /></div>`;
    const st = SEL.monthStats(s, ym);
    const list = (s.history || []).filter(h => entryMonth(h) === ym);
    const noRate = list.some(h => h.earned == null);
    const del = async h => {
      if (await U.confirm({ title: tr('Eintrag löschen?'), text: tr('{entry} wird aus dem Fahrtenbuch entfernt.', { entry: [U.fmtDate(h.date), h.title].filter(Boolean).join(' · ') }), ok: tr('Löschen'), danger: true })) A.removeHistory(h.id);
    };
    const det = h => [tr('{done} von {stops} erledigt', { done: h.done, stops: h.stops }), h.problems ? tr('{n} nicht zugestellt', { n: h.problems }) : '', h.pieces != null ? tr('{n} Stück', { n: h.pieces }) : '', h.km != null ? M.fmtKm(h.km) : '', h.minutes != null ? U.fmtHM(h.minutes) : '', h.earned != null ? M.fmtMoney(h.earned) : ''].filter(Boolean).join(' · ');
    return html`<div class="wrap page stack">
      <div class="row monthpick"><button type="button" class="ib boxed" aria-label=${tr('Voriger Monat')} disabled=${i >= months.length - 1} onClick=${() => setSel(months[i + 1])}><${Icon} n="chevL" /></button>
        <h2 class="h2 grow" style="text-align:center" id="month-label">${U.fmtMonth(ym)}</h2>
        <button type="button" class="ib boxed" aria-label=${tr('Nächster Monat')} disabled=${i <= 0} onClick=${() => setSel(months[i - 1])}><${Icon} n="chevR" /></button></div>
      <div class="summary two" data-guide="month-sums">
        <div class="wide"><div class="v">${M.fmtMoney(st.earned)}</div><div class="k">${tr('Verdienst netto')}</div></div>
        <div><div class="v">${st.tours}</div><div class="k">${st.tours === 1 ? tr('Tour') : tr('Touren')} · ${U.plural(st.stops, 'Stopp', 'Stopps')}</div></div>
        <div><div class="v">${st.pieces}</div><div class="k">${tr('Stück')}</div></div>
        <div><div class="v">${M.fmtKm(st.km).replace(' km', '')}</div><div class="k">${tr('Kilometer')}</div></div>
        <div><div class="v">${U.fmtHM(st.minutes).replace(' h', '')}</div><div class="k">${tr('Stunden')}</div></div>
      </div>
      ${noRate ? html`<p class="hint" style="margin:0">${tr('Bei manchen Touren war keine Vergütung hinterlegt. Sie fehlen in der Summe.')}</p>` : null}
      <ul class="list" aria-label=${tr('Touren')}>${list.map(h => html`<li key=${h.id}><div class="item" style="cursor:default"><span class="grow"><span class="t" style="display:block">${[U.fmtDateShort(h.date), h.title].filter(Boolean).join(' · ')}</span><span class="s" style="display:block">${det(h)}</span></span></div>
        <button type="button" class="ib" style="align-self:center" aria-label=${tr('Eintrag {entry} löschen', { entry: h.title || U.fmtDate(h.date) })} onClick=${() => del(h)}><${Icon} n="trash" /></button></li>`)}</ul>
      <${StatementSection} s=${s} />
    </div>`;
  }

  // ===================================================================== Einstellungen
  function Einstellungen({ s }) {
    const st = s.settings;
    const wipe = async () => {
      if (!(await U.confirm({ title: tr('Alles löschen?'), text: tr('Tour, Einstellungen und gespeicherte Fotos auf diesem Gerät werden gelöscht. Die zentrale Kundenkartei bleibt bestehen.'), ok: tr('Alles löschen'), danger: true }))) return;
      if (typeof App.actions.resetAll === 'function') { await App.actions.resetAll(); }
      else {
        try { root.localStorage.removeItem('fruehtour-v1'); } catch (e) { /* egal */ }
        try { if (root.indexedDB) { const r = root.indexedDB.databases ? await root.indexedDB.databases() : []; (r || []).forEach(d => d.name && root.indexedDB.deleteDatabase(d.name)); } } catch (e) { /* egal */ }
      }
      try { root.location.reload(); } catch (e) { /* egal */ }
    };
    const eff = SEL.eff(s);
    return html`<div class="wrap page stack">
      <section class="stack-s"><h3 class="h3">${tr('Du')}</h3>
        <${Field} id="set-name" label=${tr('Name')}><input class="input" id="set-name" autocomplete="name" value=${st.name} onInput=${e => A.setSettings({ name: e.target.value })} /></${Field}></section>
      <section class="stack-s"><h3 class="h3">${tr('Adressen')}</h3>
        <${Field} id="set-start-label" label=${tr('Name der Bäckerei')}><input class="input" id="set-start-label" value=${st.start.label} placeholder=${eff.start.label || tr('Bäckerei')} onInput=${e => A.setSettings({ start: { ...st.start, label: e.target.value } })} /></${Field}>
        <${Field} id="set-start" label=${tr('Startadresse (Bäckerei)')}><input class="input" id="set-start" autocomplete="off" placeholder=${eff.start.address || tr('z. B. Musterweg 3, 5300 Hallwang')} value=${st.start.address} onInput=${e => A.setSettings({ start: { ...st.start, address: e.target.value } })} /></${Field}>
        ${!st.start.address && eff.start.address ? html`<p class="hint">${tr('Leer gelassen gilt die Adresse der Bäckerei.')}</p>` : null}
        <${Field} id="set-home" label=${tr('Heimadresse')}><input class="input" id="set-home" autocomplete="off" placeholder=${tr('Straße, PLZ Ort')} value=${st.home.address} onInput=${e => A.setSettings({ home: { ...st.home, address: e.target.value } })} /></${Field}></section>
      <section class="stack-s"><h3 class="h3">${tr('Vergütung')}</h3>
        <p class="hint" id="set-pay-info" style="margin-top:0">${eff.perPiece != null ? (eff.minPerTour ? tr('{rate} je Stück, mindestens {min} je Tour.', { rate: App.model.fmtMoney(eff.perPiece), min: App.model.fmtMoney(eff.minPerTour) }) : tr('{rate} je Stück.', { rate: App.model.fmtMoney(eff.perPiece) })) + ' ' : ''}${tr('Die Vergütung legt der Admin fest.')}</p></section>
      <section class="stack-s"><h3 class="h3">${tr('Navigation')}</h3>
        <div class="field"><span class="lbl" id="lbl-nav" style="font-size:15px;font-weight:600;color:var(--muted)">${tr('Navigations-App')}</span>
        <${Seg} label=${tr('Navigations-App')} value=${st.navApp} onChange=${v => A.setSettings({ navApp: v })} options=${[{ value: 'google', label: 'Google Maps' }, { value: 'apple', label: tr('Apple Karten') }, { value: 'waze', label: 'Waze' }]} /></div></section>
      <section class="stack-s"><h3 class="h3">${tr('Sprache')}</h3>
        <${LangSwitch} id="set-lang" /></section>
      <section class="stack-s"><h3 class="h3">${tr('Darstellung')}</h3>
        <${Seg} label=${tr('Darstellung')} value=${st.theme} onChange=${v => A.setSettings({ theme: v })} options=${[{ value: 'auto', label: tr('Automatisch') }, { value: 'light', label: tr('Hell') }, { value: 'dark', label: tr('Dunkel') }]} />
        <p class="hint">${tr('Automatisch ist dunkel von 19 bis 7 Uhr.')}</p></section>
      <section class="stack-s"><h3 class="h3">${tr('Lieferschluss')}</h3>
        <div class="row"><div class="grow"><${Field} id="set-dl-wd" label=${tr('Werktags')}><input class="input" id="set-dl-wd" type="time" value=${st.deadline.weekday} onInput=${e => A.setSettings({ deadline: { ...st.deadline, weekday: e.target.value } })} /></${Field}></div>
        <div class="grow"><${Field} id="set-dl-we" label=${tr('Wochenende')}><input class="input" id="set-dl-we" type="time" value=${st.deadline.weekend} onInput=${e => A.setSettings({ deadline: { ...st.deadline, weekend: e.target.value } })} /></${Field}></div></div></section>
      <section class="stack-s"><h3 class="h3">${tr('Daten')}</h3>
        <button type="button" class="btn block" onClick=${() => A.go('fahrtenbuch')}><${Icon} n="book" />${tr('Fahrtenbuch')}</button>
        <button type="button" class="btn danger block" id="wipe" onClick=${wipe}><${Icon} n="trash" />${tr('Alle Daten auf diesem Gerät löschen')}</button></section>
      <section class="stack-s"><button type="button" class="btn quiet block" id="credits-open" onClick=${() => U.showSheet(V.CreditsSheet, {})}><${Icon} n="image" />${tr('Bildnachweis')}</button></section>
    </div>`;
  }

  Object.assign(V, { Start, Einlesen, Pruefen, Packen, Fertig, Fahrtenbuch, Einstellungen, StopEdit });
})(typeof window !== 'undefined' ? window : globalThis);
