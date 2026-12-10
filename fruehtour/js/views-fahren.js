(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect, useRef } = App.lib;
  const U = App.ui;
  const { Icon, Chip, Note, Progress, Field, Sheet } = U;
  const V = App.views = App.views || {};
  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) });
  const SEL = new Proxy({}, { get: (_, k) => (...a) => App.sel[k](...a) });
  const getState = () => App.store.getState();

  // ---------- Fotos groß ----------
  function PhotoView({ close, photos, index }) {
    const [i, setI] = useState(index || 0); const p = photos[i];
    return html`<${Sheet} title=${'Foto ' + (i + 1) + ' von ' + photos.length} onClose=${close}
      foot=${photos.length > 1 ? html`<button type="button" class="btn" disabled=${i === 0} onClick=${() => setI(i - 1)}><${Icon} n="chevL" />Zurück</button><button type="button" class="btn" disabled=${i === photos.length - 1} onClick=${() => setI(i + 1)}>Weiter<${Icon} n="chevR" /></button>` : null}>
      ${p ? html`<img src=${p.url} alt=${p.caption || 'Foto der Zugangshilfe'} style="width:100%;border-radius:12px;display:block" />` : null}
      ${p && p.caption ? html`<p style="margin-top:8px">${p.caption}</p>` : null}</${Sheet}>`;
  }

  // ---------- Video abspielen ----------
  const fmtMB = n => String(Math.round((n || 0) / 1048576 * 10) / 10).replace('.', ',') + ' MB';
  // src wird erst gesetzt, wenn das Fenster offen ist: vorher lädt nichts
  function VideoSheet({ close, video, title }) {
    const ref = useRef(null);
    const [bad, setBad] = useState(false);
    useEffect(() => {
      const el = ref.current;
      if (el) el.src = video.url;
      return () => { try { if (el) { el.pause(); el.removeAttribute('src'); el.load(); } } catch (e) { /* egal */ } };
    }, []);
    return html`<${Sheet} title=${title} onClose=${close}>
      ${bad ? html`<${Note} icon="info">Dieses Video lässt sich auf diesem Handy nicht abspielen.</${Note}>` : null}
      <video ref=${ref} class="vid" controls playsinline preload="metadata" style=${bad ? { display: 'none' } : null} onError=${() => setBad(true)}></video></${Sheet}>`;
  }
  function videoLabel(list, i) { return list.length > 1 ? 'Video ' + (i + 1) : 'Video'; }
  function playVideo(list, i) { U.showSheet(VideoSheet, { video: list[i], title: videoLabel(list, i) }); }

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
    const videos = h.videos || [];
    const [vbusy, setVbusy] = useState(false);
    const [vmsg, setVmsg] = useState('');
    const [vprog, setVprog] = useState(null);
    const vabort = useRef(null);
    const videoMsg = r => {
      const mbs = r.sizeMB != null ? String(r.sizeMB).replace('.', ',') : '';
      switch (r.reason) {
        case 'too_big': return mbs ? `Das Video hat ${mbs} MB. Mehr als 20 MB gehen nicht – bitte kürzer aufnehmen oder teilen.` : 'Das Video ist größer als 20 MB. Bitte kürzer aufnehmen oder teilen.';
        case 'type': return 'Das ist kein Video.';
        case 'too_long': { const sec = r.seconds || 0; return `Das Video dauert ${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} Minuten. Mehr als 3 Minuten gehen nicht – bitte teilen.`; }
        case 'undecodable': return 'Dieses Video kann das Handy nicht lesen.';
        case 'no_convert': return 'Auf diesem Gerät lässt sich das Video nicht verkleinern. Kurze MP4-Clips bis 20 MB gehen direkt.';
        case 'convert': return 'Das Verkleinern hat nicht geklappt. Versuch es nochmal oder nimm einen kürzeren Clip.';
        case 'cancelled': return 'Abgebrochen.';
        case 'max': return 'Mehr als 3 Videos gehen nicht.';
        case 'forbidden': return 'Videos können nur Admins hinzufügen.';
        case 'no_upload': return 'Hochladen geht hier gerade nicht.';
        case 'demo': return 'In der Vorführung geht das nicht.';
        case 'upload': return r.detail === 'too_large' ? 'Das Video ist zu groß. Bitte kürzer aufnehmen oder teilen.' : r.detail === 'unsupported_type' ? 'Dieses Videoformat geht nicht. Erlaubt sind MP4 und WebM.' : 'Das Hochladen hat nicht geklappt. Versuch es später nochmal.';
        default: return 'Das Video konnte nicht hinzugefügt werden.';
      }
    };
    const addVideo = async e => {
      const f = (e.target.files || [])[0]; e.target.value = '';
      if (!f) return;
      setVmsg(''); setVbusy(true); setVprog({ step: 'verkleinern', ratio: 0 });
      const ac = typeof AbortController !== 'undefined' ? new AbortController() : null; vabort.current = ac;
      try {
        await A.saveHelp(helpKey, { text, code, navPoint: parseNav(nav), label: title, ...extra() });
        const r = await A.addHelpVideo(helpKey, f, { onProgress: p => setVprog(p), signal: ac ? ac.signal : undefined });
        if (r && r.ok === false) setVmsg(videoMsg(r));
      } finally { vabort.current = null; setVprog(null); setVbusy(false); }
    };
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
        ${admin && s.caps && s.caps.assets ? html`<div class="field" id="help-videos"><span class="lbl">Videos (${videos.length} von 3)</span>
          ${videos.length ? html`<ul class="vlist">${videos.map((v, i) => html`<li key=${v.id}><span class="grow">Video ${i + 1} · ${fmtMB(v.size)}</span>
            <button type="button" class="ib" aria-label=${'Video ' + (i + 1) + ' abspielen'} onClick=${() => playVideo(videos, i)}><${Icon} n="play" /></button>
            <button type="button" class="ib" aria-label=${'Video ' + (i + 1) + ' entfernen'} disabled=${vbusy} onClick=${() => A.removeHelpVideo(helpKey, v.id)}><${Icon} n="x" /></button></li>`)}</ul>` : null}
          ${videos.length < 3 ? html`<div class="row" style="margin-top:10px">
            <label class="btn filebtn grow stack-label" aria-disabled=${vbusy ? 'true' : 'false'}><${Icon} n="image" />Aus Fotos<input type="file" id="help-video" accept="video/*" onChange=${addVideo} disabled=${vbusy} /></label>
            <label class="btn filebtn grow stack-label" aria-disabled=${vbusy ? 'true' : 'false'}><${Icon} n="camera" />Kamera<input type="file" id="help-video-cam" accept="video/*" capture="environment" onChange=${addVideo} disabled=${vbusy} /></label></div>` : null}
          ${vbusy && vprog && vprog.step === 'verkleinern' ? html`<div id="video-busy" role="status" style="margin-top:10px"><p class="hint" style="margin:0 0 6px">Video wird verkleinert … ${Math.round((vprog.ratio || 0) * 100)} %</p>
            <${Progress} value=${(vprog.ratio || 0) * 100} label="Verkleinern" />
            <button type="button" class="btn block" id="video-cancel" style="margin-top:8px" onClick=${() => { if (vabort.current) vabort.current.abort(); }}>Abbrechen</button></div>` : null}
          ${vbusy && !(vprog && vprog.step === 'verkleinern') ? html`<p class="hint" role="status" id="video-busy">Video wird hochgeladen … Bitte warten.</p>` : null}
          ${vmsg ? html`<p class="hint" role="alert" id="video-msg" style="color:var(--bad)">${vmsg}</p>` : null}
          <p class="hint">Videos bis 3 Minuten. Die App verkleinert sie vor dem Hochladen; das dauert etwa so lange wie das Video selbst. Lass die App so lange offen.</p>
        </div>` : null}
      </div></${Sheet}>`;
  }
  const NAMES_KEY = 'fruehtour-helpnames';
  function readNames() { try { return JSON.parse(root.localStorage.getItem(NAMES_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function rememberName(k, n) { try { const m = readNames(); if (m[k] !== n) { m[k] = n; root.localStorage.setItem(NAMES_KEY, JSON.stringify(m)); } } catch (e) { /* egal */ } }
  function openHelp(helpKey, title, opts) { rememberName(helpKey, title); U.showSheet(HelpEditor, { helpKey, title, admin: !!(opts && opts.admin) }); }

  // ---------- Melden ----------
  const REASONS = ['Niemand angetroffen', 'Adresse nicht gefunden', 'Kein Zugang', 'Annahme verweigert', 'Hinweis zur Adresse'];
  const HINT = 'Hinweis zur Adresse';
  // onSubmit({ kind, reason, text, file, removePhoto, notDelivered }) -> Promise
  function ReportSheet({ close, stop, onSubmit, onWithdraw }) {
    const s = App.useStore();
    const live = (s.tour && s.tour.stops.filter(x => x.id === stop.id)[0]) || stop;
    const rp = live.report;
    const startReason = rp ? (REASONS.includes(rp.reason) ? rp.reason : '') : '';
    const [choice, setChoice] = useState(startReason);
    const [text, setText] = useState(rp ? [startReason || !rp.reason ? '' : rp.reason, rp.text].filter(Boolean).join('\n') : '');
    const [file, setFile] = useState(null);
    const [drop, setDrop] = useState(false);
    const [preview, setPreview] = useState('');
    const [busy, setBusy] = useState(false);
    const canPhoto = !!(s.caps && s.caps.assets);
    const oldPhoto = rp && rp.photo && !drop ? rp.photo : null;
    useEffect(() => {
      if (!file) { setPreview(''); return undefined; }
      let u = ''; try { u = URL.createObjectURL(file); } catch (e) { u = ''; }
      setPreview(u);
      return () => { try { if (u) URL.revokeObjectURL(u); } catch (e) { /* egal */ } };
    }, [file]);
    const can = !!choice || !!text.trim();
    const send = async notDelivered => {
      if (!can || busy) return;
      const payload = { kind: choice === HINT || !choice ? 'hinweis' : 'problem', reason: choice, text, file, removePhoto: drop && !file, notDelivered };
      if (notDelivered && choice !== HINT && choice) payload.kind = 'problem';
      if (notDelivered && !choice) payload.kind = 'problem';
      setBusy(true);
      try { await onSubmit(payload, close); } finally { setBusy(false); }
    };
    const pick = r => setChoice(choice === r ? '' : r);
    const photoSrc = preview || (oldPhoto && oldPhoto.url) || '';
    return html`<${Sheet} title=${'Melden · Stopp ' + stop.no} onClose=${close}
      foot=${html`<button type="button" class="btn danger grow" id="report-send-nd" disabled=${!can || busy} onClick=${() => send(true)}>Melden · nicht zugestellt</button><button type="button" class="btn primary grow" id="report-send" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${!can || busy} onClick=${() => send(false)}>Melden</button>`}>
      <div class="stack-s">
        <div class="stack-s" role="group" aria-label="Was ist los?">${REASONS.map(r => html`<button type="button" class="btn block choice" style="justify-content:flex-start;min-height:56px" key=${r} aria-pressed=${choice === r ? 'true' : 'false'} onClick=${() => pick(r)}>${r}</button>`)}</div>
        <${Field} id="report-text" label="Was sollen die anderen wissen?"><textarea class="textarea" id="report-text" placeholder="z. B. Klingel ohne Namen, Sackerl vor die Tür gestellt" value=${text} onInput=${e => setText(e.target.value)}></textarea></${Field}>
        ${canPhoto ? html`<div class="field"><span class="lbl">Foto dazu</span>
          ${photoSrc ? html`<div class="photos"><div class="ph"><img src=${photoSrc} alt="Foto zur Meldung" /><button type="button" class="rm" aria-label="Foto entfernen" onClick=${() => { setFile(null); setDrop(true); }}><${Icon} n="x" size=${18} /></button></div></div>` : html`<div class="row">
            <label class="btn filebtn grow stack-label"><${Icon} n="image" />Aus Fotos<input type="file" id="report-file" accept="image/*" onChange=${e => { const f = (e.target.files || [])[0]; e.target.value = ''; if (f) setFile(f); }} /></label>
            <label class="btn filebtn grow stack-label"><${Icon} n="camera" />Kamera<input type="file" id="report-cam" accept="image/*" capture="environment" onChange=${e => { const f = (e.target.files || [])[0]; e.target.value = ''; if (f) setFile(f); }} /></label></div>`}</div>` : null}
        ${rp ? html`<button type="button" class="btn quiet block" id="report-withdraw" onClick=${() => onWithdraw(close)}><${Icon} n="undo" size=${22} />Meldung zurückziehen</button>` : null}
        <p class="hint">Die Meldung geht an den Admin. „Melden“ lässt den Stopp, wie er ist. „nicht zugestellt“ geht weiter zum nächsten.</p>
      </div></${Sheet}>`;
  }

  // ---------- Stoppliste ----------
  function StopListSheet({ close, onPick }) {
    const s = App.useStore(); const tour = s.tour;
    if (!tour) return null;
    const cur = SEL.currentStop(tour);
    return html`<${Sheet} title="Alle Stopps" onClose=${close}>
      <ul class="list">${tour.stops.map(st => {
        const isCur = cur && cur.id === st.id;
        return html`<li key=${st.id} class=${(st.status === 'done' ? 'is-done ' : '') + (isCur ? 'is-current' : '')}>
          <button type="button" class="item" data-stop=${st.id} aria-label=${`Stopp ${st.no} ansehen: ${st.address}`} onClick=${() => { close(); if (onPick) onPick(st.id); }}><span class=${'sign ' + (st.status === 'done' ? 'done' : st.status === 'problem' ? 'bad' : 'plain')}>${st.status === 'done' ? html`<${Icon} n="check" size=${24} />` : st.no}</span>
            <span class="grow"><span class="t" style="display:block">${st.address}</span>
            <span class="s" style="display:block">${[st.city, st.name].filter(Boolean).join(' · ')}</span>
            <span style="display:block;margin-top:2px">${st.status === 'done' ? html`<${Chip} tone="ok" icon="check">erledigt${st.doneAt ? ' ' + U.fmtTime(st.doneAt) : ''}</${Chip}>` : st.status === 'problem' ? html`<${Chip} tone="bad" icon="alert">nicht zugestellt${st.problem ? ': ' + st.problem : ''}</${Chip}>` : isCur ? html`<${Chip} tone="warn" icon="nav">jetzt</${Chip}>` : html`<${Chip}>offen</${Chip}>`}${st.report && st.status !== 'problem' ? html` <${Chip} tone="info" icon="msg">gemeldet</${Chip}>` : null}</span></span></button>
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
    const [expId, setExpId] = useState(null);
    // Blättern: ein anderer Stopp wird nur angesehen (peekId), „dran“ bleibt immer der erste offene
    const [peekId, setPeek] = useState(null);
    useEffect(() => { if (!cur) A.finishTour(); }, [!cur]);
    useEffect(() => { setPeek(null); }, [cur && cur.id]);
    if (!cur) return null;
    const next = SEL.nextStop(tour);
    const prog = SEL.progress(tour);
    const peek = peekId ? tour.stops.filter(x => x.id === peekId)[0] : null;
    const view = peek && peek.id !== cur.id ? peek : cur;
    const viewing = view !== cur;
    const vIdx = tour.stops.findIndex(x => x.id === view.id);
    const idx = vIdx + 1;
    const show = id => { setPeek(id && id !== cur.id ? id : null); setExpId(null); try { root.scrollTo(0, 0); } catch (e) { /* egal */ } };
    const step = d => { const st = tour.stops[vIdx + d]; if (st) show(st.id); };
    const etappen = tour.mode === 'etappen' && s.settings.navApp === 'google';
    const et = etappen ? SEL.etappe(s) : null;
    const eta = prog.done >= 3 ? SEL.eta(s) : null;
    const help = SEL.helpFor(s, view);
    const photos = (help && help.photos) || [];
    const videos = (help && help.videos) || [];
    const open = expId === view.id;
    const pcs = SEL.pieces(view);
    const nextHelp = (() => { const h = next ? SEL.helpFor(s, next) : null; return !!(h && (h.text || h.code || (h.photos || []).length || (h.videos || []).length)); })();
    const isLastOpen = prog.open <= 1;
    const nextUrl = next ? SEL.navUrl(s, next) : '';
    const curUrl = SEL.navUrl(s, cur);
    const undoToast = (msg) => U.toast(msg, { label: 'Rückgängig', run: () => { A.undo(); } });

    const finishIfDone = () => { const t = getState().tour; if (t && !SEL.currentStop(t)) A.finishTour(); };
    const onDone = booking(() => { A.markDone(cur.id); undoToast(`Stopp ${cur.no} erledigt`); finishIfDone(); });
    const onDoneNav = booking(() => { A.markDoneNav(cur.id); undoToast(`Stopp ${cur.no} erledigt`); finishIfDone(); });
    // kurz nach einem Start oder einer Verbuchung liegt „Melden“ oft genau dort, wo eben noch der Hauptknopf war
    const submitReport = async (p, close) => {
      const no = cur.no;
      const pr = A.reportStop(cur.id, p);
      if (p.file) { await pr.catch(() => null); }
      close();
      if (p.notDelivered) finishIfDone();
      let res = null;
      try { res = await pr; } catch (e) { res = null; }
      undoToast(res && res.sent ? `Stopp ${no}: gemeldet` : `Stopp ${no}: gespeichert – noch nicht gesendet`);
    };
    const withdraw = async close => { const no = cur.no; close(); await A.withdrawReport(cur.id); undoToast(`Stopp ${no}: Meldung zurückgezogen`); };
    const onReport = () => Date.now() - lastBook < 1000 ? null : U.showSheet(ReportSheet, { stop: cur, onSubmit: submitReport, onWithdraw: withdraw });
    const NavIcon = n => html`<${Icon} n=${n} size=${30} />`;

    // Hauptknopf: sagt immer, was als Nächstes zu tun ist
    let main; let second = null; // second: erster Knopf der zweiten Reihe
    const doneLink = (cls, label, icon, guide) => isLastOpen
      ? html`<button type="button" class=${cls} data-role="done" data-guide=${guide} id="done" onClick=${onDone}>${icon}${label}</button>`
      : html`<a class=${cls} data-role="done" data-guide=${guide} id="done" href=${nextUrl} target="_blank" rel="noopener" onClick=${onDoneNav}>${icon}${label}</a>`;
    const navNow = html`<a class="btn go" href=${curUrl} target="_blank" rel="noopener" id="nav-now" onClick=${() => A.markNav(cur.id)}><${Icon} n="nav" size=${24} />Navigation</a>`;
    if (et) {
      if (et.finished) {
        main = et.nextUrl
          ? html`<a class="btn primary go block" data-role="etappe" data-guide="main" id="next-etappe" href=${et.nextUrl} target="_blank" rel="noopener" onClick=${booking(() => { A.startEtappe(); A.markEtappeNav(); })}>${NavIcon('route')}Nächste Etappe öffnen</a>`
          : html`<button type="button" class="btn primary block" data-role="etappe" data-guide="main" id="next-etappe" onClick=${booking(() => { A.startEtappe(); U.toast('Nächste Etappe gestartet.'); })}>${NavIcon('route')}Nächste Etappe starten</button>`;
      } else if (!et.opened && et.url) {
        main = html`<a class="btn primary go block" data-role="etappe" data-guide="main" id="etappe-main" href=${et.url} target="_blank" rel="noopener" onClick=${starting(() => A.markEtappeNav())}>${NavIcon('route')}Etappe in Google Maps öffnen</a>`;
      } else {
        main = html`<button type="button" class="btn primary block" data-role="done" data-guide="main" id="done" onClick=${onDone}>${NavIcon('check')}${isLastOpen ? 'Zugestellt · Tour fertig' : 'Zugestellt'}</button>`;
      }
      second = navNow;
    } else if (!cur.navAt && curUrl) {
      main = html`<a class="btn primary go block" data-role="nav" data-guide="main" id="nav-start" href=${curUrl} target="_blank" rel="noopener" onClick=${starting(() => A.markNav(cur.id))}>${NavIcon('nav')}Navigation starten</a>`;
      second = doneLink('btn', 'Zugestellt', html`<${Icon} n="check" size=${24} />`);
    } else {
      main = isLastOpen
        ? html`<button type="button" class="btn primary block" data-role="done" data-guide="main" id="done" onClick=${onDone}>${NavIcon('check')}Zugestellt · Tour fertig</button>`
        : doneLink('btn primary block', 'Zugestellt & weiter', NavIcon('check'), 'main');
      second = curUrl ? navNow : null;
    }
    // Ein anderer Stopp ist nur zur Ansicht da: hinfahren, abhaken bzw. wieder öffnen, oder zurück zum aktuellen
    let peekLeft = null, peekRight = null;
    if (viewing) {
      const vUrl = SEL.navUrl(s, view);
      main = vUrl ? html`<a class="btn primary go block" id="peek-nav" href=${vUrl} target="_blank" rel="noopener" onClick=${starting(() => { })}>${NavIcon('nav')}Navigation zu Stopp ${view.no}</a>` : null;
      peekLeft = html`<button type="button" class="btn" id="peek-back" onClick=${starting(() => show(null))}><${Icon} n="undo" size=${24} />Zu Stopp ${cur.no}</button>`;
      peekRight = view.status === 'open'
        ? html`<button type="button" class="btn" id="peek-done" onClick=${booking(() => { const no = view.no; A.markDone(view.id); show(null); undoToast(`Stopp ${no} erledigt`); finishIfDone(); })}><${Icon} n="check" size=${24} />Zugestellt</button>`
        : html`<button type="button" class="btn" id="peek-reopen" onClick=${booking(() => { const no = view.no; A.reopen(view.id); show(null); U.toast(`Stopp ${no} ist wieder offen`); })}><${Icon} n="undo" size=${24} />Wieder öffnen</button>`;
    }

    return html`<div class="wrap page has-bar stack drive">
      <div class="stack-s" data-guide="drive-head">
        <div class="drive-head"><span class="where" id="where"><span>Stopp ${idx}</span> <span>von ${tour.stops.length}</span></span>
          <span class="pager" role="group" aria-label="Stopps durchblättern"><button type="button" class="ib boxed" id="stop-prev" aria-label="Voriger Stopp" disabled=${vIdx <= 0} onClick=${() => step(-1)}><${Icon} n="chevL" size=${26} /></button><button type="button" class="ib boxed" id="stop-next" aria-label="Nächster Stopp" disabled=${vIdx >= tour.stops.length - 1} onClick=${() => step(1)}><${Icon} n="chevR" size=${26} /></button></span>
          <span class="clock" aria-label="Uhrzeit">${U.fmtTime(now)}</span></div>
        <${Progress} value=${tour.stops.length ? (prog.done + prog.problems) / tour.stops.length * 100 : 0} label="Tour-Fortschritt" />
        <div class="row">
          ${eta && eta.finishAt ? html`<${Chip} tone=${eta.late ? 'warn' : 'ok'} icon=${eta.late ? 'alert' : 'clock'}>Ende ca. ${timeOf(eta.finishAt)}${eta.deadline ? ' · Schluss ' + timeOf(eta.deadline) : ''}${eta.late ? ' · knapp' : ''}</${Chip}>` : html`<span class="muted" style="font-size:16px">${prog.done} erledigt${prog.problems ? ' · ' + prog.problems + ' nicht zugestellt' : ''}</span>`}
          <span class="grow"></span>
          <button type="button" class="btn small" id="open-list" onClick=${() => U.showSheet(StopListSheet, { onPick: show })}><${Icon} n="list" size=${22} />Liste</button>
        </div>
      </div>

      ${et ? html`<div class="etappe-band"><div class="grow"><div class="t">Etappe ${et.index + 1} von ${et.count} · Stopps ${et.from}–${et.to}</div>${et.finished ? html`<div class="muted" style="font-size:16px">Geschafft</div>` : et.openCount < et.total ? html`<div class="muted" id="etappe-rest" style="font-size:16px">Noch offen: ${et.openFrom === et.openTo ? 'Stopp ' + et.openFrom : 'Stopp ' + et.openFrom + '–' + et.openTo} · nur ${et.openCount === 1 ? 'dieser geht' : 'diese gehen'} an Google Maps</div>` : null}</div>
        ${et.url ? html`<a class="btn small" href=${et.url} target="_blank" rel="noopener" id="etappe-open"><${Icon} n="nav" size=${22} />In Google Maps öffnen</a>` : null}</div>` : null}

      <section class=${'stopcard' + (viewing ? ' peek' : '')} data-guide="stopcard" aria-label=${'Stopp ' + view.no}>
        ${viewing ? html`<div class="peekband" id="peek-band">${view.status === 'done' ? html`<${Chip} tone="ok" icon="check">erledigt${view.doneAt ? ' ' + U.fmtTime(view.doneAt) : ''}</${Chip}>` : view.status === 'problem' ? html`<${Chip} tone="bad" icon="alert">nicht zugestellt</${Chip}>` : html`<${Chip}>noch offen</${Chip}>`}<span>Nur Ansicht · dran ist Stopp ${cur.no}</span></div>` : null}
        <div class="top"><span class="sign big" aria-label=${'Stoppnummer ' + view.no}>${view.no}</span>
          <div class="grow"><div class="addr" id="stop-address">${view.address}</div><div class="city">${[view.plz, view.city].filter(Boolean).join(' ')}</div></div></div>
        ${view.name ? html`<div class="who">${view.name}</div>` : null}
        ${(view.bags || 1) >= 2 ? html`<div class="bagsblock" id="stop-bags"><${Icon} n="bag" size=${28} /><b>${view.bags} Sackerl</b></div>` : null}
        ${App.model.notPacked(cur).length ? html`<div class="notpacked" id="stop-notpacked"><${Icon} n="alert" size=${24} /><span>Beim Packen nicht abgehakt: ${App.model.notPackedText(cur)}</span></div>` : null}
        ${view.note ? html`<div class="ablage" data-guide="ablage"><div class="lbl"><${Icon} n="bag" size=${20} />Ablage</div><div class="txt">${view.note}</div></div>` : null}
        ${((view.marks || []).length || view.unsure || view.cut) ? html`<div class="chips">${V.MarkChips({ stop: cur })}${view.unsure ? html`<${Chip} tone="warn" icon="alert">Unsicher gelesen: ${view.unsure}</${Chip}>` : null}${view.cut ? html`<${Chip} tone="warn" icon="alert">Zettel abgeschnitten</${Chip}>` : null}</div>` : null}
        ${(view.marks || []).includes('RKL') ? html`<div class="rkl-hint">${App.model.MARKS.RKL.hint}</div>` : null}
        ${help && (help.text || help.code || photos.length || videos.length) ? html`<div class="help" data-guide="help"><div class="row" style="align-items:flex-start"><${Icon} n="key" size=${24} /><div class="grow">
            ${help.text ? html`<p>${help.text}</p>` : null}${help.code ? html`<div class="code">Code ${help.code}</div>` : null}</div></div>
          ${photos.length ? html`<div class="photos helpphotos">${photos.map((p, i) => html`<button type="button" key=${p.id} aria-label=${'Foto ' + (i + 1) + ' groß'} onClick=${() => U.showSheet(PhotoView, { photos, index: i })}><img src=${p.url} alt=${p.caption || 'Zugangshilfe'} /></button>`)}</div>` : null}
          ${videos.length ? html`<div class="vbtns">${videos.map((v, i) => html`<button type="button" key=${v.id} class="btn block vbtn" onClick=${() => playVideo(videos, i)}><${Icon} n="play" />${videos.length > 1 ? 'Video ' + (i + 1) : 'Video ansehen'}</button>`)}</div>` : null}</div>` : null}
        ${(view.items || []).length ? html`<div class="contents"><button type="button" class="contents-btn" id="contents-toggle" aria-expanded=${open ? 'true' : 'false'} aria-controls="contents-list" onClick=${() => setExpId(open ? null : view.id)}><span>Inhalt · ${pcs} Stück · ${view.bags || 1} Sackerl</span><${Icon} n=${open ? 'chevU' : 'chevD'} size=${24} /></button>
          ${open ? html`<div class="items" id="contents-list" aria-label="Artikel">${view.items.map((it, i) => html`<span class="q" key=${'q' + i}>${it.qty} ×</span><span class="n" key=${'n' + i}>${it.name}</span>`)}</div>` : null}</div>` : null}
        ${view.report ? html`<div class="reported" id="reported"><${Icon} n="check" size=${20} /><span>gemeldet: ${App.model.reportText(view.report) || 'Hinweis'}${view.report.sent ? '' : ' · nicht gesendet'}</span></div>` : null}
        ${next && !viewing ? html`<div class="after"><${Icon} n="chevR" size=${20} /><div class="grow"><div>Danach: <b>${next.no}</b> · ${next.address}${next.city ? ', ' + next.city : ''}</div>
          ${nextHelp || (next.marks || []).includes('RKL') || (next.bags || 1) >= 2 || next.note ? html`<div class="after-more">${nextHelp || (next.marks || []).includes('RKL') || (next.bags || 1) >= 2 ? html`<span class="after-tags">${(next.bags || 1) >= 2 ? html`<span class="tag warn"><${Icon} n="bag" size=${16} />${next.bags} Sackerl</span>` : null}${nextHelp ? html`<span class="tag"><${Icon} n="key" size=${16} />Zugangshilfe vorhanden</span>` : null}${(next.marks || []).includes('RKL') ? html`<span class="tag warn"><${Icon} n="alert" size=${16} />Reklamation</span>` : null}</span>` : null}${next.note ? html`<span class="after-note">${next.note}</span>` : null}</div>` : null}</div></div>` : null}
      </section>

      ${s.settings.navApp === 'google' ? html`<div class="seg" role="group" aria-label="Fahrweise" data-guide="mode"><button type="button" aria-pressed=${!etappen ? 'true' : 'false'} onClick=${() => A.setMode('einzeln')}>Einzeln</button><button type="button" aria-pressed=${etappen ? 'true' : 'false'} onClick=${() => A.setMode('etappen')}>10er-Etappe</button></div>` : null}
      <${V.Bar} cls="drive-bar">
        ${main}
        <div class="pair" data-guide="pair">
          ${viewing ? peekLeft : second}
          ${viewing ? peekRight : html`<button type="button" class="btn" id="problem" onClick=${onReport}><${Icon} n=${cur.report ? 'check' : 'alert'} size=${24} />Melden</button>`}
        </div>
      </${V.Bar}>
    </div>`;
  }

  // Menüpunkt „Kundenkartei“: die Liste selbst steckt in views-admin.js
  function Hilfen({ s }) { return html`<div class="wrap page stack"><${V.Kartei} s=${s} /></div>`; }

  Object.assign(V, { Fahren, Hilfen, HelpEditor, openHelp, readNames, PhotoView });
})(typeof window !== 'undefined' ? window : globalThis);
