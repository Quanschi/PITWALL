// ---- Trophäen tab: the team's trophy cabinet in 3D. ----
// One row per memory in public.team_trophies (RLS: "tab_dashboard" reads,
// "trophies_edit" writes); pictures are shrunk in the browser and stored in
// the private bucket "trophies". The 3D part is vendor/trophy3d.js (built from
// vendor/trophy3d.src.js), loaded the first time the tab is shown.
// Everything typed in by drivers is shown with textContent or drawn on a
// canvas, never as HTML.
// Needs from index.html: pitwallClient, currentProfile, can(), pitwallAlert;
// from setups.js: swEl().

const TRO_SLOTS = 15; // per cabinet, same as in the 3D part
const TRO_FORMS = ['Pokal', 'Teller', 'Kristall', 'Helm', 'Auto', 'Reifen', 'Stoppuhr', 'Bild', 'Zitat'];
const TRO_COLORS = [['Gold', '#F2B632'], ['Silber', '#D5DAE0'], ['Bronze', '#C27A43'], ['Schwarz', '#23262C'], ['Rot', '#CC2116'], ['Blau', '#2C6BD6'], ['Grün', '#1FA653'], ['Weiß', '#ECEBE6']];
const TRO_PICTURE_FORM = 7;
const TRO_COLUMNS = 'id,slot,form,color,title,note,result,track,happened_on,image,created_by_name,deleted_at,profiles(username)';
const TRO_ICONS = {
  close: 'M6 6l12 12M18 6L6 18', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4',
  move: 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3',
  remove: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
};

let troItems = [];
let troLoadedAt = 0;
let troLoadError = false;
let troView = null;       // 3D cabinet
let troTall = false;      // 3 x 5 (phone) instead of 5 x 3
let troLibLoading = null;
let troFailed = false;
let troPage = 0;
let troShownPage = -1;
let troMode = '';         // '' | 'view' | 'edit' | 'move'
let troSel = -1;          // slot
let troDraft = null;
let troSaving = false;
let troToast = null;      // { text, item }
let troToastTimer = null;
let troPanelKey = '';
let troFocusKey = '';
let troMoving = false;
const troImages = new Map(); // path -> blob URL, or a promise while loading

const troCanEdit = () => can('trophies_edit');
const troAt = slot => troItems.find(x => x.slot === slot);
const troDate = d => d ? d.split('-').reverse().join('.') : '';
const troShown = () => document.getElementById('panel-trophies').classList.contains('active');

function troIcon(name, label, onclick){
  const b = swEl('button', { type: 'button', class: 'tro-ico', 'aria-label': label, title: label, onclick });
  b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${TRO_ICONS[name]}"/></svg>`;
  return b;
}

// ---- Data ----
async function troLoad(force){
  if(!force && Date.now() - troLoadedAt < 30000) return;
  const { data, error } = await pitwallClient.from('team_trophies').select(TRO_COLUMNS).order('slot');
  if(error) throw error;
  troItems = data.filter(x => !x.deleted_at);
  troLoadedAt = Date.now();
  // Removed for more than a day (undo no longer possible): clear for good.
  const old = data.filter(x => x.deleted_at && Date.now() - new Date(x.deleted_at) > 86400000);
  if(old.length && troCanEdit()) old.forEach(troPurge);
}
async function troPurge(item){
  const { error } = await pitwallClient.from('team_trophies').delete().eq('id', item.id).not('deleted_at', 'is', null);
  if(!error && item.image) troDropImage(item.image);
}
function troDropImage(path){
  pitwallClient.storage.from('trophies').remove([path]).then(({ error }) => { if(error) console.error('Trophy image not removed:', error.message); });
}
// Blob URL of a stored picture; undefined while it loads (renders again then).
function troImage(path){
  if(!path) return undefined;
  const known = troImages.get(path);
  if(known) return typeof known === 'string' ? known : undefined;
  troImages.set(path, pitwallClient.storage.from('trophies').download(path).then(({ data, error }) => {
    if(error) throw error;
    troImages.set(path, URL.createObjectURL(data));
    troRender();
  }).catch(() => { troImages.delete(path); }));
  return undefined;
}
// Longest side 800 px; Safari can't write WebP and gives JPEG instead.
async function troShrink(file){
  const url = URL.createObjectURL(file);
  try{
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; // JPEG has no transparency
    const encode = (type, q) => new Promise(res => c.toBlob(res, type, q));
    g.drawImage(img, 0, 0, c.width, c.height);
    let blob = await encode('image/webp', 0.72);
    if(!blob || blob.type !== 'image/webp'){
      g.globalCompositeOperation = 'destination-over';
      g.fillRect(0, 0, c.width, c.height);
      blob = await encode('image/jpeg', 0.78);
    }
    return blob;
  }finally{ URL.revokeObjectURL(url); }
}

