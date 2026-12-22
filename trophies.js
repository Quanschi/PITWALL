// ---- Trophäen tab: the team's trophy cabinet in 3D. ----
// One row per memory in public.team_trophies (RLS: "tab_dashboard" reads,
// "trophies_edit" writes); pictures and own 3D models are shrunk in the browser
// and stored in the private bucket "trophies". The 3D part is vendor/trophy3d.js (built from
// trophy3d/), loaded the first time the tab is shown.
// Everything typed in by drivers is shown with textContent or drawn on a
// canvas, never as HTML.
// Needs from index.html: pitwallClient, currentProfile, can(), pitwallAlert;
// from setups.js: swEl().

const TRO_SLOTS = 15; // per cabinet, same as in the 3D part
const TRO_COLORS = [['Gold', '#F2B632', 1], ['Silber', '#D5DAE0', 1], ['Bronze', '#C27A43', 1], ['Schwarz', '#15171B', 0], ['Rot', '#E3241B', 0], ['Blau', '#2C6BD6', 0], ['Grün', '#1FA653', 0], ['Weiß', '#F4F2EC', 0]];
const TRO_FINISHES = ['Lack', 'Metall', 'Matt', 'Carbon'];
const TRO_COLUMNS = 'id,slot,form,color,color2,finish,pattern,number,size,yaw,model,image,image_on,title,note,result,track,happened_on,created_by_name,deleted_at,profiles(username)';
const TRO_FILE_CACHE = 'pitwall-trophies'; // pictures and models, saves downloads
const TRO_MODEL_MAX = 3 * 1024 * 1024;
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
const troFiles = new Map(); // path -> blob URL (picture) or ArrayBuffer (model), or a promise while loading
const troThumbs = new Map(); // model -> preview picture
let troThumbRun = 0;
let troModelNo = 0;
let troTab = 'look';      // form: 'look' | 'memory'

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
  if(!error) [item.image, item.model].forEach(path => { if(path) troDropFile(path); });
}
function troDropFile(path){
  troCache(c => c.delete(troCacheKey(path)));
  pitwallClient.storage.from('trophies').remove([path]).then(({ error }) => { if(error) console.error('Trophy file not removed:', error.message); });
}
const troCacheKey = path => new URL(`trophy-files/${path}`, location.href).href;
// The browser cache is only a shortcut: without it the file is downloaded.
async function troCache(use){
  try{ return await use(await caches.open(TRO_FILE_CACHE)); }catch(err){ return undefined; }
}
window.troForget = () => { if(window.caches) caches.delete(TRO_FILE_CACHE).catch(() => {}); };
// Stored picture (blob URL) or model (ArrayBuffer); undefined while it loads
// (renders again then).
function troFile(path){
  if(!path) return undefined;
  const known = troFiles.get(path);
  if(known) return known instanceof Promise ? undefined : known;
  troFiles.set(path, (async () => {
    const hit = await troCache(c => c.match(troCacheKey(path)));
    let blob = hit && await hit.blob();
    if(!blob){
      const { data, error } = await pitwallClient.storage.from('trophies').download(path);
      if(error) throw error;
      blob = data;
      await troCache(c => c.put(troCacheKey(path), new Response(blob)));
    }
    troFiles.set(path, path.endsWith('.glb') ? await blob.arrayBuffer() : URL.createObjectURL(blob));
    troRender();
  })().catch(() => { setTimeout(() => troFiles.delete(path), 20000); })); // not on every render again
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

const troHasModel = d => !!d.form && (d.form !== 'eigen' || !!(d.model || d.glb));
const troHasText = d => !!(d.title + d.note).trim();
const troReady = d => troHasModel(d) && troHasText(d);

async function troSave(){
  const d = troDraft;
  if(!d || troSaving || !troReady(d)) return;
  troSaving = true;
  troRenderPanel(true);
  const row = { form: d.form, color: d.color, color2: d.color2, finish: d.finish, pattern: d.pattern, number: d.number.trim(), size: d.size, yaw: d.yaw, model: d.form === 'eigen' ? d.model || null : null, image_on: d.image_on, title: d.title.trim(), note: d.note.trim(), result: d.result.trim(), track: d.track.trim(), happened_on: d.happened_on || null, image: d.image || null };
  const uploaded = [];
  const upload = async (body, ext, contentType) => {
    const path = `${crypto.randomUUID()}.${ext}`;
    const { error } = await pitwallClient.storage.from('trophies').upload(path, body, { contentType });
    if(error) throw error;
    uploaded.push(path);
    return path;
  };
  try{
    if(d.blob) row.image = await upload(d.blob, d.blob.type === 'image/webp' ? 'webp' : 'jpg', d.blob.type);
    if(row.form === 'eigen' && d.glb) row.model = await upload(new Blob([d.glb], { type: 'model/gltf-binary' }), 'glb', 'model/gltf-binary');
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
    if(d.blob) troFiles.set(data.image, d.preview);
    if(data.model && d.glb) troFiles.set(data.model, d.glb);
    if(before) ['image', 'model'].forEach(key => { if(before[key] && before[key] !== data[key]) troDropFile(before[key]); });
    troMode = 'view'; troSel = data.slot; troPage = Math.floor(data.slot / TRO_SLOTS); troDraft = null;
    window.scrollTo(0, 0); // phone: the form may be scrolled down
  }catch(err){
    uploaded.forEach(troDropFile);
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
  troMode = 'edit'; troSel = slot; troTab = 'look';
  troDraft = { slot, form: '', color: '', color2: '', finish: 0, pattern: 0, number: '', size: 100, yaw: 0, model: null, image_on: false, title: '', note: '', result: '', track: '', happened_on: today, image: null };
  troRender();
}
function troEdit(){
  const item = troAt(troSel);
  troDraft = { ...item, painted: true };
  troMode = 'edit'; troTab = 'look';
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
  if(troDraft && troDraft.form) rows.push(troDraft);
  if(troPage !== troShownPage){ troShownPage = troPage; troView.set([]); }
  troView.set(rows.map(x => ({
    s: x.slot % TRO_SLOTS, f: x.form, c: x.color, c2: x.color2, m: x.finish, p: x.pattern, k: x.number, g: x.size, r: x.yaw,
    t: x.title, x: x.result, o: x.track, d: x.happened_on || '', n: x.note,
    b: troOnModel(x) ? x.preview || troFile(x.image) : undefined,
    glb: x.form === 'eigen' ? x.glb || troFile(x.model) : undefined,
    gid: x.form === 'eigen' ? x.glbId || (troFile(x.model) && x.model) || '' : '',
  })));
  const panel = document.querySelector('.tro-panel');
  const inset = panel && getComputedStyle(panel).position === 'absolute' ? panel.offsetWidth + 16 : 0;
  const focus = troMode === 'view' || troMode === 'edit' ? troSel % TRO_SLOTS : -1;
  const key = `${troPage}|${focus}|${inset}`;
  if(key !== troFocusKey){ troFocusKey = key; troView.focus(focus, [inset, 0]); }
  const moving = troMode === 'move';
  if(moving !== troMoving){ troMoving = moving; troView.move(moving); }
}

// ---- Choosing a model ----
// Own models with their own colours can't be painted, plain ones (STL) can.
const troPaintable = d => {
  if(d.form !== 'eigen') return true;
  const glb = d.glb || troFile(d.model);
  return !!glb && new TextDecoder().decode(new Uint8Array(glb).subarray(0, 100000)).includes('pitwall-lack');
};
const troModelInfo = key => {
  const c = window.PitwallTrophy && PitwallTrophy.CATALOG.find(x => x[0] === key);
  return c && { key, name: c[1], group: c[2], words: c[3], options: c[4], look: c[5] };
};
const troPictureModel = key => key === 'aufsteller' || key === 'bild'; // made of the picture
const troOnModel = x => troPictureModel(x.form) || x.image_on;
// Previews are drawn one by one so the page stays responsive.
async function troDrawThumbs(keys, done){
  const run = ++troThumbRun;
  const todo = keys.filter(k => !troThumbs.has(k));
  if(!todo.length) return;
  let thumbs = null;
  try{
    thumbs = PitwallTrophy.createThumbs(256);
    for(const key of todo){
      if(run !== troThumbRun) break;
      const { look, options } = troModelInfo(key);
      troThumbs.set(key, await thumbs.draw({ f: key, c: look[0], c2: look[1], m: look[2], p: look[3], k: options.includes('k') ? '24' : '', g: 100, r: key === 'eigen' ? 35 : 0, t: troPictureModel(key) ? 'Dein Bild' : '', x: '', o: '', d: '', n: 'Box, Box!' }));
      done(key);
      await new Promise(r => setTimeout(r));
    }
  }catch(err){ console.error('Trophy previews failed:', err.message || err); }
  finally{ if(thumbs) thumbs.dispose(); }
}
function troGallery(){
  const d = troDraft;
  const wrap = document.querySelector('.tro-wrap');
  if(!troView || wrap.querySelector('.tro-gal')) return;
  const search = swEl('input', { type: 'search', placeholder: 'Modell suchen', 'aria-label': 'Modell suchen', autocomplete: 'off' });
  const none = swEl('p', { class: 'tro-gal-none', text: 'Nichts gefunden', hidden: true });
  const tiles = PitwallTrophy.CATALOG.map(([key]) => {
    const info = troModelInfo(key);
    const pic = troThumbs.has(key) ? swEl('img', { src: troThumbs.get(key), alt: '' }) : swEl('i');
    const el = swEl('button', { type: 'button', 'aria-pressed': String(d.form === key), onclick: () => { close(); troChoose(info); } }, pic, swEl('span', { text: info.name }));
    return { key, el, text: `${info.name} ${info.group} ${info.words}`.toLowerCase() };
  });
  search.addEventListener('input', () => {
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    tiles.forEach(t => { t.el.hidden = !words.every(w => t.text.includes(w)); });
    none.hidden = tiles.some(t => !t.el.hidden);
  });
  const box = swEl('div', { class: 'tro-gal', role: 'dialog', 'aria-modal': 'true', 'aria-label': '3D-Modell wählen' },
    swEl('div', { class: 'tro-gal-top' }, search, troIcon('close', 'Schließen', () => close())),
    swEl('div', { class: 'tro-gal-grid' }, tiles.map(t => t.el), none));
  const close = () => { troThumbRun++; box.remove(); document.querySelector('.tro-model')?.focus({ preventScroll: true }); };
  box.addEventListener('keydown', e => {
    if(e.key === 'Escape'){ e.stopPropagation(); close(); }
    if(e.key === 'Enter' && e.target === search){ const first = tiles.find(t => !t.el.hidden); if(first) first.el.click(); }
  });
  wrap.append(box);
  if(matchMedia('(hover:hover)').matches) search.focus(); // not on phones: the keyboard would cover the models
  troDrawThumbs(tiles.map(t => t.key), key => {
    const img = swEl('img', { src: troThumbs.get(key), alt: '' });
    tiles.find(t => t.key === key).el.querySelector('i')?.replaceWith(img);
  });
}
function troChoose(info){
  const d = troDraft;
  if(!d) return;
  if(!d.painted) [d.color, d.color2, d.finish, d.pattern] = info.look; // own colours stay
  if(!d.color2) d.color2 = info.look[1];
  d.form = info.key;
  troRenderPanel(true);
  troSync();
  if(info.key === 'eigen' && !d.model && !d.glb) troPickModel();
  if(troPictureModel(info.key) && !d.image && !d.preview) troPickPicture();
}
function troPickFile(accept, use){
  const input = swEl('input', { type: 'file', accept, hidden: true });
  const d = troDraft;
  input.addEventListener('change', async () => {
    const f = input.files[0];
    input.remove();
    if(!f) return;
    await use(f, d);
    if(troDraft === d){ troRenderPanel(true); troSync(); }
  });
  input.addEventListener('cancel', () => input.remove());
  document.body.append(input);
  input.click();
}
function troPickPicture(onModel){
  troPickFile('image/*', async (f, d) => {
    try{
      const blob = await troShrink(f);
      d.blob = blob;
      d.preview = URL.createObjectURL(blob);
      if(onModel) d.image_on = true;
    }catch(err){ pitwallAlert('Das Bild konnte nicht gelesen werden.'); }
  });
}
function troPickModel(){
  troPickFile('.glb,.stl', async (f, d) => {
    if(!/\.(glb|stl)$/i.test(f.name)){ pitwallAlert('Bitte eine GLB- oder STL-Datei wählen.'); return; }
    if(f.size > 80 * 1024 * 1024){ pitwallAlert('Die Datei ist zu groß (höchstens 80 MB).'); return; }
    try{
      const glb = await PitwallTrophy.prepareModel(await f.arrayBuffer(), f.name);
      if(glb.byteLength > TRO_MODEL_MAX){ pitwallAlert('Das Modell ist auch verkleinert noch zu groß.'); return; }
      d.glb = glb;
      d.glbId = `neu${++troModelNo}`;
    }catch(err){ console.error('Trophy model failed:', err.message || err); pitwallAlert('Das 3D-Modell konnte nicht gelesen werden.'); }
  });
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
  const pic = item && item.image ? troFile(item.image) : undefined;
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
  const info = troModelInfo(d.form);
  const has = option => !!info && info.options.includes(option);
  const save = swEl('button', { type: 'submit', class: 'fc-btn primary', style: 'flex:1', text: '' });
  // First the look, then what happened: "Weiter" leads over while the text is missing.
  const next = () => troTab === 'look' && !troHasText(d);
  const check = () => {
    save.textContent = troSaving ? 'Speichert …' : next() ? 'Weiter' : 'Speichern';
    save.disabled = troSaving || (next() ? !troHasModel(d) : !troReady(d));
  };
  check();
  const labelled = (label, ...kids) => swEl('div', { class: 'tro-f' }, swEl('span', { class: 'tro-lab', text: label }), kids);
  const field = (label, key, props, tag = 'input') => {
    const el = swEl(tag, { ...props, value: d[key] || '' });
    el.addEventListener('input', () => { d[key] = el.value; check(); troSync(); });
    return swEl('label', { class: 'tro-f' }, swEl('span', { class: 'tro-lab', text: label }), el);
  };
  const select = (label, key, names) => {
    const el = swEl('select', null, names.map((n, i) => swEl('option', { value: String(i), text: n, selected: d[key] === i })));
    el.addEventListener('change', () => { d[key] = Number(el.value); d.painted = true; troSync(); });
    return swEl('label', { class: 'tro-f' }, swEl('span', { class: 'tro-lab', text: label }), el);
  };
  const slider = (label, key, min, max, step) => {
    const el = swEl('input', { type: 'range', min, max, step });
    el.value = d[key];
    el.addEventListener('input', () => { d[key] = Number(el.value); troSync(); });
    return swEl('label', { class: 'tro-f' }, swEl('span', { class: 'tro-lab', text: label }), el);
  };
  const colors = (label, key) => {
    const own = swEl('input', { type: 'color', 'aria-label': `${label}: eigene`, title: 'Eigene Farbe', value: d[key] || '#888888' });
    const ownBox = swEl('label', null, own);
    const mark = () => {
      const known = TRO_COLORS.findIndex(c => c[1].toLowerCase() === (d[key] || '').toLowerCase());
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === known)));
      ownBox.classList.toggle('an', known < 0);
    };
    const set = hex => { d[key] = hex; d.painted = true; mark(); troSync(); };
    const buttons = TRO_COLORS.map(([name, hex, metal]) => swEl('button', { type: 'button', 'aria-label': `${label}: ${name}`, title: name, style: `background:${hex}`, onclick: () => {
      if(key === 'color' && (metal || d.finish === 1)){ d.finish = metal; const f = body.querySelector('[data-finish] select'); if(f) f.value = String(metal); }
      set(hex);
    } }));
    own.addEventListener('input', () => set(own.value));
    mark();
    return labelled(label, swEl('div', { class: 'tro-cols', role: 'group', 'aria-label': label }, buttons, ownBox));
  };
  const picture = onModel => {
    if(!d.preview && !d.image) return swEl('button', { type: 'button', class: 'fc-btn ghost small', style: 'min-height:42px;width:100%', text: 'Auswählen', onclick: () => troPickPicture(onModel) });
    const src = d.preview || troFile(d.image);
    return swEl('div', { class: 'tro-foto' }, src ? swEl('img', { src, alt: 'Gewähltes Bild' }) : swEl('span', { text: 'Bild' }),
      swEl('button', { type: 'button', class: 'fc-btn ghost small', style: 'min-height:42px', text: 'Ändern', onclick: () => troPickPicture() }),
      troIcon('close', 'Bild entfernen', () => { d.image = null; d.blob = d.preview = undefined; d.image_on = false; troRenderPanel(true); troSync(); }));
  };
  const look = () => {
    if(!info) return [swEl('button', { type: 'button', class: 'tro-model leer', text: '3D-Modell wählen', onclick: troGallery })];
    const thumb = troThumbs.get(d.form);
    const finish = select('Oberfläche', 'finish', TRO_FINISHES);
    finish.dataset.finish = '';
    const onModel = swEl('input', { type: 'checkbox', checked: d.image_on });
    onModel.addEventListener('change', () => { d.image_on = onModel.checked; troSync(); });
    const picked = d.preview || d.image;
    return [
      swEl('button', { type: 'button', class: 'tro-model', onclick: troGallery }, thumb && swEl('img', { src: thumb, alt: '' }), swEl('span', { text: info.name }), swEl('span', { text: 'Ändern' })),
      d.form === 'eigen' && swEl('button', { type: 'button', class: 'fc-btn ghost small', style: 'min-height:42px', text: d.glb || d.model ? 'Andere 3D-Datei (GLB, STL)' : '3D-Datei auswählen (GLB, STL)', onclick: troPickModel }),
      has('b') && labelled('Bild auf dem Modell', picture(true), picked && !troPictureModel(d.form) && swEl('label', { class: 'tro-auf' }, onModel, 'Auf dem Modell zeigen')),
      troPaintable(d) && colors('Farbe', 'color'),
      has('2') && colors('Zweite Farbe', 'color2'),
      swEl('div', { class: 'tro-two' }, has('p') && select('Muster', 'pattern', PitwallTrophy.PATTERNS), troPaintable(d) && finish),
      swEl('div', { class: 'tro-two' }, slider('Größe', 'size', 70, 110, 1), slider('Drehung', 'yaw', 0, 355, 5)),
      has('k') && field('Nummer', 'number', { type: 'text', maxlength: 3 }),
    ];
  };
  const memory = () => [
    field('Titel', 'title', { type: 'text', maxlength: 28 }),
    field('Zitat oder Notiz', 'note', { class: 'tro-quote', maxlength: 180 }, 'textarea'),
    labelled('Bild', picture(false)),
    field('Ergebnis', 'result', { type: 'text', maxlength: 10 }),
    swEl('div', { class: 'tro-two' },
      field('Strecke', 'track', { type: 'text', maxlength: 18 }),
      field('Datum', 'happened_on', { type: 'date' })),
  ];
  const body = swEl('div', { class: 'tro-body', role: 'tabpanel' });
  body.append(...(troTab === 'look' ? look() : memory()).filter(Boolean));
  const tab = (key, text) => swEl('button', { type: 'button', role: 'tab', 'aria-selected': String(troTab === key), text, onclick: () => { troTab = key; troRenderPanel(true); } });
  return swEl('form', { class: 'tro-panel', 'aria-label': 'Erinnerung bearbeiten', onsubmit: e => { e.preventDefault(); if(next()){ troTab = 'memory'; troRenderPanel(true); } else troSave(); } },
    swEl('div', { class: 'tro-form' },
      swEl('div', { class: 'tro-tabs', role: 'tablist' }, tab('look', 'Aussehen'), tab('memory', 'Erinnerung')),
      body,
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
