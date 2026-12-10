(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect, useRef } = App.lib;
  const U = App.ui;
  const tr = (k, v) => App.i18n.t(k, v); // Text in der gewählten Sprache; der deutsche Text ist der Schlüssel
  const trMark = App.i18n.mark;          // nur kennzeichnen (feste Listen am Dateianfang), übersetzt wird beim Zeichnen mit tr(wert)
  const { Icon, Chip, Note, Progress, Field, Sheet } = U;
  const V = App.views = App.views || {};
  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) });
  const SEL = new Proxy({}, { get: (_, k) => (...a) => App.sel[k](...a) });
  const getState = () => App.store.getState();

  // ---------- Fotos groß ----------
  function PhotoView({ close, photos, index }) {
    const [i, setI] = useState(index || 0); const p = photos[i];
    return html`<${Sheet} title=${tr('Foto {n} von {total}', { n: i + 1, total: photos.length })} onClose=${close}
      foot=${photos.length > 1 ? html`<button type="button" class="btn" disabled=${i === 0} onClick=${() => setI(i - 1)}><${Icon} n="chevL" />${tr('Zurück')}</button><button type="button" class="btn" disabled=${i === photos.length - 1} onClick=${() => setI(i + 1)}>${tr('Weiter')}<${Icon} n="chevR" /></button>` : null}>
      ${p ? html`<img src=${p.url} alt=${p.caption || tr('Foto der Zugangshilfe')} style="width:100%;border-radius:12px;display:block" />` : null}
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
      ${bad ? html`<${Note} icon="info">${tr('Dieses Video lässt sich auf diesem Handy nicht abspielen.')}</${Note}>` : null}
      <video ref=${ref} class="vid" controls playsinline preload="metadata" style=${bad ? { display: 'none' } : null} onError=${() => setBad(true)}></video></${Sheet}>`;
  }
  function videoLabel(list, i) { return list.length > 1 ? tr('Video {n}', { n: i + 1 }) : tr('Video'); }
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
        case 'too_big': return mbs ? tr('Das Video hat {mb} MB. Mehr als 20 MB gehen nicht – bitte kürzer aufnehmen oder teilen.', { mb: mbs }) : tr('Das Video ist größer als 20 MB. Bitte kürzer aufnehmen oder teilen.');
        case 'type': return tr('Das ist kein Video.');
        case 'too_long': { const sec = r.seconds || 0; return tr('Das Video dauert {time} Minuten. Mehr als 3 Minuten gehen nicht – bitte teilen.', { time: Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0') }); }
        case 'undecodable': return tr('Dieses Video kann das Handy nicht lesen.');
        case 'no_convert': return tr('Auf diesem Gerät lässt sich das Video nicht verkleinern. Kurze MP4-Clips bis 20 MB gehen direkt.');
        case 'convert': return tr('Das Verkleinern hat nicht geklappt. Versuch es nochmal oder nimm einen kürzeren Clip.');
        case 'cancelled': return tr('Abgebrochen.');
        case 'max': return tr('Mehr als 3 Videos gehen nicht.');
        case 'forbidden': return tr('Videos können nur Admins hinzufügen.');
        case 'no_upload': return tr('Hochladen geht hier gerade nicht.');
        case 'demo': return tr('In der Vorführung geht das nicht.');
        case 'upload': return r.detail === 'too_large' ? tr('Das Video ist zu groß. Bitte kürzer aufnehmen oder teilen.') : r.detail === 'unsupported_type' ? tr('Dieses Videoformat geht nicht. Erlaubt sind MP4 und WebM.') : tr('Das Hochladen hat nicht geklappt. Versuch es später nochmal.');
        default: return tr('Das Video konnte nicht hinzugefügt werden.');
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
          if (r && r.ok === false) U.toast(r.reason === 'max' ? tr('Mehr als 4 Fotos gehen nicht.') : tr('Das Foto konnte nicht gelesen werden.'), { bad: true });
        }
      } finally { setBusy(false); }
    };
    const save = async () => {
      await A.saveHelp(helpKey, { text: text.trim(), code: code.trim(), navPoint: parseNav(nav), label: title, ...extra() });
      U.toast(SEL.mayWrite(getState()) ? tr('Gespeichert') : tr('Gespeichert – nur auf diesem Gerät')); close();
    };
    return html`<${Sheet} title=${tr('Kundenkartei')} onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>${tr('Abbrechen')}</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${navBad} onClick=${save}>${tr('Speichern')}</button>`}>
      <div class="stack-s">
        <p class="muted" style="margin:0">${title}</p>
        <${Note} icon="info">${SEL.mayWrite(s) ? tr('Alle, die diese Seite nutzen dürfen, sehen diese Hilfe. Keine privaten Daten eintragen.') : tr('Du kannst hier nur lesen. Deine Änderungen bleiben auf diesem Gerät.')}</${Note}>
        ${h.unsynced ? html`<div><${Chip} tone="warn">${tr('nur auf diesem Gerät')}</${Chip}></div>` : null}
        ${admin ? html`<${Field} id="help-kname" label=${tr('Name (optional)')}><input class="input" id="help-kname" autocomplete="off" value=${kname} onInput=${e => setKname(e.target.value)} /></${Field}>` : null}
        <${Field} id="help-text" label=${tr('Kurze Beschreibung')}><textarea class="textarea" id="help-text" placeholder=${tr('z. B. Hintere Tür beim Hof, Klingel links')} value=${text} onInput=${e => setText(e.target.value)}></textarea></${Field}>
        <${Field} id="help-code" label=${tr('Code')}><input class="input" id="help-code" autocomplete="off" value=${code} onInput=${e => setCode(e.target.value)} /></${Field}>
        <${Field} id="help-nav" label=${tr('Navigationspunkt (Breite, Länge)')} hint=${navBad ? tr('So nicht lesbar. Beispiel: 47.8095, 13.0550') : tr('Optional. Maps führt dich dann genau dorthin.')}><input class="input" id="help-nav" inputmode="decimal" placeholder="47.8095, 13.0550" value=${nav} onInput=${e => setNav(e.target.value)} /></${Field}>
        <div class="field"><span class="lbl">${tr('Fotos ({n} von 4)', { n: photos.length })}</span>
          ${photos.length ? html`<div class="photos">${photos.map(p => html`<div class="ph" key=${p.id}><img src=${p.url} alt=${p.caption || tr('Foto')} /><button type="button" class="rm" aria-label=${tr('Foto entfernen')} onClick=${() => A.removeHelpPhoto(helpKey, p.id)}><${Icon} n="x" size=${18} /></button></div>`)}</div>` : null}
          ${photos.length < 4 ? html`<div class="row" style="margin-top:10px">
            <label class="btn filebtn grow stack-label" aria-disabled=${busy ? 'true' : 'false'}><${Icon} n="image" />${tr('Aus Fotos')}<input type="file" id="help-file" accept="image/*" multiple onChange=${addPhoto} disabled=${busy} /></label>
            <label class="btn filebtn grow stack-label"><${Icon} n="camera" />${tr('Kamera')}<input type="file" id="help-cam" accept="image/*" capture="environment" onChange=${addPhoto} disabled=${busy} /></label></div>` : null}
        </div>
        ${admin && s.caps && s.caps.assets ? html`<div class="field" id="help-videos"><span class="lbl">${tr('Videos ({n} von 3)', { n: videos.length })}</span>
          ${videos.length ? html`<ul class="vlist">${videos.map((v, i) => html`<li key=${v.id}><span class="grow">${tr('Video {n} · {size}', { n: i + 1, size: fmtMB(v.size) })}</span>
            <button type="button" class="ib" aria-label=${tr('Video {n} abspielen', { n: i + 1 })} onClick=${() => playVideo(videos, i)}><${Icon} n="play" /></button>
            <button type="button" class="ib" aria-label=${tr('Video {n} entfernen', { n: i + 1 })} disabled=${vbusy} onClick=${() => A.removeHelpVideo(helpKey, v.id)}><${Icon} n="x" /></button></li>`)}</ul>` : null}
          ${videos.length < 3 ? html`<div class="row" style="margin-top:10px">
            <label class="btn filebtn grow stack-label" aria-disabled=${vbusy ? 'true' : 'false'}><${Icon} n="image" />${tr('Aus Fotos')}<input type="file" id="help-video" accept="video/*" onChange=${addVideo} disabled=${vbusy} /></label>
            <label class="btn filebtn grow stack-label" aria-disabled=${vbusy ? 'true' : 'false'}><${Icon} n="camera" />${tr('Kamera')}<input type="file" id="help-video-cam" accept="video/*" capture="environment" onChange=${addVideo} disabled=${vbusy} /></label></div>` : null}
          ${vbusy && vprog && vprog.step === 'verkleinern' ? html`<div id="video-busy" role="status" style="margin-top:10px"><p class="hint" style="margin:0 0 6px">${tr('Video wird verkleinert … {p} %', { p: Math.round((vprog.ratio || 0) * 100) })}</p>
            <${Progress} value=${(vprog.ratio || 0) * 100} label=${tr('Verkleinern')} />
            <button type="button" class="btn block" id="video-cancel" style="margin-top:8px" onClick=${() => { if (vabort.current) vabort.current.abort(); }}>${tr('Abbrechen')}</button></div>` : null}
          ${vbusy && !(vprog && vprog.step === 'verkleinern') ? html`<p class="hint" role="status" id="video-busy">${tr('Video wird hochgeladen … Bitte warten.')}</p>` : null}
          ${vmsg ? html`<p class="hint" role="alert" id="video-msg" style="color:var(--bad)">${vmsg}</p>` : null}
          <p class="hint">${tr('Videos bis 3 Minuten. Die App verkleinert sie vor dem Hochladen; das dauert etwa so lange wie das Video selbst. Lass die App so lange offen.')}</p>
        </div>` : null}
      </div></${Sheet}>`;
  }
  const NAMES_KEY = 'fruehtour-helpnames';
  function readNames() { try { return JSON.parse(root.localStorage.getItem(NAMES_KEY) || '{}') || {}; } catch (e) { return {}; } }
  function rememberName(k, n) { try { const m = readNames(); if (m[k] !== n) { m[k] = n; root.localStorage.setItem(NAMES_KEY, JSON.stringify(m)); } } catch (e) { /* egal */ } }
  function openHelp(helpKey, title, opts) { rememberName(helpKey, title); U.showSheet(HelpEditor, { helpKey, title, admin: !!(opts && opts.admin) }); }

  // ---------- Melden ----------
  const REASONS = [trMark('Niemand angetroffen'), trMark('Adresse nicht gefunden'), trMark('Kein Zugang'), trMark('Annahme verweigert'), trMark('Hinweis zur Adresse')];
  const HINT = trMark('Hinweis zur Adresse');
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
    return html`<${Sheet} title=${tr('Melden · Stopp {no}', { no: stop.no })} onClose=${close}
      foot=${html`<button type="button" class="btn danger grow" id="report-send-nd" disabled=${!can || busy} onClick=${() => send(true)}>${tr('Melden · nicht zugestellt')}</button><button type="button" class="btn primary grow" id="report-send" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${!can || busy} onClick=${() => send(false)}>${tr('Melden')}</button>`}>
      <div class="stack-s">
        <div class="stack-s" role="group" aria-label=${tr('Was ist los?')}>${REASONS.map(r => html`<button type="button" class="btn block choice" style="justify-content:flex-start;min-height:56px" key=${r} aria-pressed=${choice === r ? 'true' : 'false'} onClick=${() => pick(r)}>${tr(r)}</button>`)}</div>
        <${Field} id="report-text" label=${tr('Was sollen die anderen wissen?')}><textarea class="textarea" id="report-text" placeholder=${tr('z. B. Klingel ohne Namen, Sackerl vor die Tür gestellt')} value=${text} onInput=${e => setText(e.target.value)}></textarea></${Field}>
        ${canPhoto ? html`<div class="field"><span class="lbl">${tr('Foto dazu')}</span>
          ${photoSrc ? html`<div class="photos"><div class="ph"><img src=${photoSrc} alt=${tr('Foto zur Meldung')} /><button type="button" class="rm" aria-label=${tr('Foto entfernen')} onClick=${() => { setFile(null); setDrop(true); }}><${Icon} n="x" size=${18} /></button></div></div>` : html`<div class="row">
            <label class="btn filebtn grow stack-label"><${Icon} n="image" />${tr('Aus Fotos')}<input type="file" id="report-file" accept="image/*" onChange=${e => { const f = (e.target.files || [])[0]; e.target.value = ''; if (f) setFile(f); }} /></label>
            <label class="btn filebtn grow stack-label"><${Icon} n="camera" />${tr('Kamera')}<input type="file" id="report-cam" accept="image/*" capture="environment" onChange=${e => { const f = (e.target.files || [])[0]; e.target.value = ''; if (f) setFile(f); }} /></label></div>`}</div>` : null}
        ${rp ? html`<button type="button" class="btn quiet block" id="report-withdraw" onClick=${() => onWithdraw(close)}><${Icon} n="undo" size=${22} />${tr('Meldung zurückziehen')}</button>` : null}
        <p class="hint">${tr('Die Meldung geht an den Admin. „Melden“ lässt den Stopp, wie er ist. „nicht zugestellt“ geht weiter zum nächsten.')}</p>
      </div></${Sheet}>`;
  }

  // ---------- Stoppliste ----------
  function StopListSheet({ close, onPick }) {
    const s = App.useStore(); const tour = s.tour;
    if (!tour) return null;
    const cur = SEL.currentStop(tour);
    return html`<${Sheet} title=${tr('Alle Stopps')} onClose=${close}>
      <ul class="list">${tour.stops.map(st => {
        const isCur = cur && cur.id === st.id;
        return html`<li key=${st.id} class=${(st.status === 'done' ? 'is-done ' : '') + (isCur ? 'is-current' : '')}>
          <button type="button" class="item" data-stop=${st.id} aria-label=${tr('Stopp {no} ansehen: {address}', { no: st.no, address: st.address })} onClick=${() => { close(); if (onPick) onPick(st.id); }}><span class=${'sign ' + (st.status === 'done' ? 'done' : st.status === 'problem' ? 'bad' : 'plain')}>${st.status === 'done' ? html`<${Icon} n="check" size=${24} />` : st.no}</span>
            <span class="grow"><span class="t" style="display:block">${st.address}</span>
            <span class="s" style="display:block">${[st.city, st.name].filter(Boolean).join(' · ')}</span>
            <span style="display:block;margin-top:2px">${st.status === 'done' ? html`<${Chip} tone="ok" icon="check">${st.doneAt ? tr('erledigt {time}', { time: U.fmtTime(st.doneAt) }) : tr('erledigt')}</${Chip}>` : st.status === 'problem' ? html`<${Chip} tone="bad" icon="alert">${st.problem ? tr('nicht zugestellt: {reason}', { reason: tr(st.problem) }) : tr('nicht zugestellt')}</${Chip}>` : isCur ? html`<${Chip} tone="warn" icon="nav">${tr('jetzt')}</${Chip}>` : html`<${Chip}>${tr('offen')}</${Chip}>`}${st.report && st.status !== 'problem' ? html` <${Chip} tone="info" icon="msg">${tr('gemeldet')}</${Chip}>` : null}</span></span></button>
          ${st.status !== 'open' ? html`<button type="button" class="ib" style="align-self:center" aria-label=${tr('Stopp {no} wieder öffnen', { no: st.no })} onClick=${() => { A.reopen(st.id); U.toast(tr('Stopp {no} ist wieder offen', { no: st.no })); }}><${Icon} n="undo" /></button>` : null}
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
    const undoToast = (msg) => U.toast(msg, { label: tr('Rückgängig'), run: () => { A.undo(); } });

    const finishIfDone = () => { const t = getState().tour; if (t && !SEL.currentStop(t)) A.finishTour(); };
    const onDone = booking(() => { A.markDone(cur.id); undoToast(tr('Stopp {no} erledigt', { no: cur.no })); finishIfDone(); });
    const onDoneNav = booking(() => { A.markDoneNav(cur.id); undoToast(tr('Stopp {no} erledigt', { no: cur.no })); finishIfDone(); });
    // kurz nach einem Start oder einer Verbuchung liegt „Melden“ oft genau dort, wo eben noch der Hauptknopf war
    const submitReport = async (p, close) => {
      const no = cur.no;
      const pr = A.reportStop(cur.id, p);
      if (p.file) { await pr.catch(() => null); }
      close();
      if (p.notDelivered) finishIfDone();
      let res = null;
      try { res = await pr; } catch (e) { res = null; }
      undoToast(res && res.sent ? tr('Stopp {no}: gemeldet', { no }) : tr('Stopp {no}: gespeichert – noch nicht gesendet', { no }));
    };
    const withdraw = async close => { const no = cur.no; close(); await A.withdrawReport(cur.id); undoToast(tr('Stopp {no}: Meldung zurückgezogen', { no })); };
    const onReport = () => Date.now() - lastBook < 1000 ? null : U.showSheet(ReportSheet, { stop: cur, onSubmit: submitReport, onWithdraw: withdraw });
    const NavIcon = n => html`<${Icon} n=${n} size=${30} />`;

    // Hauptknopf: sagt immer, was als Nächstes zu tun ist
    let main; let second = null; // second: erster Knopf der zweiten Reihe
    const doneLink = (cls, label, icon, guide) => isLastOpen
      ? html`<button type="button" class=${cls} data-role="done" data-guide=${guide} id="done" onClick=${onDone}>${icon}${label}</button>`
      : html`<a class=${cls} data-role="done" data-guide=${guide} id="done" href=${nextUrl} target="_blank" rel="noopener" onClick=${onDoneNav}>${icon}${label}</a>`;
    const navNow = html`<a class="btn go" href=${curUrl} target="_blank" rel="noopener" id="nav-now" onClick=${() => A.markNav(cur.id)}><${Icon} n="nav" size=${24} />${tr('Navigation')}</a>`;
    if (et) {
      if (et.finished) {
        main = et.nextUrl
          ? html`<a class="btn primary go block" data-role="etappe" data-guide="main" id="next-etappe" href=${et.nextUrl} target="_blank" rel="noopener" onClick=${booking(() => { A.startEtappe(); A.markEtappeNav(); })}>${NavIcon('route')}${tr('Nächste Etappe öffnen')}</a>`
          : html`<button type="button" class="btn primary block" data-role="etappe" data-guide="main" id="next-etappe" onClick=${booking(() => { A.startEtappe(); U.toast(tr('Nächste Etappe gestartet.')); })}>${NavIcon('route')}${tr('Nächste Etappe starten')}</button>`;
      } else if (!et.opened && et.url) {
        main = html`<a class="btn primary go block" data-role="etappe" data-guide="main" id="etappe-main" href=${et.url} target="_blank" rel="noopener" onClick=${starting(() => A.markEtappeNav())}>${NavIcon('route')}${tr('Etappe in Google Maps öffnen')}</a>`;
      } else {
        main = html`<button type="button" class="btn primary block" data-role="done" data-guide="main" id="done" onClick=${onDone}>${NavIcon('check')}${isLastOpen ? tr('Zugestellt · Tour fertig') : tr('Zugestellt')}</button>`;
      }
      second = navNow;
    } else if (!cur.navAt && curUrl) {
      main = html`<a class="btn primary go block" data-role="nav" data-guide="main" id="nav-start" href=${curUrl} target="_blank" rel="noopener" onClick=${starting(() => A.markNav(cur.id))}>${NavIcon('nav')}${tr('Navigation starten')}</a>`;
      second = doneLink('btn', tr('Zugestellt'), html`<${Icon} n="check" size=${24} />`);
    } else {
      main = isLastOpen
        ? html`<button type="button" class="btn primary block" data-role="done" data-guide="main" id="done" onClick=${onDone}>${NavIcon('check')}${tr('Zugestellt · Tour fertig')}</button>`
        : doneLink('btn primary block', tr('Zugestellt & weiter'), NavIcon('check'), 'main');
      second = curUrl ? navNow : null;
    }
    // Ein anderer Stopp ist nur zur Ansicht da: hinfahren, abhaken bzw. wieder öffnen, oder zurück zum aktuellen
    let peekLeft = null, peekRight = null;
    if (viewing) {
      const vUrl = SEL.navUrl(s, view);
      main = vUrl ? html`<a class="btn primary go block" id="peek-nav" href=${vUrl} target="_blank" rel="noopener" onClick=${starting(() => { })}>${NavIcon('nav')}${tr('Navigation zu Stopp {no}', { no: view.no })}</a>` : null;
      peekLeft = html`<button type="button" class="btn" id="peek-back" onClick=${starting(() => show(null))}><${Icon} n="undo" size=${24} />${tr('Zu Stopp {no}', { no: cur.no })}</button>`;
      peekRight = view.status === 'open'
        ? html`<button type="button" class="btn" id="peek-done" onClick=${booking(() => { const no = view.no; A.markDone(view.id); show(null); undoToast(tr('Stopp {no} erledigt', { no })); finishIfDone(); })}><${Icon} n="check" size=${24} />${tr('Zugestellt')}</button>`
        : html`<button type="button" class="btn" id="peek-reopen" onClick=${booking(() => { const no = view.no; A.reopen(view.id); show(null); U.toast(tr('Stopp {no} ist wieder offen', { no })); })}><${Icon} n="undo" size=${24} />${tr('Wieder öffnen')}</button>`;
    }

    return html`<div class="wrap page has-bar stack drive">
      <div class="stack-s" data-guide="drive-head">
        <div class="drive-head"><span class="where" id="where"><span>${tr('Stopp {n}', { n: idx })}</span> <span>${tr('von {n}', { n: tour.stops.length })}</span></span>
          <span class="pager" role="group" aria-label=${tr('Stopps durchblättern')}><button type="button" class="ib boxed" id="stop-prev" aria-label=${tr('Voriger Stopp')} disabled=${vIdx <= 0} onClick=${() => step(-1)}><${Icon} n="chevL" size=${26} /></button><button type="button" class="ib boxed" id="stop-next" aria-label=${tr('Nächster Stopp')} disabled=${vIdx >= tour.stops.length - 1} onClick=${() => step(1)}><${Icon} n="chevR" size=${26} /></button></span>
          <span class="clock" aria-label=${tr('Uhrzeit')}>${U.fmtTime(now)}</span></div>
        <${Progress} value=${tour.stops.length ? (prog.done + prog.problems) / tour.stops.length * 100 : 0} label=${tr('Tour-Fortschritt')} />
        <div class="row">
          ${eta && eta.finishAt ? html`<${Chip} tone=${eta.late ? 'warn' : 'ok'} icon=${eta.late ? 'alert' : 'clock'}>${tr('Ende ca. {time}', { time: timeOf(eta.finishAt) })}${eta.deadline ? tr(' · Schluss {time}', { time: timeOf(eta.deadline) }) : ''}${eta.late ? tr(' · knapp') : ''}</${Chip}>` : html`<span class="muted" style="font-size:16px">${tr('{n} erledigt', { n: prog.done })}${prog.problems ? tr(' · {n} nicht zugestellt', { n: prog.problems }) : ''}</span>`}
          <span class="grow"></span>
          <button type="button" class="btn small" id="open-list" onClick=${() => U.showSheet(StopListSheet, { onPick: show })}><${Icon} n="list" size=${22} />${tr('Liste')}</button>
        </div>
      </div>

      ${et ? html`<div class="etappe-band"><div class="grow"><div class="t">${tr('Etappe {n} von {count} · Stopps {from}–{to}', { n: et.index + 1, count: et.count, from: et.from, to: et.to })}</div>${et.finished ? html`<div class="muted" style="font-size:16px">${tr('Geschafft')}</div>` : et.openCount < et.total ? html`<div class="muted" id="etappe-rest" style="font-size:16px">${et.openCount === 1 ? tr('Noch offen: {range} · nur dieser geht an Google Maps', { range: et.openFrom === et.openTo ? tr('Stopp {n}', { n: et.openFrom }) : tr('Stopp {from}–{to}', { from: et.openFrom, to: et.openTo }) }) : tr('Noch offen: {range} · nur diese gehen an Google Maps', { range: et.openFrom === et.openTo ? tr('Stopp {n}', { n: et.openFrom }) : tr('Stopp {from}–{to}', { from: et.openFrom, to: et.openTo }) })}</div>` : null}</div>
        ${et.url ? html`<a class="btn small" href=${et.url} target="_blank" rel="noopener" id="etappe-open"><${Icon} n="nav" size=${22} />${tr('In Google Maps öffnen')}</a>` : null}</div>` : null}

      <section class=${'stopcard' + (viewing ? ' peek' : '')} data-guide="stopcard" aria-label=${tr('Stopp {n}', { n: view.no })}>
        ${viewing ? html`<div class="peekband" id="peek-band">${view.status === 'done' ? html`<${Chip} tone="ok" icon="check">${view.doneAt ? tr('erledigt {time}', { time: U.fmtTime(view.doneAt) }) : tr('erledigt')}</${Chip}>` : view.status === 'problem' ? html`<${Chip} tone="bad" icon="alert">${tr('nicht zugestellt')}</${Chip}>` : html`<${Chip}>${tr('noch offen')}</${Chip}>`}<span>${tr('Nur Ansicht · dran ist Stopp {no}', { no: cur.no })}</span></div>` : null}
        <div class="top"><span class="sign big" aria-label=${tr('Stoppnummer {no}', { no: view.no })}>${view.no}</span>
          <div class="grow"><div class="addr" id="stop-address">${view.address}</div><div class="city">${[view.plz, view.city].filter(Boolean).join(' ')}</div></div></div>
        ${view.name ? html`<div class="who">${view.name}</div>` : null}
        ${(view.bags || 1) >= 2 ? html`<div class="bagsblock" id="stop-bags"><${Icon} n="bag" size=${28} /><b>${tr('{n} Sackerl', { n: view.bags })}</b></div>` : null}
        ${App.model.notPacked(cur).length ? html`<div class="notpacked" id="stop-notpacked"><${Icon} n="alert" size=${24} /><span>${tr('Beim Packen nicht abgehakt: {list}', { list: App.model.notPackedText(cur) })}</span></div>` : null}
        ${view.note ? html`<div class="ablage" data-guide="ablage"><div class="lbl"><${Icon} n="bag" size=${20} />${tr('Ablage')}</div><div class="txt">${view.note}</div></div>` : null}
        ${((view.marks || []).length || view.unsure || view.cut) ? html`<div class="chips">${V.MarkChips({ stop: cur })}${view.unsure ? html`<${Chip} tone="warn" icon="alert">${tr('Unsicher gelesen: {text}', { text: view.unsure })}</${Chip}>` : null}${view.cut ? html`<${Chip} tone="warn" icon="alert">${tr('Zettel abgeschnitten')}</${Chip}>` : null}</div>` : null}
        ${(view.marks || []).includes('RKL') ? html`<div class="rkl-hint">${tr(App.model.MARKS.RKL.hint)}</div>` : null}
        ${help && (help.text || help.code || photos.length || videos.length) ? html`<div class="help" data-guide="help"><div class="row" style="align-items:flex-start"><${Icon} n="key" size=${24} /><div class="grow">
            ${help.text ? html`<p>${help.text}</p>` : null}${help.code ? html`<div class="code">${tr('Code {code}', { code: help.code })}</div>` : null}</div></div>
          ${photos.length ? html`<div class="photos helpphotos">${photos.map((p, i) => html`<button type="button" key=${p.id} aria-label=${tr('Foto {n} groß', { n: i + 1 })} onClick=${() => U.showSheet(PhotoView, { photos, index: i })}><img src=${p.url} alt=${p.caption || tr('Zugangshilfe')} /></button>`)}</div>` : null}
          ${videos.length ? html`<div class="vbtns">${videos.map((v, i) => html`<button type="button" key=${v.id} class="btn block vbtn" onClick=${() => playVideo(videos, i)}><${Icon} n="play" />${videos.length > 1 ? tr('Video {n}', { n: i + 1 }) : tr('Video ansehen')}</button>`)}</div>` : null}</div>` : null}
        ${(view.items || []).length ? html`<div class="contents"><button type="button" class="contents-btn" id="contents-toggle" aria-expanded=${open ? 'true' : 'false'} aria-controls="contents-list" onClick=${() => setExpId(open ? null : view.id)}><span>${(view.bags || 1) === 1 ? tr('Inhalt · {pcs} Stück · {bags} Sackerl##eins', { pcs, bags: 1 }) : tr('Inhalt · {pcs} Stück · {bags} Sackerl', { pcs, bags: view.bags })}</span><${Icon} n=${open ? 'chevU' : 'chevD'} size=${24} /></button>
          ${open ? html`<div class="items" id="contents-list" aria-label=${tr('Artikel')}>${view.items.map((it, i) => html`<span class="q" key=${'q' + i}>${it.qty} ×</span><span class="n" key=${'n' + i}>${it.name}</span>`)}</div>` : null}</div>` : null}
        ${view.report ? html`<div class="reported" id="reported"><${Icon} n="check" size=${20} /><span>${tr('gemeldet: {text}', { text: [tr(view.report.reason), view.report.text].filter(Boolean).join(': ') || tr('Hinweis') })}${view.report.sent ? '' : tr(' · nicht gesendet')}</span></div>` : null}
        ${next && !viewing ? html`<div class="after"><${Icon} n="chevR" size=${20} /><div class="grow"><div>${tr('Danach:')} <b>${next.no}</b> · ${next.address}${next.city ? ', ' + next.city : ''}</div>
          ${nextHelp || (next.marks || []).includes('RKL') || (next.bags || 1) >= 2 || next.note ? html`<div class="after-more">${nextHelp || (next.marks || []).includes('RKL') || (next.bags || 1) >= 2 ? html`<span class="after-tags">${(next.bags || 1) >= 2 ? html`<span class="tag warn"><${Icon} n="bag" size=${16} />${tr('{n} Sackerl', { n: next.bags })}</span>` : null}${nextHelp ? html`<span class="tag"><${Icon} n="key" size=${16} />${tr('Zugangshilfe vorhanden')}</span>` : null}${(next.marks || []).includes('RKL') ? html`<span class="tag warn"><${Icon} n="alert" size=${16} />${tr('Reklamation')}</span>` : null}</span>` : null}${next.note ? html`<span class="after-note">${next.note}</span>` : null}</div>` : null}</div></div>` : null}
      </section>

      ${s.settings.navApp === 'google' ? html`<div class="seg" role="group" aria-label=${tr('Fahrweise')} data-guide="mode"><button type="button" aria-pressed=${!etappen ? 'true' : 'false'} onClick=${() => A.setMode('einzeln')}>${tr('Einzeln')}</button><button type="button" aria-pressed=${etappen ? 'true' : 'false'} onClick=${() => A.setMode('etappen')}>${tr('10er-Etappe')}</button></div>` : null}
      <${V.Bar} cls="drive-bar">
        ${main}
        <div class="pair" data-guide="pair">
          ${viewing ? peekLeft : second}
          ${viewing ? peekRight : html`<button type="button" class="btn" id="problem" onClick=${onReport}><${Icon} n=${cur.report ? 'check' : 'alert'} size=${24} />${tr('Melden')}</button>`}
        </div>
      </${V.Bar}>
    </div>`;
  }

  // Menüpunkt „Kundenkartei“: die Liste selbst steckt in views-admin.js
  function Hilfen({ s }) { return html`<div class="wrap page stack"><${V.Kartei} s=${s} /></div>`; }

  Object.assign(V, { Fahren, Hilfen, HelpEditor, openHelp, readNames, PhotoView });
})(typeof window !== 'undefined' ? window : globalThis);