function troFreeSlot(from){
  let s = from;
  while(troAt(s)) s++;
  return s;
}
const troSlotTaken = error => error && error.code === '23505';

async function troSave(){
  const d = troDraft;
  if(!d || troSaving || !(d.title + d.note).trim()) return;
  troSaving = true;
  troRenderPanel(true);
  const row = { form: d.form, color: d.color, title: d.title.trim(), note: d.note.trim(), result: d.result.trim(), track: d.track.trim(), happened_on: d.happened_on || null, image: d.image || null };
  let uploaded = null;
  try{
    if(d.blob){
      const path = `${crypto.randomUUID()}.${d.blob.type === 'image/webp' ? 'webp' : 'jpg'}`;
      const { error } = await pitwallClient.storage.from('trophies').upload(path, d.blob, { contentType: d.blob.type });
      if(error) throw error;
      uploaded = row.image = path;
    }
    const write = slot => (d.id
      ? pitwallClient.from('team_trophies').update(row).eq('id', d.id)
      : pitwallClient.from('team_trophies').insert({ ...row, slot })).select(TRO_COLUMNS).single();
    let { data, error } = await write(d.slot);
    if(troSlotTaken(error)){ // someone else was faster: next free spot
      await troLoad(true);
      ({ data, error } = await write(troFreeSlot(d.slot)));
    }
    if(error) throw error;
    const before = troItems.find(x => x.id === data.id);
    troItems = troItems.filter(x => x.id !== data.id).concat(data);
    if(uploaded) troImages.set(uploaded, d.preview);
    if(before && before.image && before.image !== data.image) troDropImage(before.image);
    troMode = 'view'; troSel = data.slot; troPage = Math.floor(data.slot / TRO_SLOTS); troDraft = null;
    window.scrollTo(0, 0); // phone: the form may be scrolled down
  }catch(err){
    if(uploaded) troDropImage(uploaded);
    pitwallAlert('Speichern fehlgeschlagen: ' + (err.message || err));
  }finally{
    troSaving = false;
    troRender(true);
  }
}
async function troMoveTo(slot){
  const item = troAt(troSel);
  if(!item) return;
  const { error } = await pitwallClient.from('team_trophies').update({ slot }).eq('id', item.id).select('id').single();
  if(error){
    if(troSlotTaken(error)){ await troLoad(true).catch(() => {}); pitwallAlert('Der Platz ist inzwischen belegt.'); }
    else pitwallAlert('Verschieben fehlgeschlagen: ' + error.message);
    troRender();
    return;
  }
  item.slot = slot;
  troMode = 'view'; troSel = slot;
  troRender();
}
async function troRemove(){
  const item = troAt(troSel);
  if(!item) return;
  const { error } = await pitwallClient.from('team_trophies').update({ deleted_at: new Date().toISOString() }).eq('id', item.id).select('id').single();
  if(error){ pitwallAlert('Entfernen fehlgeschlagen: ' + error.message); return; }
  troItems = troItems.filter(x => x !== item);
  troEndToast();
  troToast = { text: item.title ? `„${item.title}“ entfernt` : 'Entfernt', item };
  troToastTimer = setTimeout(() => { troEndToast(); troRender(); }, 8000);
  troClose();
}
// The undo offer is over: the row and its picture go for good.
function troEndToast(){
  clearTimeout(troToastTimer);
  if(troToast) troPurge(troToast.item);
  troToast = null;
}
async function troUndo(){
  const { item } = troToast;
  clearTimeout(troToastTimer);
  troToast = null;
  troRender();
  const restore = slot => pitwallClient.from('team_trophies').update({ deleted_at: null, slot }).eq('id', item.id).select(TRO_COLUMNS).single();
  let { data, error } = await restore(troFreeSlot(item.slot));
  if(troSlotTaken(error)){ await troLoad(true).catch(() => {}); ({ data, error } = await restore(troFreeSlot(item.slot))); }
  if(error){ pitwallAlert('Zurückholen fehlgeschlagen: ' + error.message); return; }
  troItems = troItems.concat(data);
  troPage = Math.floor(data.slot / TRO_SLOTS);
  troRender();
}

