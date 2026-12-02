(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect, useRef } = App.lib;
  const U = App.ui;
  const { Icon, Chip, Note, Progress, Field, Sheet } = U;
  const V = App.views = App.views || {};
  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) });
  const SEL = new Proxy({}, { get: (_, k) => (...a) => App.sel[k](...a) });
  const getState = () => App.store.getState();
  const hasSpeech = s => !!((s.caps && s.caps.tts) || (root.speechSynthesis));

  // ---------- Fotos groß ----------
  function PhotoView({ close, photos, index }) {
    const [i, setI] = useState(index || 0); const p = photos[i];
    return html`<${Sheet} title=${'Foto ' + (i + 1) + ' von ' + photos.length} onClose=${close}
      foot=${photos.length > 1 ? html`<button type="button" class="btn" disabled=${i === 0} onClick=${() => setI(i - 1)}><${Icon} n="chevL" />Zurück</button><button type="button" class="btn" disabled=${i === photos.length - 1} onClick=${() => setI(i + 1)}>Weiter<${Icon} n="chevR" /></button>` : null}>
      ${p ? html`<img src=${p.url} alt=${p.caption || 'Foto der Zugangshilfe'} style="width:100%;border-radius:12px;display:block" />` : null}
      ${p && p.caption ? html`<p style="margin-top:8px">${p.caption}</p>` : null}</${Sheet}>`;
  }

  // ---------- Zugangshilfe bearbeiten ----------
  function parseNav(t) {
    const m = /(-?\d{1,3}(?:[.,]\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:[.,]\d+)?)/.exec(String(t || ''));
    if (!m) return null;
    const lat = parseFloat(m[1].replace(',', '.')), lng = parseFloat(m[2].replace(',', '.'));
    return (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) ? { lat, lng } : null;
  }
  function HelpEditor({ close, helpKey, title }) {
    const s = App.useStore();
    const h = (s.helps && s.helps[helpKey]) || {};
    const [text, setText] = useState(h.text || '');
    const [code, setCode] = useState(h.code || '');
    const [nav, setNav] = useState(h.navPoint ? h.navPoint.lat + ', ' + h.navPoint.lng : '');
    const [busy, setBusy] = useState(false);
    const photos = h.photos || [];
    const navBad = nav.trim() && !parseNav(nav);
    const addPhoto = async e => {
      const files = Array.from(e.target.files || []); e.target.value = '';
      if (!files.length) return;
      setBusy(true);
      try {
        for (const f of files) {
          // erst Text sichern, damit die Hilfe existiert
          await A.saveHelp(helpKey, { text, code, navPoint: parseNav(nav), label: title });
          const r = await A.addHelpPhoto(helpKey, f, '');
          if (r && r.ok === false) U.toast(r.reason === 'max' ? 'Mehr als 4 Fotos gehen nicht.' : 'Das Foto konnte nicht gelesen werden.', { bad: true });
        }
      } finally { setBusy(false); }
    };
    const save = async () => {
      await A.saveHelp(helpKey, { text: text.trim(), code: code.trim(), navPoint: parseNav(nav), label: title });
      U.toast('Zugangshilfe gespeichert'); close();
    };
    return html`<${Sheet} title="Zugangshilfe" onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>Abbrechen</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${navBad} onClick=${save}>Speichern</button>`}>
      <div class="stack-s">
        <p class="muted" style="margin:0">${title}</p>
        <${Note} icon="info">Alle, die diese Seite nutzen dürfen, sehen diese Hilfe. Keine privaten Daten eintragen.</${Note}>
        <${Field} id="help-text" label="Kurze Beschreibung"><textarea class="textarea" id="help-text" placeholder="z. B. Hintere Tür beim Hof, Klingel links" value=${text} onInput=${e => setText(e.target.value)}></textarea></${Field}>
        <${Field} id="help-code" label="Code"><input class="input" id="help-code" autocomplete="off" value=${code} onInput=${e => setCode(e.target.value)} /></${Field}>
        <${Field} id="help-nav" label="Navigationspunkt (Breite, Länge)" hint=${navBad ? 'So nicht lesbar. Beispiel: 47.8095, 13.0550' : 'Optional. Maps führt dich dann genau dorthin.'}><input class="input" id="help-nav" inputmode="decimal" placeholder="47.8095, 13.0550" value=${nav} onInput=${e => setNav(e.target.value)} /></${Field}>
        <div class="field"><span class="lbl">Fotos (${photos.length} von 4)</span>
          ${photos.length ? html`<div class="photos">${photos.map(p => html`<div class="ph" key=${p.id}><img src=${p.url} alt=${p.caption || 'Foto'} /><button type="button" class="rm" aria-label="Foto entfernen" onClick=${() => A.removeHelpPhoto(helpKey, p.id)}><${Icon} n="x" size=${18} /></button></div>`)}</div>` : null}
          ${photos.length < 4 ? html`<div class="row" style="margin-top:10px">
            <label class="btn filebtn grow stack-label" aria-disabled=${busy ? 'true' : 'false'}><${Icon} n="image" />Aus Fotos<input type="file" id="help-file" accept="image/*" multiple onChange=${addPhoto} disabled=${busy} /></label>
            <label class="btn filebtn grow stack-label"><${Icon} n="camera" />Kamera<input type="file" id="help-cam" accept="image/*" capture="environment" onChange=${addPhoto} disabled=${busy} /></label></div>` : null}
        </div>
      </div></${Sheet}>`;
  }
  const NAMES_KEY = 'fruehtour-helpnames';
  function readNames() { try { return JSON.parse(root.localStorage.getItem(NAMES_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function rememberName(k, n) { try { const m = readNames(); if (m[k] !== n) { m[k] = n; root.localStorage.setItem(NAMES_KEY, JSON.stringify(m)); } } catch (e) { /* egal */ } }
  function openHelp(helpKey, title) { rememberName(helpKey, title); U.showSheet(HelpEditor, { helpKey, title }); }

  // ---------- Problem melden ----------
  const REASONS = ['Niemand angetroffen', 'Adresse nicht gefunden', 'Kein Zugang', 'Annahme verweigert'];
  function ProblemSheet({ close, stop, onDone }) {
    const [txt, setTxt] = useState('');
    const go = r => { close(); onDone(r); };
    return html`<${Sheet} title=${'Problem bei Stopp ' + stop.no} onClose=${close}>
      <div class="stack-s">${REASONS.map(r => html`<button type="button" class="btn block" style="justify-content:flex-start;min-height:56px" key=${r} onClick=${() => go(r)}>${r}</button>`)}
        <${Field} id="problem-text" label="Etwas anderes"><input class="input" id="problem-text" value=${txt} onInput=${e => setTxt(e.target.value)} /></${Field}>
        <button type="button" class="btn block" disabled=${!txt.trim()} onClick=${() => go(txt.trim())}>Melden</button>
        <p class="hint">Der Stopp zählt dann als nicht zugestellt. Du kommst gleich zum nächsten.</p></div></${Sheet}>`;
  }

  // ---------- Stoppliste ----------
  function StopListSheet({ close }) {
    const s = App.useStore(); const tour = s.tour;
    if (!tour) return null;
    const cur = SEL.currentStop(tour);
    return html`<${Sheet} title="Alle Stopps" onClose=${close}>
      <ul class="list">${tour.stops.map(st => {
        const isCur = cur && cur.id === st.id;
        return html`<li key=${st.id} class=${(st.status === 'done' ? 'is-done ' : '') + (isCur ? 'is-current' : '')}>
          <div class="item" style="cursor:default"><span class=${'sign ' + (st.status === 'done' ? 'done' : st.status === 'problem' ? 'bad' : 'plain')}>${st.status === 'done' ? html`<${Icon} n="check" size=${24} />` : st.no}</span>
            <div class="grow"><div class="t">${st.address}</div>
            <div class="s">${[st.city, st.name].filter(Boolean).join(' · ')}</div>
            <div style="margin-top:2px">${st.status === 'done' ? html`<${Chip} tone="ok" icon="check">erledigt${st.doneAt ? ' ' + U.fmtTime(st.doneAt) : ''}</${Chip}>` : st.status === 'problem' ? html`<${Chip} tone="bad" icon="alert">${st.problem || 'Problem'}</${Chip}>` : isCur ? html`<${Chip} tone="warn" icon="nav">jetzt</${Chip}>` : html`<${Chip}>offen</${Chip}>`}</div></div></div>
          ${st.status !== 'open' ? html`<button type="button" class="ib" style="align-self:center" aria-label=${`Stopp ${st.no} wieder öffnen`} onClick=${() => { A.reopen(st.id); U.toast(`Stopp ${st.no} ist wieder offen`); }}><${Icon} n="undo" /></button>` : null}
        </li>`; })}</ul></${Sheet}>`;
  }

  // ---------- Fahren ----------
  function useNow(ms) {
    const [n, setN] = useState(Date.now());
    useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, []);
    return n;
  }
  function timeOf(v) { if (!v) return ''; if (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v)) return v; return U.fmtTime(v); }

  function Fahren({ s }) {
    if (!s.tour) return html`<${V.Empty} />`;
    return html`<${FahrenInner} s=${s} />`;
  }
  function FahrenInner({ s }) {
    const tour = s.tour; const now = useNow(20000);
    const cur = SEL.currentStop(tour);
    useEffect(() => { if (!cur) A.finishTour(); }, [!cur]);
    if (!cur) return null;
    const next = SEL.nextStop(tour);
    const prog = SEL.progress(tour);
    const idx = tour.stops.findIndex(x => x.id === cur.id) + 1;
    const etappen = tour.mode === 'etappen' && s.settings.navApp === 'google';
    const et = etappen ? SEL.etappe(s) : null;
    const eta = prog.done >= 3 ? SEL.eta(s) : null;
    const help = SEL.helpFor(s, cur);
    const photos = (help && help.photos) || [];
    const isLastOpen = prog.open <= 1;
    const nextUrl = next ? SEL.navUrl(s, next) : '';
    const curUrl = SEL.navUrl(s, cur);
    const undoToast = (msg) => U.toast(msg, { label: 'Rückgängig', run: () => { A.undo(); } });

    const finishIfDone = () => { const t = getState().tour; if (t && !SEL.currentStop(t)) A.finishTour(); };
    const onDone = () => { A.markDone(cur.id); undoToast(`Stopp ${cur.no} erledigt`); finishIfDone(); };
    const onProblem = () => U.showSheet(ProblemSheet, { stop: cur, onDone: r => { A.markProblem(cur.id, r); undoToast(`Stopp ${cur.no}: Problem gemeldet`); finishIfDone(); } });
    const speak = () => A.speak(SEL.speakText(s, cur));

    let main;
    if (isLastOpen) main = html`<button type="button" class="btn primary block" data-role="done" id="done" onClick=${onDone}><${Icon} n="check" size=${30} />Zugestellt · Tour fertig</button>`;
    else if (etappen) {
      main = html`<button type="button" class="btn primary block" data-role="done" id="done" onClick=${onDone}><${Icon} n="check" size=${30} />Zugestellt</button>`;
    } else main = html`<a class="btn primary block" data-role="done" id="done" href=${nextUrl} target="_blank" rel="noopener" onClick=${onDone}><${Icon} n="check" size=${30} />Zugestellt & weiter</a>`;

    const etappeDone = !!(et && et.finished);
    if (etappeDone && !isLastOpen) main = html`<button type="button" class="btn primary block" data-role="done" id="next-etappe" onClick=${() => { A.startEtappe(); U.toast('Nächste Etappe gestartet. Öffne sie in Google Maps.'); }}><${Icon} n="route" size=${30} />Nächste Etappe starten</button>`;

    return html`<div class="wrap page has-bar stack drive">
      <div class="stack-s">
        <div class="drive-head"><span class="where" id="where">Stopp ${idx} von ${tour.stops.length}</span>
          <span class="clock" aria-label="Uhrzeit">${U.fmtTime(now)}</span></div>
        <${Progress} value=${tour.stops.length ? (prog.done + prog.problems) / tour.stops.length * 100 : 0} label="Tour-Fortschritt" />
        <div class="row">
          ${eta && eta.finishAt ? html`<${Chip} tone=${eta.late ? 'warn' : 'ok'} icon=${eta.late ? 'alert' : 'clock'}>Ende ca. ${timeOf(eta.finishAt)}${eta.deadline ? ' · Schluss ' + timeOf(eta.deadline) : ''}${eta.late ? ' · knapp' : ''}</${Chip}>` : html`<span class="muted" style="font-size:16px">${prog.done} erledigt${prog.problems ? ' · ' + prog.problems + ' Problem' + (prog.problems > 1 ? 'e' : '') : ''}</span>`}
          <span class="grow"></span>
          <button type="button" class="btn small" id="open-list" onClick=${() => U.showSheet(StopListSheet, {})}><${Icon} n="list" size=${22} />Liste</button>
        </div>
      </div>

      ${et ? html`<div class="etappe-band"><div class="grow"><div class="t">Etappe ${et.index + 1} von ${et.count} · Stopps ${et.from}–${et.to}</div>${et.finished ? html`<div class="muted" style="font-size:16px">Geschafft</div>` : null}</div>
        ${et.url ? html`<a class="btn small" href=${et.url} target="_blank" rel="noopener" id="etappe-open"><${Icon} n="nav" size=${22} />In Google Maps öffnen</a>` : null}</div>` : null}

      <section class="stopcard" aria-label=${'Stopp ' + cur.no}>
        <div class="top"><span class="sign big" aria-label=${'Stoppnummer ' + cur.no}>${cur.no}</span>
          <div class="grow"><div class="addr" id="stop-address">${cur.address}</div><div class="city">${[cur.plz, cur.city].filter(Boolean).join(' ')}</div></div></div>
        ${cur.name ? html`<div class="who">${cur.name}</div>` : null}
        ${cur.note ? html`<div class="hint-note"><${Icon} n="pin" size=${26} /><span>${cur.note}</span></div>` : null}
        ${(cur.isNew || cur.unsure || cur.cut) ? html`<div class="chips">${cur.isNew ? html`<${Chip} tone="info">NEU</${Chip}>` : null}${cur.unsure ? html`<${Chip} tone="warn" icon="alert">Unsicher gelesen: ${cur.unsure}</${Chip}>` : null}${cur.cut ? html`<${Chip} tone="warn" icon="alert">Zettel abgeschnitten</${Chip}>` : null}</div>` : null}
        ${(cur.items || []).length ? html`<div class="items" aria-label="Artikel">${cur.items.map((it, i) => html`<span class="q" key=${'q' + i}>${it.qty} ×</span><span class="n" key=${'n' + i}>${it.name}</span>`)}</div>` : null}
        ${help && (help.text || help.code || photos.length) ? html`<div class="help"><div class="row" style="align-items:flex-start"><${Icon} n="key" size=${24} /><div class="grow">
            ${help.text ? html`<p>${help.text}</p>` : null}${help.code ? html`<div class="code">Code ${help.code}</div>` : null}</div></div>
          ${photos.length ? html`<div class="photos">${photos.map((p, i) => html`<button type="button" key=${p.id} aria-label=${'Foto ' + (i + 1) + ' groß'} onClick=${() => U.showSheet(PhotoView, { photos, index: i })}><img src=${p.url} alt=${p.caption || 'Zugangshilfe'} /></button>`)}</div>` : null}</div>` : null}
        <div style="margin-top:10px"><button type="button" class="btn quiet small" id="help-edit" onClick=${() => openHelp(cur.helpKey, `${cur.address}, ${cur.city || ''}`)} style="padding-left:0"><${Icon} n=${help ? 'edit' : 'plus'} size=${22} />${help ? 'Hilfe bearbeiten' : 'Hilfe ergänzen'}</button></div>
        ${next ? html`<div class="after"><${Icon} n="chevR" size=${20} /><span>Danach: <b>${next.no}</b> · ${next.address}${next.city ? ', ' + next.city : ''}</span></div>` : null}
      </section>

      ${s.settings.navApp === 'google' ? html`<div class="seg" role="group" aria-label="Fahrweise"><button type="button" aria-pressed=${!etappen ? 'true' : 'false'} onClick=${() => A.setMode('einzeln')}>Einzeln</button><button type="button" aria-pressed=${etappen ? 'true' : 'false'} onClick=${() => A.setMode('etappen')}>10er-Etappe</button></div>` : null}
      <${V.Bar} cls="drive-bar">
        ${main}
        <div class="pair">
          <a class="btn" href=${curUrl} target="_blank" rel="noopener" id="nav-now"><${Icon} n="nav" size=${24} />Navigation</a>
          <button type="button" class="btn" id="problem" onClick=${onProblem}><${Icon} n="alert" size=${24} />Problem</button>
          ${hasSpeech(s) ? html`<button type="button" class="btn" id="speak" onClick=${speak}><${Icon} n="speaker" size=${24} />Vorlesen</button>` : null}
        </div>
      </${V.Bar}>
    </div>`;
  }

  // ---------- Zugangshilfen (Liste) ----------
  function Hilfen({ s }) {
    const [q, setQ] = useState('');
    const names = Object.assign({}, readNames());
    if (s.tour) s.tour.stops.forEach(st => { if (st.helpKey) names[st.helpKey] = [st.address, [st.plz, st.city].filter(Boolean).join(' ')].filter(Boolean).join(', '); });
    const rows = Object.keys(s.helps || {}).map(k => { const h = s.helps[k] || {}; return { key: k, h, name: h.label || names[k] || 'Adresse ' + k }; })
      .filter(r => !q.trim() || (r.name + ' ' + (r.h.text || '')).toLowerCase().includes(q.trim().toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const del = async r => { if (await U.confirm({ title: 'Zugangshilfe löschen?', text: `${r.name}: Beschreibung, Code und Fotos werden für alle gelöscht.`, ok: 'Löschen', danger: true })) { A.removeHelp(r.key); U.toast('Gelöscht'); } };
    return html`<div class="wrap page stack">
      <${Note} icon="info">Zugangshilfen sind für alle sichtbar, die diese Seite nutzen dürfen. Neue legst du beim Fahren an: beim Stopp auf „Hilfe ergänzen“ tippen.</${Note}>
      <${Field} id="help-search" label="Suchen"><input class="input" id="help-search" type="search" placeholder="Straße oder Stichwort" value=${q} onInput=${e => setQ(e.target.value)} /></${Field}>
      ${rows.length ? html`<ul class="list">${rows.map(r => html`<li key=${r.key}>
        <button type="button" class="item" onClick=${() => openHelp(r.key, r.name)}><span class="grow"><span class="t" style="display:block">${r.name}</span>
          <span class="s" style="display:block">${[r.h.text, r.h.code ? 'Code ' + r.h.code : '', (r.h.photos || []).length ? U.plural(r.h.photos.length, 'Foto', 'Fotos') : '', r.h.navPoint ? 'Navigationspunkt' : ''].filter(Boolean).join(' · ') || 'Leer'}</span></span><${Icon} n="edit" /></button>
        <button type="button" class="ib" style="align-self:center" aria-label=${'Hilfe ' + r.name + ' löschen'} onClick=${() => del(r)}><${Icon} n="trash" /></button></li>`)}</ul>`
        : html`<p class="muted">${q ? 'Nichts gefunden.' : 'Noch keine Zugangshilfen gespeichert.'}</p>`}
    </div>`;
  }

  Object.assign(V, { Fahren, Hilfen, HelpEditor, openHelp });
})(typeof window !== 'undefined' ? window : globalThis);
