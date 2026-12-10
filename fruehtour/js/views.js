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
      else setErr('Benutzer oder Passwort stimmt nicht.');
    };
    return html`<${Sheet} title="Admin-Anmeldung" onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>Abbrechen</button><button type="button" class="btn primary" id="admin-login" style=${{ minHeight: '56px', fontSize: '20px' }} onClick=${submit}>Anmelden</button>`}>
      <div class="stack-s">
        <${Field} id="admin-user" label="Benutzer"><input class="input" id="admin-user" autocapitalize="off" autocomplete="off" spellcheck=${false} value=${user} onInput=${e => { setUser(e.target.value); setErr(''); }} /></${Field}>
        <${Field} id="admin-pass" label="Passwort" hint=${err ? html`<span role="alert" style="color:var(--bad);font-weight:600">${err}</span>` : null}><input class="input" id="admin-pass" type="password" autocomplete="off" value=${pass} onInput=${e => { setPass(e.target.value); setErr(''); }} onKeyDown=${e => { if (e.key === 'Enter') { e.preventDefault(); submit(); } }} /></${Field}>
      </div></${Sheet}>`;
  }

  // ===================================================================== Start
  function Start({ s }) {
    const { settings, tour, lastTour } = s;
    const [a1, setA1] = useState(settings.start.address || '');
    const [a2, setA2] = useState(settings.home.address || '');
    const read = canRead(s);
    const prog = tour ? SEL.progress(tour) : null;
    const startUrl = SEL.eff(s).start.address ? SEL.navUrlTo(s, 'start') : '';
    const saveSetup = () => {
      A.setSettings({ start: { label: settings.start.label || 'Bäckerei', address: a1.trim() }, home: { address: a2.trim() }, setupDone: true });
    };
    const newList = async () => {
      if (tour && !(await U.confirm({ title: 'Neue Liste?', text: 'Die aktuelle Tour wird vom Gerät gelöscht.', ok: 'Tour löschen', danger: true }))) return;
      if (tour) await A.discardTour();
      A.go(read ? 'einlesen' : 'start');
    };
    const manual = async () => {
      if (tour && !(await U.confirm({ title: 'Neue Tour von Hand?', text: 'Die aktuelle Tour wird vom Gerät gelöscht.', ok: 'Tour löschen', danger: true }))) return;
      await A.newEmptyTour(); A.go('pruefen');
    };
    const sample = async () => {
      if (tour && !(await U.confirm({ title: 'Beispiel laden?', text: 'Die aktuelle Tour wird vom Gerät gelöscht.', ok: 'Beispiel laden', danger: true }))) return;
      await A.loadSampleTour(); A.go('pruefen');
    };
    const openAdmin = () => { if (s.adminUnlocked || s.demo) A.go('admin'); else U.showSheet(AdminLoginSheet, {}); };
    const openReports = SEL.openReports(s);
    const startGuide = () => { if (!App.guide.start()) U.toast('Warte, bis das Einlesen fertig ist.'); };
    return html`<div class="wrap page stack">
      ${!settings.guideSeen && !s.demo ? html`<section class="panel stack-s" aria-labelledby="guide-h" id="guide-card">
        <h2 class="h3" id="guide-h">Neu hier?</h2>
        <p style="margin:0">Die Führung zeigt dir in drei Minuten alle Funktionen an einer Beispiel-Tour.</p>
        <div class="row"><button type="button" class="btn grow" id="guide-start" onClick=${startGuide}><${Icon} n="play" />Führung starten</button>
        <button type="button" class="btn quiet grow" id="guide-later" onClick=${() => A.setSettings({ guideSeen: true })}>Später</button></div></section>` : null}
      ${tour ? html`<section class="panel stack-s" aria-labelledby="cont-h">
        <div class="row"><div class="grow"><div class="label">Aktuelle Tour</div><h2 class="h2" id="cont-h">${tour.title || 'Tour'}</h2>
          <div class="muted">${[U.fmtDate(tour.date), tour.depot].filter(Boolean).join(' · ')}</div></div>${tour.sample ? html`<${Chip} tone="info">Beispiel</${Chip}>` : null}</div>
        <${Progress} value=${prog.total ? (prog.done + prog.problems) / prog.total * 100 : 0} label="Tour-Fortschritt" />
        <div class="muted">${tour.phase === 'fahren' ? `${prog.done} von ${prog.total} Stopps erledigt${prog.problems ? ' · ' + prog.problems + ' nicht zugestellt' : ''}` : tour.phase === 'fertig' ? 'Alle Stopps durch' : tour.phase === 'packen' ? `${prog.total} Stopps · wird gepackt` : `${prog.total} Stopps · wird geprüft`}</div>
        <button type="button" class="btn primary block" id="continue" onClick=${() => A.go(PHASE_SCREEN[tour.phase] || 'pruefen')}>Tour fortsetzen<${Icon} n="chevR" size=${28} /></button>
      </section>` : (read ? html`<button type="button" class="btn primary block" id="read" data-guide="start-read" onClick=${() => A.go('einlesen')}><${Icon} n="camera" size=${28} />Liste einlesen</button>` : null)}

      <div class="stack-s">
        ${tour && read ? html`<button type="button" class="btn block" onClick=${newList}><${Icon} n="camera" />Neue Liste einlesen</button>` : null}
        <button type="button" class="btn block" id="manual" onClick=${manual}><${Icon} n="edit" />Stopps von Hand eingeben</button>
        <button type="button" class="btn block" id="sample" onClick=${sample}><${Icon} n="list" />Beispiel-Tour laden</button>
        ${startUrl ? html`<${NavLink} href=${startUrl} cls="btn go block">Zur Bäckerei navigieren</${NavLink}>` : null}
        ${s.demo ? null : html`<button type="button" class="btn quiet block" id="guide-open" onClick=${startGuide}><${Icon} n="play" />Führung ansehen</button>`}
      </div>

      ${!settings.setupDone ? html`<section class="panel stack-s" aria-labelledby="setup-h">
        <h2 class="h3" id="setup-h">Deine Adressen</h2>
        <p class="muted" style="margin:0">Damit du mit einem Tipp zur Bäckerei und nach Hause kommst. Kannst du auch später in den Einstellungen eintragen.</p>
        <${Field} id="setup-start" label="Startadresse (Bäckerei)"><input class="input" id="setup-start" autocomplete="street-address" placeholder="z. B. Musterweg 3, 5300 Hallwang" value=${a1} onInput=${e => setA1(e.target.value)} /></${Field}>
        <${Field} id="setup-home" label="Heimadresse"><input class="input" id="setup-home" autocomplete="off" placeholder="Straße, PLZ Ort" value=${a2} onInput=${e => setA2(e.target.value)} /></${Field}>
        <div class="row"><button type="button" class="btn grow" onClick=${() => A.setSettings({ setupDone: true })}>Überspringen</button>
        <button type="button" class="btn grow" onClick=${saveSetup}>Speichern</button></div></section>` : null}

      ${lastTour ? html`<button type="button" class="linkrow" id="last-tour" onClick=${() => A.go('fahrtenbuch')}><span class="grow">Letzte Tour: ${[U.fmtDateShort(lastTour.date), lastTour.title].filter(Boolean).join(' · ')} · ${num(lastTour.done)} von ${num(lastTour.stops)} erledigt${num(lastTour.problems) ? ', ' + num(lastTour.problems) + ' nicht zugestellt' : ''}</span><${Icon} n="chevR" size=${22} /></button>` : null}
      ${s.caps && s.caps.isAdmin ? html`<button type="button" class="btn small quiet block" id="start-admin" data-guide="admin-entry" onClick=${openAdmin}><${Icon} n="shield" size=${22} />Admin-Bereich${openReports > 0 ? html`<span class="badge" aria-label=${openReports + ' offene Meldungen'}>${openReports}</span>` : null}</button>` : null}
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
      if (p.status === 'liest') return html`<${Chip} tone="info" icon="clock">liest …</${Chip}>`;
      if (p.status === 'fertig') return html`<${Chip} tone="ok" icon="check">${U.plural(num(p.found), 'Stopp', 'Stopps')}</${Chip}>`;
      if (p.status === 'fehler') return html`<${Chip} tone="bad" icon="alert">Fehler</${Chip}>`;
      return html`<${Chip}>wartet</${Chip}>`;
    };
    return html`<div class="wrap page has-bar stack">
      <div class="row" data-guide="einlesen-add">
        ${claude ? html`<label class="btn filebtn grow stack-label" style="min-height:72px"><${Icon} n="image" size=${28} />Fotos / PDF<input type="file" id="file-any" accept="image/*,application/pdf" multiple onChange=${onFiles} disabled=${running} /></label>
        <label class="btn filebtn grow stack-label" style="min-height:72px"><${Icon} n="camera" size=${28} />Kamera<input type="file" id="file-cam" accept="image/*" capture="environment" onChange=${onFiles} disabled=${running} /></label>`
          : html`<label class="btn filebtn grow stack-label" style="min-height:72px"><${Icon} n="file" size=${28} />PDF wählen<input type="file" id="file-any" accept="application/pdf" multiple onChange=${onFiles} disabled=${running} /></label>`}
      </div>
      <${Note} icon="info">PDFs liest die App direkt auf dem Handy – ohne Claude und ohne Internet.</${Note}>
      ${claude ? html`<${Note} icon="info">Fotos gehen zum Auslesen an Claude. Die Tour selbst bleibt nur auf deinem Gerät.</${Note}>` : null}
      ${pages.length ? html`<div class="thumbs" aria-label="Seiten">${pages.map((p, i) => html`<div class="thumb" key=${p.id}>
          ${p.thumbUrl ? html`<img src=${p.thumbUrl} alt=${'Seite ' + (i + 1)} />` : html`<${Icon} n="file" size=${36} />`}
          <div class="st">${stChip(p)}</div>
          ${running ? null : html`<button type="button" class="rm" aria-label=${'Seite ' + (i + 1) + ' entfernen'} onClick=${() => A.importRemove(p.id)}><i><${Icon} n="x" size=${20} /></i></button>`}
        </div>`)}</div>` : html`<p class="muted">${claude ? 'Fotografiere jede Seite der Ausfahrliste, oder wähle Screenshots oder ein PDF. Mehrere Seiten gehen zusammen.' : 'Wähle das PDF der Ausfahrliste.'}</p>`}
      ${pages.filter(p => p.status === 'fehler' && p.error).map(p => html`<${Note} tone="bad" icon="alert" key=${p.id}>${p.error}</${Note}>`)}
      ${imp.error ? html`<${Note} tone="bad" icon="alert">${imp.error}</${Note}>` : null}
      <div class="stack-s" style="margin-top:24px">
        <button type="button" class="btn block" onClick=${async () => { await A.newEmptyTour(); A.go('pruefen'); }}><${Icon} n="edit" />Lieber von Hand eingeben</button>
      </div>
      <${Bar}>
        ${running ? html`<div class="row"><${Icon} n="clock" /><div class="grow" aria-live="polite" id="import-progress">${imp.progress || `Seite ${Math.min(done + 1, pages.length)} von ${pages.length} · ${U.plural(found, 'Stopp', 'Stopps')} erkannt`}</div></div>
          <button type="button" class="btn block" onClick=${() => A.importCancel()}><${Icon} n="x" />Abbrechen</button>`
          : html`<button type="button" class="btn primary block" id="import-run" disabled=${!pages.length} onClick=${() => A.importRun()}>Auslesen${pages.length ? ' (' + U.plural(pages.length, 'Seite', 'Seiten') + ')' : ''}</button>`}
      </${Bar}></div>`;
  }

  // ===================================================================== Prüfen
  function StopEdit({ close, stopId }) {
    const s = App.useStore();
    const tour = s.tour; const st = tour && tour.stops.find(x => x.id === stopId);
    if (!st) return html`<${Sheet} title="Stopp" onClose=${close}><p>Stopp nicht gefunden.</p></${Sheet}>`;
    const set = (k, v) => A.updateStop(stopId, { [k]: v });
    const remove = async () => {
      if (await U.confirm({ title: 'Stopp löschen?', text: `Stopp ${st.no} (${st.address || 'ohne Adresse'}) wird aus der Tour entfernt.`, ok: 'Löschen', danger: true })) { A.removeStop(stopId); close(); }
    };
    return html`<${Sheet} title=${'Stopp ' + (st.no || '')} onClose=${close}
      foot=${html`<button type="button" class="btn danger" onClick=${remove}><${Icon} n="trash" />Löschen</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} onClick=${close}>Fertig</button>`}>
      <div class="stack-s">
        ${st.unsure ? html`<${Note} tone="warn" icon="alert">Unsicher gelesen: ${st.unsure}</${Note}>` : null}
        ${st.cut ? html`<${Note} tone="warn" icon="alert">Am Rand abgeschnitten. Bitte Artikel prüfen.</${Note}>` : null}
        <div class="row"><div style="width:96px"><${Field} id="edit-no" label="Nr."><input class="input" id="edit-no" inputmode="numeric" value=${st.no == null ? '' : st.no} onInput=${e => set('no', e.target.value.replace(/\D/g, '') === '' ? '' : Number(e.target.value.replace(/\D/g, '')))} /></${Field}></div>
          <div class="grow"><${Field} id="edit-address" label="Straße und Hausnummer"><input class="input" id="edit-address" autocomplete="off" placeholder="z. B. Musterweg 3" value=${st.address || ''} onInput=${e => set('address', e.target.value)} /></${Field}></div></div>
        <div class="row"><div style="width:110px"><${Field} id="edit-plz" label="PLZ"><input class="input" id="edit-plz" inputmode="numeric" value=${st.plz || ''} onInput=${e => set('plz', e.target.value)} /></${Field}></div>
          <div class="grow"><${Field} id="edit-city" label="Ort"><input class="input" id="edit-city" value=${st.city || ''} onInput=${e => set('city', e.target.value)} /></${Field}></div></div>
        <${Field} id="edit-name" label="Name"><input class="input" id="edit-name" value=${st.name || ''} onInput=${e => set('name', e.target.value)} /></${Field}>
        <${Field} id="edit-note" label="Ablage- oder Weghinweis"><textarea class="textarea" id="edit-note" style="min-height:72px" value=${st.note || ''} onInput=${e => set('note', e.target.value)}></textarea></${Field}>
        <${Field} id="edit-marks" label="Vermerke">
          <div class="markbtns" role="group" aria-label="Vermerke">${['PRO', 'NEU', 'RKL', 'TRG'].map(c => { const on = (st.marks || []).includes(c);
            return html`<button type="button" key=${c} id=${'edit-mark-' + c} class="btn markbtn" aria-pressed=${on ? 'true' : 'false'}
              onClick=${() => set('marks', on ? st.marks.filter(x => x !== c) : (st.marks || []).concat(c))}>${on ? html`<${Icon} n="check" size=${20} />` : null}<b>${c}</b><span>${App.model.MARKS[c].label}</span></button>`; })}</div></${Field}>
        <h3 class="h3" style="margin-top:20px">Artikel</h3>
        ${(st.items || []).map((it, i) => html`<div class="row" key=${i}>
          <input class="input qty" id=${'edit-qty-' + i} inputmode="numeric" aria-label=${'Menge ' + (i + 1)} value=${it.qty || ''} onInput=${e => A.setItem(stopId, i, { name: it.name, qty: parseInt(e.target.value, 10) || 0 })} />
          <input class="input grow" id=${'edit-item-' + i} aria-label=${'Artikel ' + (i + 1)} value=${it.name || ''} onInput=${e => A.setItem(stopId, i, { name: e.target.value, qty: it.qty })} />
          <button type="button" class="ib boxed" aria-label=${'Artikel ' + (i + 1) + ' entfernen'} onClick=${() => A.removeItem(stopId, i)}><${Icon} n="minus" /></button></div>`)}
        <button type="button" class="btn block" onClick=${() => A.addItem(stopId)}><${Icon} n="plus" />Artikel hinzufügen</button>
      </div></${Sheet}>`;
  }

  // Chips für alle Vermerke eines Stopps (unbekannte Codes als schlichter Chip)
  V.MarkChips = function MarkChips({ stop }) {
    const MK = App.model.MARKS;
    return (stop.marks || []).map(c => { const m = MK[c];
      return html`<${Chip} key=${c} tone=${m ? (m.tone === 'muted' ? '' : m.tone) : ''} icon=${c === 'RKL' ? 'alert' : undefined}>${m ? m.label : c}</${Chip}>`; });
  };

  function SuggestPanel({ tour }) {
    const sg = tour.suggestion; const [open, setOpen] = useState(false);
    const byId = {}; tour.stops.forEach((x, i) => { byId[x.id] = { x, i }; });
    return html`<section class="panel stack-s" aria-labelledby="sg-h"><h3 class="h3" id="sg-h">Vorschlag für die Reihenfolge</h3>
      ${sg.reason ? html`<p style="margin:0">${sg.reason}</p>` : null}
      <p class="muted" style="margin:0">${sg.moved ? U.plural(sg.moved, 'Stopp wird', 'Stopps werden') + ' verschoben.' : 'Es ändert sich nichts.'}</p>
      <button type="button" class="btn quiet" aria-expanded=${open ? 'true' : 'false'} onClick=${() => setOpen(!open)}><${Icon} n=${open ? 'chevU' : 'chevD'} />${open ? 'Vorschau schließen' : 'Vorschau ansehen'}</button>
      ${open ? html`<ol class="list" style="padding-left:0">${sg.order.map((id, j) => { const e = byId[id]; if (!e) return null; const moved = e.i !== j;
        return html`<li key=${id} class=${moved ? 'is-moved' : ''}><div class="item" style="min-height:52px"><span class="sign plain" style="min-width:40px;height:36px;font-size:20px">${e.x.no}</span><div class="grow"><div class="t" style="font-size:18px">${e.x.address}</div><div class="s">${e.x.city}${moved ? ' · war Platz ' + (e.i + 1) : ''}</div></div></div></li>`; })}</ol>` : null}
      <div class="row"><button type="button" class="btn grow" onClick=${() => A.dismissSuggestion()}>Verwerfen</button><button type="button" class="btn grow" style="background:var(--accent);border-color:var(--accent);color:var(--accent-ink)" onClick=${() => { A.applySuggestion(); U.toast('Reihenfolge übernommen'); }}>Übernehmen</button></div></section>`;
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
    const flags = st => html`${V.MarkChips({ stop: st })}${(st.unsure || st.cut) ? html`<${Chip} tone="warn" icon="alert">${st.cut ? 'abgeschnitten' : 'prüfen'}</${Chip}>` : null}`;
    return html`<div class="wrap page has-bar stack">
      <div>
        <h2 class="h2">${tour.title || 'Tour'}</h2>
        ${tour.sample || tour.readBy === 'pdf' || (chk.hasTotals && rowsBad.length === 0) ? html`<div class="row wrapr" style="gap:6px;margin:4px 0">${tour.sample ? html`<${Chip} tone="info">Beispiel</${Chip}>` : null}${tour.readBy === 'pdf' ? html`<${Chip} tone="info" icon="file">aus PDF gelesen</${Chip}>` : null}${chk.hasTotals && rowsBad.length === 0 ? html`<span data-guide="pruefen-check"><${Chip} tone="ok" icon="check">Stückzahl stimmt</${Chip}></span>` : null}</div>` : null}
        <div class="muted">${[U.fmtDate(tour.date), tour.depot, U.plural(tour.stops.length, 'Stopp', 'Stopps'), pieces + ' Stück'].filter(Boolean).join(' · ')}</div>
      </div>

      ${chk.hasTotals ? (rowsBad.length === 0 ? null
        : html`<${Note} tone="warn" icon="alert" guide="pruefen-check"><b>Stückzahl weicht ab</b>
            <div id="check-intro" style="margin-top:2px">Die Summenliste oben auf dem Blatt und die Stopps passen bei ${rowsBad.length === 1 ? 'einem Artikel' : rowsBad.length + ' Artikeln'} nicht zusammen:</div>
            <ul id="check-rows" style="margin:6px 0;padding-left:20px">${rowsBad.map(r => html`<li key=${r.key}><b>${r.name}:</b> Summenliste ${r.list}, bei den Stopps ${r.read}</li>`)}</ul>
            <div id="check-total">${sumRead === sumList ? `Insgesamt stimmt es (${sumList} Stück). Vermutlich wurde ein Artikelname verschieden gelesen.` : `Insgesamt: Summenliste ${sumList} Stück, bei den Stopps ${sumRead}.`} Schau bei ${rowsBad.length === 1 ? 'diesem Artikel' : 'diesen Artikeln'} auf dem Blatt nach.</div></${Note}>`)
        : html`<${Note} icon="info" guide="pruefen-check">Keine Summenliste gelesen. Die Kontrolle entfällt.</${Note}>`}
      ${gaps.length ? html`<${Note} tone="warn" icon="alert"><b>Fehlende Nummern:</b> ${gaps.join(', ')}</${Note}>` : null}
      ${(rowsBad.length || gaps.length) && read && !tour.sample && (s.import.pages || []).length ? html`<button type="button" class="btn block" onClick=${() => A.reread('complex')}><${Icon} n="search" />Genauer lesen</button>` : null}

      ${tour.suggestError ? html`<${Note} tone="bad" icon="alert">${tour.suggestError}</${Note}>` : null}
      ${tour.suggestion ? html`<${SuggestPanel} tour=${tour} />` : null}

      <div class="row">
        <button type="button" class="btn grow small" aria-pressed=${moving ? 'true' : 'false'} style=${moving ? { borderColor: 'var(--accent)' } : null} onClick=${() => setMoving(!moving)}><${Icon} n="up" size=${20} />${moving ? 'Fertig' : 'Verschieben'}</button>
        <button type="button" class="btn grow small" onClick=${() => { A.resetOrder(); U.toast('Reihenfolge wie auf der Liste'); }}>Wie auf der Liste</button>
      </div>
      ${read ? html`<button type="button" class="btn block small" id="suggest" data-guide="pruefen-suggest" disabled=${busy || tour.suggesting || tour.stops.length < 3} onClick=${suggest}><${Icon} n="route" />${(busy || tour.suggesting) ? 'Claude denkt …' : html`Reihenfolge vorschlagen <${Chip} tone="info">Beta</${Chip}>`}</button>` : null}

      <ol class="list" aria-label="Stopps">${tour.stops.map((st, i) => html`<li key=${st.id} data-guide=${i < 3 ? 'stops-first' : undefined}>
        <button type="button" class="item" onClick=${() => U.showSheet(StopEdit, { stopId: st.id })} aria-label=${`Stopp ${st.no} bearbeiten`}>
          <span class="sign plain">${st.no}</span>
          <span class="grow"><span class="t" style="display:block">${st.address || 'Ohne Adresse'}</span>
            <span class="s" style="display:block">${[[st.plz, st.city].filter(Boolean).join(' '), st.name].filter(Boolean).join(' · ')}</span>
            <span class="row wrapr" style="gap:6px;margin-top:2px"><span class="s">${SEL.pieces(st)} Stück</span>${flags(st)}</span></span>
          ${moving ? null : html`<${Icon} n="chevR" />`}
        </button>
        ${moving ? html`<div class="moves"><button type="button" class="ib" aria-label=${`Stopp ${st.no} nach oben`} disabled=${i === 0} onClick=${() => A.moveStop(st.id, -1)}><${Icon} n="up" /></button>
          <button type="button" class="ib" aria-label=${`Stopp ${st.no} nach unten`} disabled=${i === tour.stops.length - 1} onClick=${() => A.moveStop(st.id, 1)}><${Icon} n="down" /></button></div>` : null}
      </li>`)}</ol>
      <button type="button" class="btn block" id="add-stop" onClick=${() => add(tour.stops.length ? tour.stops[tour.stops.length - 1].id : null)}><${Icon} n="plus" />Stopp hinzufügen</button>

      <${Bar}>
        <button type="button" class="btn primary block" id="to-pack" disabled=${!tour.stops.length} onClick=${() => { A.setPhase('packen'); A.go('packen'); }}>Weiter zum Packen<${Icon} n="chevR" size=${28} /></button>
        <${StartLink} s=${s} cls="btn block small" disabled=${!tour.stops.length}>Gleich losfahren</${StartLink}>
      </${Bar}></div>`;
  }

  function Empty() {
    return html`<div class="wrap page stack"><p>Es gibt keine Tour auf diesem Gerät.</p><button type="button" class="btn primary block" onClick=${() => A.go('start')}>Zum Start</button></div>`;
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
      <${Seg} label="Ansicht" value=${tab} onChange=${setTab} options=${[{ value: 'sack', label: 'Sackerl' }, { value: 'lade', label: 'Übersicht' }]} />
      ${extra.length ? html`<div class="packtask" id="load-extra" role="note"><b>Mitnehmen:</b> ${extra.join(' · ')}</div>` : null}
      ${tab === 'lade' ? html`<div class="stack-s"><div class="row"><span class="grow" style="font-weight:600">${load.length} Artikel · ${pieces} Stück</span></div></div>`
        : html`<div class="stack-s"><div class="row"><span class="grow" style="font-weight:600">${packed} von ${total} Positionen gepackt</span></div><${Progress} value=${total ? packed / total * 100 : 0} tone="ok" />
          ${stops.length > 1 ? html`<button type="button" class="btn small block choice" id="pack-order" aria-pressed=${rev ? 'true' : 'false'} onClick=${() => A.setSettings({ packReverse: !rev })}><${Icon} n="updown" size=${22} />Reihenfolge umkehren</button>` : null}
          ${rev && stops.length > 1 ? html`<div class="muted" id="pack-order-hint" style="font-size:16px">Letzter Stopp zuerst. So liegt Stopp ${tour.stops[0].no} oben in der Kiste.</div>` : null}</div>`}
      ${tab === 'lade' ? html`<div class="stack-s">${load.map((l, i) => html`<${V.ArticleRow} key=${l.key} s=${s} guide=${i < 3 ? 'load-first' : undefined} qty=${l.qty} name=${l.name} />`)}
          ${!load.length ? html`<p class="muted">Keine Artikel in dieser Tour.</p>` : null}</div>`
        : html`<div class="stack">${stops.map((st, si) => { const all = packDone(st);
          const notes = App.model.packNotes(st);
          const top = NOTE_RANK.filter(c => notes.some(n => n.code === c))[0];
          return html`<section class=${'panel stack-s' + (top ? ' marked m-' + top : '')} key=${st.id} data-pack-stop=${st.id} data-done=${all ? '1' : '0'} data-guide=${si === 0 ? 'sack-first' : undefined} aria-label=${'Sackerl Stopp ' + st.no}>
            <div class="row"><span class=${'sign' + (all ? ' done' : '')}>${st.no}</span><div class="grow"><div class="num" style="font-size:22px;line-height:1.1">${st.address}</div><div class="muted" style="font-size:16px">${[st.city, st.name].filter(Boolean).join(' · ')}</div>
              </div></div>
            ${notes.map(n => html`<div class=${'packnote m-' + n.code} key=${n.code} role="note"><${Icon} n=${NOTE_ICON[n.code] || 'info'} size=${26} /><span><b>${n.label}</b> – ${n.text}</span></div>`)}
            ${(st.items || []).map((it, i) => html`<${V.ArticleRow} key=${i} s=${s} checked=${!!it.packed} qty=${it.qty} name=${it.name} onToggle=${() => act(st, () => A.togglePacked(st.id, i))} />`)}
            <button type="button" class="btn block small" data-role="pack-all" disabled=${all} onClick=${() => act(st, () => A.packAll(st.id, true))}><${Icon} n="check" />Alles gepackt</button>
            <div class="bagsrow"><span class="lbl">Sackerl<small>Stopp ${st.no}</small></span>
              <div class="seg" role="group" data-role="bags" aria-label=${'Anzahl Sackerl Stopp ' + st.no}>${[1, 2, 3, 4].map(n => html`<button type="button" key=${n} data-bags=${n} aria-pressed=${(st.bags || 1) === n ? 'true' : 'false'} onClick=${() => A.setBags(st.id, n)}>${n}</button>`)}</div></div>
          </section>`; })}</div>`}
      <${Bar}><${StartLink} s=${s} cls="btn primary block" id="start-tour" guide="start-tour">${started ? 'Weiterfahren' : 'Tour starten'}<${Icon} n="chevR" size=${28} /></${StartLink}></${Bar}>
    </div>`;
  }

  // ===================================================================== Fertig
  function KmSheet({ close }) {
    const s = App.useStore(); const d = SEL.distance(s.tour);
    const [t, setT] = useState(U.numIn(d.km));
    const bad = t.trim() !== '' && App.model.parseMoney(t) == null;
    const save = () => { A.setKm(t.trim() === '' ? null : t); close(); };
    return html`<${Sheet} title="Gefahrene Kilometer" mid=${true} onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>Abbrechen</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${bad} onClick=${save}>Speichern</button>`}>
      <${Field} id="km-input" label="Gefahrene Kilometer" hint=${bad ? 'So nicht lesbar. Beispiel: 63,5' : d.source === 'liste' ? 'Vorbelegt mit dem Wert aus der Liste.' : 'Leer lassen, um den Wert aus der Liste zu nehmen.'}><input class="input" id="km-input" inputmode="decimal" autocomplete="off" value=${t} onInput=${e => setT(e.target.value)} onKeyDown=${e => { if (e.key === 'Enter' && !bad) save(); }} /></${Field}></${Sheet}>`;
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
      if (!(await U.confirm({ title: 'Tour abschließen?', text: 'Die Kundendaten dieser Tour werden vom Gerät gelöscht. Nur eine kurze Zusammenfassung bleibt.', ok: 'Abschließen', danger: true }))) return;
      await A.discardTour();
      A.go(next && canRead(getState()) ? 'einlesen' : 'start');
    };
    const retry = async () => {
      setBusy(true);
      try {
        const r = await A.retryReports();
        U.toast(r.failed ? (r.sent ? `${r.sent} gesendet, ${r.failed} nicht` : 'Das Senden hat nicht geklappt.') : (r.sent ? 'Gesendet' : 'Nichts zu senden'), r.failed ? { bad: true } : {});
      } finally { setBusy(false); }
    };
    const kmSource = dist.source === 'liste' ? 'laut Liste' : dist.source === 'eingabe' ? 'eingegeben' : 'eintragen';
    return html`<div class="wrap page stack">
      <div class="row"><span class="sign done" style="min-width:64px;height:64px"><${Icon} n="check" size=${40} /></span><div><h2 class="h2">Tour fertig</h2><div class="muted">${[tour.title, U.fmtDate(tour.date)].filter(Boolean).join(' · ')}</div></div></div>
      <div class="summary" data-guide="fertig-tiles"><div><div class="v">${prog.done}</div><div class="k">erledigt</div></div><div><div class="v" style=${prog.problems ? { color: 'var(--bad)' } : null}>${prog.problems}</div><div class="k">nicht zugestellt</div></div><div><div class="v">${er.pieces}</div><div class="k">Stück</div></div></div>
      <div class="summary two" data-guide="fertig-tiles">
        <div><div class="v">${min == null ? '–' : U.fmtHM(min)}</div><div class="k">Dauer</div></div>
        <button type="button" id="km-tile" onClick=${() => U.showSheet(KmSheet, {})}><div class="v">${dist.km == null ? '–' : M.fmtKm(dist.km)}</div><div class="k">Kilometer · <span class="k2 link">${kmSource}</span></div></button>
        ${er.known ? html`<div class="wide" id="earn-tile"><div class="v">${M.fmtMoney(er.total)}</div><div class="k">Verdienst netto</div>
            <div class="k2" id="earn-calc">${er.pieces} Stück × ${M.fmtMoney(er.perPiece)} = ${M.fmtMoney(er.raw)}${er.minApplied ? ' · Mindestbetrag ' + M.fmtMoney(er.min) : ''}</div></div>`
          : html`<button type="button" class="wide" id="earn-tile" onClick=${() => A.go('einstellungen')}><div class="v">–</div><div class="k">Verdienst netto</div><div class="k2 link">Vergütung eintragen</div></button>`}
      </div>
      ${tour.sample ? html`<p class="muted" style="margin:0;font-size:16px">Das ist eine Beispiel-Tour. Sie kommt nicht ins Fahrtenbuch.</p>` : null}
      ${reps.length ? html`<section class="stack-s" data-guide="fertig-reports"><h3 class="h3">Meldungen dieser Tour</h3><ul class="list" id="report-list">${reps.map(st => { const r = st.report; return html`<li key=${st.id}><div class="item" style="cursor:default"><span class=${'sign ' + (st.status === 'problem' ? 'bad' : st.status === 'done' ? 'done' : 'plain')}>${st.no}</span><div class="grow"><div class="t">${st.address}</div><div class="s">${App.model.reportText(r) || 'Hinweis'}</div>
          <div class="row wrapr" style="gap:6px;margin-top:4px">${r.delivered === true ? html`<${Chip} tone="ok" icon="check">zugestellt</${Chip}>` : r.delivered === false ? html`<${Chip} tone="bad" icon="alert">nicht zugestellt</${Chip}>` : null}${r.sent ? html`<${Chip} tone="info" icon="msg">gemeldet</${Chip}>` : html`<${Chip} tone="warn" icon="alert">nicht gesendet</${Chip}>`}</div>
          ${st.status === 'problem' ? html`<button type="button" class="btn small" data-act="delivered" style="margin-top:8px" onClick=${() => { A.markDelivered(st.id); U.toast(`Stopp ${st.no}: doch zugestellt`); }}><${Icon} n="check" size=${22} />Doch zugestellt</button>` : null}</div></div></li>`; })}</ul>
        ${unsent.length ? (SEL.mayWrite(s)
          ? html`<${Note} tone="warn" icon="alert">${U.plural(unsent.length, 'Meldung ist', 'Meldungen sind')} noch nicht beim Admin angekommen.<div style="margin-top:8px"><button type="button" class="btn small" id="retry" disabled=${busy} onClick=${retry}><${Icon} n="undo" size=${22} />Nochmal senden</button></div></${Note}>`
          : html`<${Note} tone="warn" icon="alert">Mit diesem Konto kannst du nicht zentral melden. Schick die Meldungen per WhatsApp.</${Note}>`) : null}
        ${share.url ? html`<${NavLink} href=${share.url} icon="msg" cls="btn block">Per WhatsApp schicken</${NavLink}>` : null}</section>` : null}
      <div class="stack-s">
        ${homeUrl ? html`<${NavLink} href=${homeUrl} cls="btn primary go block">Nach Hause navigieren</${NavLink}>` : html`<${Note} icon="info">Trag in den Einstellungen deine Heimadresse ein, dann navigierst du von hier nach Hause.</${Note}>`}
        <button type="button" class="btn block" id="finish" onClick=${() => finish(false)}><${Icon} n="check" />Tour abschließen</button>
        <button type="button" class="btn block" onClick=${() => finish(true)}><${Icon} n="plus" />Neue Liste</button>
        <button type="button" class="btn quiet block" onClick=${() => { A.setPhase('fahren'); A.go('fahren'); }}>Zurück zur Tour</button>
      </div></div>`;
  }

  // ===================================================================== Fahrtenbuch
  function entryMonth(h) {
    if (/^\d{4}-\d{2}/.test(h.date || '')) return h.date.slice(0, 7);
    const ts = h.finishedAt || h.startedAt;
    return ts ? App.model.todayISO(new Date(ts)).slice(0, 7) : '';
  }
  function Fahrtenbuch({ s }) {
    const M = App.model;
    const months = SEL.months(s);
    const [sel, setSel] = useState('');
    const ym = months.indexOf(sel) >= 0 ? sel : (months[0] || '');
    const i = months.indexOf(ym);
    if (!months.length) return html`<div class="wrap page stack"><${Note} icon="info">Hier erscheinen deine abgeschlossenen Touren. Beispiel-Touren zählen nicht.</${Note}></div>`;
    const st = SEL.monthStats(s, ym);
    const list = (s.history || []).filter(h => entryMonth(h) === ym);
    const noRate = list.some(h => h.earned == null);
    const del = async h => {
      if (await U.confirm({ title: 'Eintrag löschen?', text: `${[U.fmtDate(h.date), h.title].filter(Boolean).join(' · ')} wird aus dem Fahrtenbuch entfernt.`, ok: 'Löschen', danger: true })) A.removeHistory(h.id);
    };
    const det = h => [`${h.done} von ${h.stops} erledigt`, h.problems ? h.problems + ' nicht zugestellt' : '', h.pieces != null ? h.pieces + ' Stück' : '', h.km != null ? M.fmtKm(h.km) : '', h.minutes != null ? U.fmtHM(h.minutes) : '', h.earned != null ? M.fmtMoney(h.earned) : ''].filter(Boolean).join(' · ');
    return html`<div class="wrap page stack">
      <div class="row monthpick"><button type="button" class="ib boxed" aria-label="Voriger Monat" disabled=${i >= months.length - 1} onClick=${() => setSel(months[i + 1])}><${Icon} n="chevL" /></button>
        <h2 class="h2 grow" style="text-align:center" id="month-label">${U.fmtMonth(ym)}</h2>
        <button type="button" class="ib boxed" aria-label="Nächster Monat" disabled=${i <= 0} onClick=${() => setSel(months[i - 1])}><${Icon} n="chevR" /></button></div>
      <div class="summary two" data-guide="month-sums">
        <div class="wide"><div class="v">${M.fmtMoney(st.earned)}</div><div class="k">Verdienst netto</div></div>
        <div><div class="v">${st.tours}</div><div class="k">${st.tours === 1 ? 'Tour' : 'Touren'} · ${U.plural(st.stops, 'Stopp', 'Stopps')}</div></div>
        <div><div class="v">${st.pieces}</div><div class="k">Stück</div></div>
        <div><div class="v">${M.fmtKm(st.km).replace(' km', '')}</div><div class="k">Kilometer</div></div>
        <div><div class="v">${U.fmtHM(st.minutes).replace(' h', '')}</div><div class="k">Stunden</div></div>
      </div>
      ${noRate ? html`<p class="hint" style="margin:0">Bei manchen Touren war keine Vergütung hinterlegt. Sie fehlen in der Summe.</p>` : null}
      <ul class="list" aria-label="Touren">${list.map(h => html`<li key=${h.id}><div class="item" style="cursor:default"><span class="grow"><span class="t" style="display:block">${[U.fmtDateShort(h.date), h.title].filter(Boolean).join(' · ')}</span><span class="s" style="display:block">${det(h)}</span></span></div>
        <button type="button" class="ib" style="align-self:center" aria-label=${'Eintrag ' + (h.title || U.fmtDate(h.date)) + ' löschen'} onClick=${() => del(h)}><${Icon} n="trash" /></button></li>`)}</ul>
    </div>`;
  }

  // ===================================================================== Einstellungen
  function Einstellungen({ s }) {
    const st = s.settings;
    const wipe = async () => {
      if (!(await U.confirm({ title: 'Alles löschen?', text: 'Tour, Einstellungen und gespeicherte Fotos auf diesem Gerät werden gelöscht. Die zentrale Kundenkartei bleibt bestehen.', ok: 'Alles löschen', danger: true }))) return;
      if (typeof App.actions.resetAll === 'function') { await App.actions.resetAll(); }
      else {
        try { root.localStorage.removeItem('fruehtour-v1'); } catch (e) { /* egal */ }
        try { if (root.indexedDB) { const r = root.indexedDB.databases ? await root.indexedDB.databases() : []; (r || []).forEach(d => d.name && root.indexedDB.deleteDatabase(d.name)); } } catch (e) { /* egal */ }
      }
      try { root.location.reload(); } catch (e) { /* egal */ }
    };
    const eff = SEL.eff(s); const cp = (s.central && s.central.pay) || {}; const pay = st.pay || {};
    return html`<div class="wrap page stack">
      <section class="stack-s"><h3 class="h3">Du</h3>
        <${Field} id="set-name" label="Name"><input class="input" id="set-name" autocomplete="name" value=${st.name} onInput=${e => A.setSettings({ name: e.target.value })} /></${Field}></section>
      <section class="stack-s"><h3 class="h3">Adressen</h3>
        <${Field} id="set-start-label" label="Name der Bäckerei"><input class="input" id="set-start-label" value=${st.start.label} placeholder=${eff.start.label || 'Bäckerei'} onInput=${e => A.setSettings({ start: { ...st.start, label: e.target.value } })} /></${Field}>
        <${Field} id="set-start" label="Startadresse (Bäckerei)"><input class="input" id="set-start" autocomplete="off" placeholder=${eff.start.address || 'z. B. Musterweg 3, 5300 Hallwang'} value=${st.start.address} onInput=${e => A.setSettings({ start: { ...st.start, address: e.target.value } })} /></${Field}>
        ${!st.start.address && eff.start.address ? html`<p class="hint">Leer gelassen gilt die Adresse der Bäckerei.</p>` : null}
        <${Field} id="set-home" label="Heimadresse"><input class="input" id="set-home" autocomplete="off" placeholder="Straße, PLZ Ort" value=${st.home.address} onInput=${e => A.setSettings({ home: { ...st.home, address: e.target.value } })} /></${Field}></section>
      <section class="stack-s"><h3 class="h3">Vergütung</h3>
        <${Field} id="set-pp" label="Vergütung je Stück (€)"><${U.NumInput} id="set-pp" money=${true} label="Vergütung je Stück" value=${pay.perPiece == null ? null : pay.perPiece} placeholder=${cp.perPiece != null ? U.moneyIn(cp.perPiece) : 'z. B. 0,50'} onCommit=${n => A.setSettings({ pay: { perPiece: n } })} /></${Field}>
        <${Field} id="set-min" label="Mindestbetrag je Tour (€)"><${U.NumInput} id="set-min" money=${true} label="Mindestbetrag je Tour" value=${pay.minPerTour == null ? null : pay.minPerTour} placeholder=${cp.minPerTour != null ? U.moneyIn(cp.minPerTour) : 'z. B. 40'} onCommit=${n => A.setSettings({ pay: { minPerTour: n } })} /></${Field}>
        <p class="hint">Leer gelassen gilt die Vorgabe der Bäckerei${(cp.perPiece != null || cp.minPerTour != null) ? ' (grau angezeigt)' : ''}. Nur du siehst deinen Verdienst.</p></section>
      <section class="stack-s"><h3 class="h3">Navigation</h3>
        <div class="field"><span class="lbl" id="lbl-nav" style="font-size:15px;font-weight:600;color:var(--muted)">Navigations-App</span>
        <${Seg} label="Navigations-App" value=${st.navApp} onChange=${v => A.setSettings({ navApp: v })} options=${[{ value: 'google', label: 'Google Maps' }, { value: 'apple', label: 'Apple Karten' }, { value: 'waze', label: 'Waze' }]} /></div>
        ${st.navApp !== 'google' ? html`<p class="hint">10er-Etappen gibt es nur mit Google Maps.</p>` : null}</section>
      <section class="stack-s"><h3 class="h3">${tr('Sprache')}</h3>
        <${LangSwitch} id="set-lang" /></section>
      <section class="stack-s"><h3 class="h3">Darstellung</h3>
        <${Seg} label="Darstellung" value=${st.theme} onChange=${v => A.setSettings({ theme: v })} options=${[{ value: 'auto', label: 'Automatisch' }, { value: 'light', label: 'Hell' }, { value: 'dark', label: 'Dunkel' }]} />
        <p class="hint">Automatisch ist dunkel von 19 bis 7 Uhr.</p></section>
      <section class="stack-s"><h3 class="h3">Lieferschluss</h3>
        <div class="row"><div class="grow"><${Field} id="set-dl-wd" label="Werktags"><input class="input" id="set-dl-wd" type="time" value=${st.deadline.weekday} onInput=${e => A.setSettings({ deadline: { ...st.deadline, weekday: e.target.value } })} /></${Field}></div>
        <div class="grow"><${Field} id="set-dl-we" label="Wochenende"><input class="input" id="set-dl-we" type="time" value=${st.deadline.weekend} onInput=${e => A.setSettings({ deadline: { ...st.deadline, weekend: e.target.value } })} /></${Field}></div></div></section>
      <section class="stack-s"><h3 class="h3">Daten</h3>
        <button type="button" class="btn block" onClick=${() => A.go('fahrtenbuch')}><${Icon} n="book" />Fahrtenbuch</button>
        <button type="button" class="btn danger block" id="wipe" onClick=${wipe}><${Icon} n="trash" />Alle Daten auf diesem Gerät löschen</button></section>
      <section class="stack-s"><button type="button" class="btn quiet block" id="credits-open" onClick=${() => U.showSheet(V.CreditsSheet, {})}><${Icon} n="image" />Bildnachweis</button></section>
    </div>`;
  }

  Object.assign(V, { Start, Einlesen, Pruefen, Packen, Fertig, Fahrtenbuch, Einstellungen, StopEdit });
})(typeof window !== 'undefined' ? window : globalThis);
