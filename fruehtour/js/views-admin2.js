(function (root) {
  // Admin 1 (PLAN 11): Fahrer, Einteilung, Listen hochladen, Übergabe, Reklamationen, Abrechnung. Admin-Bereich bleibt deutsch (kein tr()).
  const App = root.App = root.App || {};
  const { html, useState, useEffect } = App.lib;
  const U = App.ui;
  const { Icon, Chip, Note, Field, Seg, Sheet } = U;
  const V = App.views = App.views || {};
  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) });
  const SEL = new Proxy({}, { get: (_, k) => (...a) => App.sel[k](...a) });
  const M = () => App.model;
  const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const money = n => M().fmtMoney(typeof n === 'number' ? n : 0);
  const hm = ts => ts ? U.fmtTime(ts) : '';
  const todayISO = () => M().todayISO();
  const tourName = (s, key) => { const t = s.tourList && s.tourList.list.find(x => x.key === key); return t ? t.name : key; };

  // ---------- kleine Bausteine ----------
  // Schalter (an/aus) als Knopf mit role="switch"
  function Switch({ id, on, onChange, label, sub, disabled }) {
    return html`<button type="button" id=${id} role="switch" aria-checked=${on ? 'true' : 'false'} class="sw" disabled=${!!disabled} onClick=${() => onChange(!on)}>
      <span class="grow"><span class="swl">${label}</span>${sub ? html`<span class="sws">${sub}</span>` : null}</span><i class="swk" aria-hidden="true"></i></button>`;
  }
  function DriverSelect({ id, team, value, onChange, noneLabel, label }) {
    const list = (team && team.list) || [];
    return html`<select class="select" id=${id} aria-label=${label || 'Fahrer'} value=${value || ''} onChange=${e => onChange(e.target.value)}>
      <option value="">${noneLabel || 'keiner'}</option>
      ${list.filter(f => f.active || f.id === value).map(f => html`<option key=${f.id} value=${f.id}>${f.name}${f.active ? '' : ' (inaktiv)'}</option>`)}</select>`;
  }
  const digits = p => { const t = String(p || '').trim(); const d = t.replace(/\D/g, ''); return /^00/.test(t) ? d.slice(2) : d; };
  const telHref = p => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
  const waHref = (p, text) => 'https://wa.me/' + digits(p) + (text ? '?text=' + encodeURIComponent(text) : '');
  async function copyText(text) {
    try { if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) { await root.navigator.clipboard.writeText(text); return true; } } catch (e) { /* weiter */ }
    try {
      const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;left:-1000px;top:0';
      document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return !!ok;
    } catch (e) { return false; }
  }
  const FAIL = {
    busy: 'Gerade ist jemand anderer dran. Versuch es gleich nochmal.', refused: 'Hier darf nicht zentral gespeichert werden.', forbidden: 'Das dürfen nur Admins.',
    gone: 'Das gibt es nicht mehr.', state: 'Das geht in diesem Stand nicht.', closed: 'Der Monat ist abgeschlossen. Erst wieder öffnen.', demo: 'In der Führung wird nichts gespeichert.',
    invalid: 'Die Eingabe passt nicht.', no_fahrer: 'Diesen Fahrer gibt es nicht oder er ist nicht aktiv.', too_big: 'Das Dokument wird zu groß.'
  };
  const failText = r => FAIL[r && r.reason] || 'Das hat nicht geklappt.';
  function say(r, okText) { U.toast(r && r.ok ? okText : failText(r), r && r.ok ? {} : { bad: true }); return !!(r && r.ok); }
  const REASON_EXC = { urlaub: 'Urlaub', krank: 'Krank', vertretung: 'Vertretung', sonstiges: 'Sonstiges' };
  const REASON_HV = { krank: 'krank', urlaub: 'Urlaub', verschlafen: 'verschlafen', sonstiges: 'sonstiges' };

  // ===================================================================== Heute: Listen hochladen
  const UP_REASON = {
    no_tour: 'In der Datei wurde keine Tour mit Stopps gefunden.', not_pdf: 'Das ist kein PDF.', write: 'Das Ablegen hat nicht geklappt.',
    forbidden: 'Dazu fehlt die Berechtigung.', too_big: 'Die Liste ist zu groß zum Ablegen.'
  };
  function UploadResult({ r }) {
    const [open, setOpen] = useState(false);
    const probs = r.problems || [];
    let chip;
    if (!r.ok) chip = html`<${Chip} tone="bad" icon="alert">nicht gelesen</${Chip}>`;
    else if (probs.length) chip = html`<${Chip} tone="warn" icon="alert">${r.replaced ? 'ersetzt' : 'abgelegt'}, mit ${probs.length === 1 ? '1 Hinweis' : probs.length + ' Hinweisen'}</${Chip}>`;
    else chip = html`<${Chip} tone="ok" icon="check">${r.replaced ? 'ersetzt' : 'abgelegt'}</${Chip}>`;
    return html`<li class="upres" data-ok=${r.ok ? '1' : '0'}>
      <div class="row top"><div class="grow"><div class="upname">${r.name}</div>
        ${r.ok ? html`<div class="muted" style="font-size:16px">${[r.title, U.fmtDate(r.date), U.plural(r.stops, 'Stopp', 'Stopps'), r.pieces + ' Stück'].filter(Boolean).join(' · ')}</div>`
          : html`<div style="font-size:16px;color:var(--bad)">${UP_REASON[r.reason] || 'Das hat nicht geklappt.'}</div>`}</div>${chip}</div>
      ${probs.length ? html`<button type="button" class="btn small quiet" data-act="up-probs" aria-expanded=${open ? 'true' : 'false'} onClick=${() => setOpen(!open)}><${Icon} n=${open ? 'chevU' : 'chevD'} size=${22} />${open ? 'Hinweise ausblenden' : 'Hinweise ansehen'}</button>` : null}
      ${open ? html`<ul class="upprobs">${probs.map((p, i) => html`<li key=${i}>${p}</li>`)}</ul>` : null}</li>`;
  }
  function ListUpload({ s }) {
    const [busy, setBusy] = useState(false);
    const [results, setResults] = useState(null);
    const can = SEL.mayWrite(s) && !!(s.caps && s.caps.isAdmin);
    const onFiles = async e => {
      const files = Array.from(e.target.files || []); e.target.value = '';
      if (!files.length || busy) return;
      setBusy(true); setResults(null);
      try { setResults(await A.uploadLists(files)); }
      catch (err) { setResults(files.map(f => ({ name: f.name, ok: false, problems: [], reason: 'write' }))); }
      finally { setBusy(false); }
    };
    return html`<section class="stack-s" id="adm-upload" aria-label="Listen hochladen">
      <label class=${'btn filebtn block' + (can && !busy ? '' : ' is-off')} aria-disabled=${can && !busy ? 'false' : 'true'}><${Icon} n="file" />${busy ? 'Listen werden gelesen …' : 'Listen hochladen'}
        <input type="file" id="adm-list-file" accept="application/pdf" multiple disabled=${!can || busy} onChange=${onFiles} /></label>
      ${results ? html`<div class="stack-s" id="adm-upload-result"><ul class="uplist">${results.map((r, i) => html`<${UploadResult} key=${i} r=${r} />`)}</ul>
        <button type="button" class="btn small quiet" data-act="up-hide" onClick=${() => setResults(null)}>Ergebnis ausblenden</button></div>` : null}
      ${!results ? html`<p class="hint" style="margin-top:0">Die PDFs der Ausfahrlisten, alle auf einmal. Springer und Notdienst haben die Liste dann sofort.</p>` : null}</section>`;
  }

  // ===================================================================== Heute: Soll-Fahrer ändern, Übergabe
  function ExceptionSheet({ close, date, tourKey }) {
    const s = App.useStore();
    const p = SEL.plan(s, date)[tourKey] || null;
    const exc = p && p.source === 'einteilung';
    const [driver, setDriver] = useState(p ? p.fahrerId : '');
    const [reason, setReason] = useState(exc ? p.reason : 'krank');
    const [note, setNote] = useState(exc ? p.note : '');
    const [busy, setBusy] = useState(false);
    const go = async fn => {
      if (busy) return; setBusy(true);
      try { const ok = await fn(); U.toast(ok ? 'Gespeichert' : 'Das hat nicht geklappt.', ok ? {} : { bad: true }); if (ok) close(); } finally { setBusy(false); }
    };
    return html`<${Sheet} title=${'Fahrer ändern · ' + tourName(s, tourKey)} onClose=${close}
      foot=${html`${exc ? html`<button type="button" class="btn" id="adm-exc-remove" disabled=${busy} onClick=${() => go(() => A.setException(date, tourKey, null))}>Ausnahme entfernen</button>` : html`<button type="button" class="btn" onClick=${close}>Abbrechen</button>`}
        <button type="button" class="btn primary" id="adm-exc-save" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy} onClick=${() => go(() => A.setException(date, tourKey, { driver, reason, note: note.trim() }))}>Speichern</button>`}>
      <div class="stack-s">
        <p class="muted" style="margin:0">Nur für ${U.fmtDate(date)}. Der Stammfahrer der Tour bleibt unverändert.</p>
        <${Field} id="adm-exc-driver" label="Wer fährt?"><${DriverSelect} id="adm-exc-driver" team=${s.team} value=${driver} onChange=${setDriver} noneLabel="keiner" /></${Field}>
        <div class="field"><span class="lbl">Grund</span><${Seg} cls="compact" label="Grund" value=${reason} onChange=${setReason} options=${Object.keys(REASON_EXC).map(k => ({ value: k, label: REASON_EXC[k] }))} /></div>
        <${Field} id="adm-exc-note" label="Notiz (optional)"><input class="input" id="adm-exc-note" maxlength="200" value=${note} onInput=${e => setNote(e.target.value)} /></${Field}>
      </div></${Sheet}>`;
  }
  function AssignSheet({ close, date, tourKey }) {
    const s = App.useStore();
    const plan = SEL.plan(s, date);
    const has = {}; Object.keys(plan).forEach(k => { if (k !== tourKey && plan[k].fahrerId) has[plan[k].fahrerId] = tourName(s, k); });
    const own = plan[tourKey] ? plan[tourKey].fahrerId : '';
    const list = ((s.team && s.team.list) || []).filter(f => f.active).map(f => ({ f, tour: has[f.id] || '', own: f.id === own }))
      .sort((a, b) => ((a.own ? 4 : 0) + (a.tour ? 2 : 0) + (a.f.role === 'springer' ? 0 : 1)) - ((b.own ? 4 : 0) + (b.tour ? 2 : 0) + (b.f.role === 'springer' ? 0 : 1)));
    const [busy, setBusy] = useState(false);
    const pick = async f => {
      if (busy) return; setBusy(true);
      try { const r = await A.assignTour(date, tourKey, f.id); if (say(r, 'Vergeben an ' + f.name)) close(); } finally { setBusy(false); }
    };
    return html`<${Sheet} title=${'Vergeben an … · ' + tourName(s, tourKey)} onClose=${close}>
      <div class="stack-s">
        <p class="muted" style="margin:0">${U.fmtDate(date)}. Springer und Fahrer ohne eigene Tour an diesem Tag stehen oben.</p>
        ${list.length ? html`<ul class="list" id="adm-assign-list">${list.map(({ f, tour, own: o }) => html`<li key=${f.id}><button type="button" class="item" data-act="assign" data-id=${f.id} disabled=${busy} onClick=${() => pick(f)}>
          <span class="grow"><span class="t" style="display:block">${f.name}</span>
            <span class="row wrapr" style="gap:6px;margin-top:4px">${f.role === 'springer' ? html`<${Chip} tone="info">Springer</${Chip}>` : null}${o ? html`<${Chip} tone="warn">Soll-Fahrer dieser Tour</${Chip}>` : tour ? html`<${Chip}>fährt ${tour}</${Chip}>` : html`<${Chip} tone="ok">ohne Tour</${Chip}>`}${f.uid ? null : html`<${Chip}>kein Konto</${Chip}>`}</span></span><${Icon} n="chevR" /></button></li>`)}</ul>`
          : html`<${Note} icon="info">Es gibt noch keine aktiven Fahrer. Lege sie im Reiter „Fahrer“ an.</${Note}>`}
      </div></${Sheet}>`;
  }
  function hvText(h) {
    const t = hm(h.takenAt || h.updatedAt);
    if (h.state === 'vergeben') {
      const last = (h.log || []).slice(-1)[0];
      return (last && /^vergeben an/.test(last.what) ? 'vergeben an ' : 'übernommen von ') + (h.toName || '?') + (t ? ' um ' + t : '');
    }
    if (h.state === 'ausgeschrieben') return 'ausgeschrieben seit ' + (hm(h.updatedAt || h.createdAt) || '–') + (h.auto ? ' (automatisch)' : '');
    return 'abgegeben' + (REASON_HV[h.reason] ? ' (' + REASON_HV[h.reason] + ')' : '');
  }
  function hvSub(h) {
    const bits = [];
    if (h.cause === 'nicht_erschienen') bits.push('nicht erschienen' + (h.fromName ? ': ' + h.fromName : ''));
    else if (h.fromName) bits.push('von ' + h.fromName);
    if (h.state !== 'offen' && REASON_HV[h.reason]) bits.push(REASON_HV[h.reason]);
    if (h.note) bits.push(h.note);
    return bits.join(' · ');
  }
  // Kennzeichen in der Kopfzeile der Tour: liegt die Liste zentral bereit?
  // „Liste fehlt“ nur, solange der Fahrer noch nicht da ist: wer schon packt oder fährt, hat seine eigene Liste
  function ListChip({ r }) {
    if (r.hasList) return html`<${Chip} tone="ok" icon="file">Liste liegt bereit</${Chip}>`;
    return r.status ? null : html`<${Chip} tone="warn">Liste fehlt</${Chip}>`;
  }
  function TourAdmin({ r, board, s }) {
    const [busy, setBusy] = useState(false);
    const date = board.date, h = r.handover, p = r.plan;
    const team = s.team, hasTeam = !!(team && team.list.length);
    const canEdit = SEL.mayWrite(s) && !!(s.caps && s.caps.isAdmin);
    const run = async (fn, okText) => {
      if (busy) return; setBusy(true);
      try { say(await fn(), okText); } finally { setBusy(false); }
    };
    const offer = () => run(() => A.offerTour(date, r.key), 'Ausgeschrieben');
    const assign = () => U.showSheet(AssignSheet, { date, tourKey: r.key });
    const take = async () => {
      if (!(await U.confirm({ title: 'Übergabe zurücknehmen?', text: 'Die Übergabe wird gelöscht.' + (p && p.name ? ' ' + p.name + ' fährt die Tour wieder.' : ''), ok: 'Zurücknehmen' }))) return;
      run(() => A.cancelHandover(h.id), 'Zurückgenommen');
    };
    const showNow = r.driverNow && (!p || r.driverNow.fahrerId !== p.fahrerId);
    const canOffer = canEdit && !h && r.expected && !r.status && date >= todayISO();
    const exc = p && p.source === 'einteilung';
    const wa = r.phone ? waHref(r.phone) : '';
    return html`<div class="tadm stack-s">
      ${p || r.expected ? html`<div class="plan-line"><span class="grow"><span class="muted">Fahrer: </span><b class=${p && p.fahrerId ? '' : 'muted'}>${p && p.fahrerId ? p.name : 'keiner eingeteilt'}</b>${exc ? html` <${Chip} tone="warn">Ausnahme: ${REASON_EXC[p.reason] || p.reason}</${Chip}>` : null}</span>
        ${hasTeam && canEdit && (p || r.expected) ? html`<button type="button" class="btn small quiet" data-act="plan-edit" onClick=${() => U.showSheet(ExceptionSheet, { date, tourKey: r.key })}>Ändern</button>` : null}</div>` : null}
      ${exc && p.note ? html`<div class="muted" style="font-size:16px">${p.note}</div>` : null}
      ${showNow ? html`<div class="plan-now" data-act="driver-now">fährt: <b>${r.driverNow.name}</b>${p && p.name ? ' (statt ' + p.name + ')' : ''}</div>` : null}
      ${r.phone ? html`<div class="row wrapr" style="gap:8px"><a class="btn small grow" data-act="call" href=${telHref(r.phone)}><${Icon} n="phone" size=${22} />Anrufen</a>
        <a class="btn small grow" data-act="wa" href=${wa} target="_blank" rel="noopener"><${Icon} n="msg" size=${22} />WhatsApp</a></div>` : null}
      ${h ? html`<div class=${'hv st-' + h.state} data-handover=${h.state}>
        <div class="hv-t">${hvText(h)}</div>${hvSub(h) ? html`<div class="muted" style="font-size:16px">${hvSub(h)}</div>` : null}
        ${canEdit ? html`<div class="row wrapr" style="gap:8px;margin-top:8px">
          ${h.state === 'offen' ? html`<button type="button" class="btn small grow" data-act="offer" disabled=${busy} onClick=${offer}>Ausschreiben</button>` : null}
          <button type="button" class="btn small grow" data-act="assign-open" disabled=${busy} onClick=${assign}>${h.state === 'vergeben' ? 'Neu vergeben …' : 'Vergeben an …'}</button>
          <button type="button" class="btn small grow" data-act="hv-cancel" disabled=${busy} onClick=${take}>Zurücknehmen</button></div>
          <div class="stack-s" style="margin-top:8px">
            <${Switch} id=${'adm-pen-' + r.key} on=${h.penalty} disabled=${busy} label="Notdienst-Pauschale" sub=${h.from ? 'Abzug bei ' + (h.fromName || 'dem Verursacher') : 'kein Verursacher bekannt'} onChange=${v => run(() => A.setHandover(h.id, { penalty: v }), v ? 'Pauschale gesetzt' : 'Pauschale entfernt')} />
            <${Switch} id=${'adm-bon-' + r.key} on=${h.bonus} disabled=${busy} label="Zuschlag" sub="für den Übernehmer" onChange=${v => run(() => A.setHandover(h.id, { bonus: v }), v ? 'Zuschlag gesetzt' : 'Zuschlag entfernt')} /></div>` : null}</div>`
        : canOffer ? html`<div class="row wrapr" style="gap:8px">
          <button type="button" class=${'btn small grow' + (r.late ? ' go' : '')} data-act="offer" disabled=${busy} onClick=${offer}>Ausschreiben</button>
          <button type="button" class="btn small grow" data-act="assign-open" disabled=${busy} onClick=${assign}>Vergeben an …</button></div>` : null}
      ${r.hasList && canEdit ? html`<button type="button" class="btn small quiet" data-act="list-remove" onClick=${async () => {
        if (await U.confirm({ title: 'Liste entfernen?', text: 'Die zentrale Liste von ' + r.name + ' am ' + U.fmtDate(date) + ' wird gelöscht.', ok: 'Entfernen', danger: true })) run(async () => ({ ok: await A.removeList(date + '_' + r.key) }), 'Liste entfernt');
      }}><${Icon} n="trash" size=${22} />Liste entfernen</button>` : null}
    </div>`;
  }

  // ===================================================================== Heute: Tour bearbeiten
  // Liest immer frisch aus dem Zustand: die Zeile kann sich ändern, während das Blatt offen ist.
  function TourEditSheet({ close, date, tourKey }) {
    const s = App.useStore();
    const list = (s.tourList && s.tourList.list) || [];
    const entry = list.find(t => t.key === tourKey) || null;
    const status = (s.dayStatus || []).find(x => x.tourKey === tourKey && (!x.date || x.date === date)) || null;
    const [name, setName] = useState(() => entry ? entry.name : '');
    const [days, setDays] = useState(() => entry ? entry.days.slice() : []);
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const title = entry ? entry.name : (status && status.title) || tourKey;
    const newKey = M().normKey(name.trim()).slice(0, 80);
    const renamed = !!entry && name.trim() !== entry.name;
    const guard = async fn => { if (busy) return; setBusy(true); try { await fn(); } finally { setBusy(false); } };
    const toggle = d => { setDays(days.indexOf(d) >= 0 ? days.filter(x => x !== d) : days.concat([d])); setErr(''); };
    const push = async (next, okText) => {
      const ok = await A.saveTourList({ list: next });
      U.toast(ok ? okText : 'Nur auf diesem Gerät gespeichert', ok ? {} : { bad: true });
      if (ok) close();
    };
    const save = () => guard(async () => {
      const nm = name.trim();
      if (!nm || !newKey) { setErr('Bitte einen Namen eintragen.'); return; }
      if (list.some(t => t.key !== entry.key && t.key === newKey)) { setErr('Eine Tour mit diesem Namen gibt es schon.'); return; }
      const next = list.map(t => t.key === entry.key ? Object.assign({}, t, { name: nm, days: days.slice(), driver: t.driver || {} }) : t);
      await push(next, 'Gespeichert');
    });
    const removeTour = () => guard(async () => {
      if (!(await U.confirm({ title: 'Tour entfernen?', text: 'Die Tour verschwindet aus der Liste und aus der Einteilung. Tagesstände und Abrechnung bleiben.', ok: 'Entfernen', danger: true }))) return;
      await push(list.filter(t => t.key !== entry.key), 'Entfernt');
    });
    const addToList = () => guard(async () => {
      const ok = await A.addTourToList(title);
      U.toast(ok ? 'In die Liste aufgenommen' : 'Nur auf diesem Gerät gespeichert', ok ? {} : { bad: true });
    });
    const delStatus = () => guard(async () => {
      if (!(await U.confirm({ title: 'Tagesstand löschen?', text: 'Der Eintrag von ' + (status.by || 'ohne Namen') + ' für diesen Tag wird gelöscht. Hat der Fahrer die Tour noch auf dem Handy, erscheint sie beim nächsten Schritt wieder.', ok: 'Löschen', danger: true }))) return;
      const ok = await A.removeStatus(date, tourKey);
      U.toast(ok ? 'Tagesstand gelöscht' : 'Das hat nicht geklappt.', ok ? {} : { bad: true });
      if (ok) close();
    });
    const PH = { da: 'eingecheckt', packt: 'beim Packen', unterwegs: 'unterwegs', fertig: 'fertig' };
    const dm = date.slice(8, 10) + '.' + date.slice(5, 7) + '.';
    return html`<${Sheet} title=${'Tour bearbeiten · ' + title} onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>Schließen</button>${entry ? html`<button type="button" class="btn primary" id="te-save" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy} onClick=${save}>Speichern</button>` : null}`}>
      <div class="stack">
        ${entry ? html`<section class="stack-s">
          <${Field} id="te-name" label="Name" hint=${err ? html`<span role="alert" style="color:var(--bad);font-weight:600">${err}</span>` : 'Der Name muss so heißen wie die Tour im Kopf der Ausfahrliste.'}><input class="input" id="te-name" maxlength="60" autocomplete="off" value=${name} onInput=${e => { setName(e.target.value); setErr(''); }} /></${Field}>
          ${renamed ? html`<p class="hint" id="te-rename-hint" style="margin:0">Nach dem Umbenennen gilt die Tour als neue Tour: Einteilung und Tagesstände unter dem alten Namen bleiben beim alten Namen.</p>` : null}
          <div class="field"><span class="lbl">Wochentage</span>
            <div class="days" role="group" aria-label="Fahrtage">${DAY_ORDER.map(d => html`<button type="button" key=${d} aria-pressed=${days.indexOf(d) >= 0 ? 'true' : 'false'} data-day=${d} onClick=${() => toggle(d)}>${WD[d]}</button>`)}</div></div>
          <button type="button" class="btn small danger block" id="te-remove" disabled=${busy} onClick=${removeTour}><${Icon} n="trash" size=${22} />Aus der Liste entfernen</button>
        </section>` : html`<section class="stack-s"><${Chip} tone="warn">nicht in der Liste</${Chip}>
          <button type="button" class="btn small block" id="te-add" data-act="add-tour" disabled=${busy} onClick=${addToList}><${Icon} n="plus" size=${22} />In die Liste aufnehmen</button></section>`}
        ${status ? html`<section class="stack-s"><h3 class="h3">Tagesstand am ${dm}</h3>
          <div class="tdrv"><span class=${'tdn' + (status.by ? '' : ' muted')}>${status.by || 'ohne Namen'}</span><span class="muted">${PH[status.phase] || status.phase}</span></div>
          <button type="button" class="btn small danger block" id="te-status-del" disabled=${busy} onClick=${delStatus}><${Icon} n="trash" size=${22} />Tagesstand löschen</button></section>` : null}
      </div></${Sheet}>`;
  }

  // ===================================================================== Fahrer
  function DriverSheet({ close, fahrerId }) {
    const s = App.useStore();
    const team = s.team || { list: [] };
    const cur = fahrerId ? team.list.find(f => f.id === fahrerId) : null;
    const [f, setF] = useState(() => ({ name: cur ? cur.name : '', role: cur ? cur.role : 'stamm', phone: cur ? ((s.phones || {})[cur.id] || '') : '', pp: cur ? U.moneyIn(((s.rates || {})[cur.id] || {}).perPiece) : '', min: cur ? U.moneyIn(((s.rates || {})[cur.id] || {}).minPerTour) : '', active: cur ? cur.active : true, fee: cur ? cur.fee : true }));
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const set = (k, v) => { setF(Object.assign({}, f, { [k]: v })); setErr(''); };
    const central = (s.central && s.central.pay) || {};
    const write = async (entry, phone, rate) => {
      const list = cur ? team.list.map(x => x.id === entry.id ? entry : x) : team.list.concat([entry]);
      const phones = Object.assign({}, s.phones || {}); if (phone != null) phones[entry.id] = phone;
      const p = { list, phones };
      if (rate !== undefined) { p.rates = { [entry.id]: rate }; p.mirror = [entry.id]; }
      return A.saveTeam(p);
    };
    const save = async () => {
      const name = f.name.trim();
      if (!name) { setErr('Bitte einen Namen eintragen.'); return; }
      if (!cur && team.list.length >= 60) { setErr('Mehr als 60 Fahrer gehen nicht.'); return; }
      const pp = M().parseMoney(f.pp), mn = M().parseMoney(f.min);
      if ((f.pp.trim() && (pp == null || pp < 0)) || (f.min.trim() && (mn == null || mn < 0))) { setErr('Bitte einen gültigen Betrag eintragen, z. B. 0,50.'); return; }
      if (busy) return; setBusy(true);
      try {
        const ok = await write({ id: cur ? cur.id : M().uid('f'), name, role: f.role, active: f.active, uid: cur ? cur.uid : '', fee: f.fee }, f.phone.trim(), { perPiece: pp, minPerTour: mn });
        U.toast(ok ? 'Gespeichert' : 'Das hat nicht geklappt.', ok ? {} : { bad: true });
        if (ok) close();
      } finally { setBusy(false); }
    };
    const unlink = async () => {
      if (!(await U.confirm({ title: 'Verknüpfung lösen?', text: cur.name + ' ist dann nicht mehr mit einem Konto verbunden und muss sich neu zuordnen.', ok: 'Lösen', danger: true }))) return;
      const ok = await write(Object.assign({}, cur, { uid: '' }), null);
      U.toast(ok ? 'Verknüpfung gelöst' : 'Das hat nicht geklappt.', ok ? {} : { bad: true });
      if (ok) close();
    };
    return html`<${Sheet} title=${cur ? cur.name : 'Fahrer hinzufügen'} onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>Abbrechen</button><button type="button" class="btn primary" id="adm-driver-save" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy} onClick=${save}>Speichern</button>`}>
      <div class="stack-s">
        <${Field} id="adm-driver-name" label="Name" hint=${err ? html`<span role="alert" style="color:var(--bad);font-weight:600">${err}</span>` : null}><input class="input" id="adm-driver-name" maxlength="60" autocomplete="off" value=${f.name} onInput=${e => set('name', e.target.value)} /></${Field}>
        <div class="field"><span class="lbl">Rolle</span><${Seg} label="Rolle" value=${f.role} onChange=${v => set('role', v)} options=${[{ value: 'stamm', label: 'Stammfahrer' }, { value: 'springer', label: 'Springer' }]} /></div>
        <${Field} id="adm-driver-phone" label="Telefon (nur für Admins sichtbar)"><input class="input" id="adm-driver-phone" inputmode="tel" autocomplete="off" placeholder="z. B. +43 660 0000001" value=${f.phone} onInput=${e => set('phone', e.target.value)} /></${Field}>
        <div class="row top"><div class="grow"><${Field} id="adm-driver-pp" label="Eigener Satz je Stück (€)"><input class="input" id="adm-driver-pp" inputmode="decimal" autocomplete="off" placeholder=${central.perPiece != null ? 'zentral: ' + U.moneyIn(central.perPiece) : 'z. B. 0,50'} value=${f.pp} onInput=${e => set('pp', e.target.value)} /></${Field}></div>
          <div class="grow"><${Field} id="adm-driver-min" label="Eigener Mindestbetrag je Tour (€)"><input class="input" id="adm-driver-min" inputmode="decimal" autocomplete="off" placeholder=${central.minPerTour != null ? 'zentral: ' + U.moneyIn(central.minPerTour) : 'z. B. 40'} value=${f.min} onInput=${e => set('min', e.target.value)} /></${Field}></div></div>
        <p class="hint" style="margin:0">Leer gelassen gilt die zentrale Vorgabe aus „Zentral“.</p>
        <${Switch} id="adm-driver-active" on=${f.active} onChange=${v => set('active', v)} label="Aktiv" sub="Nur aktive Fahrer stehen zur Auswahl." />
        <${Switch} id="adm-driver-fee" on=${f.fee} onChange=${v => set('fee', v)} label="Softwaregebühr abziehen" sub="Einmal im Monat, wenn der Fahrer mindestens eine Tour hatte." />
        ${cur ? html`<div class="stack-s"><div class="row wrapr" style="gap:6px">${cur.uid ? html`<${Chip} tone="ok" icon="check">mit Konto verknüpft</${Chip}>` : html`<${Chip}>noch kein Konto</${Chip}>`}</div>
          ${cur.uid ? html`<button type="button" class="btn small block" id="adm-driver-unlink" onClick=${unlink}><${Icon} n="x" size=${22} />Verknüpfung lösen</button>` : html`<p class="hint" style="margin:0">Das Konto wird verknüpft, sobald der Fahrer am Start „Wer bist du?“ antippt und du es hier bestätigst.</p>`}</div>` : null}
      </div></${Sheet}>`;
  }
  function Claims({ s }) {
    const [busy, setBusy] = useState('');
    const list = s.claims || [];
    if (!list.length) return null;
    const go = async (c, yes) => {
      if (busy) return; setBusy(c.uid);
      try {
        const ok = yes ? await A.confirmClaim(c.uid, c.fahrerId) : await A.rejectClaim(c.uid);
        U.toast(ok ? (yes ? 'Bestätigt' : 'Abgelehnt') : 'Das hat nicht geklappt.', ok ? {} : { bad: true });
      } finally { setBusy(''); }
    };
    return html`<section class="stack-s" id="adm-claims"><h3 class="h3">Anfragen</h3>
      ${list.map(c => { const fn = SEL.fahrerName(s, c.fahrerId); return html`<div class="panel stack-s" key=${c.uid} data-uid=${c.uid}>
        <div>Konto ‚${c.name || 'ohne Namen'}‘ möchte ‚${fn || 'unbekannt'}‘ sein</div>
        <div class="row"><button type="button" class="btn grow" data-act="claim-no" disabled=${!!busy} onClick=${() => go(c, false)}>Ablehnen</button>
          <button type="button" class="btn primary grow" style=${{ minHeight: '52px', fontSize: '20px' }} data-act="claim-yes" disabled=${!!busy || !fn} onClick=${() => go(c, true)}>Bestätigen</button></div></div>`; })}</section>`;
  }
  const toAsg = tl => { const o = {}; ((tl && tl.list) || []).forEach(t => { o[t.key] = Object.assign({}, t.driver || {}); }); return o; };
  function Einteilung({ s }) {
    const tl = s.tourList, team = s.team;
    const [asg, setAsg] = useState(() => toAsg(tl));
    const [busy, setBusy] = useState(false);
    const stamp = (tl ? tl.updatedAt : 0) + ':' + ((tl && tl.list) || []).length;
    useEffect(() => { setAsg(toAsg(tl)); }, [stamp]);
    if (!tl || !tl.list.length) return html`<section class="stack-s"><h3 class="h3">Einteilung</h3><${Note} icon="info">Lege zuerst unter „Zentral“ Touren an. Dann teilst du hier die Fahrer ein.
      <div style="margin-top:10px"><button type="button" class="btn small" onClick=${() => A.setAdminTab('zentral')}>Zu „Zentral“</button></div></${Note}></section>`;
    const setDrv = (key, d, v) => setAsg(Object.assign({}, asg, { [key]: Object.assign({}, asg[key], { [d]: v }) }));
    const save = async () => {
      if (busy) return; setBusy(true);
      try {
        const list = tl.list.map(t => { const o = {}; t.days.forEach(d => { const v = (asg[t.key] || {})[d]; if (v) o[d] = v; }); return { name: t.name, days: t.days, driver: o }; });
        const ok = await A.saveTourList({ list });
        U.toast(ok ? 'Einteilung gespeichert' : 'Das hat nicht geklappt.', ok ? {} : { bad: true });
      } finally { setBusy(false); }
    };
    return html`<section class="stack-s" id="adm-einteilung"><h3 class="h3">Einteilung</h3>
      <p class="hint" style="margin-top:0">Wer fährt welche Tour an welchem Wochentag. Ausnahmen für einzelne Tage (Urlaub, krank) stellst du unter „Heute“ ein: Tag wählen, bei der Tour auf „Ändern“.</p>
      ${!team || !team.list.length ? html`<${Note} icon="info">Lege zuerst Fahrer an, dann kannst du sie einteilen.</${Note}>` : null}
      ${tl.list.map(t => html`<div class="panel stack-s" key=${t.key} data-tour=${t.key}><h4 class="h4">${t.name}</h4>
        ${DAY_ORDER.filter(d => t.days.indexOf(d) >= 0).map(d => html`<div class="row" key=${d}><span class="wdl">${WD[d]}</span>
          <div class="grow"><${DriverSelect} id=${'adm-asg-' + t.key + '-' + d} label=${t.name + ', ' + WD[d]} team=${team} value=${(asg[t.key] || {})[d] || ''} onChange=${v => setDrv(t.key, d, v)} /></div></div>`)}
        ${!t.days.length ? html`<p class="muted" style="margin:0">Diese Tour fährt an keinem Tag.</p>` : null}</div>`)}
      <button type="button" class="btn block" id="adm-asg-save" disabled=${busy || !SEL.mayWrite(s)} onClick=${save}>Einteilung speichern</button></section>`;
  }
  function Fahrer({ s }) {
    const team = s.team, list = (team && team.list) || [], phones = s.phones || {};
    const write = SEL.mayWrite(s) && !!(s.caps && s.caps.isAdmin);
    return html`<div class="stack" id="adm-fahrer">
      ${!write ? html`<${Note} tone="warn" icon="alert">Zentral speichern geht gerade nicht. Fahrer und Einteilung lassen sich nur mit Schreibrecht ändern.</${Note}>` : null}
      <${Claims} s=${s} />
      <section class="stack-s"><h3 class="h3">Fahrer</h3>
        ${list.length ? html`<ul class="list" id="adm-driver-list">${list.map(f => html`<li key=${f.id}><button type="button" class="item" data-act="driver-edit" data-id=${f.id} onClick=${() => U.showSheet(DriverSheet, { fahrerId: f.id })}>
          <span class="grow"><span class="t" style="display:block">${f.name}</span>
            ${phones[f.id] ? html`<span class="s" style="display:block">${phones[f.id]}</span>` : null}
            <span class="row wrapr" style="gap:6px;margin-top:4px"><${Chip} tone=${f.role === 'springer' ? 'info' : ''}>${f.role === 'springer' ? 'Springer' : 'Stamm'}</${Chip}>
              ${f.uid ? html`<${Chip} tone="ok" icon="check">verknüpft</${Chip}>` : html`<${Chip}>kein Konto</${Chip}>`}
              ${(s.rates || {})[f.id] ? html`<${Chip} tone="info">eigener Satz</${Chip}>` : null}${f.active ? null : html`<${Chip} tone="warn">inaktiv</${Chip}>`}${f.fee ? null : html`<${Chip} tone="info">ohne Softwaregebühr</${Chip}>`}</span></span><${Icon} n="edit" /></button></li>`)}</ul>`
          : html`<p class="muted">Noch keine Fahrer. Lege sie an, dann kannst du sie einteilen und abrechnen.</p>`}
        <button type="button" class="btn block" id="adm-driver-add" disabled=${!write} onClick=${() => U.showSheet(DriverSheet, { fahrerId: '' })}><${Icon} n="plus" />Fahrer hinzufügen</button></section>
      <hr class="rule" />
      <${Einteilung} s=${s} /></div>`;
  }

  // ===================================================================== Reklamation erfassen
  const CAUSES = { fahrer: 'Fahrer', baeckerei: 'Bäckerei', sonstiges: 'Sonstiges' };
  const STATES = { klaerung: 'In Klärung', abziehen: 'Abziehen', kein_abzug: 'Kein Abzug' };
  const causeTone = { fahrer: 'warn', baeckerei: 'info', sonstiges: '' };
  const stateTone = { klaerung: 'warn', abziehen: 'bad', kein_abzug: 'ok' };
  // Fahrer zu Datum und Tour: aus dem Monatsbuch (falls geladen), sonst aus dem Soll-Plan
  function guessDriver(s, date, tourKey) {
    if (!M().isISO(date) || !tourKey) return '';
    const book = s.ledger && s.ledger[M().monthOf(date)];
    const row = book && book.days && book.days[date + '_' + tourKey];
    if (row && row.driver) return row.driver;
    const p = SEL.plan(s, date)[tourKey];
    return p ? p.fahrerId : '';
  }
  const stopLabel = x => 'Stopp ' + x.no + ' · ' + [x.address, x.name].filter(Boolean).join(' · ');
  function ComplaintSheet({ close, ym: ymIn, id, prefill }) {
    const s = App.useStore();
    const book = ymIn && s.ledger && s.ledger[ymIn];
    const old = id && book && book.reklamationen && book.reklamationen[id];
    const base = old || prefill || {};
    const closed = !!(book && book.closed);
    const productPrice = name => { const p = s.products && s.products[M().productKey(name)]; return p && typeof p.price === 'number' ? U.moneyIn(p.price) : ''; };
    const [f, setF] = useState(() => {
      const date = base.date || todayISO(), tourKey = base.tourKey || '';
      return { date, tourKey, title: base.title || '', driver: base.driver || guessDriver(s, date, tourKey), stop: base.stop || '', article: base.article || '', qty: base.qty != null ? String(base.qty) : '1',
        price: base.price ? U.moneyIn(base.price) : productPrice(base.article || ''), cause: base.cause || 'fahrer', state: base.state || 'klaerung', note: base.note || '' };
    });
    const [touched, setTouched] = useState({});
    const [free, setFree] = useState(() => {
      const l = (s.lists || {})[(base.date || todayISO()) + '_' + (base.tourKey || '')];
      return !!base.stop && !((l && l.tour && l.tour.stops) || []).some(x => stopLabel(x) === base.stop);
    });
    const [err, setErr] = useState('');
    const [busy, setBusy] = useState(false);
    const tours = ((s.tourList && s.tourList.list) || []).map(t => ({ key: t.key, name: t.name }));
    if (f.tourKey && !tours.some(t => t.key === f.tourKey)) tours.push({ key: f.tourKey, name: f.title || f.tourKey });
    const lst = f.tourKey && s.lists && s.lists[f.date + '_' + f.tourKey];
    const stops = (lst && lst.tour && lst.tour.stops) || [];
    const stopIdx = stops.findIndex(x => stopLabel(x) === f.stop);
    const items = stopIdx >= 0 ? stops[stopIdx].items.map(i => i.name) : [];
    const arts = Array.from(new Set(items.concat(SEL.productList(s).map(p => p.name))));
    const set = (patch, mark) => {
      const next = Object.assign({}, f, patch);
      if (mark) setTouched(Object.assign({}, touched, { [mark]: true }));
      if (!touched.driver && !('driver' in patch) && ('date' in patch || 'tourKey' in patch)) next.driver = guessDriver(s, next.date, next.tourKey) || next.driver;
      if (!touched.price && 'article' in patch) next.price = productPrice(next.article) || next.price;
      setF(next); setErr('');
    };
    const pickTour = key => { const t = tours.find(x => x.key === key); set({ tourKey: key, title: t ? t.name : '', stop: '' }); setFree(false); };
    const qty = Math.max(0, parseInt(f.qty, 10) || 0), price = M().parseMoney(f.price), amount = price == null ? 0 : M().cents(qty * price);
    const ym = old ? ymIn : M().monthOf(f.date);
    const save = async () => {
      if (!M().isISO(f.date)) { setErr('Bitte ein Datum eintragen.'); return; }
      if (!f.article.trim() && !f.stop.trim()) { setErr('Bitte Artikel oder Kunde eintragen.'); return; }
      if (!qty) { setErr('Bitte eine Menge eintragen.'); return; }
      if (f.price.trim() && price == null) { setErr('Der Preis ist nicht lesbar. Beispiel: 1,20'); return; }
      if (old && M().monthOf(f.date) !== ymIn) { setErr('Das Datum muss im Monat ' + M().monthLabel(ymIn) + ' liegen.'); return; }
      if (busy) return; setBusy(true);
      try {
        const r = await A.saveReklamation(ym, { id: old ? id : undefined, date: f.date, tourKey: f.tourKey, title: f.title, driver: f.driver, stop: f.stop.trim(), article: f.article.trim(), qty, price: price == null ? 0 : price, cause: f.cause, state: f.state, note: f.note.trim() });
        if (say(r, 'Reklamation gespeichert')) close(); else setErr(failText(r));
      } finally { setBusy(false); }
    };
    const del = async () => {
      if (!(await U.confirm({ title: 'Reklamation löschen?', text: 'Sie wird auch aus der Abrechnung entfernt.', ok: 'Löschen', danger: true }))) return;
      if (say(await A.removeReklamation(ymIn, id), 'Gelöscht')) close();
    };
    return html`<${Sheet} title=${old ? 'Reklamation' : 'Reklamation erfassen'} onClose=${close}
      foot=${html`${old && !closed ? html`<button type="button" class="btn danger" data-act="rekl-del" onClick=${del}><${Icon} n="trash" />Löschen</button>` : html`<button type="button" class="btn" onClick=${close}>Abbrechen</button>`}
        <button type="button" class="btn primary" id="adm-rekl-save" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy || closed} onClick=${save}>Speichern</button>`}>
      <div class="stack-s" id="adm-rekl-form">
        ${closed ? html`<${Note} tone="warn" icon="alert">Der Monat ist abgeschlossen. Erst wieder öffnen, dann lässt sich das ändern.</${Note}>` : null}
        <div class="row top wrapr"><div style="flex:1 1 10rem;min-width:10rem"><${Field} id="adm-rekl-date" label="Datum"><input class="input" id="adm-rekl-date" type="date" value=${f.date} onInput=${e => set({ date: e.target.value })} /></${Field}></div>
          <div style="flex:1.2 1 10rem;min-width:10rem"><${Field} id="adm-rekl-tour" label="Tour"><select class="select" id="adm-rekl-tour" value=${f.tourKey} onChange=${e => pickTour(e.target.value)}><option value="">keine</option>${tours.map(t => html`<option key=${t.key} value=${t.key}>${t.name}</option>`)}</select></${Field}></div></div>
        <${Field} id="adm-rekl-driver" label="Fahrer" hint="Aus der Abrechnung bzw. dem Plan vorbelegt."><${DriverSelect} id="adm-rekl-driver" team=${s.team} value=${f.driver} onChange=${v => set({ driver: v }, 'driver')} noneLabel="unbekannt" /></${Field}>
        ${stops.length ? html`<${Field} id="adm-rekl-stopsel" label="Kunde / Stopp"><select class="select" id="adm-rekl-stopsel" value=${free ? 'free' : stopIdx >= 0 ? String(stopIdx) : ''} onChange=${e => { const v = e.target.value; if (v === 'free') { setFree(true); } else { setFree(false); set({ stop: v === '' ? '' : stopLabel(stops[+v]) }); } }}>
          <option value="">bitte wählen</option>${stops.map((x, i) => html`<option key=${i} value=${String(i)}>${stopLabel(x)}</option>`)}<option value="free">anderer Kunde (frei eintragen)</option></select></${Field}>` : null}
        ${!stops.length || free ? html`<${Field} id="adm-rekl-stop" label=${stops.length ? 'Kunde / Stopp (frei)' : 'Kunde / Stopp'}><input class="input" id="adm-rekl-stop" maxlength="160" autocomplete="off" placeholder="z. B. Musterweg 3" value=${f.stop} onInput=${e => set({ stop: e.target.value })} /></${Field}>` : null}
        <${Field} id="adm-rekl-article" label="Artikel"><input class="input" id="adm-rekl-article" list="adm-rekl-arts" maxlength="120" autocomplete="off" placeholder="aus den Produkten wählen oder eintippen" value=${f.article} onInput=${e => set({ article: e.target.value })} />
          <datalist id="adm-rekl-arts">${arts.map(a => html`<option key=${a} value=${a}></option>`)}</datalist></${Field}>
        <div class="row top"><div style="flex:1 1 0;min-width:0"><${Field} id="adm-rekl-qty" label="Menge"><input class="input" id="adm-rekl-qty" inputmode="numeric" value=${f.qty} onInput=${e => set({ qty: e.target.value.replace(/\D/g, '') })} /></${Field}></div>
          <div style="flex:1.4 1 0;min-width:0"><${Field} id="adm-rekl-price" label="Preis je Stück (€)"><input class="input" id="adm-rekl-price" inputmode="decimal" autocomplete="off" placeholder="z. B. 1,20" value=${f.price} onInput=${e => set({ price: e.target.value }, 'price')} /></${Field}></div></div>
        <div class="muted" id="adm-rekl-amount" style="font-size:16px">Wert: ${qty} × ${price == null ? '–' : money(price)} = <b>${money(amount)}</b></div>
        <div class="field"><span class="lbl">Verursacher</span><${Seg} cls="compact" label="Verursacher" value=${f.cause} onChange=${v => set({ cause: v })} options=${Object.keys(CAUSES).map(k => ({ value: k, label: CAUSES[k] }))} /></div>
        <div class="field"><span class="lbl">Status</span><${Seg} cls="compact" label="Status" value=${f.state} onChange=${v => set({ state: v })} options=${Object.keys(STATES).map(k => ({ value: k, label: STATES[k] }))} /></div>
        <p class="hint" style="margin:0">Abgezogen wird nur bei Verursacher „Fahrer“ und Status „Abziehen“, mit dem Wert oben.</p>
        <${Field} id="adm-rekl-note" label="Notiz (optional)"><textarea class="textarea" id="adm-rekl-note" maxlength="300" style="min-height:72px" value=${f.note} onInput=${e => set({ note: e.target.value })}></textarea></${Field}>
        ${err ? html`<${Note} tone="bad" icon="alert">${err}</${Note}>` : null}
      </div></${Sheet}>`;
  }
  // aus einer Meldung „nicht zugestellt“
  function openComplaintFromReport(s, r) {
    const tourKey = M().normKey(r.tour || '').slice(0, 80);
    const drv = M().fahrerByName(s.team, r.by);
    const stop = ['Stopp ' + r.no, [r.label, r.name].filter(Boolean).join(' · ')].filter(Boolean).join(' · ');
    U.showSheet(ComplaintSheet, { prefill: { date: M().isISO(r.date) ? r.date : todayISO(), tourKey, title: r.tour || '', driver: drv ? drv.id : guessDriver(s, r.date, tourKey), stop, note: r.reason || '' } });
  }

  // ===================================================================== Abrechnung
  const shiftMonth = (ym, n) => { const d = new Date(+ym.slice(0, 4), +ym.slice(5, 7) - 1 + n, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const SRC = { status: 'Tagesstand', liste: 'Liste', hand: 'von Hand' };
  function CorrectionSheet({ close, ym, fahrerId, name }) {
    const [amount, setAmount] = useState(''); const [note, setNote] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    const save = async () => {
      const a = M().parseSigned(amount);
      if (a == null || a === 0) { setErr('Bitte einen Betrag eintragen, z. B. -5 oder 10,50.'); return; }
      if (busy) return; setBusy(true);
      try { const r = await A.saveCorrection(ym, { driver: fahrerId, amount: a, note: note.trim() }); if (say(r, 'Korrektur gespeichert')) close(); else setErr(failText(r)); } finally { setBusy(false); }
    };
    return html`<${Sheet} title=${'Korrektur · ' + name} onClose=${close} mid=${true}
      foot=${html`<button type="button" class="btn" onClick=${close}>Abbrechen</button><button type="button" class="btn primary" id="adm-corr-save" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy} onClick=${save}>Speichern</button>`}>
      <div class="stack-s">
        <${Field} id="adm-corr-amount" label="Betrag in € (Gutschrift +, Abzug −)" hint=${err ? html`<span role="alert" style="color:var(--bad);font-weight:600">${err}</span>` : null}><input class="input" id="adm-corr-amount" inputmode="decimal" autocomplete="off" placeholder="z. B. -5 oder 10" value=${amount} onInput=${e => { setAmount(e.target.value); setErr(''); }} /></${Field}>
        <${Field} id="adm-corr-note" label="Grund"><input class="input" id="adm-corr-note" maxlength="300" value=${note} onInput=${e => setNote(e.target.value)} /></${Field}>
      </div></${Sheet}>`;
  }
  function StatementSheet({ close, ym, fahrerId, name }) {
    const s = App.useStore();
    const bill = SEL.billing(s, ym);
    const d = bill.drivers.find(x => fahrerId ? x.fahrerId === fahrerId : (!x.fahrerId && x.name === name));
    const book = s.ledger && s.ledger[ym];
    const closed = !!(bill.closed || (book && book.closed));
    if (!d) return html`<${Sheet} title=${name} onClose=${close}><p class="muted">Für diesen Fahrer gibt es in diesem Monat nichts mehr.</p></${Sheet}>`;
    const text = fahrerId ? SEL.statementText(s, ym, fahrerId) : M().statementText({ drivers: [d], month: ym }, '', ym);
    const subject = 'Abrechnung ' + M().monthLabel(ym);
    const phone = (s.phones || {})[fahrerId] || '';
    const corr = book && book.korrekturen ? Object.keys(book.korrekturen).map(k => book.korrekturen[k]).filter(k => k.driver === fahrerId && fahrerId) : [];
    const rows = [['Vergütung', d.pay], ['Zuschläge', d.bonus], ['Pauschale nicht erschienen', -d.penalties], ['Softwaregebühr', -d.fee], ['Reklamationen', -d.reklamationen], ['Korrekturen', d.korrekturen]].filter(x => x[1]);
    const doCopy = async () => { U.toast(await copyText(text) ? 'Text kopiert' : 'Kopieren geht hier nicht.', {}); };
    return html`<${Sheet} title=${d.name || name} onClose=${close}>
      <div class="stack" id="adm-statement">
        <div class="summary two"><div class="wide"><div class="v" id="adm-stmt-total">${money(d.total)}</div><div class="k">${M().monthLabel(ym)} · ${d.tours === 1 ? '1 Tour' : d.tours + ' Touren'} · ${d.pieces} Stück</div></div></div>
        ${bill.known === false ? html`<${Note} tone="warn" icon="alert">Es ist keine Vergütung je Stück hinterlegt. Die Touren zählen 0 €.</${Note}>` : null}
        ${rows.length ? html`<dl class="kv">${rows.map(([k, v]) => html`<dt key=${k}>${k}</dt><dd>${money(v)}</dd>`)}</dl>` : null}
        <section class="stack-s"><h3 class="h3">Zeilen</h3>
          ${d.lines.length ? html`<ul class="lines">${d.lines.map((l, i) => html`<li key=${i}><span class="ld">${l.date ? U.fmtDateShort(l.date) : ''}</span><span class="lt">${l.text}</span><span class=${'la' + (l.amount < 0 ? ' neg' : '')}>${money(l.amount)}</span></li>`)}</ul>` : html`<p class="muted">Keine Zeilen.</p>`}</section>
        ${corr.length ? html`<section class="stack-s"><h3 class="h3">Korrekturen</h3><ul class="lines">${corr.map(k => html`<li key=${k.id}><span class="lt">${k.note || 'Korrektur'}</span><span class="la">${money(k.amount)}</span>
          ${closed ? null : html`<button type="button" class="ib" aria-label="Korrektur löschen" data-act="corr-del" onClick=${async () => { say(await A.removeCorrection(ym, k.id), 'Gelöscht'); }}><${Icon} n="trash" size=${22} /></button>`}</li>`)}</ul></section>` : null}
        ${!closed && fahrerId && SEL.mayWrite(s) ? html`<button type="button" class="btn block" id="adm-corr-add" onClick=${() => U.showSheet(CorrectionSheet, { ym, fahrerId, name: d.name })}><${Icon} n="plus" />Korrektur hinzufügen</button>` : null}
        <section class="stack-s"><h3 class="h3">Abrechnung senden</h3>
          <button type="button" class="btn block" id="adm-stmt-copy" onClick=${doCopy}><${Icon} n="copy" />Text kopieren</button>
          <a class="btn block" id="adm-stmt-mail" href=${'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(text)}><${Icon} n="mail" />Per E-Mail</a>
          <a class="btn block" id="adm-stmt-wa" href=${waHref(phone, text)} target="_blank" rel="noopener"><${Icon} n="msg" />Per WhatsApp</a>
          <details class="stext"><summary>Text ansehen</summary><pre>${text}</pre></details></section>
      </div></${Sheet}>`;
  }
  function RowSheet({ close, ym, id, prefill }) {
    const s = App.useStore();
    const book = s.ledger && s.ledger[ym];
    const old = id && book && book.days && book.days[id];
    const tours = ((s.tourList && s.tourList.list) || []);
    const [f, setF] = useState(() => ({ date: old ? old.date : (prefill && prefill.date) || (ym === todayISO().slice(0, 7) ? todayISO() : ym + '-01'), tourKey: old ? old.tourKey : (prefill && prefill.tourKey) || (tours[0] ? tours[0].key : ''), title: old ? old.title : '', driver: old ? old.driver : '', pieces: old ? String(old.pieces) : '' }));
    const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    const set = patch => { setF(Object.assign({}, f, patch)); setErr(''); };
    const t = tours.find(x => x.key === f.tourKey);
    const exists = !old && book && book.days && book.days[f.date + '_' + f.tourKey];
    const save = async () => {
      const pcs = parseInt(f.pieces, 10);
      if (!(pcs >= 0)) { setErr('Bitte die Stückzahl eintragen.'); return; }
      const fa = M().fahrerById(s.team, f.driver);
      const title = old ? old.title : (t ? t.name : f.title.trim());
      if (!old && (!M().isISO(f.date) || M().monthOf(f.date) !== ym)) { setErr('Das Datum muss im Monat ' + M().monthLabel(ym) + ' liegen.'); return; }
      if (!title) { setErr('Bitte eine Tour wählen.'); return; }
      if (busy) return; setBusy(true);
      try {
        const base = old ? Object.assign({}, old, { id }) : { date: f.date, title, tourKey: t ? t.key : M().normKey(title).slice(0, 80), source: 'hand' };
        const r = await A.saveLedgerRow(ym, Object.assign(base, { driver: fa ? fa.id : '', driverName: fa ? fa.name : '', pieces: pcs }));
        if (say(r, 'Gespeichert')) close(); else setErr(failText(r));
      } finally { setBusy(false); }
    };
    const del = async () => {
      if (!(await U.confirm({ title: 'Tour löschen?', text: old.title + ' am ' + U.fmtDate(old.date) + ' wird aus der Abrechnung entfernt. Beim nächsten Aktualisieren kann sie wiederkommen, wenn es noch einen Tagesstand gibt.', ok: 'Löschen', danger: true }))) return;
      if (say(await A.removeLedgerRow(ym, id), 'Gelöscht')) close();
    };
    return html`<${Sheet} title=${old ? old.title + ' · ' + U.fmtDateShort(old.date) : 'Tour nachtragen'} onClose=${close}
      foot=${html`${old ? html`<button type="button" class="btn danger" data-act="row-del" onClick=${del}><${Icon} n="trash" />Löschen</button>` : html`<button type="button" class="btn" onClick=${close}>Abbrechen</button>`}
        <button type="button" class="btn primary" id="adm-row-save" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy} onClick=${save}>Speichern</button>`}>
      <div class="stack-s" id="adm-row-form">
        ${old ? html`<div class="row wrapr" style="gap:6px"><${Chip}>${SRC[old.source] || 'von Hand'}</${Chip}>${old.guess ? html`<${Chip} tone="warn">Fahrer geraten</${Chip}>` : null}${old.edited ? html`<${Chip} tone="info">bearbeitet</${Chip}>` : null}</div>` : html`
          <div class="row top wrapr"><div style="flex:1 1 10rem;min-width:10rem"><${Field} id="adm-row-date" label="Datum"><input class="input" id="adm-row-date" type="date" min=${ym + '-01'} max=${ym + '-31'} value=${f.date} onInput=${e => set({ date: e.target.value })} /></${Field}></div>
            <div style="flex:1.2 1 10rem;min-width:10rem"><${Field} id="adm-row-tour" label="Tour">${tours.length ? html`<select class="select" id="adm-row-tour" value=${f.tourKey} onChange=${e => set({ tourKey: e.target.value })}>${tours.map(x => html`<option key=${x.key} value=${x.key}>${x.name}</option>`)}</select>`
              : html`<input class="input" id="adm-row-tour" value=${f.title} onInput=${e => set({ title: e.target.value })} />`}</${Field}></div></div>
          ${exists ? html`<p class="hint" style="margin:0">Für diese Tour und diesen Tag gibt es schon eine Zeile. Sie wird ersetzt.</p>` : null}`}
        <${Field} id="adm-row-driver" label="Fahrer"><${DriverSelect} id="adm-row-driver" team=${s.team} value=${f.driver} onChange=${v => set({ driver: v })} noneLabel="kein Fahrer" /></${Field}>
        <${Field} id="adm-row-pieces" label="Stück"><input class="input" id="adm-row-pieces" inputmode="numeric" value=${f.pieces} onInput=${e => set({ pieces: e.target.value.replace(/\D/g, '') })} /></${Field}>
        ${err ? html`<${Note} tone="bad" icon="alert">${err}</${Note}>` : null}
      </div></${Sheet}>`;
  }
  function Abrechnung({ s }) {
    const ym = s.billingMonth || todayISO().slice(0, 7);
    const [showMissing, setShowMissing] = useState(false);
    const [showRows, setShowRows] = useState(false);
    const [busy, setBusy] = useState('');
    const bill = SEL.billing(s, ym);
    const book = s.ledger && s.ledger[ym];
    const closed = !!(bill.closed || (book && book.closed));
    const st = s.ledgerState || 'aus';
    const write = SEL.mayWrite(s) && !!(s.caps && s.caps.isAdmin);
    const days = book && book.days ? Object.keys(book.days).map(k => Object.assign({ id: k }, book.days[k])) : [];
    const rekl = book && book.reklamationen ? Object.keys(book.reklamationen).map(k => book.reklamationen[k]).sort((a, b) => (a.date < b.date ? 1 : -1)) : [];
    const byDate = {}; days.forEach(r => { (byDate[r.date] = byDate[r.date] || []).push(r); });
    const dates = Object.keys(byDate).sort();
    const run = async (name, fn) => { if (busy) return; setBusy(name); try { await fn(); } finally { setBusy(''); } };
    const refresh = () => run('refresh', async () => { const r = await A.refreshLedger(); U.toast(r && r.rows ? 'Aktualisiert: ' + r.rows + (r.rows === 1 ? ' Zeile' : ' Zeilen') + ' geändert' : 'Aktualisiert: nichts Neues'); });
    const copyCsv = async () => { U.toast(await copyText(SEL.billingCsv(s, ym)) ? 'Tabelle kopiert. In eine Tabellenkalkulation einfügen.' : 'Kopieren geht hier nicht.', {}); };
    const download = () => run('csv', async () => {
      const r = await A.exportCsv(ym);
      if (r && r.ok) { U.toast('Tabelle gespeichert'); return; }
      if (r && r.reason === 'declined') { U.toast('Abgebrochen'); return; }
      U.toast('Herunterladen geht hier nicht.', { bad: true, label: 'Kopieren', run: copyCsv });
    });
    const close = () => run('close', async () => {
      if (!(await U.confirm({ title: 'Monat abschließen?', text: M().monthLabel(ym) + ' wird eingefroren und jeder Fahrer mit Konto bekommt seine Abrechnung. Du kannst den Monat jederzeit wieder öffnen.', ok: 'Abschließen' }))) return;
      const r = await A.closeMonth(ym);
      if (r && r.ok) U.toast('Abgeschlossen. ' + (r.auszuege === 1 ? '1 Auszug' : r.auszuege + ' Auszüge') + ' an Fahrer' + (r.failed ? ', ' + r.failed + ' nicht zugestellt' : ''), r.failed ? { bad: true } : {});
      else U.toast(failText(r), { bad: true });
    });
    const reopen = () => run('reopen', async () => say(await A.reopenMonth(ym), 'Wieder geöffnet'));
    const nextOk = ym < todayISO().slice(0, 7);
    let head;
    if (st === 'aus') head = html`<${Note} icon="info">Die Abrechnung wird nur geladen, wenn die zentrale Datenbank erreichbar ist.</${Note}>`;
    else if (st === 'laedt') head = html`<p class="muted" role="status">Die Abrechnung wird geladen …</p>`;
    else if (st === 'fehler') head = html`<${Note} tone="bad" icon="alert">Die Abrechnung konnte nicht geladen werden. Versuch es später nochmal.</${Note}>`;
    const ready = st === 'bereit';
    return html`<div class="stack" id="adm-abrechnung">
      <div class="daynav" data-act="month-nav"><button type="button" class="ib boxed" id="adm-month-prev" aria-label="Vorheriger Monat" onClick=${() => A.setBillingMonth(shiftMonth(ym, -1))}><${Icon} n="chevL" /></button>
        <div class="daylabel" id="adm-month-label" role="status" aria-live="polite">${M().monthLabel(ym)}</div>
        <button type="button" class="ib boxed" id="adm-month-next" aria-label="Nächster Monat" disabled=${!nextOk} onClick=${() => A.setBillingMonth(shiftMonth(ym, 1))}><${Icon} n="chevR" /></button></div>
      ${head}
      ${ready || book ? html`<div class="row wrapr" style="gap:6px"><${Chip} tone=${closed ? 'ok' : 'info'} icon=${closed ? 'check' : undefined}>${closed ? 'abgeschlossen' : 'offen'}</${Chip}>${bill.known === false ? html`<${Chip} tone="warn">Satz fehlt</${Chip}>` : null}</div>` : null}
      ${!write ? html`<${Note} tone="warn" icon="alert">Zentral speichern geht gerade nicht. Du kannst ansehen, aber nichts ändern.</${Note}>` : null}
      ${closed ? html`<${Note} icon="info">Dieser Monat ist abgeschlossen und nicht mehr änderbar. Zum Ändern „Wieder öffnen“.</${Note}>` : null}
      ${bill.known === false && !closed ? html`<${Note} tone="warn" icon="alert"> Es fehlt die Vergütung je Stück. Ohne sie zählen die Touren 0 €.<div style="margin-top:10px"><button type="button" class="btn small" id="adm-to-zentral" onClick=${() => A.setAdminTab('zentral')}>Zu „Zentral“</button></div></${Note}>` : null}
      ${bill.open && bill.open.klaerung ? html`<${Note} tone="warn" icon="alert"> ${bill.open.klaerung === 1 ? '1 Reklamation ist noch in Klärung' : bill.open.klaerung + ' Reklamationen sind noch in Klärung'}. Sie werden erst abgezogen, wenn du sie auf „Abziehen“ stellst.</${Note}>` : null}
      ${bill.missing && bill.missing.length && !closed ? html`<section class="stack-s" id="adm-missing"><button type="button" class="btn block choice" data-act="missing-toggle" aria-expanded=${showMissing ? 'true' : 'false'} onClick=${() => setShowMissing(!showMissing)}><${Icon} n="alert" />${bill.missing.length === 1 ? '1 Tag ohne Daten' : bill.missing.length + ' Tage ohne Daten'}<${Icon} n=${showMissing ? 'chevU' : 'chevD'} size=${22} /></button>
        ${showMissing ? html`<ul class="list">${bill.missing.map(m => html`<li key=${m.date + m.tourKey}><div class="item" style="cursor:default"><span class="grow"><span class="t" style="display:block;font-size:18px">${m.name} am ${U.fmtDateShort(m.date)}: keine Daten</span></span></div>
          ${write ? html`<button type="button" class="btn small quiet" style="align-self:center" data-act="missing-add" onClick=${() => U.showSheet(RowSheet, { ym, prefill: { date: m.date, tourKey: m.tourKey } })}>Nachtragen</button>` : null}</li>`)}</ul>` : null}</section>` : null}
      ${bill.drivers.length ? html`<section class="stack-s"><h3 class="h3">Fahrer</h3>${bill.drivers.map((d, i) => html`<button type="button" class="panel dcard" key=${(d.fahrerId || 'n') + i} data-act="driver-card" data-name=${d.name} onClick=${() => U.showSheet(StatementSheet, { ym, fahrerId: d.fahrerId, name: d.name })}>
        <span class="grow"><span class="dn">${d.name || 'ohne Namen'}</span><span class="muted ds">${d.tours === 1 ? '1 Tour' : d.tours + ' Touren'} · ${d.pieces} Stück${d.fahrerId ? '' : ' · nicht in der Fahrerliste'}</span></span>
        <span class="dt">${money(d.total)}</span><${Icon} n="chevR" size=${22} /></button>`)}</section>`
        : ready ? html`<p class="muted">In diesem Monat gibt es noch keine Touren.</p>` : null}
      ${bill.drivers.length ? html`<section class="stack-s"><div class="summary two"><div class="wide"><div class="v" id="adm-sum-total">${money(bill.sums.total)}</div><div class="k">Summe aller Fahrer · ${bill.sums.tours === 1 ? '1 Tour' : bill.sums.tours + ' Touren'} · ${bill.sums.pieces} Stück</div></div></div>
        <dl class="kv">${[['Vergütung', bill.sums.pay], ['Zuschläge', bill.sums.bonus], ['Pauschale nicht erschienen', -bill.sums.penalties], ['Softwaregebühr', -bill.sums.fee], ['Reklamationen', -bill.sums.reklamationen], ['Korrekturen', bill.sums.korrekturen]].filter(x => x[1]).map(([k, v]) => html`<dt key=${k}>${k}</dt><dd>${money(v)}</dd>`)}</dl></section>` : null}

      <section class="stack-s" id="adm-rows"><button type="button" class="btn block choice" data-act="rows-toggle" aria-expanded=${showRows ? 'true' : 'false'} onClick=${() => setShowRows(!showRows)}><${Icon} n="list" />Touren des Monats (${days.length})<${Icon} n=${showRows ? 'chevU' : 'chevD'} size=${22} /></button>
        ${showRows ? html`${dates.length ? dates.map(dt => html`<div key=${dt}><div class="label" style="margin:8px 0 4px">${U.fmtDate(dt)}</div><ul class="list">${byDate[dt].map(r => html`<li key=${r.id}><button type="button" class="item" data-act="row-edit" data-id=${r.id} disabled=${closed} onClick=${() => U.showSheet(RowSheet, { ym, id: r.id })}>
            <span class="grow"><span class="t" style="display:block;font-size:18px">${r.title}</span><span class="s" style="display:block">${r.driverName || 'kein Fahrer'} · ${r.pieces} Stück</span>
              <span class="row wrapr" style="gap:6px;margin-top:4px"><${Chip}>${SRC[r.source] || 'von Hand'}</${Chip}>${r.guess ? html`<${Chip} tone="warn">geraten</${Chip}>` : null}${r.edited ? html`<${Chip} tone="info">bearbeitet</${Chip}>` : null}${r.takeover ? html`<${Chip} tone="info">Notdienst</${Chip}>` : null}</span></span>${closed ? null : html`<${Icon} n="edit" />`}</button></li>`)}</ul></div>`)
          : html`<p class="muted">Noch keine Touren in diesem Monat.</p>`}
          ${!closed && write ? html`<button type="button" class="btn block" id="adm-row-add" onClick=${() => U.showSheet(RowSheet, { ym })}><${Icon} n="plus" />Tour nachtragen</button>` : null}` : null}</section>

      <section class="stack-s" id="adm-rekl"><h3 class="h3">Reklamationen</h3>
        ${rekl.length ? html`<ul class="list">${rekl.map(r => html`<li key=${r.id}><button type="button" class="item" data-act="rekl-edit" data-id=${r.id} onClick=${() => U.showSheet(ComplaintSheet, { ym, id: r.id })}>
          <span class="grow"><span class="t" style="display:block;font-size:18px">${r.qty} × ${r.article || 'Artikel'}</span><span class="s" style="display:block">${[U.fmtDateShort(r.date), r.title, r.stop, SEL.fahrerName(s, r.driver)].filter(Boolean).join(' · ')}</span>
            <span class="row wrapr" style="gap:6px;margin-top:4px"><${Chip} tone=${causeTone[r.cause]}>${CAUSES[r.cause]}</${Chip}><${Chip} tone=${stateTone[r.state]}>${STATES[r.state]}</${Chip}></span></span><span class="dt">${money(M().cents(r.qty * r.price))}</span></button></li>`)}</ul>` : html`<p class="muted">Keine Reklamationen in diesem Monat.</p>`}
        ${!closed && write ? html`<button type="button" class="btn block" id="adm-rekl-add" onClick=${() => U.showSheet(ComplaintSheet, { ym: undefined, prefill: { date: ym === todayISO().slice(0, 7) ? todayISO() : ym + '-01' } })}><${Icon} n="plus" />Reklamation erfassen</button>` : null}</section>

      <section class="stack-s" id="adm-actions">
        ${!closed && write ? html`<button type="button" class="btn block" id="adm-refresh" disabled=${!!busy} onClick=${refresh}><${Icon} n="undo" />${busy === 'refresh' ? 'Wird aktualisiert …' : 'Aktualisieren'}</button>` : null}
        ${s.caps && s.caps.downloads ? html`<button type="button" class="btn block" id="adm-csv" disabled=${!!busy} onClick=${download}><${Icon} n="download" />Tabelle herunterladen</button>` : null}
        <button type="button" class="btn block" id="adm-csv-copy" onClick=${copyCsv}><${Icon} n="copy" />Tabelle kopieren</button>
        ${closed ? html`<button type="button" class="btn block" id="adm-reopen" disabled=${!!busy || !write} onClick=${reopen}><${Icon} n="undo" />Wieder öffnen</button>`
          : html`<button type="button" class="btn primary block" id="adm-close" disabled=${!!busy || !write || !ready} onClick=${close}><${Icon} n="check" />Monat abschließen</button>`}
        <p class="hint" style="margin:0">Die Tagesdaten der letzten 14 Tage werden beim Öffnen von „Heute“ und „Abrechnung“ eingesammelt. „Aktualisieren“ holt sie sofort.</p></section>
    </div>`;
  }

  Object.assign(V, { ListChip, Switch, DriverSelect, ListUpload, TourAdmin, Fahrer, Abrechnung, ComplaintSheet, openComplaintFromReport, ExceptionSheet, AssignSheet, TourEditSheet, DriverSheet, StatementSheet, RowSheet });
})(typeof window !== 'undefined' ? window : globalThis);
