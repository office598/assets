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
  // admin: der Editor wurde aus dem Admin-Bereich geöffnet (nur dort gibt es das Namensfeld)
  function HelpEditor({ close, helpKey, title, admin: fromAdmin }) {
    const s = App.useStore();
    const h = (s.helps && s.helps[helpKey]) || {};
    const [text, setText] = useState(h.text || '');
    const [code, setCode] = useState(h.code || '');
    const [kname, setKname] = useState(h.name || '');
    const admin = !!fromAdmin && !!(s.caps && s.caps.isAdmin);
    const extra = () => (admin ? { name: kname.trim() } : {});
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
          await A.saveHelp(helpKey, { text, code, navPoint: parseNav(nav), label: title, ...extra() });
          const r = await A.addHelpPhoto(helpKey, f, '');
          if (r && r.ok === false) U.toast(r.reason === 'max' ? 'Mehr als 4 Fotos gehen nicht.' : 'Das Foto konnte nicht gelesen werden.', { bad: true });
        }
      } finally { setBusy(false); }
    };
    const save = async () => {
      await A.saveHelp(helpKey, { text: text.trim(), code: code.trim(), navPoint: parseNav(nav), label: title, ...extra() });
      U.toast(SEL.mayWrite(getState()) ? 'Gespeichert' : 'Gespeichert – nur auf diesem Gerät'); close();
    };
    return html`<${Sheet} title="Kundenkartei" onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>Abbrechen</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${navBad} onClick=${save}>Speichern</button>`}>
      <div class="stack-s">
        <p class="muted" style="margin:0">${title}</p>
        <${Note} icon="info">${SEL.mayWrite(s) ? 'Alle, die diese Seite nutzen dürfen, sehen diese Hilfe. Keine privaten Daten eintragen.' : 'Du kannst hier nur lesen. Deine Änderungen bleiben auf diesem Gerät.'}</${Note}>
        ${h.unsynced ? html`<div><${Chip} tone="warn">nur auf diesem Gerät</${Chip}></div>` : null}
        ${admin ? html`<${Field} id="help-kname" label="Name (optional)"><input class="input" id="help-kname" autocomplete="off" value=${kname} onInput=${e => setKname(e.target.value)} /></${Field}>` : null}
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
  function openHelp(helpKey, title, opts) { rememberName(helpKey, title); U.showSheet(HelpEditor, { helpKey, title, admin: !!(opts && opts.admin) }); }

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

  // Doppeltipp-Schutz: gemeinsame Sperre für alles, was einen Stopp verbucht oder die Etappe wechselt
  // Die Sperre gilt auch direkt nach dem Start einer Navigation: Dort wechselt der Hauptknopf an derselben
  // Stelle von „Navigation starten“ bzw. „Tour starten“ zu „Zugestellt & weiter“ – ein zweiter schneller
  // Tipp darf den Stopp nicht verbuchen.
  let lastBook = 0;
  function booking(fn) {
    return e => {
      const t = Date.now();
      if (t - lastBook < 1000) { if (e && e.preventDefault) e.preventDefault(); return; }
      lastBook = t;
      fn(e);
    };
  }
  // für Aktionen, die nur eine Navigation starten: nie gesperrt, aber sie lösen die Sperre aus
  function starting(fn) { return e => { lastBook = Date.now(); fn(e); }; }
  V.navStarted = () => { lastBook = Date.now(); };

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
    const onDone = booking(() => { A.markDone(cur.id); undoToast(`Stopp ${cur.no} erledigt`); finishIfDone(); });
    const onDoneNav = booking(() => { A.markDoneNav(cur.id); undoToast(`Stopp ${cur.no} erledigt`); finishIfDone(); });
    // kurz nach einem Start oder einer Verbuchung liegt „Problem“ oft genau dort, wo eben noch der Hauptknopf war
    const onProblem = () => Date.now() - lastBook < 1000 ? null : U.showSheet(ProblemSheet, { stop: cur, onDone: async r => {
      const no = cur.no, pr = A.markProblem(cur.id, r);
      finishIfDone();
      let res = null;
      try { res = await pr; } catch (e) { res = null; }
      undoToast(res && res.sent ? `Stopp ${no}: Problem gemeldet` : `Stopp ${no}: Problem gespeichert – noch nicht gesendet`);
    } });
    const speak = () => A.speak(SEL.speakText(s, cur));
    const NavIcon = n => html`<${Icon} n=${n} size=${30} />`;

    // Hauptknopf: sagt immer, was als Nächstes zu tun ist
    let main; let second = null; // second: erster Knopf der zweiten Reihe
    const doneLink = (cls, label, icon, guide) => isLastOpen
      ? html`<button type="button" class=${cls} data-role="done" data-guide=${guide} id="done" onClick=${onDone}>${icon}${label}</button>`
      : html`<a class=${cls} data-role="done" data-guide=${guide} id="done" href=${nextUrl} target="_blank" rel="noopener" onClick=${onDoneNav}>${icon}${label}</a>`;
    const navNow = html`<a class="btn" href=${curUrl} target="_blank" rel="noopener" id="nav-now" onClick=${() => A.markNav(cur.id)}><${Icon} n="nav" size=${24} />Navigation</a>`;
    if (et) {
      if (et.finished) {
        main = et.nextUrl
          ? html`<a class="btn primary block" data-role="etappe" data-guide="main" id="next-etappe" href=${et.nextUrl} target="_blank" rel="noopener" onClick=${booking(() => { A.startEtappe(); A.markEtappeNav(); })}>${NavIcon('route')}Nächste Etappe öffnen</a>`
          : html`<button type="button" class="btn primary block" data-role="etappe" data-guide="main" id="next-etappe" onClick=${booking(() => { A.startEtappe(); U.toast('Nächste Etappe gestartet.'); })}>${NavIcon('route')}Nächste Etappe starten</button>`;
      } else if (!et.opened && et.url) {
        main = html`<a class="btn primary block" data-role="etappe" data-guide="main" id="etappe-main" href=${et.url} target="_blank" rel="noopener" onClick=${starting(() => A.markEtappeNav())}>${NavIcon('route')}Etappe in Google Maps öffnen</a>`;
      } else {
        main = html`<button type="button" class="btn primary block" data-role="done" data-guide="main" id="done" onClick=${onDone}>${NavIcon('check')}${isLastOpen ? 'Zugestellt · Tour fertig' : 'Zugestellt'}</button>`;
      }
      second = navNow;
    } else if (!cur.navAt && curUrl) {
      main = html`<a class="btn primary block" data-role="nav" data-guide="main" id="nav-start" href=${curUrl} target="_blank" rel="noopener" onClick=${starting(() => A.markNav(cur.id))}>${NavIcon('nav')}Navigation starten</a>`;
      second = doneLink('btn', 'Zugestellt', html`<${Icon} n="check" size=${24} />`);
    } else {
      main = isLastOpen
        ? html`<button type="button" class="btn primary block" data-role="done" data-guide="main" id="done" onClick=${onDone}>${NavIcon('check')}Zugestellt · Tour fertig</button>`
        : doneLink('btn primary block', 'Zugestellt & weiter', NavIcon('check'), 'main');
      second = curUrl ? navNow : null;
    }

    return html`<div class="wrap page has-bar stack drive">
      <div class="stack-s" data-guide="drive-head">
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

      <section class="stopcard" data-guide="stopcard" aria-label=${'Stopp ' + cur.no}>
        <div class="top"><span class="sign big" aria-label=${'Stoppnummer ' + cur.no}>${cur.no}</span>
          <div class="grow"><div class="addr" id="stop-address">${cur.address}</div><div class="city">${[cur.plz, cur.city].filter(Boolean).join(' ')}</div></div></div>
        ${cur.name ? html`<div class="who">${cur.name}</div>` : null}
        ${cur.note ? html`<div class="hint-note"><${Icon} n="pin" size=${26} /><span>${cur.note}</span></div>` : null}
        ${((cur.marks || []).length || cur.unsure || cur.cut) ? html`<div class="chips">${V.MarkChips({ stop: cur })}${cur.unsure ? html`<${Chip} tone="warn" icon="alert">Unsicher gelesen: ${cur.unsure}</${Chip}>` : null}${cur.cut ? html`<${Chip} tone="warn" icon="alert">Zettel abgeschnitten</${Chip}>` : null}</div>` : null}
        ${(cur.marks || []).includes('RKL') ? html`<div class="rkl-hint">${App.model.MARKS.RKL.hint}</div>` : null}
        ${(cur.items || []).length ? html`<div class="items" aria-label="Artikel">${cur.items.map((it, i) => html`<span class="q" key=${'q' + i}>${it.qty} ×</span><span class="n" key=${'n' + i}>${it.name}</span>`)}</div>` : null}
        ${help && (help.text || help.code || photos.length) ? html`<div class="help" data-guide="help"><div class="row" style="align-items:flex-start"><${Icon} n="key" size=${24} /><div class="grow">
            ${help.text ? html`<p>${help.text}</p>` : null}${help.code ? html`<div class="code">Code ${help.code}</div>` : null}</div></div>
          ${photos.length ? html`<div class="photos">${photos.map((p, i) => html`<button type="button" key=${p.id} aria-label=${'Foto ' + (i + 1) + ' groß'} onClick=${() => U.showSheet(PhotoView, { photos, index: i })}><img src=${p.url} alt=${p.caption || 'Zugangshilfe'} /></button>`)}</div>` : null}</div>` : null}
        <div style="margin-top:10px"><button type="button" class="btn quiet small" id="help-edit" onClick=${() => openHelp(cur.helpKey, `${cur.address}, ${cur.city || ''}`)} style="padding-left:0"><${Icon} n=${help ? 'edit' : 'plus'} size=${22} />${help ? 'Hilfe bearbeiten' : 'Hilfe ergänzen'}</button></div>
        ${next ? html`<div class="after"><${Icon} n="chevR" size=${20} /><span>Danach: <b>${next.no}</b> · ${next.address}${next.city ? ', ' + next.city : ''}</span></div>` : null}
      </section>

      ${s.settings.navApp === 'google' ? html`<div class="seg" role="group" aria-label="Fahrweise" data-guide="mode"><button type="button" aria-pressed=${!etappen ? 'true' : 'false'} onClick=${() => A.setMode('einzeln')}>Einzeln</button><button type="button" aria-pressed=${etappen ? 'true' : 'false'} onClick=${() => A.setMode('etappen')}>10er-Etappe</button></div>` : null}
      <${V.Bar} cls="drive-bar">
        ${main}
        <div class="pair" data-guide="pair">
          ${second}
          <button type="button" class="btn" id="problem" onClick=${onProblem}><${Icon} n="alert" size=${24} />Problem</button>
          ${hasSpeech(s) ? html`<button type="button" class="btn" id="speak" onClick=${speak}><${Icon} n="speaker" size=${24} />Vorlesen</button>` : null}
        </div>
      </${V.Bar}>
    </div>`;
  }

  // Menüpunkt „Kundenkartei“: die Liste selbst steckt in views-admin.js
  function Hilfen({ s }) { return html`<div class="wrap page stack"><${V.Kartei} s=${s} /></div>`; }

  Object.assign(V, { Fahren, Hilfen, HelpEditor, openHelp, readNames });
})(typeof window !== 'undefined' ? window : globalThis);
