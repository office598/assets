(function (root) {
  const App = root.App = root.App || {};
  const { html, useState, useEffect } = App.lib;
  const U = App.ui;
  const { Icon, Chip, Note, Field, Sheet } = U;
  const V = App.views = App.views || {};
  const A = new Proxy({}, { get: (_, k) => (...a) => App.actions[k](...a) });
  const SEL = new Proxy({}, { get: (_, k) => (...a) => App.sel[k](...a) });
  const getState = () => App.store.getState();
  const tr = (k, v) => App.i18n.t(k, v); // Text in der gewählten Sprache; der deutsche Text ist der Schlüssel
  const trMark = App.i18n.mark;

  const REASONS = {
    forbidden: trMark('Das dürfen nur Admins.'), empty: trMark('Bitte einen Namen eintragen.'), max: trMark('Mehr als 3 Fotos gehen nicht.'),
    missing: trMark('Das gibt es nicht mehr.'), unreadable: trMark('Das Foto konnte nicht gelesen werden.')
  };
  const reasonText = r => tr(REASONS[r && r.reason] || trMark('Das hat nicht geklappt.'));

  // Produktdaten zu einem Schlüssel (Katalog) oder, ohne Eintrag, zu einem Namen
  function infoFor(s, key, name) {
    const p = s.products && s.products[key];
    if (p) {
      const photos = Array.isArray(p.photos) ? p.photos : [];
      return { key, name: p.name || name || key, text: p.text || '', thumb: p.thumb || '', photos, has: !!(photos.length || p.text || p.thumb), unsynced: !!p.unsynced, exists: true };
    }
    return Object.assign({}, SEL.productInfo(s, name || key), { key, unsynced: false, exists: false });
  }

  // ---------- Produktblatt ----------
  function BigPhoto({ photo, fallback, alt }) {
    const [bad, setBad] = useState(false);
    useEffect(() => { setBad(false); }, [photo && photo.url]);
    const src = bad ? ((photo && photo.thumb) || fallback || '') : (photo && photo.url) || fallback || '';
    if (!src) return html`<div class="pbig empty"><${Icon} n="image" size=${48} /></div>`;
    return html`<div class=${'pbig' + (bad ? ' soft' : '')}><img src=${src} alt=${alt} onError=${() => { if (!bad) setBad(true); }} /></div>`;
  }

  // admin: das Blatt wurde aus dem Admin-Bereich geöffnet. Nur dort lassen sich Fotos und Beschreibung ändern;
  // überall sonst sieht auch ein Admin das Produkt so wie jeder Fahrer.
  function ProductSheet({ close, productKey, name, admin: fromAdmin }) {
    const s = App.useStore();
    const admin = !!fromAdmin && !!(s.caps && s.caps.isAdmin);
    const info = infoFor(s, productKey, name);
    const [i, setI] = useState(0);
    const [nm, setNm] = useState(info.name);
    const [tx, setTx] = useState(info.text);
    const priceOf = (s.products && s.products[productKey] && s.products[productKey].price);
    const [pr, setPr] = useState(typeof priceOf === 'number' ? U.moneyIn(priceOf) : '');
    const [busy, setBusy] = useState(false);
    const photos = info.photos;
    const idx = Math.min(i, Math.max(0, photos.length - 1));
    const cur = photos[idx];

    const addPhoto = async e => {
      const files = Array.from(e.target.files || []); e.target.value = '';
      if (!files.length) return;
      setBusy(true);
      try {
        for (const f of files) {
          const r = await A.addProductPhoto(productKey, f, nm.trim() || info.name);
          if (!r || !r.ok) { U.toast(reasonText(r), { bad: true }); if (r && r.reason === 'max') break; }
          else setI(Math.max(0, (getState().products[productKey] || { photos: [] }).photos.length - 1));
        }
      } finally { setBusy(false); }
    };
    const removePhoto = async () => {
      if (!cur) return;
      if (!(await U.confirm({ title: tr('Foto entfernen?'), text: tr('Das Foto wird für alle gelöscht.'), ok: tr('Entfernen'), danger: true }))) return;
      const r = await A.removeProductPhoto(productKey, cur.id);
      if (!r || !r.ok) U.toast(reasonText(r), { bad: true }); else { setI(0); U.toast(tr('Foto entfernt')); }
    };
    const save = async () => {
      setBusy(true);
      try {
        const r = await A.saveProduct(productKey, Object.assign({ name: nm.trim(), text: tx.trim() }, pr.trim() === '' && typeof priceOf !== 'number' ? {} : { price: pr.trim() === '' ? null : pr }));
        if (!r || !r.ok) { U.toast(reasonText(r), { bad: true }); return; }
        U.toast(SEL.mayWrite(getState()) ? tr('Produkt gespeichert') : tr('Gespeichert – nur auf diesem Gerät'));
        close();
      } finally { setBusy(false); }
    };
    const remove = async () => {
      if (!(await U.confirm({ title: tr('Produkt löschen?'), text: tr('{name}: Beschreibung und Fotos werden für alle gelöscht.', { name: info.name }), ok: tr('Löschen'), danger: true }))) return;
      const r = await A.removeProduct(productKey);
      if (!r || !r.ok) U.toast(reasonText(r), { bad: true }); else { U.toast(tr('Produkt gelöscht')); close(); }
    };

    return html`<${Sheet} title=${info.name} onClose=${close} guide="product-sheet"
      foot=${admin ? html`<button type="button" class="btn" onClick=${close}>${tr('Abbrechen')}</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} disabled=${busy || !nm.trim()} onClick=${save}>${tr('Speichern')}</button>` : null}>
      <div class="stack-s">
        <${BigPhoto} photo=${cur} fallback=${info.thumb} alt=${tr('Foto: {name}', { name: info.name })} />
        ${photos.length > 1 ? html`<div class="row pager"><button type="button" class="ib boxed" aria-label=${tr('Voriges Foto')} disabled=${idx === 0} onClick=${() => setI(idx - 1)}><${Icon} n="chevL" /></button>
          <span class="grow" style="text-align:center;font-weight:600">${tr('Foto {n} von {total}', { n: idx + 1, total: photos.length })}</span>
          <button type="button" class="ib boxed" aria-label=${tr('Nächstes Foto')} disabled=${idx === photos.length - 1} onClick=${() => setI(idx + 1)}><${Icon} n="chevR" /></button></div>` : null}
        ${!admin && info.text ? html`<p style="font-size:19px;margin:8px 0 0">${info.text}</p>` : null}
        ${!admin && !info.text && !photos.length && !info.thumb ? html`<p class="muted">${tr('Zu diesem Produkt gibt es noch nichts.')}</p>` : null}
        ${admin ? html`<div class="stack-s" style="margin-top:8px">
          ${!SEL.mayWrite(s) ? html`<${Note} icon="info">${tr('Du kannst hier nur lesen. Deine Änderungen bleiben auf diesem Gerät.')}</${Note}>` : null}
          ${info.unsynced ? html`<div><${Chip} tone="warn">${tr('nur auf diesem Gerät')}</${Chip}></div>` : null}
          ${cur ? html`<button type="button" class="btn small block" onClick=${removePhoto}><${Icon} n="trash" size=${22} />${tr('Dieses Foto entfernen')}</button>` : null}
          ${photos.length < 3 ? html`<div class="row">
            <label class="btn filebtn grow stack-label" aria-disabled=${busy ? 'true' : 'false'}><${Icon} n="image" />${tr('Aus Fotos')}<input type="file" id="prod-file" accept="image/*" multiple onChange=${addPhoto} disabled=${busy} /></label>
            <label class="btn filebtn grow stack-label"><${Icon} n="camera" />${tr('Kamera')}<input type="file" id="prod-cam" accept="image/*" capture="environment" onChange=${addPhoto} disabled=${busy} /></label></div>` : html`<p class="hint">${tr('Mehr als 3 Fotos gehen nicht.')}</p>`}
          <${Field} id="prod-name" label=${tr('Name')}><input class="input" id="prod-name" value=${nm} onInput=${e => setNm(e.target.value)} /></${Field}>
          <${Field} id="prod-text" label=${tr('Beschreibung')}><textarea class="textarea" id="prod-text" placeholder=${tr('z. B. Weizengebäck mit Kümmel, 85 g')} value=${tx} onInput=${e => setTx(e.target.value)}></textarea></${Field}>
          <${Field} id="prod-price" label=${tr('Verkaufspreis je Stück (€)')} hint=${tr('Für Reklamationen: Das wird abgezogen, wenn der Fahrer schuld ist.')}><input class="input" id="prod-price" inputmode="decimal" autocomplete="off" placeholder=${tr('z. B. 1,20')} value=${pr} onInput=${e => setPr(e.target.value)} /></${Field}>
          ${info.exists ? html`<button type="button" class="btn danger small block" onClick=${remove}><${Icon} n="trash" size=${22} />${tr('Produkt löschen')}</button>` : null}
        </div>` : null}
      </div></${Sheet}>`;
  }
  function openProduct(key, name, admin) { U.showSheet(ProductSheet, { productKey: key, name, admin: !!admin }); }

  // ---------- Vorschaubild in Artikelzeilen ----------
  function ThumbBtn({ s, name }) {
    const info = SEL.productInfo(s, name);
    const open = () => openProduct(info.key, name, false);
    if (info.thumb) return html`<button type="button" class="pthumb" data-guide=${info.key === 'semmel' ? 'thumb-semmel' : undefined} aria-label=${tr('Produktbild {name}', { name })} onClick=${open}><img src=${info.thumb} alt="" /></button>`;
    if (info.has) return html`<button type="button" class="pthumb empty" aria-label=${tr('Produktinfo {name}', { name })} onClick=${open}><${Icon} n="info" size=${24} /></button>`;
    return null; // Fotos legt der Admin im Admin-Bereich an
  }
  // Abhak-Zeile mit Vorschaubild: kein Knopf im Knopf
  function ArticleRow({ s, checked, onToggle, qty, name, guide }) {
    // Ohne onToggle: nur Anzeige (Übersicht beim Packen), kein Abhaken
    if (!onToggle) return html`<div class="checkrow readonly" data-guide=${guide}>
      <div class="check">${qty != null ? html`<span class="qty">${qty} ×</span>` : null}<span class="txt">${name}</span></div>
      <${ThumbBtn} s=${s} name=${name} /></div>`;
    return html`<div class=${'checkrow' + (checked ? ' is-checked' : '')} data-guide=${guide}>
      <button type="button" class="check" role="checkbox" aria-checked=${checked ? 'true' : 'false'} onClick=${onToggle}>
        <span class="box">${checked ? html`<${Icon} n="check" size=${22} />` : null}</span>
        ${qty != null ? html`<span class="qty">${qty} ×</span>` : null}
        <span class="txt">${name}</span></button>
      <${ThumbBtn} s=${s} name=${name} /></div>`;
  }

  // ---------- Produkte (Raster) ----------
  function NewProductSheet({ close }) {
    const [nm, setNm] = useState(''); const [err, setErr] = useState('');
    const go = async () => {
      const name = nm.trim();
      const key = App.model.productKey(name);
      if (!key) { setErr(tr('Bitte einen Namen eintragen.')); return; }
      const r = await A.saveProduct(key, { name });
      if (!r || !r.ok) { setErr(reasonText(r)); return; }
      close(); openProduct(key, name, true);
    };
    return html`<${Sheet} title=${tr('Produkt hinzufügen')} onClose=${close}
      foot=${html`<button type="button" class="btn" onClick=${close}>${tr('Abbrechen')}</button><button type="button" class="btn primary" style=${{ minHeight: '56px', fontSize: '20px' }} onClick=${go}>${tr('Weiter')}</button>`}>
      <${Field} id="newprod-name" label=${tr('Name des Produkts')} hint=${err || tr('Danach kannst du Fotos und eine Beschreibung ergänzen.')}><input class="input" id="newprod-name" autocomplete="off" value=${nm} onInput=${e => { setNm(e.target.value); setErr(''); }} /></${Field}></${Sheet}>`;
  }

  // admin: nur im Admin-Bereich gesetzt (Admin → Produkte). Im Menüpunkt „Produkte“ ist das Raster für alle nur zum Ansehen.
  function ProductGrid({ s, admin: inAdmin }) {
    const admin = !!inAdmin && !!(s.caps && s.caps.isAdmin);
    const [q, setQ] = useState(''); const [nophoto, setNophoto] = useState(false);
    const hasPic = p => !!(p.thumb || (p.photos && p.photos.length));
    const all = SEL.productList(s);
    const missing = all.filter(p => !hasPic(p)).length;
    let list = all;
    const qq = q.trim().toLowerCase();
    if (qq) list = list.filter(p => (p.name + ' ' + (p.text || '')).toLowerCase().includes(qq));
    if (admin && nophoto) list = list.slice().sort((a, b) => (hasPic(a) ? 1 : 0) - (hasPic(b) ? 1 : 0));
    return html`<div class="stack">
      ${admin ? html`<button type="button" class="btn block" id="prod-add" onClick=${() => U.showSheet(NewProductSheet, {})}><${Icon} n="plus" />${tr('Produkt hinzufügen')}</button>` : null}
      <${Field} id="prod-search" label=${tr('Suchen')}><input class="input" id="prod-search" type="search" placeholder=${tr('Produktname')} value=${q} onInput=${e => setQ(e.target.value)} /></${Field}>
      ${admin && all.length ? html`<div class="row repbar" data-guide="prod-count"><span class="grow" id="prod-missing">${missing ? tr('{n} von {total} ohne Foto', { n: missing, total: all.length }) : tr('Alle Produkte haben ein Foto')}</span>
        ${missing ? html`<button type="button" class="btn small quiet" id="prod-sort" aria-pressed=${nophoto ? 'true' : 'false'} onClick=${() => setNophoto(!nophoto)}>${nophoto ? tr('Nach Name sortieren') : tr('Diese zuerst zeigen')}</button>` : null}</div>` : null}
      ${list.length ? html`<ul class="pgrid" data-guide="prod-count">${list.map(p => html`<li key=${p.key}><button type="button" class="ptile" onClick=${() => openProduct(p.key, p.name, admin)}>
        <span class=${'img' + (p.thumb ? '' : ' empty')}>${p.thumb ? html`<img src=${p.thumb} alt="" />` : html`<${Icon} n=${admin ? 'camera' : (p.text ? 'info' : 'image')} size=${32} />`}</span>
        <span class="nm">${p.name}</span>
        ${p.inTour ? html`<span class="tq">${tr('{n} × heute', { n: p.qty })}</span>` : null}</button></li>`)}</ul>`
        : html`<p class="muted">${q ? tr('Nichts gefunden.') : (admin ? tr('Noch keine Produkte. Lies eine Liste ein oder füg ein Produkt hinzu.') : tr('Noch keine Produkte.'))}</p>`}
    </div>`;
  }
  function Produkte({ s }) {
    return html`<div class="wrap page stack">
      <${Note} icon="info">${tr('So sehen die Produkte aus. Tipp auf ein Produkt zeigt Foto und Beschreibung.')}</${Note}>
      <${ProductGrid} s=${s} /></div>`;
  }

  Object.assign(V, { Produkte, ProductGrid, ProductSheet, openProduct, ArticleRow });
})(typeof window !== 'undefined' ? window : globalThis);
