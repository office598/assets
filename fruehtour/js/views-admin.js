(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect, useRef } = App.lib;
  const U = App.ui;
  const { Icon, Chip, Note, Field, Seg, Sheet, Progress } = U;
  const V = App.views = App.views || {};
  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) });
  const SEL = new Proxy({}, { get: (_, k) => (...a) => App.sel[k](...a) });
  const M = () => App.model;

  // ---------- Kundenkartei ----------
  function NewAddressSheet({ close }) {
    const [f, setF] = useState({ address: '', plz: '', city: '', name: '' });
    const [err, setErr] = useState('');
    const set = (k, v) => { setF(Object.assign({}, f, { [k]: v })); setErr(''); };
    const go = () => {
      const r = A.createHelp({ address: f.address.trim(), plz: f.plz.trim(), city: f.city.trim(), name: f.name.trim() });
      if (!r || !r.ok) { setErr('Bitte Straße und Hausnummer eintragen.'); return; }
      close();
      if (r.existed) U.toast('Diese Adresse gibt es schon.');
      V.openHelp(r.key, M().helpLabel(f.address.trim(), f.plz.trim(), f.city.trim()) || f.address.trim(), { admin: true });
    };
    return html`<${Sheet} title="Neue Adresse" onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>Abbrechen</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} onClick=${go}>Weiter</button>`}>
      <div class="stack-s">
        <${Field} id="na-address" label="Straße und Hausnummer" hint=${err}><input class="input" id="na-address" autocomplete="off" placeholder="z. B. Musterweg 3" value=${f.address} onInput=${e => set('address', e.target.value)} /></${Field}>
        <div class="row"><div style="width:110px"><${Field} id="na-plz" label="PLZ"><input class="input" id="na-plz" inputmode="numeric" value=${f.plz} onInput=${e => set('plz', e.target.value)} /></${Field}></div>
          <div class="grow"><${Field} id="na-city" label="Ort"><input class="input" id="na-city" value=${f.city} onInput=${e => set('city', e.target.value)} /></${Field}></div></div>
        <${Field} id="na-name" label="Name (optional)"><input class="input" id="na-name" value=${f.name} onInput=${e => set('name', e.target.value)} /></${Field}>
        <p class="hint">Danach trägst du Beschreibung, Code und Fotos ein.</p>
      </div></${Sheet}>`;
  }

  // admin: nur im Admin-Bereich gesetzt. Im Menüpunkt „Kundenkartei“ sieht auch ein Admin die Liste so wie jeder Fahrer.
  function Kartei({ s, admin: inAdmin }) {
    const admin = !!inAdmin && !!(s.caps && s.caps.isAdmin);
    const [q, setQ] = useState('');
    const rows = SEL.kartei(s, q);
    const del = async r => {
      if (await U.confirm({ title: 'Eintrag löschen?', text: `${r.label}: Beschreibung, Code und Fotos werden für alle gelöscht.`, ok: 'Löschen', danger: true })) { A.removeHelp(r.key); U.toast('Gelöscht'); }
    };
    const sub = r => [r.name, r.help.text, r.help.code ? 'Code ' + r.help.code : '', (r.help.photos || []).length ? U.plural(r.help.photos.length, 'Foto', 'Fotos') : '', (r.help.videos || []).length ? U.plural(r.help.videos.length, 'Video', 'Videos') : '', r.help.navPoint ? 'Navigationspunkt' : ''].filter(Boolean).join(' · ') || 'Leer';
    return html`<div class="stack">
      <${Note} icon="info">${admin ? (SEL.mayWrite(s) ? 'Was du hier einträgst, sehen die Fahrer beim jeweiligen Stopp. Die Kartei selbst sehen nur Admins.' : 'Zentral speichern geht gerade nicht. Deine Änderungen bleiben auf diesem Gerät.') : 'Du kannst hier nur lesen.'}</${Note}>
      ${admin ? html`<button type="button" class="btn block" id="kartei-new" onClick=${() => U.showSheet(NewAddressSheet, {})}><${Icon} n="plus" />Neue Adresse</button>` : null}
      <${Field} id="help-search" label="Suchen"><input class="input" id="help-search" type="search" placeholder="Straße, Ort oder Stichwort" value=${q} onInput=${e => setQ(e.target.value)} /></${Field}>
      ${rows.length ? html`<ul class="list" data-guide="kartei-list">${rows.map(r => html`<li key=${r.key}>
        <button type="button" class="item" onClick=${() => V.openHelp(r.key, r.label, { admin })}><span class="grow"><span class="t" style="display:block">${r.label}</span>
          <span class="s" style="display:block">${sub(r)}</span>
          ${(r.help.unsynced || r.inTour) ? html`<span class="row wrapr" style="gap:6px;margin-top:4px">${r.inTour ? html`<${Chip} tone="info">in der Tour · Stopp ${r.stopNo}</${Chip}>` : null}${r.help.unsynced ? html`<${Chip} tone="warn">nur auf diesem Gerät</${Chip}>` : null}</span>` : null}</span><${Icon} n="edit" /></button>
        ${admin ? html`<button type="button" class="ib" style="align-self:center" aria-label=${'Eintrag ' + r.label + ' löschen'} onClick=${() => del(r)}><${Icon} n="trash" /></button>` : null}</li>`)}</ul>`
        : html`<p class="muted">${q ? 'Nichts gefunden.' : 'Noch keine Einträge in der Kundenkartei.'}</p>`}
    </div>`;
  }

  // ---------- Meldungen ----------
  function ReportCard({ r, helpExists, guide }) {
    const done = r.status === 'erledigt';
    const toggle = async () => {
      const ok = await A.resolveReport(r.owner, r.id, !done);
      U.toast(ok ? (done ? 'Wieder offen' : 'Als erledigt markiert') : 'Das hat nicht geklappt.', ok ? {} : { bad: true });
    };
    const del = async () => {
      if (!(await U.confirm({ title: 'Meldung löschen?', text: 'Die Meldung wird endgültig gelöscht.', ok: 'Löschen', danger: true }))) return;
      const ok = await A.removeReport(r.owner, r.id);
      U.toast(ok ? 'Gelöscht' : 'Das hat nicht geklappt.', ok ? {} : { bad: true });
    };
    const adopt = async () => {
      const key = await A.adoptReport(r.owner, r.id);
      if (!key) { U.toast('Das hat nicht geklappt.', { bad: true }); return; }
      U.toast('In die Kartei übernommen');
      V.openHelp(key, r.label, { admin: true });
    };
    const isHint = r.kind === 'hinweis';
    return html`<section class=${'panel stack-s report' + (done ? ' is-done' : '')} data-guide=${guide} aria-label=${'Meldung Stopp ' + r.no}>
      <div class="row head"><div class="row wrapr grow" style="gap:6px">${done ? html`<${Chip} tone="ok" icon="check">erledigt</${Chip}>` : html`<${Chip} tone="bad" icon="alert">offen</${Chip}>`}
        <${Chip} tone=${isHint ? 'info' : 'warn'}>${isHint ? 'Hinweis' : 'Problem'}</${Chip}>
        ${r.delivered === true ? html`<${Chip} tone="ok" icon="check">zugestellt</${Chip}>` : r.delivered === false ? html`<${Chip} tone="bad">nicht zugestellt</${Chip}>` : null}${r.sample ? html`<${Chip} tone="info">Beispiel-Tour</${Chip}>` : null}</div>
        <button type="button" class="ib" data-act="del" aria-label="Meldung löschen" onClick=${del}><${Icon} n="trash" /></button></div>
      <div class="why">${r.reason || (isHint ? 'Hinweis' : 'Problem')}</div>
      ${r.text ? html`<p class="rtext">${r.text}</p>` : null}
      ${r.photo ? html`<button type="button" class="rphoto" aria-label="Foto zur Meldung groß" onClick=${() => U.showSheet(V.PhotoView, { photos: [{ id: r.photo.id, url: r.photo.url, caption: '' }], index: 0 })}><img src=${r.photo.url} alt="Foto zur Meldung" /></button>` : null}
      <div class="t2">Stopp ${r.no} · ${r.label}</div>
      ${r.name ? html`<div>${r.name}</div>` : null}
      <div class="muted" style="font-size:16px">${[r.tour, U.fmtDate(r.date), U.fmtTime(r.at), r.by].filter(Boolean).join(' · ')}</div>
      <div class="row wrapr" style="gap:8px;margin-top:4px">
        <button type="button" class="btn small grow" data-act="toggle" onClick=${toggle}><${Icon} n=${done ? 'undo' : 'check'} size=${22} />${done ? 'Wieder offen' : 'Erledigt'}</button>
        ${r.helpKey ? html`<button type="button" class="btn small grow" data-act="adopt" onClick=${adopt}><${Icon} n="key" size=${22} />In Kartei übernehmen</button>` : null}
        ${r.delivered === false && V.openComplaintFromReport && !r.sample ? html`<button type="button" class="btn small grow" data-act="complaint" onClick=${() => V.openComplaintFromReport(App.store.getState(), r)}><${Icon} n="euro" size=${22} />Als Reklamation erfassen</button>` : null}
      </div></section>`;
  }
  function Meldungen({ s }) {
    const [filter, setFilter] = useState('offen');
    const st = s.reportsState || 'aus';
    const all = (s.reports || []).slice();
    const list = all.filter(r => filter === 'alle' || r.status !== 'erledigt')
      .sort((a, b) => ((a.status === 'erledigt') - (b.status === 'erledigt')) || ((b.at || 0) - (a.at || 0)));
    let body;
    if (st === 'aus') body = html`<${Note} icon="info">Meldungen werden nur geladen, wenn die zentrale Datenbank erreichbar ist.</${Note}>`;
    else if (st === 'laedt') body = html`<p class="muted" role="status">Meldungen werden geladen …</p>`;
    else if (st === 'fehler') body = html`<${Note} tone="bad" icon="alert">Die Meldungen konnten nicht geladen werden. Versuch es später nochmal.</${Note}>`;
    else if (!list.length) body = html`<p class="muted">${filter === 'offen' ? (all.length ? 'Keine offenen Meldungen.' : 'Noch keine Meldungen.') : 'Noch keine Meldungen.'}</p>`;
    else body = html`<div class="stack">${list.map((r, i) => html`<${ReportCard} key=${r.owner + r.id} guide=${i === 0 ? 'report-first' : undefined} r=${r} />`)}</div>`;
    const openCount = all.filter(r => r.status !== 'erledigt').length, doneCount = all.length - openCount;
    return html`<div class="stack">
      ${st === 'bereit' && all.length ? html`<div class="row repbar"><span class="grow" id="rep-count">${openCount} offen${doneCount ? ' · ' + doneCount + ' erledigt' : ''}</span>
        ${doneCount ? html`<button type="button" class="btn small quiet" id="rep-filter" aria-pressed=${filter === 'alle' ? 'true' : 'false'} onClick=${() => setFilter(filter === 'alle' ? 'offen' : 'alle')}>${filter === 'alle' ? 'Erledigte ausblenden' : 'Erledigte zeigen'}</button>` : null}</div>` : null}
      ${body}</div>`;
  }

  // ---------- Heute: Tagesübersicht der Touren (PLAN 10.6) ----------
  const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mo bis So
  function shiftDay(iso, n) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3] + n) : new Date();
    return M().todayISO(d);
  }
  function dayLabel(iso, now) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return iso || '';
    const today = M().todayISO(new Date(now));
    const base = WD[new Date(+m[1], +m[2] - 1, +m[3]).getDay()] + ' ' + m[3] + '.' + m[2] + '.';
    if (iso === today) return 'Heute, ' + base;
    if (iso === shiftDay(today, -1)) return 'Gestern, ' + base;
    if (iso === shiftDay(today, 1)) return 'Morgen, ' + base;
    return base;
  }
  function hm(ts) { return ts ? U.fmtTime(ts) : ''; }
  // Chip, Detailzeile und Fortschritt einer Zeile
  function rowInfo(r, board) {
    const st = r.status;
    if (r.phase === 'fehlt') {
      if (r.late) return { tone: 'bad', icon: 'alert', chip: 'fehlt', detail: 'noch nicht eingecheckt · fällig seit ' + board.alarm };
      if (!board.isToday && board.date < M().todayISO()) return { tone: 'warn', chip: 'fehlt', detail: 'an diesem Tag nicht gemeldet' };
      return { tone: '', chip: 'offen', detail: 'noch nicht eingecheckt' };
    }
    const handled = st.done + st.notDelivered;
    if (r.phase === 'da') return { tone: 'info', chip: 'eingecheckt', detail: 'eingecheckt seit ' + (hm(st.arrivedAt) || '–') };
    if (r.phase === 'packt') return { tone: 'info', chip: 'beim Packen', detail: 'beim Packen seit ' + (hm(st.packAt) || '–') };
    if (r.phase === 'unterwegs') {
      return { tone: 'acc', chip: 'unterwegs', pct: st.total ? handled / st.total * 100 : 0,
        detail: st.curNo > 0 ? 'unterwegs · Stopp ' + st.curNo + ' von ' + st.total : 'unterwegs · alle ' + st.total + ' Stopps erledigt' };
    }
    return { tone: 'ok', icon: 'check', chip: 'fertig', pct: 100, ok: true,
      detail: 'fertig ' + (hm(st.finishedAt) || '–') + ' · ' + st.done + ' von ' + st.total + ' zugestellt' };
  }
  function TourRow({ r, board, s }) {
    const info = rowInfo(r, board);
    const st = r.status;
    const canEditTour = !!(s && s.caps && s.caps.isAdmin) && SEL.mayWrite(s);
    const add = async () => {
      const ok = await A.addTourToList(r.name);
      U.toast(ok ? 'In die Liste aufgenommen' : 'Nur auf diesem Gerät gespeichert', ok ? {} : { bad: true });
    };
    return html`<section class=${'trow panel' + (r.late ? ' late' : '') + (r.expected || r.listed ? '' : ' unlisted')} data-phase=${r.phase} data-key=${r.key} aria-label=${'Tour ' + r.name}>
      <div class="trow-head"><h3 class="tname">${r.name}</h3>
        <span class="trow-chips">${!r.listed ? html`<${Chip} tone="warn">nicht in der Liste</${Chip}>` : null}${(r.expected || r.listed) && V.ListChip ? html`<${V.ListChip} r=${r} />` : null}<span class=${'chip ' + info.tone}>${info.icon ? html`<${U.Icon} n=${info.icon} size=${16} />` : null}${info.chip}</span></span></div>
      ${st ? html`<div class="tdrv"><span class=${'tdn' + (st.by ? '' : ' muted')}>${st.by || 'ohne Namen'}</span><span class="muted">Stand ${hm(st.updatedAt) || '–'}</span></div>` : null}
      <div class="tdet">${info.detail}</div>
      ${info.pct != null ? html`<${Progress} value=${info.pct} tone=${info.ok ? 'ok' : ''} label=${'Fortschritt ' + r.name} />` : null}
      ${V.TourAdmin ? html`<${V.TourAdmin} r=${r} board=${board} s=${s} />` : null}
      ${!r.listed ? html`<button type="button" class="btn small block" data-act="add-tour" onClick=${add}><${Icon} n="plus" size=${22} />In die Liste aufnehmen</button>` : null}
      ${canEditTour && V.TourEditSheet ? html`<button type="button" class="btn small quiet" data-act="tour-edit" onClick=${() => U.showSheet(V.TourEditSheet, { date: board.date, tourKey: r.key })}><${Icon} n="edit" size=${22} />Bearbeiten</button>` : null}
    </section>`;
  }
  function Heute({ s }) {
    const [now, setNow] = useState(() => Date.now());
    // einmal pro Minute neu zeichnen, solange der Reiter sichtbar ist (nur Anzeige, kein Schreiben)
    useEffect(() => {
      const tick = () => { if (typeof document === 'undefined' || !document.hidden) setNow(Date.now()); };
      const id = setInterval(tick, 60000);
      document.addEventListener('visibilitychange', tick);
      return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick); };
    }, []);
    const board = SEL.dayBoard(s, now);
    const st = s.dayStatusState || 'aus';
    const noList = !board.hasList;
    let top = null;
    if (st === 'bereit' && board.expected > 0) {
      top = board.afterAlarm && board.missing > 0
        ? html`<${Note} tone="bad" icon="alert">${board.missing === 1 ? '1 Tour fehlt noch' : board.missing + ' Touren fehlen noch'}</${Note}>`
        : html`<p class="tsum" role="status">${board.missing === 0 && board.expected > 1 ? 'Alle ' + board.expected + ' Touren eingecheckt' : board.present + ' von ' + board.expected + (board.expected === 1 ? ' Tour eingecheckt' : ' Touren eingecheckt')}</p>`;
    } else if (st === 'bereit' && !noList) top = html`<p class="tsum muted">An diesem Tag fährt keine Tour der Liste.</p>`;
    let body = null;
    if (st === 'aus') body = html`<${Note} icon="info">Der Tagesstand wird nur geladen, wenn die zentrale Datenbank erreichbar ist.</${Note}>`;
    else if (st === 'laedt') body = html`<p class="muted" role="status">Der Tagesstand wird geladen …</p>`;
    else if (st === 'fehler') body = html`<${Note} tone="bad" icon="alert">Der Tagesstand konnte nicht geladen werden. Versuch es später nochmal.</${Note}>`;
    return html`<div class="stack">
      <div class="daynav" data-guide="heute-day">
        <button type="button" class="ib boxed" id="day-prev" aria-label="Vorheriger Tag" onClick=${() => A.setDay(shiftDay(board.date, -1))}><${Icon} n="chevL" /></button>
        <div class="daylabel" id="day-label" role="status" aria-live="polite">${dayLabel(board.date, now)}</div>
        <button type="button" class="ib boxed" id="day-next" aria-label="Nächster Tag" onClick=${() => A.setDay(shiftDay(board.date, 1))}><${Icon} n="chevR" /></button>
      </div>
      ${!board.isToday ? html`<button type="button" class="btn small quiet block" id="day-today" onClick=${() => A.setDay(M().todayISO(new Date(now)))}>Zu heute</button>` : null}
      ${V.ListUpload ? html`<${V.ListUpload} s=${s} />` : null}
      ${noList ? html`<${Note} icon="info">Du hast noch keine Touren angelegt. Lege sie unter „Zentral“ an, dann siehst du hier, welche Tour eingecheckt ist und welche fehlt.
        <div style="margin-top:10px"><button type="button" class="btn small" id="heute-to-zentral" onClick=${() => A.setAdminTab('zentral')}>Zu „Zentral“</button></div></${Note}>` : null}
      ${body}
      ${st === 'bereit' ? html`<div class="stack-s" id="board" data-guide="heute-board">${top}${board.rows.map(r => html`<${TourRow} key=${r.key} r=${r} board=${board} s=${s} />`)}</div>` : null}
      ${st === 'bereit' && !board.rows.length && noList ? html`<p class="muted">Noch hat sich keine Tour gemeldet.</p>` : null}
      <p class="hint">Hier erscheinen nur Touren von Fahrern, die zentral speichern dürfen.</p>
    </div>`;
  }

  // ---------- Zentral: Touren und Alarmzeit ----------
  let rowSeq = 0;
  const toRows = tl => ((tl && tl.list) || []).map(t => ({ id: 'r' + (++rowSeq), name: t.name, days: t.days.slice() }));
  function TourenForm({ s }) {
    const tl = s.tourList;
    const [rows, setRows] = useState(() => toRows(tl));
    const [alarm, setAlarm] = useState((tl && tl.alarm) || M().DEFAULT_ALARM);
    const [auto, setAuto] = useState(!tl || tl.autoOffer !== false);
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(null);
    const stamp = tl ? tl.updatedAt : 0;
    useEffect(() => { setRows(toRows(tl)); setAlarm((tl && tl.alarm) || M().DEFAULT_ALARM); setAuto(!tl || tl.autoOffer !== false); }, [stamp]);
    const touch = fn => { setRows(fn); setSaved(null); };
    const setName = (id, v) => touch(rs => rs.map(r => r.id === id ? Object.assign({}, r, { name: v }) : r));
    const toggle = (id, d) => touch(rs => rs.map(r => r.id !== id ? r : Object.assign({}, r, { days: r.days.indexOf(d) >= 0 ? r.days.filter(x => x !== d) : r.days.concat([d]) })));
    const remove = id => touch(rs => rs.filter(r => r.id !== id));
    const add = () => { touch(rs => rs.concat([{ id: 'r' + (++rowSeq), name: '', days: [0, 1, 2, 3, 4, 5, 6] }])); setTimeout(() => { const els = document.querySelectorAll('.tedit-name'); const l = els[els.length - 1]; if (l) l.focus(); }, 30); };
    const save = async () => {
      setBusy(true);
      try {
        const ok = await A.saveTourList({ list: rows.map(r => ({ name: r.name, days: r.days })), alarm, autoOffer: auto });
        setSaved(ok ? 'zentral' : 'lokal');
        U.toast(ok ? 'Touren zentral gespeichert' : 'Nur auf diesem Gerät gespeichert', ok ? {} : { bad: true });
      } finally { setBusy(false); }
    };
    return html`<section class="stack-s" id="touren-form"><h3 class="h3">Touren</h3>
      <p class="hint" style="margin-top:0">Der Name muss so heißen wie die Tour im Kopf der Ausfahrliste. Dann erkennt die Übersicht „Heute“ die Tour.</p>
      ${rows.length ? html`<ul class="tedit">${rows.map(r => html`<li key=${r.id}>
        <div class="row"><input class="input grow tedit-name" aria-label="Name der Tour" placeholder="z. B. Tour Nord" autocomplete="off" value=${r.name} onInput=${e => setName(r.id, e.target.value)} />
          <button type="button" class="ib" aria-label=${'Tour ' + (r.name || 'ohne Namen') + ' entfernen'} data-act="remove-tour" onClick=${() => remove(r.id)}><${Icon} n="trash" /></button></div>
        <div class="days" role="group" aria-label=${'Fahrtage von ' + (r.name || 'der Tour')}>${DAY_ORDER.map(d => html`<button type="button" key=${d} aria-pressed=${r.days.indexOf(d) >= 0 ? 'true' : 'false'} data-day=${d} onClick=${() => toggle(r.id, d)}>${WD[d]}</button>`)}</div></li>`)}</ul>`
        : html`<p class="muted">Noch keine Tour in der Liste.</p>`}
      <button type="button" class="btn block" id="tour-add" onClick=${add}><${Icon} n="plus" />Tour hinzufügen</button>
      <${Field} id="tl-alarm" label="Alarmzeit" hint="Ab dieser Uhrzeit gelten fehlende Touren als überfällig."><input class="input" id="tl-alarm" type="time" value=${alarm} onInput=${e => { setAlarm(e.target.value); setSaved(null); }} /></${Field}>
      ${V.Switch ? html`<${V.Switch} id="adm-auto-offer" on=${auto} onChange=${v => { setAuto(v); setSaved(null); }} label="Automatisch ausschreiben zur Alarmzeit" sub="Fehlt eine Tour zur Alarmzeit, wird sie den Fahrern angeboten. Gilt nur für Touren, deren Fahrer ein verknüpftes Konto hat, und nur auf Geräten, auf denen die App offen ist." />` : null}
      <button type="button" class="btn block" id="tl-save" disabled=${busy} onClick=${save}>Touren speichern</button>
      ${saved === 'zentral' ? html`<${Note} tone="ok" icon="check">Touren zentral gespeichert.</${Note}>` : null}
      ${saved === 'lokal' ? html`<${Note} tone="warn" icon="alert">Nur auf diesem Gerät gespeichert. Die Übersicht der anderen Admins zeigt es noch nicht.</${Note}>` : null}
    </section>`;
  }

  // ---------- Zentral ----------
  function Zentral({ s }) {
    const c = s.central;
    const init = () => ({
      label: (c && c.start && c.start.label) || '', address: (c && c.start && c.start.address) || '',
      perPiece: U.moneyIn(c && c.pay && c.pay.perPiece), min: U.moneyIn(c && c.pay && c.pay.minPerTour), wa: (c && c.contact && c.contact.whatsapp) || '',
      fee: U.moneyIn(c && c.billing && c.billing.feeMonth), pen: U.moneyIn(c && c.billing && c.billing.penalty), bon: U.moneyIn(c && c.billing && c.billing.bonus)
    });
    const [f, setF] = useState(init);
    const [busy, setBusy] = useState(false);
    const [saved, setSaved] = useState(null);
    // Änderungen von außen übernehmen, solange nicht getippt wird
    const stamp = c ? c.updatedAt : 0;
    useEffect(() => { setF(init()); }, [stamp]);
    const set = (k, v) => { setF(Object.assign({}, f, { [k]: v })); setSaved(null); };
    const save = async () => {
      setBusy(true);
      try {
        const ok = await A.saveCentral({ start: { label: f.label.trim(), address: f.address.trim() }, pay: { perPiece: f.perPiece, minPerTour: f.min }, contact: { whatsapp: f.wa.trim() }, billing: { feeMonth: f.fee, penalty: f.pen, bonus: f.bon } });
        setSaved(ok ? 'zentral' : 'lokal');
        U.toast(ok ? 'Zentral gespeichert' : 'Nur auf diesem Gerät gespeichert', ok ? {} : { bad: true });
      } finally { setBusy(false); }
    };
    return html`<div class="stack">
      ${!SEL.mayWrite(s) ? html`<${Note} tone="warn" icon="alert">Zentral speichern geht gerade nicht. Deine Eingaben bleiben auf diesem Gerät.</${Note}>` : null}
      ${c && c.unsynced ? html`<div><${Chip} tone="warn">nur auf diesem Gerät</${Chip}></div>` : null}
      <section class="stack-s" data-guide="zentral-form"><h3 class="h3">Bäckerei</h3>
        <${Field} id="z-label" label="Bezeichnung der Bäckerei"><input class="input" id="z-label" value=${f.label} placeholder="Bäckerei" onInput=${e => set('label', e.target.value)} /></${Field}>
        <${Field} id="z-address" label="Startadresse"><input class="input" id="z-address" autocomplete="off" placeholder="z. B. Musterweg 3, 5300 Hallwang" value=${f.address} onInput=${e => set('address', e.target.value)} /></${Field}></section>
      <section class="stack-s" data-guide="zentral-form"><h3 class="h3">Vergütung</h3>
        <div class="row top"><div class="grow"><${Field} id="z-pp" label="Je Stück (€)"><input class="input" id="z-pp" inputmode="decimal" autocomplete="off" placeholder="z. B. 0,50" value=${f.perPiece} onInput=${e => set('perPiece', e.target.value)} /></${Field}></div>
          <div class="grow"><${Field} id="z-min" label="Mindestbetrag je Tour (€)"><input class="input" id="z-min" inputmode="decimal" autocomplete="off" placeholder="z. B. 40" value=${f.min} onInput=${e => set('min', e.target.value)} /></${Field}></div></div>
        <${Field} id="z-fee" label="Softwaregebühr je Monat (€)" hint="Wird jedem Fahrer einmal im Monat abgezogen, wenn er mindestens eine Tour hatte (außer bei „ohne Softwaregebühr“)."><input class="input" id="z-fee" inputmode="decimal" autocomplete="off" placeholder="z. B. 10" value=${f.fee} onInput=${e => set('fee', e.target.value)} /></${Field}>
        <div class="row top"><div class="grow"><${Field} id="z-pen" label="Notdienst-Pauschale (€)" hint="Abzug beim Verursacher (nicht erschienen)."><input class="input" id="z-pen" inputmode="decimal" autocomplete="off" placeholder="z. B. 20" value=${f.pen} onInput=${e => set('pen', e.target.value)} /></${Field}></div>
          <div class="grow"><${Field} id="z-bon" label="Zuschlag Übernehmer (€)" hint="Extra für den, der im Notdienst übernimmt."><input class="input" id="z-bon" inputmode="decimal" autocomplete="off" placeholder="z. B. 10" value=${f.bon} onInput=${e => set('bon', e.target.value)} /></${Field}></div></div></section>
      <section class="stack-s"><h3 class="h3">Meldungen</h3>
        <${Field} id="z-wa" label="WhatsApp-Nummer für Meldungen" hint="Mit Landesvorwahl, z. B. +43 660 0000000. Dorthin gehen die Probleme per WhatsApp."><input class="input" id="z-wa" inputmode="tel" autocomplete="off" value=${f.wa} onInput=${e => set('wa', e.target.value)} /></${Field}></section>
      <button type="button" class="btn primary block" id="z-save" disabled=${busy} onClick=${save}>Speichern</button>
      ${saved === 'zentral' ? html`<${Note} tone="ok" icon="check">Zentral gespeichert.</${Note}>` : null}
      ${saved === 'lokal' ? html`<${Note} tone="warn" icon="alert">Nur auf diesem Gerät gespeichert. Die anderen Fahrer sehen es noch nicht.</${Note}>` : null}
      <p class="hint">Die Startadresse gilt für alle, die in den Einstellungen keine eigene eingetragen haben. Die Vergütung gilt für alle Fahrer, außer du legst unter „Fahrer“ einen eigenen Satz fest.</p>
      <hr class="rule" />
      <${TourenForm} s=${s} />
    </div>`;
  }

  // ---------- Admin-Bereich ----------
  function Admin({ s }) {
    const open = SEL.openReports(s);
    const claims = (s.claims || []).length;
    const tab = s.adminTab || 'heute';
    const tabsRef = useRef(null);
    // den gewählten Reiter in die Mitte der Reiterzeile rücken (die Zeile scrollt seitlich, ohne Leiste)
    useEffect(() => {
      const row = tabsRef.current && tabsRef.current.querySelector('.seg.tabs');
      const b = row && row.querySelector('[aria-pressed="true"]');
      if (!row || !b || row.scrollWidth <= row.clientWidth) return;
      row.scrollLeft = Math.max(0, b.offsetLeft - (row.clientWidth - b.offsetWidth) / 2);
    }, [tab]);
    const opts = [
      { value: 'heute', label: 'Heute' },
      { value: 'meldungen', label: html`Meldungen${open > 0 ? html`<span class="badge">${open}</span>` : null}` },
      { value: 'abrechnung', label: 'Abrechnung' },
      { value: 'fahrer', label: html`Fahrer${claims > 0 ? html`<span class="badge">${claims}</span>` : null}` },
      { value: 'kartei', label: 'Kartei' }, { value: 'produkte', label: 'Produkte' }, { value: 'zentral', label: 'Zentral' }
    ];
    return html`<div class="wrap page stack">
      <div ref=${tabsRef}><${Seg} cls="tabs" label="Admin-Bereich" value=${tab} options=${opts} onChange=${v => A.setAdminTab(v)} /></div>
      ${tab === 'heute' ? html`<${Heute} s=${s} />` : tab === 'meldungen' ? html`<${Meldungen} s=${s} />` : tab === 'abrechnung' && V.Abrechnung ? html`<${V.Abrechnung} s=${s} />` : tab === 'fahrer' && V.Fahrer ? html`<${V.Fahrer} s=${s} />` : tab === 'kartei' ? html`<${Kartei} s=${s} admin=${true} />` : tab === 'produkte' ? html`<${V.ProductGrid} s=${s} admin=${true} />` : html`<${Zentral} s=${s} />`}
      <button type="button" class="btn small quiet block" id="admin-logout" onClick=${() => A.adminLock()}><${Icon} n="x" size=${22} />Abmelden</button>
    </div>`;
  }

  Object.assign(V, { Admin, Kartei, Meldungen, Zentral });
})(typeof window !== 'undefined' ? window : globalThis);