// ---- Actions ----
function troOpen(slot){ troMode = 'view'; troSel = slot; troDraft = null; troRender(); }
function troClose(){ troMode = ''; troSel = -1; troDraft = null; troRender(); }
function troCreate(slot){
  if(!troCanEdit()) return;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  troMode = 'edit'; troSel = slot;
  troDraft = { slot, form: 0, color: 0, title: '', note: '', result: '', track: '', happened_on: today, image: null };
  troRender();
}
function troEdit(){
  const item = troAt(troSel);
  troDraft = { ...item };
  troMode = 'edit';
  troRender();
}
function troCancel(){ if(troDraft && !troDraft.id) troClose(); else troOpen(troSel); }

// ---- 3D cabinet ----
function troLoadLib(){
  if(window.PitwallTrophy) return Promise.resolve();
  if(!troLibLoading){
    troLibLoading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/trophy3d.js';
      s.onload = resolve;
      s.onerror = () => { troLibLoading = null; s.remove(); reject(new Error('trophy3d.js')); };
      document.head.appendChild(s);
    }).then(() => {
      // The plates are drawn on canvases: wait for the fonts, but not forever.
      const fonts = ['700 40px Rajdhani', '600 20px Inter', "700 20px 'JetBrains Mono'", '700 40px Caveat'].map(f => document.fonts.load(f));
      return Promise.race([Promise.allSettled(fonts), new Promise(r => setTimeout(r, 1500))]);
    });
  }
  return troLibLoading;
}
function troBuildView(){
  const stage = document.getElementById('tro-stage');
  if(troView) troView.dispose();
  stage.querySelector('canvas')?.remove();
  const canvas = swEl('canvas', { role: 'img', 'aria-label': 'Trophäenschrank in 3D' });
  stage.prepend(canvas);
  const slot = i => i + troPage * TRO_SLOTS;
  troView = null; troFocusKey = ''; troShownPage = -1; troMoving = false;
  troTall = PitwallTrophy.isTall(stage.clientWidth, stage.clientHeight);
  troView = PitwallTrophy.create(canvas, {
    readonly: () => !troCanEdit(),
    onPick: i => troOpen(slot(i)),
    onEmpty: i => troCreate(slot(i)),
    onSlot: i => troMoveTo(slot(i)),
    onAway: () => { if(troMode === 'view') troClose(); },
  });
}
// The cabinet fills what is left below the header (and above the phone nav).
function troFit(){
  if(!troShown()) return;
  const wrap = document.querySelector('.tro-wrap');
  const nav = document.getElementById('bottom-nav-mobile');
  const navH = getComputedStyle(nav).display === 'none' ? 0 : nav.offsetHeight;
  const top = wrap.getBoundingClientRect().top + window.scrollY;
  document.getElementById('panel-trophies').style.setProperty('--tro-h', `${Math.max(420, Math.floor(window.innerHeight - top - navH))}px`);
  const stage = document.getElementById('tro-stage');
  if(troView && !troMode && PitwallTrophy.isTall(stage.clientWidth, stage.clientHeight) !== troTall){
    try{ troBuildView(); }catch(err){ troFailed = true; }
    troRender();
  }
}
function troSync(){
  if(!troView) return;
  const here = slot => Math.floor(slot / TRO_SLOTS) === troPage;
  const rows = troItems.filter(x => here(x.slot) && !(troDraft && x.slot === troDraft.slot));
  if(troDraft) rows.push(troDraft);
  if(troPage !== troShownPage){ troShownPage = troPage; troView.set([]); }
  troView.set(rows.map(x => ({
    s: x.slot % TRO_SLOTS, f: x.form, c: x.color, g: 1, t: x.title, x: x.result, o: x.track, d: x.happened_on || '', n: x.note,
    b: x.form === TRO_PICTURE_FORM ? x.preview || troImage(x.image) : undefined,
  })));
  const panel = document.querySelector('.tro-panel');
  const inset = panel && getComputedStyle(panel).position === 'absolute' ? panel.offsetWidth + 16 : 0;
  const focus = troMode === 'view' || troMode === 'edit' ? troSel % TRO_SLOTS : -1;
  const key = `${troPage}|${focus}|${inset}`;
  if(key !== troFocusKey){ troFocusKey = key; troView.focus(focus, [inset, 0]); }
  const moving = troMode === 'move';
  if(moving !== troMoving){ troMoving = moving; troView.move(moving); }
}

