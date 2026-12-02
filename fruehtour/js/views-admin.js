(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect } = App.lib;
  const U = App.ui;
  const { Icon, Chip, Note, Field, Seg, Sheet } = U;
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
    const [openTour, setOpenTour] = useState(false);
    const rows = SEL.kartei(s, q);
    const tour = admin && s.tour ? SEL.tourAddresses(s) : [];
    const del = async r => {
      if (await U.confirm({ title: 'Eintrag löschen?', text: `${r.label}: Beschreibung, Code und Fotos werden für alle gelöscht.`, ok: 'Löschen', danger: true })) { A.removeHelp(r.key); U.toast('Gelöscht'); }
    };
    const sub = r => [r.name, r.help.text, r.help.code ? 'Code ' + r.help.code : '', (r.help.photos || []).length ? U.plural(r.help.photos.length, 'Foto', 'Fotos') : '', r.help.navPoint ? 'Navigationspunkt' : ''].filter(Boolean).join(' · ') || 'Leer';
    return html`<div class="stack">
      <${Note} icon="info">${SEL.mayWrite(s) ? 'Die Kundenkartei ist für alle sichtbar, die diese Seite nutzen dürfen. Neue Einträge legst du beim Fahren an: beim Stopp auf „Hilfe ergänzen“ tippen.' : 'Du kannst hier nur lesen. Deine Änderungen bleiben auf diesem Gerät.'}</${Note}>
      ${admin ? html`<button type="button" class="btn block" id="kartei-new" onClick=${() => U.showSheet(NewAddressSheet, {})}><${Icon} n="plus" />Neue Adresse</button>` : null}
      ${tour.length ? html`<section class="panel flat stack-s"><button type="button" class="btn quiet block" style="justify-content:space-between;padding:0" aria-expanded=${openTour ? 'true' : 'false'} onClick=${() => setOpenTour(!openTour)}><span>Aktuelle Tour · ${tour.length} Stopps</span><${Icon} n=${openTour ? 'chevU' : 'chevD'} /></button>
        ${openTour ? html`<ul class="list">${tour.map((t, i) => html`<li key=${t.key + i}><button type="button" class="item" onClick=${() => V.openHelp(t.key, t.label, { admin })}>
          <span class="sign plain" style="min-width:40px;height:36px;font-size:20px">${t.no}</span>
          <span class="grow"><span class="t" style="display:block;font-size:18px">${t.label}</span></span>
          ${t.has ? html`<${Chip} tone="ok" icon="check">Eintrag</${Chip}>` : html`<${Chip}>noch leer</${Chip}>`}</button></li>`)}</ul>` : null}</section>` : null}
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
    return html`<section class=${'panel stack-s report' + (done ? ' is-done' : '')} data-guide=${guide} aria-label=${'Meldung Stopp ' + r.no}>
      <div class="row head"><div class="row wrapr grow" style="gap:6px">${done ? html`<${Chip} tone="ok" icon="check">erledigt</${Chip}>` : html`<${Chip} tone="bad" icon="alert">offen</${Chip}>`}${r.sample ? html`<${Chip} tone="info">Beispiel-Tour</${Chip}>` : null}</div>
        <button type="button" class="ib" data-act="del" aria-label="Meldung löschen" onClick=${del}><${Icon} n="trash" /></button></div>
      <div class="why">${r.reason || 'Problem'}</div>
      <div class="t2">Stopp ${r.no} · ${r.label}</div>
      ${r.name ? html`<div>${r.name}</div>` : null}
      <div class="muted" style="font-size:16px">${[r.tour, U.fmtDate(r.date), U.fmtTime(r.at), r.by].filter(Boolean).join(' · ')}</div>
      <div class="row wrapr" style="gap:8px;margin-top:4px">
        <button type="button" class="btn small grow" data-act="toggle" onClick=${toggle}><${Icon} n=${done ? 'undo' : 'check'} size=${22} />${done ? 'Wieder offen' : 'Erledigt'}</button>
        ${r.helpKey ? html`<button type="button" class="btn small grow" data-act="help" onClick=${() => V.openHelp(r.helpKey, r.label, { admin: true })}><${Icon} n="key" size=${22} />${helpExists ? 'Hilfe öffnen' : 'Hilfe anlegen'}</button>` : null}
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
    else body = html`<div class="stack">${list.map((r, i) => html`<${ReportCard} key=${r.owner + r.id} guide=${i === 0 ? 'report-first' : undefined} r=${r} helpExists=${!!(s.helps && s.helps[r.helpKey])} />`)}</div>`;
    const openCount = all.filter(r => r.status !== 'erledigt').length, doneCount = all.length - openCount;
    return html`<div class="stack">
      ${st === 'bereit' && all.length ? html`<div class="row repbar"><span class="grow" id="rep-count">${openCount} offen${doneCount ? ' · ' + doneCount + ' erledigt' : ''}</span>
        ${doneCount ? html`<button type="button" class="btn small quiet" id="rep-filter" aria-pressed=${filter === 'alle' ? 'true' : 'false'} onClick=${() => setFilter(filter === 'alle' ? 'offen' : 'alle')}>${filter === 'alle' ? 'Erledigte ausblenden' : 'Erledigte zeigen'}</button>` : null}</div>` : null}
      ${body}</div>`;
  }

  // ---------- Zentral ----------
  function Zentral({ s }) {
    const c = s.central;
    const init = () => ({
      label: (c && c.start && c.start.label) || '', address: (c && c.start && c.start.address) || '',
      perPiece: U.moneyIn(c && c.pay && c.pay.perPiece), min: U.moneyIn(c && c.pay && c.pay.minPerTour), wa: (c && c.contact && c.contact.whatsapp) || ''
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
        const ok = await A.saveCentral({ start: { label: f.label.trim(), address: f.address.trim() }, pay: { perPiece: f.perPiece, minPerTour: f.min }, contact: { whatsapp: f.wa.trim() } });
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
          <div class="grow"><${Field} id="z-min" label="Mindestbetrag je Tour (€)"><input class="input" id="z-min" inputmode="decimal" autocomplete="off" placeholder="z. B. 40" value=${f.min} onInput=${e => set('min', e.target.value)} /></${Field}></div></div></section>
      <section class="stack-s"><h3 class="h3">Meldungen</h3>
        <${Field} id="z-wa" label="WhatsApp-Nummer für Meldungen" hint="Mit Landesvorwahl, z. B. +43 660 0000000. Dorthin gehen die Probleme per WhatsApp."><input class="input" id="z-wa" inputmode="tel" autocomplete="off" value=${f.wa} onInput=${e => set('wa', e.target.value)} /></${Field}></section>
      <button type="button" class="btn primary block" id="z-save" disabled=${busy} onClick=${save}>Speichern</button>
      ${saved === 'zentral' ? html`<${Note} tone="ok" icon="check">Zentral gespeichert.</${Note}>` : null}
      ${saved === 'lokal' ? html`<${Note} tone="warn" icon="alert">Nur auf diesem Gerät gespeichert. Die anderen Fahrer sehen es noch nicht.</${Note}>` : null}
      <p class="hint">Diese Vorgaben gelten für alle, die in den Einstellungen nichts Eigenes eingetragen haben.</p>
    </div>`;
  }

  // ---------- Admin-Bereich ----------
  function Admin({ s }) {
    const open = SEL.openReports(s);
    const tab = s.adminTab || 'meldungen';
    const opts = [
      { value: 'meldungen', label: html`Meldungen${open > 0 ? html`<span class="badge">${open}</span>` : null}` },
      { value: 'kartei', label: 'Kartei' }, { value: 'produkte', label: 'Produkte' }, { value: 'zentral', label: 'Zentral' }
    ];
    return html`<div class="wrap page stack">
      <${Seg} cls="tabs" label="Admin-Bereich" value=${tab} options=${opts} onChange=${v => A.setAdminTab(v)} />
      ${tab === 'meldungen' ? html`<${Meldungen} s=${s} />` : tab === 'kartei' ? html`<${Kartei} s=${s} admin=${true} />` : tab === 'produkte' ? html`<${V.ProductGrid} s=${s} admin=${true} />` : html`<${Zentral} s=${s} />`}
    </div>`;
  }

  Object.assign(V, { Admin, Kartei, Meldungen, Zentral });
})(typeof window !== 'undefined' ? window : globalThis);
