(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect, useRef } = App.lib;
  const U = App.ui;
  const { Icon, Chip, Note, Progress, Field, Seg, CheckRow, Sheet } = U;
  const V = App.views = App.views || {};

  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) }); // späte Bindung an App.actions
  const SEL = new Proxy({}, { get: (_, k) => (...a) => App.sel[k](...a) });
  const getState = () => App.store.getState();
  const canRead = s => !!(s.caps && s.caps.sample && s.caps.images);
  const readNote = 'Auslesen braucht Claude – öffne die Seite in Claude.';
  const PHASE_SCREEN = { pruefen: 'pruefen', packen: 'packen', fahren: 'fahren', fertig: 'fertig' };
  const num = v => (typeof v === 'number' && isFinite(v)) ? v : 0;
  V.canRead = canRead;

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
  V.Bar = Bar; V.NavLink = NavLink;

  // ===================================================================== Start
  function Start({ s }) {
    const { settings, tour, lastTour } = s;
    const [a1, setA1] = useState(settings.start.address || '');
    const [a2, setA2] = useState(settings.home.address || '');
    const read = canRead(s);
    const prog = tour ? SEL.progress(tour) : null;
    const startUrl = settings.start.address ? SEL.navUrlTo(s, 'start') : '';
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
    return html`<div class="wrap page stack">
      ${tour ? html`<section class="panel stack-s" aria-labelledby="cont-h">
        <div class="row"><div class="grow"><div class="label">Aktuelle Tour</div><h2 class="h2" id="cont-h">${tour.title || 'Tour'}</h2>
          <div class="muted">${[U.fmtDate(tour.date), tour.depot].filter(Boolean).join(' · ')}</div></div>${tour.sample ? html`<${Chip} tone="info">Beispiel</${Chip}>` : null}</div>
        <${Progress} value=${prog.total ? (prog.done + prog.problems) / prog.total * 100 : 0} label="Tour-Fortschritt" />
        <div class="muted">${tour.phase === 'fahren' ? `${prog.done} von ${prog.total} Stopps erledigt${prog.problems ? ' · ' + U.plural(prog.problems, 'Problem', 'Probleme') : ''}` : tour.phase === 'fertig' ? 'Alle Stopps durch' : tour.phase === 'packen' ? `${prog.total} Stopps · wird gepackt` : `${prog.total} Stopps · wird geprüft`}</div>
        <button type="button" class="btn primary block" id="continue" onClick=${() => A.go(PHASE_SCREEN[tour.phase] || 'pruefen')}>Tour fortsetzen<${Icon} n="chevR" size=${28} /></button>
      </section>` : (read ? html`<button type="button" class="btn primary block" id="read" onClick=${() => A.go('einlesen')}><${Icon} n="camera" size=${28} />Liste einlesen</button>` : null)}

      ${!tour && s.caps.ready && !read ? html`<${Note} tone="info" icon="info">${readNote}</${Note}>` : null}

      <div class="stack-s">
        ${tour && read ? html`<button type="button" class="btn block" onClick=${newList}><${Icon} n="camera" />Neue Liste einlesen</button>` : null}
        <button type="button" class="btn block" id="manual" onClick=${manual}><${Icon} n="edit" />Stopps von Hand eingeben</button>
        <button type="button" class="btn block" id="sample" onClick=${sample}><${Icon} n="list" />Beispiel-Tour laden</button>
        ${startUrl ? html`<${NavLink} href=${startUrl}>Zur Bäckerei navigieren</${NavLink}>` : null}
      </div>

      ${!settings.setupDone ? html`<section class="panel stack-s" aria-labelledby="setup-h">
        <h2 class="h3" id="setup-h">Deine Adressen</h2>
        <p class="muted" style="margin:0">Damit du mit einem Tipp zur Bäckerei und nach Hause kommst. Kannst du auch später in den Einstellungen eintragen.</p>
        <${Field} id="setup-start" label="Startadresse (Bäckerei)"><input class="input" id="setup-start" autocomplete="street-address" placeholder="z. B. Musterweg 3, 5300 Hallwang" value=${a1} onInput=${e => setA1(e.target.value)} /></${Field}>
        <${Field} id="setup-home" label="Heimadresse"><input class="input" id="setup-home" autocomplete="off" placeholder="Straße, PLZ Ort" value=${a2} onInput=${e => setA2(e.target.value)} /></${Field}>
        <div class="row"><button type="button" class="btn grow" onClick=${() => A.setSettings({ setupDone: true })}>Überspringen</button>
        <button type="button" class="btn grow" onClick=${saveSetup}>Speichern</button></div></section>` : null}

      ${lastTour ? html`<p class="muted" style="font-size:16px">Letzte Tour: ${[U.fmtDateShort(lastTour.date), lastTour.title].filter(Boolean).join(' · ')} · ${num(lastTour.done)} von ${num(lastTour.stops)} erledigt${num(lastTour.problems) ? ', ' + U.plural(num(lastTour.problems), 'Problem', 'Probleme') : ''}</p>` : null}
    </div>`;
  }

  // ===================================================================== Einlesen
  function Einlesen({ s }) {
    const imp = s.import; const pages = imp.pages || [];
    const read = canRead(s);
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
    if (!read) return html`<div class="wrap page stack">
      <${Note} tone="info" icon="info">${readNote} Bis dahin kannst du die Stopps von Hand eingeben oder die Beispiel-Tour laden.</${Note}>
      <button type="button" class="btn block" onClick=${async () => { await A.newEmptyTour(); A.go('pruefen'); }}><${Icon} n="edit" />Stopps von Hand eingeben</button>
      <button type="button" class="btn block" onClick=${async () => { await A.loadSampleTour(); A.go('pruefen'); }}><${Icon} n="list" />Beispiel-Tour laden</button></div>`;
    return html`<div class="wrap page has-bar stack">
      <div class="row">
        <label class="btn filebtn grow stack-label" style="min-height:72px"><${Icon} n="image" size=${28} />Fotos / PDF<input type="file" id="file-any" accept="image/*,application/pdf" multiple onChange=${onFiles} disabled=${running} /></label>
        <label class="btn filebtn grow stack-label" style="min-height:72px"><${Icon} n="camera" size=${28} />Kamera<input type="file" id="file-cam" accept="image/*" capture="environment" onChange=${onFiles} disabled=${running} /></label>
      </div>
      <${Note} icon="info">Zum Auslesen gehen die Bilder an Claude. Die Tour selbst bleibt nur auf deinem Gerät.</${Note}>
      ${pages.length ? html`<div class="thumbs" aria-label="Seiten">${pages.map((p, i) => html`<div class="thumb" key=${p.id}>
          ${p.thumbUrl ? html`<img src=${p.thumbUrl} alt=${'Seite ' + (i + 1)} />` : html`<${Icon} n="file" size=${36} />`}
          <div class="st">${stChip(p)}</div>
          ${running ? null : html`<button type="button" class="rm" aria-label=${'Seite ' + (i + 1) + ' entfernen'} onClick=${() => A.importRemove(p.id)}><i><${Icon} n="x" size=${20} /></i></button>`}
        </div>`)}</div>` : html`<p class="muted">Fotografiere jede Seite der Ausfahrliste, oder wähle Screenshots oder ein PDF. Mehrere Seiten gehen zusammen.</p>`}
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
        <${CheckRow} id="edit-new" checked=${!!st.isNew} onToggle=${() => set('isNew', !st.isNew)}>Neu auf der Liste (NEU)</${CheckRow}>
        <h3 class="h3" style="margin-top:20px">Artikel</h3>
        ${(st.items || []).map((it, i) => html`<div class="row" key=${i}>
          <input class="input qty" id=${'edit-qty-' + i} inputmode="numeric" aria-label=${'Menge ' + (i + 1)} value=${it.qty || ''} onInput=${e => A.setItem(stopId, i, { name: it.name, qty: parseInt(e.target.value, 10) || 0 })} />
          <input class="input grow" id=${'edit-item-' + i} aria-label=${'Artikel ' + (i + 1)} value=${it.name || ''} onInput=${e => A.setItem(stopId, i, { name: e.target.value, qty: it.qty })} />
          <button type="button" class="ib boxed" aria-label=${'Artikel ' + (i + 1) + ' entfernen'} onClick=${() => A.removeItem(stopId, i)}><${Icon} n="minus" /></button></div>`)}
        <button type="button" class="btn block" onClick=${() => A.addItem(stopId)}><${Icon} n="plus" />Artikel hinzufügen</button>
      </div></${Sheet}>`;
  }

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

  function Pruefen({ s }) {
    const tour = s.tour;
    const [moving, setMoving] = useState(false);
    const [busy, setBusy] = useState(false);
    if (!tour) return html`<${Empty} />`;
    const read = canRead(s);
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
    const flags = st => html`${st.isNew ? html`<${Chip} tone="info">NEU</${Chip}>` : null}${(st.unsure || st.cut) ? html`<${Chip} tone="warn" icon="alert">${st.cut ? 'abgeschnitten' : 'prüfen'}</${Chip}>` : null}`;
    return html`<div class="wrap page has-bar stack">
      <div>
        <div class="row"><h2 class="h2 grow">${tour.title || 'Tour'}</h2>${tour.sample ? html`<${Chip} tone="info">Beispiel</${Chip}>` : null}</div>
        <div class="muted">${[U.fmtDate(tour.date), tour.depot, U.plural(tour.stops.length, 'Stopp', 'Stopps'), pieces + ' Stück'].filter(Boolean).join(' · ')}</div>
      </div>

      ${chk.hasTotals ? (rowsBad.length === 0 ? html`<${Note} tone="ok" icon="check"><b>Summen stimmen:</b> ${sumRead} von ${sumList} Stück</${Note}>`
        : html`<${Note} tone="warn" icon="alert"><b>Summen weichen ab</b> (${sumRead} von ${sumList} Stück)<ul style="margin:6px 0 0;padding-left:20px">${rowsBad.map(r => html`<li key=${r.name}>${r.name}: Liste ${r.list}, gelesen ${r.read}</li>`)}</ul></${Note}>`)
        : html`<${Note} icon="info">Keine Summenliste gelesen. Die Kontrolle entfällt.</${Note}>`}
      ${gaps.length ? html`<${Note} tone="warn" icon="alert"><b>Fehlende Nummern:</b> ${gaps.join(', ')}</${Note}>` : null}
      ${(rowsBad.length || gaps.length) && read && !tour.sample && (s.import.pages || []).length ? html`<button type="button" class="btn block" onClick=${() => A.reread('complex')}><${Icon} n="search" />Genauer lesen</button>` : null}

      ${tour.suggestError ? html`<${Note} tone="bad" icon="alert">${tour.suggestError}</${Note}>` : null}
      ${tour.suggestion ? html`<${SuggestPanel} tour=${tour} />` : null}

      ${read ? html`<button type="button" class="btn block" id="suggest" disabled=${busy || tour.suggesting || tour.stops.length < 3} onClick=${suggest}><${Icon} n="route" />${(busy || tour.suggesting) ? 'Claude denkt …' : 'Reihenfolge vorschlagen'}</button>` : null}
      <div class="row">
        <button type="button" class="btn grow small" aria-pressed=${moving ? 'true' : 'false'} style=${moving ? { borderColor: 'var(--accent)' } : null} onClick=${() => setMoving(!moving)}><${Icon} n="up" size=${20} />${moving ? 'Fertig' : 'Verschieben'}</button>
        <button type="button" class="btn grow small" onClick=${() => { A.resetOrder(); U.toast('Reihenfolge wie auf der Liste'); }}>Wie auf der Liste</button>
      </div>

      <ol class="list" aria-label="Stopps">${tour.stops.map((st, i) => html`<li key=${st.id}>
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
        <button type="button" class="btn block small" disabled=${!tour.stops.length} onClick=${() => { A.setPhase('fahren'); A.go('fahren'); }}>Gleich losfahren</button>
      </${Bar}></div>`;
  }

  function Empty() {
    return html`<div class="wrap page stack"><p>Es gibt keine Tour auf diesem Gerät.</p><button type="button" class="btn primary block" onClick=${() => A.go('start')}>Zum Start</button></div>`;
  }
  V.Empty = Empty;

  // ===================================================================== Packen
  function Packen({ s }) {
    const tour = s.tour; const [tab, setTab] = useState('lade');
    if (!tour) return html`<${Empty} />`;
    const load = SEL.loadList(tour) || [];
    let total = 0, packed = 0;
    tour.stops.forEach(st => (st.items || []).forEach(it => { total++; if (it.packed) packed++; }));
    const loadDone = load.filter(l => l.checked).length;
    const pct = tab === 'lade' ? (load.length ? loadDone / load.length * 100 : 0) : (total ? packed / total * 100 : 0);
    const label = tab === 'lade' ? `${loadDone} von ${load.length} Artikeln geladen` : `${packed} von ${total} Positionen gepackt`;
    return html`<div class="wrap page has-bar stack">
      <${Seg} label="Ansicht" value=${tab} onChange=${setTab} options=${[{ value: 'lade', label: 'Ladeliste' }, { value: 'sack', label: 'Sackerl' }]} />
      <div class="stack-s"><div class="row"><span class="grow" style="font-weight:600">${label}</span></div><${Progress} value=${pct} tone="ok" /></div>
      ${tab === 'lade' ? html`<div class="stack-s">${load.map(l => html`<${CheckRow} key=${l.key} checked=${l.checked} qty=${l.qty} onToggle=${() => A.toggleLoad(l.key)}>${l.name}</${CheckRow}>`)}
          ${!load.length ? html`<p class="muted">Keine Artikel in dieser Tour.</p>` : null}</div>`
        : html`<div class="stack">${tour.stops.map(st => { const all = (st.items || []).every(it => it.packed) && (st.items || []).length > 0;
          return html`<section class="panel stack-s" key=${st.id} aria-label=${'Sackerl Stopp ' + st.no}>
            <div class="row"><span class=${'sign' + (all ? ' done' : '')}>${st.no}</span><div class="grow"><div class="num" style="font-size:22px;line-height:1.1">${st.address}</div><div class="muted" style="font-size:16px">${[st.city, st.name].filter(Boolean).join(' · ')}</div></div></div>
            ${(st.items || []).map((it, i) => html`<${CheckRow} key=${i} checked=${!!it.packed} qty=${it.qty} onToggle=${() => A.togglePacked(st.id, i)}>${it.name}</${CheckRow}>`)}
            <button type="button" class="btn block small" disabled=${all} onClick=${() => A.packAll(st.id, true)}><${Icon} n="check" />${all ? 'Alles gepackt' : 'Alles gepackt'}</button>
          </section>`; })}</div>`}
      <${Bar}><button type="button" class="btn primary block" id="start-tour" onClick=${() => { A.setPhase('fahren'); A.go('fahren'); }}>Tour starten<${Icon} n="chevR" size=${28} /></button></${Bar}>
    </div>`;
  }

  // ===================================================================== Fertig
  function Fertig({ s }) {
    const tour = s.tour;
    if (!tour) return html`<${Empty} />`;
    const prog = SEL.progress(tour);
    const probs = tour.stops.filter(x => x.status === 'problem');
    const t0 = tour.startedAt ? new Date(tour.startedAt).getTime() : 0;
    const t1 = tour.finishedAt ? new Date(tour.finishedAt).getTime() : Date.now();
    const dur = t0 && t1 > t0 ? U.fmtDur(t1 - t0) : '–';
    const homeUrl = s.settings.home.address ? SEL.navUrlTo(s, 'home') : '';
    const finish = async (next) => {
      if (!(await U.confirm({ title: 'Tour abschließen?', text: 'Die Kundendaten dieser Tour werden vom Gerät gelöscht. Nur eine kurze Zusammenfassung bleibt.', ok: 'Abschließen', danger: true }))) return;
      await A.discardTour();
      A.go(next && canRead(getState()) ? 'einlesen' : 'start');
    };
    return html`<div class="wrap page stack">
      <div class="row"><span class="sign done" style="min-width:64px;height:64px"><${Icon} n="check" size=${40} /></span><div><h2 class="h2">Tour fertig</h2><div class="muted">${[tour.title, U.fmtDate(tour.date)].filter(Boolean).join(' · ')}</div></div></div>
      <div class="summary"><div><div class="v">${prog.done}</div><div class="k">erledigt</div></div><div><div class="v" style=${prog.problems ? { color: 'var(--bad)' } : null}>${prog.problems}</div><div class="k">Probleme</div></div><div><div class="v" style="font-size:26px;padding-top:8px">${dur}</div><div class="k">Dauer</div></div></div>
      ${probs.length ? html`<section class="stack-s"><h3 class="h3">Nicht zugestellt</h3><ul class="list">${probs.map(st => html`<li key=${st.id}><div class="item"><span class="sign bad">${st.no}</span><div class="grow"><div class="t">${st.address}</div><div class="s">${st.problem || 'Problem gemeldet'}</div></div></div>
        <button type="button" class="ib" style="align-self:center" aria-label=${'Stopp ' + st.no + ' wieder öffnen'} onClick=${() => { A.reopen(st.id); A.setPhase('fahren'); A.go('fahren'); }}><${Icon} n="undo" /></button></li>`)}</ul></section>` : null}
      <div class="stack-s">
        ${homeUrl ? html`<${NavLink} href=${homeUrl} cls="btn primary block">Nach Hause navigieren</${NavLink}>` : html`<${Note} icon="info">Trag in den Einstellungen deine Heimadresse ein, dann navigierst du von hier nach Hause.</${Note}>`}
        <button type="button" class="btn block" id="finish" onClick=${() => finish(false)}><${Icon} n="check" />Tour abschließen</button>
        <button type="button" class="btn block" onClick=${() => finish(true)}><${Icon} n="plus" />Neue Liste</button>
        <button type="button" class="btn quiet block" onClick=${() => { A.setPhase('fahren'); A.go('fahren'); }}>Zurück zur Tour</button>
      </div></div>`;
  }

  // ===================================================================== Einstellungen
  function Einstellungen({ s }) {
    const st = s.settings;
    const wipe = async () => {
      if (!(await U.confirm({ title: 'Alles löschen?', text: 'Tour, Einstellungen und gespeicherte Fotos auf diesem Gerät werden gelöscht. Gemeinsame Zugangshilfen bleiben bestehen.', ok: 'Alles löschen', danger: true }))) return;
      if (typeof App.actions.resetAll === 'function') { await App.actions.resetAll(); }
      else {
        try { root.localStorage.removeItem('fruehtour-v1'); } catch (e) { /* egal */ }
        try { if (root.indexedDB) { const r = root.indexedDB.databases ? await root.indexedDB.databases() : []; (r || []).forEach(d => d.name && root.indexedDB.deleteDatabase(d.name)); } } catch (e) { /* egal */ }
      }
      try { root.location.reload(); } catch (e) { /* egal */ }
    };
    return html`<div class="wrap page stack">
      <section class="stack-s"><h3 class="h3">Du</h3>
        <${Field} id="set-name" label="Name"><input class="input" id="set-name" autocomplete="name" value=${st.name} onInput=${e => A.setSettings({ name: e.target.value })} /></${Field}></section>
      <section class="stack-s"><h3 class="h3">Adressen</h3>
        <${Field} id="set-start-label" label="Name der Bäckerei"><input class="input" id="set-start-label" value=${st.start.label} placeholder="Bäckerei" onInput=${e => A.setSettings({ start: { ...st.start, label: e.target.value } })} /></${Field}>
        <${Field} id="set-start" label="Startadresse (Bäckerei)"><input class="input" id="set-start" autocomplete="off" placeholder="z. B. Musterweg 3, 5300 Hallwang" value=${st.start.address} onInput=${e => A.setSettings({ start: { ...st.start, address: e.target.value } })} /></${Field}>
        <${Field} id="set-home" label="Heimadresse"><input class="input" id="set-home" autocomplete="off" placeholder="Straße, PLZ Ort" value=${st.home.address} onInput=${e => A.setSettings({ home: { ...st.home, address: e.target.value } })} /></${Field}></section>
      <section class="stack-s"><h3 class="h3">Navigation</h3>
        <div class="field"><span class="lbl" id="lbl-nav" style="font-size:15px;font-weight:600;color:var(--muted)">Navigations-App</span>
        <${Seg} label="Navigations-App" value=${st.navApp} onChange=${v => A.setSettings({ navApp: v })} options=${[{ value: 'google', label: 'Google Maps' }, { value: 'apple', label: 'Apple Karten' }, { value: 'waze', label: 'Waze' }]} /></div>
        ${st.navApp !== 'google' ? html`<p class="hint">10er-Etappen gibt es nur mit Google Maps.</p>` : null}</section>
      <section class="stack-s"><h3 class="h3">Vorlesen</h3>
        <${Seg} label="Vorlesen" value=${st.speak ? 'an' : 'aus'} onChange=${v => A.setSettings({ speak: v === 'an' })} options=${[{ value: 'aus', label: 'Aus' }, { value: 'an', label: 'An' }]} />
        <p class="hint">Liest den aktuellen Stopp vor, wenn du in die App zurückkommst.</p></section>
      <section class="stack-s"><h3 class="h3">Darstellung</h3>
        <${Seg} label="Darstellung" value=${st.theme} onChange=${v => A.setSettings({ theme: v })} options=${[{ value: 'auto', label: 'Automatisch' }, { value: 'light', label: 'Hell' }, { value: 'dark', label: 'Dunkel' }]} />
        <p class="hint">Automatisch ist dunkel von 19 bis 7 Uhr.</p></section>
      <section class="stack-s"><h3 class="h3">Lieferschluss</h3>
        <div class="row"><div class="grow"><${Field} id="set-dl-wd" label="Werktags"><input class="input" id="set-dl-wd" type="time" value=${st.deadline.weekday} onInput=${e => A.setSettings({ deadline: { ...st.deadline, weekday: e.target.value } })} /></${Field}></div>
        <div class="grow"><${Field} id="set-dl-we" label="Wochenende"><input class="input" id="set-dl-we" type="time" value=${st.deadline.weekend} onInput=${e => A.setSettings({ deadline: { ...st.deadline, weekend: e.target.value } })} /></${Field}></div></div></section>
      <section class="stack-s"><h3 class="h3">Daten</h3>
        <button type="button" class="btn block" onClick=${() => A.go('hilfen')}><${Icon} n="key" />Zugangshilfen</button>
        <button type="button" class="btn danger block" id="wipe" onClick=${wipe}><${Icon} n="trash" />Alle Daten auf diesem Gerät löschen</button></section>
    </div>`;
  }

  Object.assign(V, { Start, Einlesen, Pruefen, Packen, Fertig, Einstellungen, StopEdit });
})(typeof window !== 'undefined' ? window : globalThis);