// ---- Rendering ----
function troRender(forcePanel){
  if(troMode === 'view' && !troAt(troSel)){ troMode = ''; troSel = -1; }
  troRenderPanel(forcePanel);
  troRenderStage();
  troSync();
}
function troRenderStage(){
  const stage = document.getElementById('tro-stage');
  const card = troMode === 'view' || troMode === 'edit';
  const wasOpen = stage.classList.contains('open');
  stage.classList.toggle('open', card);
  if(card && !wasOpen) window.scrollTo(0, 0);
  const active = document.activeElement;
  const focusSlot = active && active.classList.contains('tro-key') ? active.dataset.slot : null;
  [...stage.children].forEach(el => { if(el.tagName !== 'CANVAS') el.remove(); });
  const msg = troFailed ? '3D-Ansicht konnte nicht geladen werden.' : troLoadError ? 'Trophäen konnten nicht geladen werden.' : !troView ? 'Schrank wird geladen …' : '';
  if(msg) stage.append(swEl('div', { class: 'tro-msg', text: msg }));
  if(!troView || troLoadError) return;
  if(!card){
    const pages = Math.max(0, ...troItems.map(x => Math.floor(x.slot / TRO_SLOTS))) + 1;
    const taken = new Set(troItems.map(x => x.slot));
    // A new cabinet appears once every spot is taken.
    const full = troCanEdit() && Array.from({ length: pages * TRO_SLOTS }, (_, i) => i).every(i => taken.has(i));
    const last = full ? pages : pages - 1;
    const pager = (name, label, side, step) => {
      const b = troIcon(name, label, () => { troPage += step; troRender(); });
      b.classList.add('tro-page');
      b.style[side] = '12px';
      return b;
    };
    if(troPage > 0) stage.append(pager('left', 'Voriger Schrank', 'left', -1));
    if(troPage < last) stage.append(pager('right', 'Nächster Schrank', 'right', 1));
  }
  if(!troMode){ // the same spots for keyboard and screen reader
    for(let i = 0; i < TRO_SLOTS; i++){
      const slot = i + troPage * TRO_SLOTS;
      const item = troAt(slot);
      if(!item && !troCanEdit()) continue;
      const b = swEl('button', { type: 'button', class: 'tro-key', 'data-slot': slot, text: item ? item.title || item.note : `Freier Platz ${i + 1}`, onclick: () => item ? troOpen(slot) : troCreate(slot) });
      stage.append(b);
      if(String(slot) === focusSlot) b.focus({ preventScroll: true });
    }
  }
  if(troMode === 'move'){
    stage.append(swEl('div', { class: 'tro-toast' }, swEl('span', { text: 'Neuen Platz wählen' }), swEl('button', { type: 'button', class: 'fc-btn ghost small', text: 'Abbrechen', onclick: () => troOpen(troSel) })));
  }else if(troToast){
    stage.append(swEl('div', { class: 'tro-toast', role: 'status' }, swEl('span', { text: troToast.text }), swEl('button', { type: 'button', class: 'fc-btn ghost small', text: 'Rückgängig', onclick: troUndo })));
  }
}
function troRenderPanel(force){
  const item = troMode === 'view' ? troAt(troSel) : null;
  const pic = item && item.image ? troImage(item.image) : undefined;
  // The form keeps its fields (and the cursor) while only other parts change.
  const key = troMode === 'edit' ? `edit|${troSel}` : item ? `view|${JSON.stringify(item)}|${pic || ''}|${troCanEdit()}` : '';
  if(!force && key === troPanelKey) return;
  troPanelKey = key;
  const host = document.getElementById('tro-panel');
  host.replaceChildren(...(troMode === 'edit' ? [troFormPanel()] : item ? [troViewPanel(item, pic)] : []));
}
function troViewPanel(item, pic){
  const by = (item.profiles && item.profiles.username) || item.created_by_name;
  const foot = swEl('div', { class: 'tro-foot' }, swEl('span', { text: by ? `von ${by}` : '' }));
  if(troCanEdit()){
    foot.append(troIcon('edit', 'Bearbeiten', troEdit), troIcon('move', 'Verschieben', () => { troMode = 'move'; troRender(); }), troIcon('remove', 'Entfernen', troRemove));
  }
  const meta = [item.track, troDate(item.happened_on)].filter(Boolean).join(' · ');
  return swEl('section', { class: 'tro-panel', 'aria-label': 'Erinnerung' },
    swEl('div', { class: 'tro-ph' }, swEl('h2', { text: item.title }), troIcon('close', 'Schließen', troClose)),
    meta && swEl('p', { class: 'tro-meta', text: meta }),
    pic && swEl('img', { class: 'tro-img', src: pic, alt: item.title ? `Bild zu ${item.title}` : 'Bild' }),
    item.note && swEl('p', { class: 'tro-n', text: item.note }),
    foot);
}
function troFormPanel(){
  const d = troDraft;
  const save = swEl('button', { type: 'submit', class: 'fc-btn primary', style: 'flex:1', text: troSaving ? 'Speichert …' : 'Speichern' });
  const check = () => { save.disabled = troSaving || !(d.title + d.note).trim(); };
  check();
  const choice = (key, values, make) => {
    const buttons = values.map((v, i) => {
      const b = make(v, i);
      b.setAttribute('aria-pressed', String(d[key] === i));
      b.addEventListener('click', () => {
        d[key] = i;
        buttons.forEach((o, n) => o.setAttribute('aria-pressed', String(n === i)));
        troSync();
      });
      return b;
    });
    return buttons;
  };
  const field = (label, key, props, tag = 'input') => {
    const el = swEl(tag, { ...props, value: d[key] || '' });
    el.addEventListener('input', () => { d[key] = el.value; check(); troSync(); });
    return swEl('label', { class: 'tro-f' }, swEl('span', { class: 'tro-lab', text: label }), el);
  };
  const file = swEl('input', { type: 'file', accept: 'image/*', hidden: true });
  const picBox = swEl('div');
  const drawPic = () => {
    const src = d.preview || troImage(d.image);
    if(d.preview || d.image){
      const del = troIcon('close', 'Bild entfernen', () => { d.image = null; d.blob = d.preview = undefined; drawPic(); troSync(); });
      picBox.replaceChildren(swEl('div', { class: 'tro-foto' }, src ? swEl('img', { src, alt: 'Gewähltes Bild' }) : swEl('span', { text: 'Bild' }), del));
    }else{
      picBox.replaceChildren(swEl('button', { type: 'button', class: 'fc-btn ghost small', style: 'min-height:42px;width:100%', text: 'Auswählen', onclick: () => file.click() }));
    }
  };
  file.addEventListener('change', async () => {
    const f = file.files[0];
    file.value = '';
    if(!f) return;
    try{
      const blob = await troShrink(f);
      if(troDraft !== d) return;
      d.blob = blob;
      d.preview = URL.createObjectURL(blob);
    }catch(err){ pitwallAlert('Das Bild konnte nicht gelesen werden.'); return; }
    drawPic();
    troSync();
  });
  drawPic();
  return swEl('form', { class: 'tro-panel', 'aria-label': 'Erinnerung bearbeiten', onsubmit: e => { e.preventDefault(); troSave(); } },
    swEl('div', { class: 'tro-form' },
      swEl('div', { class: 'tro-forms', role: 'group', 'aria-label': 'Form' }, choice('form', TRO_FORMS, label => swEl('button', { type: 'button', text: label }))),
      swEl('div', { class: 'tro-cols', role: 'group', 'aria-label': 'Farbe' }, choice('color', TRO_COLORS, ([label, hex]) => swEl('button', { type: 'button', 'aria-label': label, title: label, style: `background:${hex}` }))),
      field('Titel', 'title', { type: 'text', maxlength: 28 }),
      field('Zitat oder Notiz', 'note', { class: 'tro-quote', maxlength: 180 }, 'textarea'),
      swEl('div', { class: 'tro-two' },
        swEl('div', { class: 'tro-f' }, swEl('span', { class: 'tro-lab', text: 'Bild' }), file, picBox),
        field('Ergebnis', 'result', { type: 'text', maxlength: 10 })),
      swEl('div', { class: 'tro-two' },
        field('Strecke', 'track', { type: 'text', maxlength: 18 }),
        field('Datum', 'happened_on', { type: 'date' })),
      swEl('div', { style: 'display:flex;gap:8px;margin-top:4px' },
        swEl('button', { type: 'button', class: 'fc-btn ghost', style: 'flex:1', text: 'Abbrechen', onclick: troCancel, disabled: troSaving }), save)));
}

// ---- Start: called when the tab is shown and after sign-in ----
let troStarting = null;
async function troStart(){
  troFit();
  const lib = troView || troFailed ? null : troLoadLib().then(() => {
    if(!troView && troShown()){ troFit(); troBuildView(); }
  }).catch(err => { console.error('Trophy cabinet failed:', err.message || err); troFailed = true; });
  try{
    await troLoad(false);
    troLoadError = false;
  }catch(err){
    console.error('Load trophies failed:', err.message || err);
    troLoadError = !troItems.length;
  }
  await lib;
  troRender();
}
window.trOnShow = function(){
  if(!currentProfile || !troShown()) return; // signed in and allowed first
  if(!troStarting) troStarting = troStart().finally(() => { troStarting = null; });
};
window.addEventListener('resize', troFit);
document.addEventListener('visibilitychange', () => { if(!document.hidden && !troMode) window.trOnShow(); });
document.addEventListener('keydown', e => {
  if(e.key !== 'Escape' || !troShown() || document.querySelector('.pitwall-modal-overlay:not([hidden])')) return;
  if(troMode === 'view') troClose();
  else if(troMode === 'move') troOpen(troSel);
});
