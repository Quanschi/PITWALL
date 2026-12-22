// ---- Setups tab: share LMU setups (.svm) within the group. ----
// Data lives in public.lmu_setups (RLS: only signed-in drivers with the right
// "tab_setups" can read, "setups_upload" can add, own/admin can delete).
// Everything taken from files - setup names, notes, track folders - is shown
// with textContent only, never as HTML.
// Needs from index.html: pitwallClient, currentProfile, can(), pitwallConfirm,
// pitwallAlert.

const SW_GAME_VERSIONS = ['1.5', '1.4', '1.3', '1.2', '1.1', '1.0'];
const SW_CURRENT_GAME = SW_GAME_VERSIONS[0];
const SW_MAX_FILES = 300;                 // per upload
const SW_MAX_FILE_BYTES = 100 * 1024;     // per .svm (also enforced by the DB)
const SW_MAX_ZIP_BYTES = 20 * 1024 * 1024;
const SW_MAX_UNZIPPED_BYTES = 30 * 1024 * 1024;
const SW_MAX_SCAN_FILES = 3000;           // LMU folder scan
const SW_PURPOSES = { quali: 'Quali', race: 'Rennen', wet: 'Nass' };
// LMU folder name (UserData\player\Settings\<name>) -> readable name. Unknown
// folders show their own name.
const SW_TRACK_LABELS = {
  'Bahrain': 'Bahrain', 'Circuit De Barcelona': 'Barcelona', 'Circuit Of The Americas': 'COTA',
  'Daytonarc': 'Daytona Road Course', 'Fuji': 'Fuji', 'Imola': 'Imola',
  'Indianapolis Road Course': 'Indianapolis', 'Interlagos': 'Interlagos', 'Lagunaseca': 'Laguna Seca',
  'Lemans': 'Le Mans', 'Longbeach': 'Long Beach', 'Monza': 'Monza', 'Paulricard': 'Paul Ricard',
  'Portimao': 'Portimão', 'Qatar': 'Katar (Lusail)', 'Road Atlanta': 'Road Atlanta', 'Sebring': 'Sebring',
  'Silverstone': 'Silverstone', 'Silverstone_International': 'Silverstone International',
  'Silverstone_National': 'Silverstone National', 'Silverstonewec': 'Silverstone WEC', 'Spa': 'Spa',
  'Watkins Glen International': 'Watkins Glen', 'Watkinsglen Short': 'Watkins Glen Short'
};
const SW_IGNORED_FOLDERS = /^(settings|player|userdata|showroom)$/i;
const SW_LMU_NAME_MAX = 38;               // longest name (without .svm) known to show up in LMU's setup list
const SW_BAD_NAME_CHARS = /[\\/:*?"<>|\u0000-\u001f\u007f]/g;

// ---------------------------------------------------------------------------
// Pure helpers (no DOM) - also used by the local test script.
// ---------------------------------------------------------------------------
function swNormalizeText(text){
  return String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
}
function swTrackLabel(track){
  return SW_TRACK_LABELS[track] || String(track || '').replace(/_/g, ' ');
}
// LMU numbers versions as decimals ("1.3" < "1.31" < "1.4"); versions with
// more parts ("1.4.3") are compared part by part.
function swCompareVersions(a, b){
  const sa = String(a || '0'), sb = String(b || '0');
  if(/^\d+\.\d+$/.test(sa) && /^\d+\.\d+$/.test(sb)){
    const [ia, fa] = sa.split('.'), [ib, fb] = sb.split('.');
    if(+ia !== +ib) return +ia - +ib;
    const len = Math.max(fa.length, fb.length);
    return parseInt(fa.padEnd(len, '0'), 10) - parseInt(fb.padEnd(len, '0'), 10);
  }
  const pa = String(a || '0').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '0').split('.').map(n => parseInt(n, 10) || 0);
  for(let i = 0; i < Math.max(pa.length, pb.length); i++){
    const d = (pa[i] || 0) - (pb[i] || 0);
    if(d) return d;
  }
  return 0;
}
function swClassLabel(token){
  const t = String(token || '').toLowerCase();
  if(t === 'gt3' || t === 'lmgt3') return 'LMGT3';
  if(t === 'gte' || t === 'lmgte') return 'LMGTE';
  if(t === 'hypercar' || t === 'lmh' || t === 'lmdh') return 'Hypercar';
  if(t.startsWith('lmp2')) return 'LMP2';
  if(t === 'lmp3') return 'LMP3';
  if(t === 'ic' || t.startsWith('garage')) return 'IC';
  return token ? String(token).replace(/_/g, ' ') : 'Sonstige';
}
// Reads an .svm. Throws a readable German message if it is not one.
function swParse(rawText){
  const text = swNormalizeText(rawText);
  const lines = text.split('\n');
  const first = lines[0].match(/^VehicleClassSetting="([^"]*)"/);
  if(!first) throw new Error('keine LMU-Setup-Datei');
  const vcs = first[1];
  const veh = lines.find(l => /^\/\/VEH=/i.test(l)) || '';
  const vm = veh.match(/Vehicles[\\/]([^\\/]+)[\\/]([^\\/]+)[\\/]/i);
  const tokens = vcs.split(/\s+/).filter(Boolean);
  const classTok = tokens.find(t => /^(hypercar|lmh|lmdh|lmp2(_\w+)?|lmp3|gte|lmgte|gt3|lmgt3)$/i.test(t));
  const nameToks = tokens.filter(t => t !== classTok && !/^(wec|elms|imsa|alms)?\d{4}$/i.test(t));
  const carKeyRaw = vm ? vm[1] : (nameToks.join('_') || vcs);
  const carKey = carKeyRaw.replace(SW_BAD_NAME_CHARS, '_').slice(0, 80) || 'Unbekannt';
  const carVersion = vm && /^[0-9]{1,3}(\.[0-9]{1,3}){0,3}$/.test(vm[2]) ? vm[2] : '0';
  const carName = (nameToks.join(' ').replace(/_/g, ' ').trim() || carKey.replace(/_/g, ' ')).slice(0, 80);
  const sections = {};
  let cur = '';
  for(const line of lines){
    const t = line.trim();
    const sec = t.match(/^\[([^\]]+)\]$/);
    if(sec){ cur = sec[1].toUpperCase(); sections[cur] = sections[cur] || {}; continue; }
    if(!cur || t.startsWith('//')) continue;
    const eq = t.indexOf('=');
    if(eq < 1) continue;
    const key = t.slice(0, eq);
    const rest = t.slice(eq + 1);
    const cm = rest.indexOf('//');
    sections[cur][key] = {
      raw: (cm >= 0 ? rest.slice(0, cm) : rest).trim(),
      disp: cm >= 0 ? rest.slice(cm + 2).trim() : ''
    };
  }
  const gen = sections.GENERAL || {};
  const sym = gen.Symmetric ? gen.Symmetric.raw !== '0' : true;
  return { carKey, carVersion, carName, carClass: swClassLabel(classTok), sections, symmetric: sym };
}
// "Inhaltsgleich": same track folder + car + car version + all settings,
// whatever the file is called. Comment lines (incl. the local install path),
// Notes= and the display text after // are ignored.
async function swHash(track, parsed, rawText){
  const keep = [];
  for(const line of swNormalizeText(rawText).split('\n')){
    const t = line.trim();
    if(!t || t.startsWith('//') || /^Notes=/i.test(t)) continue;
    const cm = t.indexOf('//');
    keep.push((cm >= 0 ? t.slice(0, cm) : t).trim());
  }
  const payload = [String(track || '').toLowerCase(), parsed.carKey.toLowerCase(), parsed.carVersion].concat(keep).join('\n');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}
// What gets stored/shared: the local install path (may contain a Windows user
// name) is cut out of the //VEH= line; any other line with a drive path goes.
function swSanitizeContent(rawText){
  return swNormalizeText(rawText).split('\n').map(line => {
    if(/^\/\/VEH=/i.test(line)){
      const i = line.search(/Vehicles[\\/]/i);
      return i >= 0 ? '//VEH=' + line.slice(i) : null;
    }
    return /[a-z]:\\/i.test(line) ? null : line;
  }).filter(l => l !== null).join('\r\n');
}
// Track codes setup makers put in file names (GO: "SBRschl", "BRNpad",
// "WTKsh"; HYMO: "SIL_nat", "WTG", "LAG") -> LMU folder name. Exact codes
// first; then a known code followed by a short layout suffix.
const SW_TRACK_EXACT = {
  'silnat': 'Silverstone_National', 'silnational': 'Silverstone_National',
  'silintl': 'Silverstone_International', 'silint': 'Silverstone_International', 'silinternational': 'Silverstone_International',
  'silwec': 'Silverstonewec', 'wtksh': 'Watkinsglen Short', 'wtgsh': 'Watkinsglen Short', 'wtkshort': 'Watkinsglen Short',
  'wgs': 'Watkinsglen Short', 'itlgs': 'Interlagos'
};
const SW_TRACK_CODES = {
  'brn': 'Bahrain', 'bah': 'Bahrain', 'bahrain': 'Bahrain', 'sakhir': 'Bahrain',
  'bar': 'Circuit De Barcelona', 'cat': 'Circuit De Barcelona', 'barcelona': 'Circuit De Barcelona',
  'cota': 'Circuit Of The Americas', 'day': 'Daytonarc', 'dayt': 'Daytonarc', 'daytona': 'Daytonarc',
  'fuj': 'Fuji', 'fuji': 'Fuji', 'imo': 'Imola', 'imola': 'Imola',
  'indy': 'Indianapolis Road Course', 'ind': 'Indianapolis Road Course', 'indianapolis': 'Indianapolis Road Course',
  'itl': 'Interlagos', 'interlagos': 'Interlagos', 'lag': 'Lagunaseca', 'laguna': 'Lagunaseca', 'lagunaseca': 'Lagunaseca',
  'lms': 'Lemans', 'lemans': 'Lemans', 'lbh': 'Longbeach', 'longbeach': 'Longbeach',
  'mon': 'Monza', 'mnz': 'Monza', 'monza': 'Monza', 'par': 'Paulricard', 'prc': 'Paulricard', 'paulricard': 'Paulricard',
  'ptm': 'Portimao', 'por': 'Portimao', 'portimao': 'Portimao',
  'qtr': 'Qatar', 'qat': 'Qatar', 'lus': 'Qatar', 'lusail': 'Qatar', 'qatar': 'Qatar',
  'ratl': 'Road Atlanta', 'atl': 'Road Atlanta', 'roadatlanta': 'Road Atlanta',
  'sbr': 'Sebring', 'seb': 'Sebring', 'sebring': 'Sebring', 'sil': 'Silverstone', 'silverstone': 'Silverstone',
  'spa': 'Spa', 'wtk': 'Watkins Glen International', 'wtg': 'Watkins Glen International', 'watkins': 'Watkins Glen International'
};
function swGuessTrackFromName(fileName){
  // whole words ("SIL_nat") and, after them, their "_" parts ("bA_LEX_IMO_E")
  const tokens = String(fileName || '').replace(/\.svm$/i, '').split(/[\s.()\[\]-]+/).filter(Boolean);
  const raw = tokens.concat(...tokens.filter(t => t.includes('_')).map(t => t.split('_'))).filter(w => /^[A-Za-z0-9_]+$/.test(w));
  const words = raw.map(w => w.replace(/_/g, '').toLowerCase());
  for(const w of words) if(SW_TRACK_EXACT[w]) return SW_TRACK_EXACT[w];
  for(const w of words) if(SW_TRACK_CODES[w]) return SW_TRACK_CODES[w];
  // GO layout variants: upper-case code + short suffix ("SBRschl", "BRNpad", "PAR1a")
  for(const w of raw){
    const m = /^([A-Z]{3,4})(?:[a-z]{1,5}|\d[A-Za-z0-9]{0,3})$/.exec(w);
    if(m && SW_TRACK_CODES[m[1].toLowerCase()]) return SW_TRACK_CODES[m[1].toLowerCase()];
  }
  return '';
}
// Game version from the file name: "GO V1.4.3 ..." or "HYMO 1.4.3 ..." -> "1.4".
// Single digits only, so a car version like "1.25" in a name is not taken
// for a game version. Otherwise '' (the upload dialog's choice wins).
function swGuessGame(fileName){
  const words = String(fileName || '').replace(/\.svm$/i, '').split(/[\s_]+/);
  for(const w of words){
    const m = /^v?([1-9])\.(\d)(?:\.\d+)*$/i.exec(w);
    if(m) return m[1] + '.' + m[2];
  }
  return '';
}
// Core\Version.txt of an LMU install ("1.5000") -> "1.5".
function swParseGameVersionFile(text){
  const m = /^\s*([1-9])\.(\d)/.exec(String(text || ''));
  return m ? m[1] + '.' + m[2] : '';
}
const SW_VERSION_RE = /^\d{1,3}(\.\d{1,4}){0,3}$/;
// Purpose: first from the file name (words and short codes like "Q04", "R Wet",
// "WQ"), then - when the name says nothing - from the file itself:
// wet tyres on all wheels -> wet, little fuel -> quali, otherwise race.
function swGuessPurpose(fileName, parsed){
  const words = String(fileName || '').replace(/\.svm$/i, '').toLowerCase()
    .replace(/([a-z])(\d)/g, '$1 $2').split(/[^a-z0-9äöü]+/).filter(Boolean);
  const has = re => words.some(w => re.test(w));
  if(has(/^(wet|rain|nass|regen|wq|wr|wetq|wetr|qwet|rwet|inter|inters|intermediate|intermediates)$/)) return 'wet';
  const quali = has(/^(q|quali|qualy|qualif|qualifying|qualifikation|hotlap|hl|cq|eq|sq)$/);
  const race = has(/^(r|race|rennen|endu|endurance|sprint|stint|long|longrun|cr|er|sr)$/);
  if(quali && !race) return 'quali';
  if(race && !quali) return 'race';
  if(parsed && parsed.sections){
    const comps = Object.values(parsed.sections).filter(s => s.CompoundSetting).map(s => s.CompoundSetting.disp || '');
    if(comps.length && comps.every(c => /wet|rain|inter/i.test(c))) return 'wet';
    const g = parsed.sections.GENERAL || {};
    const ratio = parseFloat(((g.FuelSetting && g.FuelSetting.disp) || '').replace(',', '.'));
    const tank = parseFloat((((g.VirtualEnergySetting && g.VirtualEnergySetting.disp) || (g.FuelCapacitySetting && g.FuelCapacitySetting.disp)) || '').replace(',', '.'));
    if((ratio > 0 && ratio <= 0.35) || (tank > 0 && tank <= 30)) return 'quali';
  }
  return 'race';
}
function swSafeFileName(name){
  let base = String(name || '').replace(/\.svm$/i, '').replace(SW_BAD_NAME_CHARS, '_').replace(/\s+/g, ' ').trim();
  base = base.replace(/^\.+/, '').slice(0, 110) || 'Setup';
  return base + '.svm';
}
// File name for LMU's setup folder: the original name; the uploader's name only
// if there is none. Long names went missing in LMU, so the middle is cut and the
// end stays ("… Q Safe", "… R Wet"). suffix: " (2)" for doubles in one batch.
function swLmuFileName(fileName, owner, suffix = ''){
  let base = swSafeFileName(fileName).replace(/\.svm$/i, '');
  if(base === 'Setup' && owner) base = swSafeFileName(owner).replace(/\.svm$/i, '');
  const max = SW_LMU_NAME_MAX - suffix.length;
  if(base.length > max) base = base.slice(0, max - 16).trim() + '_' + base.slice(-15).trim();
  return base + suffix + '.svm';
}
// Track folder from a relative path like "Settings/Spa/x.svm" or "Spa/x.svm".
function swTrackFromPath(relPath){
  const parts = String(relPath || '').split(/[\\/]/).filter(Boolean);
  if(parts.length < 2) return '';
  const parent = parts[parts.length - 2];
  if(SW_IGNORED_FOLDERS.test(parent) || /^\.+$/.test(parent)) return '';
  return parent.replace(SW_BAD_NAME_CHARS, '').slice(0, 60);
}
function swVal(parsed, section, key){
  const s = parsed.sections[section];
  const v = s && s[key];
  if(!v) return '';
  return v.disp || v.raw;
}
function swFirstWord(v){ return String(v || '').split(' ')[0]; }
function swKeyValues(parsed){
  return {
    wing: swVal(parsed, 'REARWING', 'RWSetting') || '–',
    bb: swVal(parsed, 'CONTROLS', 'RearBrakeSetting') || '–',
    tcAbs: (swFirstWord(swVal(parsed, 'CONTROLS', 'TractionControlMapSetting')) || '–') + ' · ' +
           (swFirstWord(swVal(parsed, 'CONTROLS', 'AntilockBrakeSystemMapSetting')) || '–'),
    compound: swVal(parsed, 'FRONTLEFT', 'CompoundSetting')
  };
}

if(typeof module !== 'undefined' && module.exports){
  module.exports = { swParse, swHash, swSanitizeContent, swGuessPurpose, swGuessTrackFromName, swGuessGame, swParseGameVersionFile, swSafeFileName, swLmuFileName, swTrackFromPath, swKeyValues, swCompareVersions, swTrackLabel };
}

// ---------------------------------------------------------------------------
// Everything below needs the page.
// ---------------------------------------------------------------------------
if(typeof document !== 'undefined'){

let swRows = [];               // setups from the DB (with .parsed)
let swHashes = new Map();      // content_hash -> row
let swLoadedAt = 0;
let swLoading = null;
let swDetailId = null;
let swSelected = new Set();
let swSelectMode = false;     // "Mehrere auswählen": a click on a card selects it
let swFilter = { q: '', cls: '', car: '', track: '', game: '', purpose: '', who: 'all', sort: 'new' };
// LMU folder (File System Access API, Chrome/Edge desktop).
const swFsSupported = typeof window.showDirectoryPicker === 'function';
// Pitwall READS the whole LMU folder (setups, Core\Version.txt, Installed\Vehicles)
// but WRITES and DELETES only in swDir (...\UserData\player\Settings): write
// permission is asked for that folder alone, and every write checks that
// its target lies inside it (swInSettings).
let swRoot = null;             // FileSystemDirectoryHandle of ...\Le Mans Ultimate (read only), or null
let swDir = null;              // FileSystemDirectoryHandle of ...\UserData\player\Settings
let swInstalledGame = '';      // from Core\Version.txt
let swInstalledCars = {};      // car folder -> newest installed version
let swDbGame = '';             // lmu_versions (shared, highest ever seen)
let swDbCars = {};
let swFolderState = swFsSupported ? 'none' : 'unsupported'; // none | prompt | granted | unsupported
let swLocal = [];              // scanned .svm files in the folder
let swLocalScannedAt = 0;
let swIsBrave = false;
let swBarDismissed = false;
try{ swBarDismissed = localStorage.getItem('pitwall-setups-bar-dismissed') === '1'; }catch(e){}
try{ if(navigator.brave && navigator.brave.isBrave) navigator.brave.isBrave().then(b => { swIsBrave = !!b; swRenderFolderBar(); }).catch(() => {}); }catch(e){}

function swEl(tag, props, ...kids){
  const e = document.createElement(tag);
  if(props){
    for(const [k, v] of Object.entries(props)){
      if(v === null || v === undefined || v === false) continue;
      if(k === 'class') e.className = v;
      else if(k === 'text') e.textContent = v;
      else if(k === 'style') e.style.cssText = v;
      else if(k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else if(k === 'checked' || k === 'disabled' || k === 'value' || k === 'selected' || k === 'hidden' || k === 'multiple') e[k] = v;
      else e.setAttribute(k, v === true ? '' : String(v));
    }
  }
  for(const c of kids.flat()){
    if(c === null || c === undefined || c === false) continue;
    e.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
  }
  return e;
}
// append/replaceChildren would print null/false/0 as text: skip empty slots.
function swKids(list){
  return list.flat().filter(c => c !== null && c !== undefined && c !== false && c !== 0 && c !== '')
    .map(c => typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c);
}
function swAppend(el, ...kids){ el.append(...swKids(kids)); }
function swReplace(el, ...kids){ el.replaceChildren(...swKids(kids)); }
const SW_ICONS = {
  down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 4v12M7 11l5 5 5-5M5 20h14"/></svg>',
  up: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 16V4M7 9l5-5 5 5M5 20h14"/></svg>',
  folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  folderOk: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 13l2 2 4-4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  ver: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/></svg>'
};
function swIcon(name){
  const s = document.createElement('span');
  s.className = 'sw-ico';
  s.innerHTML = SW_ICONS[name]; // static markup only
  return s;
}
function swDate(iso){
  const d = new Date(iso);
  const now = new Date();
  const hm = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if(d.toDateString() === now.toDateString()) return 'heute ' + hm;
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if(d.toDateString() === y.toDateString()) return 'gestern ' + hm;
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' });
}
function swOwnerName(row){ return (row.profiles && row.profiles.username) || 'Unbekannt'; }
function swIsMine(row){ return !!(currentProfile && row.user_id === currentProfile.id); }
function swCanDelete(row){ return swIsMine(row) || !!(currentProfile && currentProfile.is_admin); }
function swCurrentGame(){
  let best = SW_CURRENT_GAME;
  for(const g of [swDbGame, swInstalledGame]) if(g && swCompareVersions(g, best) > 0) best = g;
  return best;
}
function swGameList(){
  const set = new Set(SW_GAME_VERSIONS.concat([swCurrentGame()]));
  swRows.forEach(r => set.add(r.game_version));
  return Array.from(set).filter(Boolean).sort((a, b) => swCompareVersions(b, a));
}
function swLatestCarVersion(carKey){
  let best = '0';
  for(const v of [swDbCars[carKey], swInstalledCars[carKey]]) if(v && swCompareVersions(v, best) > 0) best = v;
  for(const r of swRows) if(r.car_key === carKey && swCompareVersions(r.car_version, best) > 0) best = r.car_version;
  for(const f of swLocal) if(f.parsed.carKey === carKey && swCompareVersions(f.parsed.carVersion, best) > 0) best = f.parsed.carVersion;
  return best;
}
function swKnownTracks(){
  const set = new Set(Object.keys(SW_TRACK_LABELS));
  swRows.forEach(r => set.add(r.track));
  swLocal.forEach(f => set.add(f.track));
  return Array.from(set).filter(t => t && !SW_IGNORED_FOLDERS.test(t)).sort((a, b) => swTrackLabel(a).localeCompare(swTrackLabel(b), 'de'));
}
// Case-insensitive match to a known folder name (Windows folders ignore case).
function swCanonicalTrack(t){
  if(!t) return '';
  const lower = t.toLowerCase();
  return swKnownTracks().find(k => k.toLowerCase() === lower) || '';
}
function swDownloadBlob(blob, name){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
let swFflatePromise = null;
function swLoadFflate(){
  if(window.fflate) return Promise.resolve(window.fflate);
  if(!swFflatePromise){
    swFflatePromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/fflate-0.8.2.js';
      s.onload = () => window.fflate ? resolve(window.fflate) : reject(new Error('ZIP-Bibliothek fehlt'));
      s.onerror = () => { swFflatePromise = null; reject(new Error('ZIP-Bibliothek konnte nicht geladen werden')); };
      document.head.appendChild(s);
    });
  }
  return swFflatePromise;
}

// ---- Load ------------------------------------------------------------------
const SW_COLUMNS = 'id,user_id,name,file_name,track,car_key,car_name,car_class,car_version,game_version,purpose,content,content_hash,created_at,profiles(username)';
async function swLoad(force){
  if(swLoading) return swLoading;
  if(!force && swLoadedAt && Date.now() - swLoadedAt < 60000) return;
  swLoading = (async () => {
    const all = [];
    for(let from = 0; ; from += 1000){
      const { data, error } = await pitwallClient.from('lmu_setups').select(SW_COLUMNS)
        .order('created_at', { ascending: false }).range(from, from + 999);
      if(error) throw error;
      all.push(...(data || []));
      if(!data || data.length < 1000) break;
    }
    const rows = [];
    for(const r of all){
      try{ r.parsed = swParse(r.content); rows.push(r); }catch(e){ /* broken row: skip */ }
    }
    try{
      const { data: vers } = await pitwallClient.from('lmu_versions').select('kind,key,version');
      const cars = {};
      let game = '';
      (vers || []).forEach(v => { if(v.kind === 'game') game = v.version; else cars[v.key] = v.version; });
      swDbGame = game; swDbCars = cars;
    }catch(e){ /* versions are optional */ }
    swRows = rows;
    swHashes = new Map(rows.map(r => [r.content_hash, r]));
    const ids = new Set(rows.map(r => r.id));
    swSelected.forEach(id => { if(!ids.has(id)) swSelected.delete(id); });
    swLoadedAt = Date.now();
  })();
  try{ await swLoading; }finally{ swLoading = null; }
}

async function swOnShow(){
  swRenderFolderBar();
  const list = document.getElementById('sw-list');
  if(!swLoadedAt) swReplace(list, swEl('div', { class: 'schedule-empty', text: 'Lade Setups…' }));
  try{
    await swLoad(false);
  }catch(err){
    swReplace(list, swEl('div', { class: 'schedule-empty', text: 'Setups konnten nicht geladen werden.' }));
    return;
  }
  swRender();
  swInitFolder();
}
window.swOnShow = swOnShow;

// ---- Folder ----------------------------------------------------------------
function swIdb(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('pitwall-setups', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('kv');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function swIdbGet(key){
  const db = await swIdb();
  return new Promise((resolve, reject) => {
    const r = db.transaction('kv').objectStore('kv').get(key);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function swIdbSet(key, val){
  const db = await swIdb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('kv', 'readwrite');
    if(val === undefined) tx.objectStore('kv').delete(key); else tx.objectStore('kv').put(val, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
let swFolderInitDone = false;
// The handle whose READ permission decides "connected": the LMU folder, or
// (older connections / Settings picked directly) the Settings folder itself.
function swReadHandle(){ return swRoot || swDir; }
async function swInitFolder(){
  if(!swFsSupported || swFolderInitDone) return;
  swFolderInitDone = true;
  try{
    const root = await swIdbGet('lmuRoot');
    const dir = await swIdbGet('settingsDir');
    if(!dir) return;
    swRoot = root || null;
    swDir = dir;
    const p = await swReadHandle().queryPermission({ mode: 'read' });
    swFolderState = p === 'granted' ? 'granted' : 'prompt';
    swRenderFolderBar();
    if(swFolderState === 'granted') await swScanFolder();
  }catch(e){
    swRoot = null;
    swDir = null;
    swFolderState = 'none';
  }
  swRenderFolderBar();
  swRender();
}
// Read access. Must run inside a click handler (browser asks the user).
async function swRequestFolderAccess(scan = true){
  const h = swReadHandle();
  if(!h) return false;
  try{
    let p = await h.queryPermission({ mode: 'read' });
    if(p !== 'granted') p = await h.requestPermission({ mode: 'read' });
    swFolderState = p === 'granted' ? 'granted' : 'prompt';
  }catch(e){
    swFolderState = 'prompt';
  }
  // First access in this visit: read the folder before anything is saved,
  // otherwise "same content already there" could not be recognized.
  if(scan && swFolderState === 'granted' && !swLocalScannedAt) await swScanFolder();
  swRenderFolderBar();
  return swFolderState === 'granted';
}
// Write access - for the Settings folder ONLY. Must run inside a click.
async function swEnsureWrite(){
  // Ask first, read the folder afterwards: a slow scan would let the click
  // expire and the browser would refuse the question.
  if(!(await swRequestFolderAccess(false)) || !swDir) return false;
  let ok = false;
  try{
    let p = await swDir.queryPermission({ mode: 'readwrite' });
    if(p !== 'granted') p = await swDir.requestPermission({ mode: 'readwrite' });
    ok = p === 'granted';
  }catch(e){ ok = false; }
  if(ok && !swLocalScannedAt) await swScanFolder();
  return ok;
}
// True only for swDir itself or a folder inside it.
async function swInSettings(handle){
  if(!swDir || !handle) return false;
  try{ return Array.isArray(await swDir.resolve(handle)); }catch(e){ return false; }
}
async function swSubDir(dir, name){
  try{ return await dir.getDirectoryHandle(name); }catch(e){ return null; }
}
async function swConnectFolder(){
  if(!swFsSupported) return false;
  let dir;
  try{
    // read only: writing is asked for later, and only for the Settings folder
    dir = await window.showDirectoryPicker({ id: 'pitwall-lmu', mode: 'read' });
  }catch(e){
    return false; // cancelled
  }
  let root = null, settings = null;
  if(await swSubDir(dir, 'UserData') && (await swSubDir(dir, 'Core') || await swSubDir(dir, 'Installed'))){
    // the LMU folder: best case
    root = dir;
    const ud = await swSubDir(dir, 'UserData');
    const pl = ud && await swSubDir(ud, 'player');
    settings = pl && await swSubDir(pl, 'Settings');
    if(!settings){
      await pitwallAlert('Im Ordner „' + dir.name + '“ fehlt UserData\\player\\Settings.\nStarte LMU einmal, dann legt das Spiel den Setup-Ordner an.');
      return false;
    }
  }else{
    // Settings, player or UserData picked: go down to Settings (no versions then)
    settings = dir;
    for(const step of ['UserData', 'player', 'Settings']){
      if(settings.name.toLowerCase() === 'settings') break;
      const sub = await swSubDir(settings, step);
      if(sub) settings = sub;
    }
    if(settings.name.toLowerCase() !== 'settings'){
      await pitwallAlert(`Der Ordner „${dir.name}“ ist nicht der LMU-Ordner.\nWähle den Ordner „Le Mans Ultimate“, z. B.\n…\\steamapps\\common\\Le Mans Ultimate`);
      return false;
    }
  }
  swRoot = root;
  swDir = settings;
  swInstalledGame = ''; swInstalledCars = {};
  swFolderState = 'granted';
  try{ await swIdbSet('lmuRoot', root || undefined); await swIdbSet('settingsDir', settings); }catch(e){}
  await swScanFolder();
  swRenderFolderBar();
  swRender();
  return true;
}
async function swDisconnectFolder(){
  swRoot = null;
  swDir = null;
  swLocal = [];
  swLocalScannedAt = 0;
  swInstalledGame = ''; swInstalledCars = {};
  swFolderState = swFsSupported ? 'none' : 'unsupported';
  try{ await swIdbSet('lmuRoot', undefined); await swIdbSet('settingsDir', undefined); }catch(e){}
  swRenderFolderBar();
  swRender();
}
// Game and car versions of the install (read only), shared via lmu_versions.
async function swReadInstalledVersions(){
  if(!swRoot) return;
  let game = '';
  const cars = {};
  try{
    const core = await swSubDir(swRoot, 'Core');
    if(core){
      const f = await (await core.getFileHandle('Version.txt')).getFile();
      if(f.size < 1000) game = swParseGameVersionFile(await f.text());
    }
  }catch(e){ /* no version file */ }
  try{
    const inst = await swSubDir(swRoot, 'Installed');
    const veh = inst && await swSubDir(inst, 'Vehicles');
    if(veh){
      let n = 0;
      for await (const [carName, carDir] of veh.entries()){
        if(carDir.kind !== 'directory' || !/^[A-Za-z0-9_.+-]{1,80}$/.test(carName)) continue;
        if(++n > 300) break;
        let best = '';
        for await (const [ver, vh] of carDir.entries()){
          if(vh.kind === 'directory' && SW_VERSION_RE.test(ver) && (!best || swCompareVersions(ver, best) > 0)) best = ver;
        }
        if(best) cars[carName] = best;
      }
    }
  }catch(e){ /* no vehicles folder */ }
  swInstalledGame = game;
  swInstalledCars = cars;
  // Tell Pitwall about anything newer than it knows (the database only ever raises).
  const newer = {};
  for(const [k, v] of Object.entries(cars)) if(!swDbCars[k] || swCompareVersions(v, swDbCars[k]) > 0) newer[k] = v;
  const newGame = game && (!swDbGame || swCompareVersions(game, swDbGame) > 0) ? game : null;
  if(newGame || Object.keys(newer).length){
    try{
      const { error } = await pitwallClient.rpc('report_lmu_versions', { p_game: newGame, p_cars: newer });
      if(!error){ if(newGame) swDbGame = newGame; Object.assign(swDbCars, newer); }
    }catch(e){ /* stays local */ }
  }
}
async function swScanFolder(){
  if(!swDir || swFolderState !== 'granted') return;
  const out = [];
  try{
    for await (const [trackName, trackHandle] of swDir.entries()){
      if(trackHandle.kind !== 'directory' || SW_IGNORED_FOLDERS.test(trackName)) continue;
      for await (const [fileName, fh] of trackHandle.entries()){
        if(fh.kind !== 'file' || !/\.svm$/i.test(fileName)) continue;
        if(out.length >= SW_MAX_SCAN_FILES) break;
        try{
          const file = await fh.getFile();
          if(file.size > SW_MAX_FILE_BYTES) continue;
          const text = await file.text();
          const parsed = swParse(text);
          out.push({ track: trackName, fileName, dirHandle: trackHandle, text, parsed,
            hash: await swHash(trackName, parsed, text), lastModified: file.lastModified });
        }catch(e){ /* not a setup: ignore */ }
      }
    }
  }catch(e){
    // Permission lost or folder gone.
    swFolderState = 'prompt';
  }
  swLocal = out;
  swLocalScannedAt = Date.now();
  await swReadInstalledVersions();
}
function swLocalNotInPitwall(){
  const seen = new Set();
  const out = [];
  // newest file per content
  const sorted = swLocal.slice().sort((a, b) => b.lastModified - a.lastModified);
  for(const f of sorted){
    if(seen.has(f.hash)) continue;
    seen.add(f.hash);
    if(!swHashes.has(f.hash)) out.push(f);
  }
  return out;
}

function swRenderFolderBar(){
  const bar = document.getElementById('sw-folder-bar');
  if(!bar) return;
  bar.replaceChildren();
  bar.className = 'sw-folder-bar';
  if(swFolderState === 'unsupported'){
    bar.classList.add('sw-desktop-only', 'muted');
    swAppend(bar, swIcon('folder'), swEl('span', { class: 'sw-fb-text' },
      swEl('b', { text: 'Dieser Browser erlaubt keinen Ordnerzugriff' }),
      ' – Setups werden als Datei bzw. ZIP heruntergeladen.',
      swIsBrave ? swEl('span', { class: 'sw-fb-hint' }, ' In Brave lässt sich das unter ', swEl('code', { text: 'brave://flags' }), ' („File System Access API“) einschalten.') : null));
    bar.hidden = swBarDismissed;
    if(!swBarDismissed) bar.appendChild(swEl('button', { type: 'button', class: 'sw-linkbtn', text: 'Ausblenden', onclick: () => {
      swBarDismissed = true; try{ localStorage.setItem('pitwall-setups-bar-dismissed', '1'); }catch(e){} bar.hidden = true; } }));
    return;
  }
  bar.hidden = false;
  if(swFolderState === 'none'){
    if(swBarDismissed){ bar.hidden = true; return; }
    swAppend(bar, swIcon('folder'), swEl('span', { class: 'sw-fb-text' }, swEl('b', { text: 'LMU-Ordner verbinden' }), ' – den Ordner „Le Mans Ultimate“ wählen. Dann landen Setups direkt im Spiel und Pitwall kennt die aktuellen Versionen.'),
      swEl('span', { class: 'sw-fb-gap' }),
      swEl('button', { type: 'button', class: 'fc-btn primary small', text: 'LMU-Ordner verbinden', onclick: swConnectFolder }),
      swEl('button', { type: 'button', class: 'sw-linkbtn', text: 'Ausblenden', onclick: () => {
        swBarDismissed = true; try{ localStorage.setItem('pitwall-setups-bar-dismissed', '1'); }catch(e){} bar.hidden = true; } }));
    return;
  }
  if(swFolderState === 'prompt'){
    swAppend(bar, swIcon('folder'), swEl('span', { class: 'sw-fb-text' }, swEl('b', { text: 'LMU-Ordner' }), ' – der Browser möchte den Zugriff kurz bestätigen.'),
      swEl('span', { class: 'sw-fb-gap' }),
      swEl('button', { type: 'button', class: 'fc-btn primary small', text: 'Ordner prüfen', onclick: async () => {
        if(await swRequestFolderAccess()){ swRenderFolderBar(); swRender(); }
      } }),
      swEl('button', { type: 'button', class: 'sw-linkbtn', text: 'Trennen', onclick: swDisconnectFolder }));
    return;
  }
  // granted
  bar.classList.add('ok');
  const missing = swLocalNotInPitwall().length;
  swAppend(bar, swIcon('folderOk'), swEl('span', { class: 'sw-fb-text' }, swEl('b', { text: 'LMU-Ordner verbunden' }),
    swEl('span', { class: 'sw-fb-path', text: ' …\\' + (swRoot ? swRoot.name : swDir.name) + ' · ' + swLocal.length + ' Setups' +
      (swInstalledGame ? ' · LMU ' + swInstalledGame : '') }),
    swRoot ? null : swEl('span', { class: 'sw-fb-hint' }, ' Tipp: Verbinde stattdessen den Ordner „Le Mans Ultimate“, dann kennt Pitwall die aktuellen Spiel- und Fahrzeugversionen. ',
      swEl('button', { type: 'button', class: 'sw-linkbtn', text: 'Neu verbinden', onclick: swConnectFolder }))),
    swEl('span', { class: 'sw-fb-gap' }),
    missing && can('setups_upload') ? swEl('button', { type: 'button', class: 'sw-fb-count', text: `${missing} ${missing === 1 ? 'Setup' : 'Setups'} noch nicht in Pitwall · Ansehen`, onclick: () => swOpenUpload('folder') }) : null,
    swEl('button', { type: 'button', class: 'fc-btn ghost small', text: 'Ordner aufräumen', onclick: swOpenCleanup }),
    swEl('button', { type: 'button', class: 'sw-linkbtn', text: 'Trennen', onclick: swDisconnectFolder }));
}

// ---- List ------------------------------------------------------------------
function swFilteredRows(){
  const f = swFilter;
  const q = f.q.trim().toLowerCase();
  let rows = swRows.filter(r =>
    (!f.cls || r.car_class === f.cls) && (!f.car || r.car_key === f.car) && (!f.track || r.track === f.track) &&
    (!f.game || r.game_version === f.game) && (!f.purpose || r.purpose === f.purpose) &&
    (!q || [r.name, r.file_name, r.track, swTrackLabel(r.track), r.car_name, swOwnerName(r)].some(s => String(s).toLowerCase().includes(q))));
  const byWho = { all: rows.length, mine: rows.filter(swIsMine).length };
  byWho.others = byWho.all - byWho.mine;
  if(f.who === 'mine') rows = rows.filter(swIsMine);
  else if(f.who === 'others') rows = rows.filter(r => !swIsMine(r));
  const cmp = {
    new: (a, b) => b.created_at.localeCompare(a.created_at),
    name: (a, b) => a.name.localeCompare(b.name, 'de'),
    track: (a, b) => swTrackLabel(a.track).localeCompare(swTrackLabel(b.track), 'de') || a.name.localeCompare(b.name, 'de')
  }[f.sort] || (() => 0);
  rows.sort(cmp);
  return { rows, byWho };
}
function swSelect(label, key, options, flex){
  const sel = swEl('select', { onchange: e => { swFilter[key] = e.target.value; swRender(); } });
  options.forEach(([v, t]) => sel.appendChild(swEl('option', { value: v, text: t, selected: swFilter[key] === v })));
  return swEl('label', { class: 'sw-filter', style: flex ? `flex:${flex}` : null }, swEl('span', { class: 'sw-k', text: label }), sel);
}
function swSeg(key, options, label){
  const g = swEl('div', { class: 'sw-seg', role: 'group', 'aria-label': label });
  options.forEach(([v, t]) => g.appendChild(swEl('button', { type: 'button', class: swFilter[key] === v ? 'active' : '', text: t,
    'aria-pressed': swFilter[key] === v ? 'true' : 'false', onclick: () => { swFilter[key] = v; swRender(); } })));
  return g;
}
function swRender(){
  const panel = document.getElementById('panel-setups');
  if(!panel) return;
  const up = document.getElementById('sw-upload-btn');
  if(up) up.hidden = !can('setups_upload');
  if(swDetailId){
    const row = swRows.find(r => r.id === swDetailId);
    if(row){ swRenderDetail(row); return; }
    swDetailId = null;
  }
  document.getElementById('sw-detail').hidden = true;
  document.getElementById('sw-main').hidden = false;
  swRenderFolderBar();

  // Filters (options from the data; a chosen value that vanished stays listed).
  const uniq = (fn) => Array.from(new Set(swRows.map(fn))).filter(Boolean);
  const classes = uniq(r => r.car_class).sort();
  const cars = new Map();
  swRows.filter(r => !swFilter.cls || r.car_class === swFilter.cls).forEach(r => cars.set(r.car_key, r.car_name));
  if(swFilter.car && !cars.has(swFilter.car)) swFilter.car = '';
  const tracks = uniq(r => r.track).sort((a, b) => swTrackLabel(a).localeCompare(swTrackLabel(b), 'de'));
  const cur = swCurrentGame();
  const games = Array.from(new Set([cur].concat(uniq(r => r.game_version)))).sort((a, b) => swCompareVersions(b, a));
  const filters = document.getElementById('sw-filters');
  swReplace(filters, 
    swSelect('Klasse', 'cls', [['', 'Alle Klassen']].concat(classes.map(c => [c, c])), '1 1 140px'),
    swSelect('Fahrzeug', 'car', [['', 'Alle Fahrzeuge']].concat(Array.from(cars.entries()).sort((a, b) => a[1].localeCompare(b[1], 'de'))), '2 1 200px'),
    swSelect('Strecke', 'track', [['', 'Alle Strecken']].concat(tracks.map(t => [t, swTrackLabel(t)])), '2 1 200px'),
    swSelect('Spielversion', 'game', [['', 'Alle Versionen']].concat(games.map(g => [g, 'LMU ' + g + (g === cur ? ' (aktuell)' : '')])), '1 1 160px'),
    swEl('div', { class: 'sw-filter' }, swEl('span', { class: 'sw-k', text: 'Zweck' }),
      swSeg('purpose', [['', 'Alle'], ['quali', 'Quali'], ['race', 'Rennen'], ['wet', 'Nass']], 'Zweck'))
  );

  const { rows, byWho } = swFilteredRows();
  const pills = document.getElementById('sw-pills');
  swReplace(pills, ...[['all', 'Alle'], ['mine', 'Meine'], ['others', 'Von anderen']].map(([v, t]) =>
    swEl('button', { type: 'button', class: 'fc-pill' + (swFilter.who === v ? ' active' : ''), onclick: () => { swFilter.who = v; swRender(); } },
      t, swEl('span', { class: 'fc-pill-count', text: String(byWho[v]) }))));
  const sortSel = document.getElementById('sw-sort');
  sortSel.value = swFilter.sort;

  swRenderSelectionBar();

  const list = document.getElementById('sw-list');
  list.replaceChildren();
  if(!swRows.length){
    list.appendChild(swEl('div', { class: 'fc-empty' }, swEl('h4', { text: 'Noch keine Setups' }),
      swEl('p', { text: can('setups_upload') ? 'Lade das erste Setup hoch – einzeln, als Ordner oder als ZIP.' : 'Sobald jemand ein Setup hochlädt, erscheint es hier.' })));
    return;
  }
  if(!rows.length){
    list.appendChild(swEl('div', { class: 'fc-empty' }, swEl('h4', { text: 'Keine Treffer' }), swEl('p', { text: 'Kein Setup passt zu den Filtern.' })));
    return;
  }
  const groups = new Map();
  rows.forEach(r => {
    if(!groups.has(r.car_key)) groups.set(r.car_key, []);
    groups.get(r.car_key).push(r);
  });
  Array.from(groups.entries()).sort((a, b) => a[1][0].car_name.localeCompare(b[1][0].car_name, 'de')).forEach(([carKey, items]) => {
    const head = swEl('div', { class: 'sw-group-head' },
      swEl('h3', {}, items[0].car_name, swEl('span', { class: 'sw-group-count', text: `${items.length} ${items.length === 1 ? 'Setup' : 'Setups'}` })),
      swSelectMode
        ? swEl('button', { type: 'button', class: 'fc-btn ghost small', text: items.every(r => swSelected.has(r.id)) ? 'Keine auswählen' : 'Alle auswählen', onclick: () => {
            const all = items.every(r => swSelected.has(r.id));
            items.forEach(r => { if(all) swSelected.delete(r.id); else swSelected.add(r.id); });
            swRender();
          } })
        : swEl('button', { type: 'button', class: 'fc-btn primary small', text: 'Mehrere auswählen', onclick: () => {
            swSelectMode = true;
            swRender();
          } }));
    const grid = swEl('div', { class: 'sw-cards' }, items.map(swCard));
    list.appendChild(swEl('section', { class: 'sw-group' }, head, grid));
  });
}
function swPurposeChip(p){
  return swEl('span', { class: 'sw-chip sw-p-' + p, text: (SW_PURPOSES[p] || p).toUpperCase() });
}
function swVersionLine(row){
  const latest = swLatestCarVersion(row.car_key);
  const old = swCompareVersions(row.car_version, latest) < 0;
  return swEl('div', { class: 'sw-ver' }, swIcon('ver'), 'LMU ' + row.game_version, swEl('span', { class: 'sw-dot', text: '·' }),
    swEl('span', { class: old ? 'sw-old' : '', text: 'Fahrzeug ' + (row.car_version === '0' ? '?' : row.car_version) }),
    old ? swEl('span', { text: '(aktuell ' + latest + ')' }) : null);
}
function swCard(row){
  const open = () => { swDetailId = row.id; swRender(); window.scrollTo({ top: 0 }); };
  const granted = swFolderState === 'granted';
  const sel = swSelected.has(row.id);
  const card = swEl('article', { class: 'sw-card' + (swSelectMode ? ' selectable' : '') + (sel ? ' selected' : ''),
    role: swSelectMode ? 'button' : null, tabindex: swSelectMode ? '0' : null, 'aria-pressed': swSelectMode ? String(sel) : null,
    'aria-label': swSelectMode ? 'Auswählen: ' + swTrackLabel(row.track) + ' · ' + row.name : null },
    swEl('div', { class: 'sw-card-title' },
      swEl('button', { type: 'button', class: 'sw-card-name', text: row.name, onclick: open }),
      swEl('div', { class: 'sw-card-sub', text: swOwnerName(row) + ' · ' + swDate(row.created_at) }),
      swEl('div', { class: 'sw-card-tags' },
        swEl('span', { class: 'sw-chip sw-track-chip' }, swIcon('pin'), swTrackLabel(row.track)),
        swPurposeChip(row.purpose))),
    swVersionLine(row),
    swEl('div', { class: 'sw-card-actions' },
      swEl('button', { type: 'button', class: 'fc-btn primary small sw-btn-ico', onclick: () => granted ? swSaveToLmu([row]) : swDownloadOne(row) },
        swIcon('down'), granted ? 'In LMU speichern' : 'Herunterladen'),
      swEl('button', { type: 'button', class: 'fc-btn ghost small', text: 'Ansehen', onclick: open })));
  if(swSelectMode){
    // While selecting, the whole card (its buttons too) toggles the selection.
    const toggle = e => {
      e.preventDefault();
      e.stopPropagation();
      if(swSelected.has(row.id)) swSelected.delete(row.id); else swSelected.add(row.id);
      const on = swSelected.has(row.id);
      card.classList.toggle('selected', on);
      card.setAttribute('aria-pressed', String(on));
      swRenderSelectionBar();
      swRefreshGroupButtons();
    };
    card.addEventListener('click', toggle, true);
    card.addEventListener('keydown', e => { if(e.target === card && (e.key === 'Enter' || e.key === ' ')) toggle(e); });
  }
  return card;
}
function swRefreshGroupButtons(){
  // Only the "Alle/Keine auswählen" labels change - no full re-render.
  document.querySelectorAll('#sw-list .sw-group').forEach(g => {
    const btn = g.querySelector('.sw-group-head button');
    const cards = g.querySelectorAll('.sw-card');
    if(btn && swSelectMode) btn.textContent = Array.from(cards).every(c => c.classList.contains('selected')) ? 'Keine auswählen' : 'Alle auswählen';
  });
}
function swRenderSelectionBar(){
  const bar = document.getElementById('sw-selbar');
  const n = swSelected.size;
  bar.hidden = !swSelectMode;
  if(!swSelectMode) return;
  const granted = swFolderState === 'granted';
  const rows = () => swRows.filter(r => swSelected.has(r.id));
  swReplace(bar, 
    swEl('b', { text: n ? `${n} ausgewählt` : 'Setups antippen zum Auswählen' }),
    swEl('span', { class: 'sw-selbar-hint', text: !n ? '' : granted ? 'landen direkt im passenden Streckenordner · gleiche Datei schon da: Pitwall überspringt sie' : 'ZIP mit einem Ordner pro Strecke – nach …\\UserData\\player\\Settings entpacken' }),
    swEl('button', { type: 'button', class: 'fc-btn ghost small', text: 'Fertig', onclick: () => { swSelectMode = false; swSelected.clear(); swRender(); } }),
    n ? swEl('button', { type: 'button', class: 'fc-btn ' + (granted ? 'ghost' : 'primary') + ' small', text: 'Als ZIP laden', onclick: () => swDownloadZip(rows(), 'Auswahl') }) : null,
    n && granted ? swEl('button', { type: 'button', class: 'fc-btn primary small sw-btn-ico', onclick: () => swSaveToLmu(rows()) }, swIcon('down'), 'Auswahl in LMU speichern') : null);
}

// ---- Detail ----------------------------------------------------------------
const SW_CORNER_GROUPS = [
  ['Reifen', [['Mischung', 'CompoundSetting'], ['Druck', 'PressureSetting'], ['Sturz', 'CamberSetting']]],
  ['Fahrwerk', [['Fahrhöhe', 'RideHeightSetting'], ['Feder', 'SpringSetting'], ['Packer', 'PackerSetting'],
    ['Zusatzfeder', 'TenderSpringSetting'], ['Zusatzfeder-Weg', 'TenderTravelSetting']]],
  ['Dämpfer', [['Druckstufe langsam', 'SlowBumpSetting'], ['Druckstufe schnell', 'FastBumpSetting'],
    ['Zugstufe langsam', 'SlowReboundSetting'], ['Zugstufe schnell', 'FastReboundSetting']]],
  ['Bremse', [['Bremsscheibe', 'BrakeDiscSetting'], ['Bremsbelag', 'BrakePadSetting']]]
];
const SW_SIDE_GROUPS = [
  ['Aero & Achsen', [['FRONTWING', 'FWSetting', 'Frontflügel'], ['REARWING', 'RWSetting', 'Heckflügel'],
    ['SUSPENSION', 'FrontAntiSwaySetting', 'Stabilisator vorn'], ['SUSPENSION', 'RearAntiSwaySetting', 'Stabilisator hinten'],
    ['SUSPENSION', 'FrontToeInSetting', 'Spur vorn'], ['SUSPENSION', 'RearToeInSetting', 'Spur hinten'],
    ['SUSPENSION', 'Front3rdSpringSetting', 'Third-Feder vorn'], ['SUSPENSION', 'Rear3rdSpringSetting', 'Third-Feder hinten'],
    ['SUSPENSION', 'Front3rdPackerSetting', 'Third-Packer vorn'], ['SUSPENSION', 'Rear3rdPackerSetting', 'Third-Packer hinten']]],
  ['Bremse & Elektronik', [['CONTROLS', 'RearBrakeSetting', 'Bremsbalance'], ['CONTROLS', 'BrakeMigrationSetting', 'Brems-Migration'],
    ['CONTROLS', 'BrakePressureSetting', 'Bremsdruck'], ['CONTROLS', 'TractionControlMapSetting', 'TC'],
    ['CONTROLS', 'TCPowerCutMapSetting', 'TC Power Cut'], ['CONTROLS', 'TCSlipAngleMapSetting', 'TC Slip'],
    ['CONTROLS', 'AntilockBrakeSystemMapSetting', 'ABS'], ['CONTROLS', 'SteerLockSetting', 'Lenkeinschlag']]],
  ['Motor, Kühlung & Sprit', [['GENERAL', 'VirtualEnergySetting', 'Virtual Energy'], ['GENERAL', 'FuelSetting', 'Fuel Ratio'],
    ['GENERAL', 'FuelCapacitySetting', 'Tank'], ['ENGINE', 'EngineMixtureSetting', 'Motor-Map'],
    ['ENGINE', 'RegenerationMapSetting', 'Rekuperation'], ['ENGINE', 'ElectricMotorMapSetting', 'E-Motor'],
    ['ENGINE', 'RevLimitSetting', 'Drehzahlbegrenzer'], ['ENGINE', 'EngineBrakingMapSetting', 'Motorbremse'],
    ['DRIVELINE', 'DiffPreloadSetting', 'Diff-Vorspannung'], ['DRIVELINE', 'DiffPowerSetting', 'Diff Zug'],
    ['DRIVELINE', 'DiffCoastSetting', 'Diff Schub'], ['DRIVELINE', 'FinalDriveSetting', 'Achsübersetzung'],
    ['BODYAERO', 'WaterRadiatorSetting', 'Wasserkühler'], ['BODYAERO', 'OilRadiatorSetting', 'Ölkühler'],
    ['BODYAERO', 'BrakeDuctSetting', 'Bremskühlung vorn'], ['BODYAERO', 'BrakeDuctRearSetting', 'Bremskühlung hinten']]]
];
function swUsable(v){ return !!v && !/^(n\/a|non-adjustable)$/i.test(v); }
function swRenderDetail(row){
  document.getElementById('sw-main').hidden = true;
  const box = document.getElementById('sw-detail');
  box.hidden = false;
  const p = row.parsed;
  const latest = swLatestCarVersion(row.car_key);
  const old = swCompareVersions(row.car_version, latest) < 0;
  const granted = swFolderState === 'granted';
  const back = () => { swDetailId = null; swRender(); };

  const actions = swEl('div', { class: 'sw-d-actions' },
    swEl('button', { type: 'button', class: 'fc-btn primary sw-btn-ico', onclick: () => granted ? swSaveToLmu([row]) : swDownloadOne(row) },
      swIcon('down'), granted ? 'In LMU speichern' : 'Herunterladen (.svm)'),
    granted ? swEl('button', { type: 'button', class: 'fc-btn ghost', text: 'Herunterladen (.svm)', onclick: () => swDownloadOne(row) }) : null,
    swCanDelete(row) ? swEl('button', { type: 'button', class: 'fc-pc-del', title: 'Setup löschen', 'aria-label': 'Setup löschen', onclick: () => swDeleteRow(row) }, swIcon('trash')) : null);

  const head = swEl('div', { class: 'sw-d-head' },
    swEl('button', { type: 'button', class: 'dv-back', 'aria-label': 'Zurück zur Übersicht', onclick: back }, swIcon('back')),
    swEl('div', { class: 'sw-d-titles' },
      swEl('div', { class: 'sw-d-chips' }, swPurposeChip(row.purpose), swEl('span', { class: 'sw-chip', text: row.car_class }),
        swEl('span', { class: 'sw-chip', text: 'LMU ' + row.game_version }),
        swEl('span', { class: 'sw-chip' + (old ? ' sw-p-quali' : ''), text: 'FAHRZEUG ' + (row.car_version === '0' ? '?' : row.car_version), title: old ? 'Aktuell ist ' + latest : null })),
      swEl('h2', { class: 'sw-d-title', text: swTrackLabel(row.track) + ' · ' + row.name }),
      swEl('div', { class: 'sw-d-meta', text: row.car_name + ' · geteilt von ' + swOwnerName(row) + ' · ' + swDate(row.created_at) + ' · ' + row.file_name })),
    actions);

  // Corner table: Vorn/Hinten when symmetric, else all four.
  const cols = p.symmetric ? [['Vorn', 'FRONTLEFT'], ['Hinten', 'REARLEFT']]
    : [['VL', 'FRONTLEFT'], ['VR', 'FRONTRIGHT'], ['HL', 'REARLEFT'], ['HR', 'REARRIGHT']];
  const table = swEl('table', { class: 'sw-table' + (p.symmetric ? '' : ' four') });
  table.appendChild(swEl('thead', {}, swEl('tr', {}, swEl('th', { scope: 'col', text: '' }), cols.map(c => swEl('th', { scope: 'col', text: c[0].toUpperCase() })))));
  const tb = swEl('tbody');
  SW_CORNER_GROUPS.forEach(([group, items]) => {
    const rowsHtml = items.map(([label, key]) => {
      const vals = cols.map(c => swVal(p, c[1], key));
      if(!vals.some(swUsable)) return null;
      return swEl('tr', {}, swEl('th', { scope: 'row', text: label }), vals.map(v => swEl('td', { text: swUsable(v) ? v : '–' })));
    }).filter(Boolean);
    if(!rowsHtml.length) return;
    tb.appendChild(swEl('tr', { class: 'sw-grp' }, swEl('th', { colspan: String(cols.length + 1), scope: 'colgroup', text: group.toUpperCase() })));
    rowsHtml.forEach(r => tb.appendChild(r));
  });
  table.appendChild(tb);
  const left = swEl('section', { class: 'fc-card sw-d-card' }, swEl('h3', { class: 'sw-d-h', text: 'Reifen & Fahrwerk' }), table,
    swEl('p', { class: 'sw-note', text: p.symmetric ? 'Symmetrisch – links und rechts gleich (laut Datei)' : 'Nicht symmetrisch – alle vier Räder einzeln' }));

  const right = swEl('div', { class: 'sw-d-side' }, SW_SIDE_GROUPS.map(([title, items]) => {
    const lines = items.map(([sec, key, label]) => {
      const v = swVal(p, sec, key);
      return swUsable(v) ? swEl('div', { class: 'sw-line' }, swEl('span', { text: label }), swEl('b', { text: v })) : null;
    }).filter(Boolean);
    return lines.length ? swEl('section', { class: 'fc-card sw-d-card' }, swEl('h3', { class: 'sw-d-h', text: title }), lines) : null;
  }));

  const raw = swEl('pre', { class: 'sw-raw', hidden: true, text: row.content });
  const rawBtn = swEl('button', { type: 'button', class: 'sw-linkbtn', text: 'Datei als Text anzeigen', onclick: () => {
    raw.hidden = !raw.hidden; rawBtn.textContent = raw.hidden ? 'Datei als Text anzeigen' : 'Text ausblenden'; } });

  swReplace(box, head, swEl('div', { class: 'sw-d-grid' }, left, right),
    swEl('p', { class: 'sw-note' }, granted ? null : 'Ohne verbundenen LMU-Ordner: Datei nach …\\UserData\\player\\Settings\\' + row.track + '\\ kopieren. '),
    rawBtn, raw);
}
async function swDeleteRow(row){
  const ok = await pitwallConfirm(`Setup „${row.name}“ (${swTrackLabel(row.track)}) aus Pitwall löschen?\nDateien in LMU-Ordnern bleiben unberührt.`, { confirmText: 'Löschen', danger: true });
  if(!ok) return;
  const { data, error } = await pitwallClient.from('lmu_setups').delete().eq('id', row.id).select('id');
  if(error || !data || !data.length){ await pitwallAlert('Löschen hat nicht geklappt.'); return; }
  swDetailId = null;
  swSelected.delete(row.id);
  await swLoad(true);
  swRender();
}

// ---- Download / save into LMU ---------------------------------------------
function swTargetFileName(row, n = 1){
  return swLmuFileName(row.file_name, swOwnerName(row), n > 1 ? ` (${n})` : '');
}
function swDownloadOne(row){
  swDownloadBlob(new Blob([row.content], { type: 'application/octet-stream' }), swTargetFileName(row));
}
async function swDownloadZip(rows, label){
  if(!rows.length) return;
  let fflate;
  try{ fflate = await swLoadFflate(); }catch(e){ await pitwallAlert(e.message); return; }
  const files = {};
  rows.forEach(r => {
    let path = r.track + '/' + swTargetFileName(r);
    for(let i = 2; files[path]; i++) path = r.track + '/' + swTargetFileName(r, i);
    files[path] = fflate.strToU8(r.content);
  });
  const zip = fflate.zipSync(files, { level: 6 });
  swDownloadBlob(new Blob([zip], { type: 'application/zip' }), 'Pitwall-Setups-' + swSafeFileName(label).replace(/\.svm$/, '').replace(/\s+/g, '-') + '.zip');
}
async function swSaveToLmu(rows){
  if(!rows.length) return;
  if(!(await swEnsureWrite())){ await pitwallAlert('Pitwall darf nicht in den Setup-Ordner schreiben – bitte im Browser „Änderungen speichern“ erlauben.'); return; }
  let saved = 0, already = 0, failed = 0;
  const conflicts = [];
  const plans = [];
  const planned = new Set();
  const doneHashes = new Set();
  for(const row of rows){
    // Same content already in that track folder (under any name): skip.
    if(swLocal.some(f => f.hash === row.content_hash) || doneHashes.has(row.content_hash)){ already++; continue; }
    doneHashes.add(row.content_hash);
    // Two setups of this batch with the same file name for one track: number them.
    let name = swTargetFileName(row);
    for(let i = 2; planned.has((row.track + '\\' + name).toLowerCase()); i++) name = swTargetFileName(row, i);
    planned.add((row.track + '\\' + name).toLowerCase());
    let dir;
    if(!row.track || /[\\/:]|^\.+$/.test(row.track)){ failed++; continue; }
    try{ dir = await swDir.getDirectoryHandle(row.track, { create: true }); }catch(e){ failed++; continue; }
    if(!(await swInSettings(dir))){ failed++; continue; }
    let exists = false;
    try{ await dir.getFileHandle(name); exists = true; }catch(e){}
    plans.push({ row, dir, name });
    if(exists) conflicts.push(row.track + '\\' + name);
  }
  if(conflicts.length){
    const ok = await pitwallConfirm(`${conflicts.length === 1 ? 'Diese Datei gibt es' : 'Diese ' + conflicts.length + ' Dateien gibt es'} schon mit anderem Inhalt:\n${conflicts.slice(0, 6).join('\n')}${conflicts.length > 6 ? '\n…' : ''}\n\nÜberschreiben?`, { confirmText: 'Überschreiben', cancelText: 'Nicht überschreiben' });
    if(!ok){
      const skip = new Set(conflicts);
      for(let i = plans.length - 1; i >= 0; i--) if(skip.has(plans[i].row.track + '\\' + plans[i].name)) plans.splice(i, 1);
    }
  }
  for(const { row, dir, name } of plans){
    try{
      const fh = await dir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(row.content);
      await w.close();
      saved++;
    }catch(e){ failed++; }
  }
  await swScanFolder();
  swRender();
  const parts = [];
  if(saved) parts.push(`${saved} ${saved === 1 ? 'Setup' : 'Setups'} in LMU gespeichert`);
  if(already) parts.push(`${already} schon im Ordner (gleicher Inhalt)`);
  if(rows.length - saved - already - failed > 0) parts.push(`${rows.length - saved - already - failed} nicht überschrieben`);
  if(failed) parts.push(`${failed} fehlgeschlagen`);
  await pitwallAlert(parts.join('\n') + (saved ? '\n\nIn LMU die Setup-Liste in der Garage neu öffnen.' : ''));
}

// ---- Upload ----------------------------------------------------------------
function swModal(title, wide){
  const overlay = swEl('div', { class: 'pitwall-modal-overlay' });
  const modal = swEl('div', { class: 'pitwall-modal sw-modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  overlay.appendChild(modal);
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  // Escape closes this dialog unless a confirm box is open on top of it.
  const onKey = e => { if(e.key === 'Escape' && document.getElementById('pitwall-modal-overlay').hidden) close(); };
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
  return { overlay, modal, close };
}
// A candidate for upload: { text, fileName, track, parsed, hash, lastModified, name, purpose, pick, status }
async function swMakeCandidate(text, fileName, relPath, lastModified){
  const parsed = swParse(text);
  const rawTrack = swTrackFromPath(relPath);
  const folderTrack = swCanonicalTrack(rawTrack);
  const track = folderTrack || (rawTrack ? '' : swCanonicalTrack(swGuessTrackFromName(fileName))) || '';
  const c = { text, fileName: swSafeFileName(fileName), track, rawTrack: track ? '' : rawTrack, parsed, lastModified: lastModified || 0,
    trackFromName: !!track && !folderTrack, game: swGuessGame(fileName), gameFromName: !!swGuessGame(fileName),
    name: swSafeFileName(fileName).replace(/\.svm$/i, '').slice(0, 80), purpose: swGuessPurpose(fileName, parsed), hash: '' };
  if(track) c.hash = await swHash(track, parsed, text);
  return c;
}
async function swReadDropped(items){
  // items: [{ file, relPath }] -> { candidates, skipped }
  const out = [];
  let skipped = 0, tooMany = false;
  let unzipped = 0;
  for(const { file, relPath } of items){
    if(out.length >= SW_MAX_FILES){ tooMany = true; break; }
    if(/\.zip$/i.test(file.name)){
      if(file.size > SW_MAX_ZIP_BYTES){ skipped++; continue; }
      const fflate = await swLoadFflate();
      const buf = new Uint8Array(await file.arrayBuffer());
      let entries;
      try{
        entries = fflate.unzipSync(buf, { filter: f => /\.svm$/i.test(f.name) && f.originalSize <= SW_MAX_FILE_BYTES });
      }catch(e){ skipped++; continue; }
      for(const [path, data] of Object.entries(entries)){
        if(out.length >= SW_MAX_FILES){ tooMany = true; break; }
        unzipped += data.length;
        if(data.length > SW_MAX_FILE_BYTES || unzipped > SW_MAX_UNZIPPED_BYTES){ skipped++; continue; }
        try{
          out.push(await swMakeCandidate(fflate.strFromU8(data), path.split('/').pop(), path, 0));
        }catch(e){ skipped++; }
      }
      continue;
    }
    if(!/\.svm$/i.test(file.name)) continue; // anything else is ignored
    if(file.size > SW_MAX_FILE_BYTES){ skipped++; continue; }
    try{ out.push(await swMakeCandidate(await file.text(), file.name, relPath || file.webkitRelativePath || file.name, file.lastModified)); }
    catch(e){ skipped++; }
  }
  return { candidates: out, skipped, tooMany };
}
async function swEntriesFromDrop(dt){
  const items = [];
  const walk = async (entry, path) => {
    if(items.length > SW_MAX_FILES * 4) return;
    if(entry.isFile){
      const file = await new Promise((res, rej) => entry.file(res, rej));
      items.push({ file, relPath: path + entry.name });
    }else if(entry.isDirectory){
      const reader = entry.createReader();
      let batch;
      do{
        batch = await new Promise((res, rej) => reader.readEntries(res, rej));
        for(const e of batch) await walk(e, path + entry.name + '/');
      }while(batch.length);
    }
  };
  const entries = Array.from(dt.items || []).map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean);
  if(entries.length){ for(const e of entries) await walk(e, ''); }
  else Array.from(dt.files || []).forEach(f => items.push({ file: f, relPath: f.name }));
  return items;
}
// Marks duplicates (in Pitwall, or twice in this batch) and default picks.
function swClassify(cands, preselect){
  const seen = new Map();
  cands.forEach(c => {
    c.dupOf = null; c.batchDup = false;
    if(!c.track){ c.status = 'notrack'; return; }
    const inDb = swHashes.get(c.hash);
    if(inDb){ c.status = 'exists'; c.dupOf = inDb; c.pick = false; return; }
    if(seen.has(c.hash)){ c.status = 'batchdup'; c.batchDup = true; c.pick = false; return; }
    seen.set(c.hash, c);
    c.status = 'new';
  });
  // Per car and track Pitwall keeps the three newest car versions (the database
  // deletes older ones). A setup older than that would vanish right away.
  const vers = new Map();
  const add = (car, track, v) => {
    const k = car + '\n' + track;
    if(!vers.has(k)) vers.set(k, new Set());
    vers.get(k).add(v);
  };
  swRows.forEach(r => add(r.car_key, r.track, r.car_version));
  cands.forEach(c => { if(c.status === 'new') add(c.parsed.carKey, c.track, c.parsed.carVersion); });
  cands.forEach(c => {
    if(c.status !== 'new') return;
    const top = Array.from(vers.get(c.parsed.carKey + '\n' + c.track)).sort((a, b) => swCompareVersions(b, a)).slice(0, 3);
    if(!top.includes(c.parsed.carVersion)){ c.status = 'tooold'; c.pick = false; c.newerVersions = top; return; }
    if(c.pick === undefined) c.pick = preselect ? preselect(c) : true;
  });
}
function swOpenUpload(mode){
  if(!can('setups_upload')){ pitwallAlert('Du hast kein Recht, Setups hochzuladen.'); return; }
  const { modal, close } = swModal('Setups hochladen', true);
  let tab = mode === 'folder' || (mode !== 'manual' && swFolderState === 'granted') ? 'folder' : 'manual';
  let manual = null;      // { candidates, skipped, tooMany }
  let game = swCurrentGame();
  let folderFilter = { car: '', track: '', latestOnly: false };
  let folderCands = null;
  let footBtn = null, footList = null;
  // Ticking a box only updates the counter - no re-render, so long lists
  // keep their scroll position.
  const refreshCount = () => {
    if(!footBtn || !footList) return;
    const n = footList.filter(c => c.pick && c.status === 'new' && c.track).length;
    footBtn.disabled = !n;
    footBtn.lastChild.textContent = n === 1 ? '1 Setup hochladen' : `${n} Setups hochladen`;
  };
  const body = swEl('div', { class: 'sw-up-body' });
  const msg = swEl('div', { class: 'form-message', hidden: true });
  const tabs = swEl('div', { class: 'dv-tabs sw-up-tabs', role: 'tablist' });
  const paintTabs = () => swReplace(tabs, 
    swEl('button', { type: 'button', role: 'tab', class: 'dv-tab' + (tab === 'folder' ? ' active' : ''), 'aria-selected': String(tab === 'folder'), text: 'Aus LMU-Ordner', onclick: () => { tab = 'folder'; render(); } }),
    swEl('button', { type: 'button', role: 'tab', class: 'dv-tab' + (tab === 'manual' ? ' active' : ''), 'aria-selected': String(tab === 'manual'), text: 'Manuell auswählen', onclick: () => { tab = 'manual'; render(); } }));
  swAppend(modal, 
    swEl('div', { class: 'sw-up-top' }, swEl('h3', { class: 'pitwall-modal-title', text: 'Setups hochladen' }),
      swEl('button', { type: 'button', class: 'sw-x', 'aria-label': 'Schließen', text: '×', onclick: close })),
    tabs, body, msg);

  const gameSelect = () => {
    const sel = swEl('select', { onchange: e => { game = e.target.value; } });
    swGameList().forEach(g => sel.appendChild(swEl('option', { value: g, text: 'LMU ' + g + (g === swCurrentGame() ? ' (aktuell)' : ''), selected: g === game })));
    return swEl('label', { class: 'sw-filter', style: 'flex:0 1 220px' }, swEl('span', { class: 'sw-k', text: 'Spielversion, wenn nicht im Namen' }), sel);
  };
  const trackSelect = (c, onDone) => {
    const opts = swKnownTracks();
    if(c.rawTrack && !opts.includes(c.rawTrack)) opts.push(c.rawTrack);
    const sel = swEl('select', { 'aria-label': 'Strecke', onchange: async e => {
      c.track = e.target.value;
      c.hash = c.track ? await swHash(c.track, c.parsed, c.text) : '';
      c.pick = undefined;
      onDone();
    } });
    sel.appendChild(swEl('option', { value: '', text: 'Strecke wählen…', selected: !c.track }));
    opts.forEach(t => sel.appendChild(swEl('option', { value: t, text: swTrackLabel(t) + (t === c.rawTrack ? ' (Ordner)' : ''), selected: t === c.track })));
    return sel;
  };
  const purposeSelect = (c) => {
    const sel = swEl('select', { 'aria-label': 'Zweck', onchange: e => { c.purpose = e.target.value; } });
    Object.entries(SW_PURPOSES).forEach(([v, t]) => sel.appendChild(swEl('option', { value: v, text: t, selected: c.purpose === v })));
    return sel;
  };
  const statusText = (c) => {
    if(c.status === 'exists') return 'Gleich wie „' + c.dupOf.name + '“ von ' + swOwnerName(c.dupOf);
    if(c.status === 'batchdup') return 'Doppelt in dieser Auswahl';
    if(c.status === 'notrack') return 'Strecke fehlt';
    if(c.status === 'tooold') return 'Zu alt – für diese Strecke gibt es schon Fahrzeug ' + c.newerVersions.slice(0, -1).join(', ') + ' und ' + c.newerVersions.slice(-1);
    return c.statusLabel || 'Neu';
  };

  async function doUpload(list){
    const picks = list.filter(c => c.pick && c.status === 'new' && c.track);
    if(!picks.length){ showMsg('Nichts ausgewählt.'); return; }
    const rows = picks.map(c => ({
      name: (c.name || '').trim().slice(0, 80) || c.fileName.replace(/\.svm$/i, '').slice(0, 80),
      file_name: c.fileName, track: c.track, car_key: c.parsed.carKey, car_name: c.parsed.carName,
      car_class: c.parsed.carClass.slice(0, 30), car_version: c.parsed.carVersion, game_version: c.game || game,
      purpose: c.purpose, content: swSanitizeContent(c.text), content_hash: c.hash
    }));
    const btns = modal.querySelectorAll('button');
    btns.forEach(b => b.disabled = true);
    showMsg('Lade hoch…', true);
    let ok = 0, dup = 0, bad = 0;
    for(let i = 0; i < rows.length; i += 50){
      const chunk = rows.slice(i, i + 50);
      const { error } = await pitwallClient.from('lmu_setups').insert(chunk);
      if(!error){ ok += chunk.length; continue; }
      // One bad row fails the whole chunk: retry one by one.
      for(const r of chunk){
        const { error: e2 } = await pitwallClient.from('lmu_setups').insert(r);
        if(!e2) ok++; else if(e2.code === '23505') dup++; else bad++;
      }
    }
    try{ localStorage.setItem('pitwall-setups-last-upload', String(Date.now())); }catch(e){}
    await swLoad(true).catch(() => {});
    swRender();
    btns.forEach(b => b.disabled = false);
    const parts = [`${ok} ${ok === 1 ? 'Setup' : 'Setups'} hochgeladen`];
    if(dup) parts.push(`${dup} gab es schon`);
    if(bad) parts.push(`${bad} abgelehnt (Datei ungültig oder keine Berechtigung)`);
    close();
    await pitwallAlert(parts.join('\n'));
  }
  function showMsg(text, neutral){
    msg.hidden = !text;
    msg.textContent = text || '';
    msg.style.color = neutral ? 'var(--muted)' : '';
  }

  function renderFolder(){
    if(swFolderState === 'unsupported'){
      swReplace(body, swEl('div', { class: 'fc-empty' }, swEl('h4', { text: 'Kein Ordnerzugriff in diesem Browser' }),
        swEl('p', { text: 'Ordner verbinden geht in Chrome und Edge am PC' + (swIsBrave ? ' (Brave: brave://flags → „File System Access API“)' : '') + '. Hier: „Manuell auswählen“.' })));
      return;
    }
    if(swFolderState !== 'granted'){
      swReplace(body, swEl('div', { class: 'fc-empty' }, swEl('h4', { text: swFolderState === 'prompt' ? 'Zugriff bestätigen' : 'LMU-Ordner verbinden' }),
        swEl('p', { text: 'Wähle den Ordner „Le Mans Ultimate“ (…\\steamapps\\common\\Le Mans Ultimate). Pitwall liest deine Setups und die Spielversionen; schreiben darf es nur im Setup-Ordner.' }),
        swEl('button', { type: 'button', class: 'fc-btn primary', text: swFolderState === 'prompt' ? 'Ordner prüfen' : 'LMU-Ordner verbinden', onclick: async () => {
          const ok = swFolderState === 'prompt' ? await swRequestFolderAccess() : await swConnectFolder();
          if(ok){ folderCands = null; render(); }
        } })));
      return;
    }
    if(!folderCands){
      const last = Number(localStorage.getItem('pitwall-setups-last-upload') || 0);
      // newest file per content; copies counted
      const byHash = new Map();
      swLocal.slice().sort((a, b) => b.lastModified - a.lastModified).forEach(f => {
        if(byHash.has(f.hash)) byHash.get(f.hash).copies++;
        else byHash.set(f.hash, { f, copies: 0 });
      });
      folderCands = Array.from(byHash.values()).map(({ f, copies }) => ({
        text: f.text, fileName: swSafeFileName(f.fileName), track: f.track, parsed: f.parsed, hash: f.hash, lastModified: f.lastModified,
        name: swSafeFileName(f.fileName).replace(/\.svm$/i, '').slice(0, 80), purpose: swGuessPurpose(f.fileName, f.parsed), copies,
        game: swGuessGame(f.fileName),
        statusLabel: last && f.lastModified > last ? 'Neu seit letztem Upload' : 'Neu'
      }));
      swClassify(folderCands, c => !!(last && c.lastModified > last));
    }
    const distinct = folderCands.length;
    const copies = swLocal.length - distinct;
    const missing = folderCands.filter(c => c.status === 'new').length;
    const carOpts = new Map(folderCands.map(c => [c.parsed.carKey, c.parsed.carName]));
    const trackOpts = Array.from(new Set(folderCands.map(c => c.track))).sort((a, b) => swTrackLabel(a).localeCompare(swTrackLabel(b), 'de'));
    const ff = folderFilter;
    const visible = folderCands.filter(c => (!ff.car || c.parsed.carKey === ff.car) && (!ff.track || c.track === ff.track) &&
      (!ff.latestOnly || swCompareVersions(c.parsed.carVersion, swLatestCarVersion(c.parsed.carKey)) >= 0));
    const sel = (label, key, opts) => {
      const s = swEl('select', { onchange: e => { ff[key] = e.target.value; render(); } });
      opts.forEach(([v, t]) => s.appendChild(swEl('option', { value: v, text: t, selected: ff[key] === v })));
      return swEl('label', { class: 'sw-filter', style: 'flex:1 1 180px' }, swEl('span', { class: 'sw-k', text: label }), s);
    };
    const groups = new Map();
    visible.forEach(c => { if(!groups.has(c.track)) groups.set(c.track, []); groups.get(c.track).push(c); });
    const tables = Array.from(groups.entries()).sort((a, b) => swTrackLabel(a[0]).localeCompare(swTrackLabel(b[0]), 'de')).map(([track, items]) => {
      items.sort((a, b) => (a.status === 'new' ? 0 : 1) - (b.status === 'new' ? 0 : 1) || b.lastModified - a.lastModified);
      return swEl('section', { class: 'sw-up-group' }, swEl('h4', { text: swTrackLabel(track) + ' ' }, swEl('span', { text: items.length + ' Setups' })),
        swUploadTable(items, true));
    });
    const picked = folderCands.filter(c => c.pick && c.status === 'new').length;
    swReplace(body, 
      swEl('p', { class: 'sw-up-info', text: `${swLocal.length} Dateien gelesen · ${distinct} verschiedene Setups` + (copies ? ` (${copies} Dateien sind Kopien unter anderem Namen)` : '') + ` · ${missing} noch nicht in Pitwall` }),
      swEl('div', { class: 'sw-up-filters' }, sel('Fahrzeug', 'car', [['', 'Alle Fahrzeuge']].concat(Array.from(carOpts.entries()))),
        sel('Strecke', 'track', [['', 'Alle Strecken']].concat(trackOpts.map(t => [t, swTrackLabel(t)]))),
        swEl('label', { class: 'sw-inline-check' }, swEl('input', { type: 'checkbox', checked: ff.latestOnly, onchange: e => { ff.latestOnly = e.target.checked; render(); } }), 'Nur aktuelle Fahrzeugversion'),
        gameSelect()),
      tables.length ? swEl('div', { class: 'sw-up-scroll' }, tables) : swEl('div', { class: 'fc-empty' }, swEl('p', { text: swLocal.length ? 'Nichts passt zu den Filtern.' : 'Im Ordner liegen keine Setups.' })),
      swUploadFooter(picked, () => doUpload(folderCands), folderCands));
  }

  function swUploadTable(items, fromFolder){
    const t = swEl('table', { class: 'sw-up-table' });
    const allNew = items.filter(c => c.status === 'new');
    const rowBoxes = [];
    const allBox = swEl('input', { type: 'checkbox', 'aria-label': 'Alle auswählen', checked: allNew.length > 0 && allNew.every(c => c.pick), disabled: !allNew.length,
      onchange: e => {
        allNew.forEach(c => { c.pick = e.target.checked; });
        rowBoxes.forEach(b => { if(!b.disabled) b.checked = e.target.checked; });
        refreshCount();
      } });
    t.appendChild(swEl('thead', {}, swEl('tr', {}, swEl('th', { class: 'c-cb' }, allBox), swEl('th', { class: 'c-file', text: 'Datei' }), fromFolder ? null : swEl('th', { class: 'c-track', text: 'Strecke' }),
      swEl('th', { class: 'c-car', text: 'Fahrzeug' }), swEl('th', { class: 'c-ver', text: 'Version' }), swEl('th', { class: 'c-purpose', text: 'Zweck' }), swEl('th', { class: 'c-status', text: 'Status' }))));
    const tb = swEl('tbody');
    items.forEach(c => {
      const latest = swLatestCarVersion(c.parsed.carKey);
      const old = swCompareVersions(c.parsed.carVersion, latest) < 0;
      const off = c.status !== 'new';
      const box = swEl('input', { type: 'checkbox', 'aria-label': 'Hochladen: ' + c.fileName, checked: !off && !!c.pick, disabled: off, onchange: e => {
        c.pick = e.target.checked;
        allBox.checked = allNew.every(x => x.pick);
        refreshCount();
      } });
      rowBoxes.push(box);
      tb.appendChild(swEl('tr', { class: off ? 'off' : '' },
        swEl('td', {}, box),
        swEl('td', { class: 'sw-up-file' }, c.fileName, c.game ? swEl('small', { class: 'sw-up-game', text: ' LMU ' + c.game }) : null, c.copies ? swEl('small', { text: ` +${c.copies} ${c.copies === 1 ? 'Kopie' : 'Kopien'}` }) : null),
        fromFolder ? null : swEl('td', {}, c.track && c.status !== 'notrack' && !c.rawTrack && c.trackLocked ? swTrackLabel(c.track) : trackSelect(c, () => { swClassify(manual.candidates); render(); })),
        swEl('td', { class: 'sw-car', text: c.parsed.carName }),
        swEl('td', { class: 'sw-v' + (old ? ' sw-old' : ''), text: c.parsed.carVersion === '0' ? '?' : c.parsed.carVersion }),
        swEl('td', {}, off ? (SW_PURPOSES[c.purpose] || '') : purposeSelect(c)),
        swEl('td', { class: 'sw-up-status sw-st-' + c.status, text: statusText(c) })));
    });
    t.appendChild(tb);
    return t;
  }
  function swUploadFooter(n, onUpload, list){
    footList = list || null;
    footBtn = swEl('button', { type: 'button', class: 'fc-btn primary sw-btn-ico', disabled: !n, onclick: onUpload }, swIcon('up'), swEl('span', { text: n === 1 ? '1 Setup hochladen' : `${n} Setups hochladen` }));
    return swEl('div', { class: 'sw-up-foot' },
      swEl('span', { class: 'sw-note', text: 'Doppelt = gleiche Strecke, gleiches Fahrzeug, gleiche Fahrzeugversion, gleiche Einstellungen – auch wenn die Datei anders heißt. Pro Auto und Strecke bleiben die Setups der drei neuesten Fahrzeugversionen, ältere löscht Pitwall automatisch. Alle in Pitwall sehen und laden deine Setups.' }),
      swEl('button', { type: 'button', class: 'fc-btn ghost', text: 'Abbrechen', onclick: close }),
      footBtn);
  }

  function renderManual(){
    const fileInput = swEl('input', { type: 'file', multiple: true, accept: '.svm,.zip', hidden: true, onchange: e => take(Array.from(e.target.files).map(f => ({ file: f, relPath: f.name }))) });
    const dirInput = swEl('input', { type: 'file', multiple: true, hidden: true, onchange: e => take(Array.from(e.target.files).map(f => ({ file: f, relPath: f.webkitRelativePath || f.name }))) });
    dirInput.setAttribute('webkitdirectory', '');
    const drop = swEl('div', { class: 'sw-drop' + (manual ? ' small' : '') },
      swIcon('up'),
      swEl('b', { text: manual ? `${manual.candidates.length} ${manual.candidates.length === 1 ? 'Setup' : 'Setups'} erkannt` : 'Dateien, Ordner oder ZIP hierher ziehen' }),
      swEl('span', { text: manual ? 'Andere Dateien hierher ziehen oder neu wählen' : 'Eine Datei → Einzelansicht · mehrere, ein Ordner oder eine ZIP → Liste' }),
      swEl('div', { class: 'sw-drop-btns' },
        swEl('button', { type: 'button', class: 'fc-btn ghost small', text: 'Dateien oder ZIP wählen', onclick: () => fileInput.click() }),
        swEl('button', { type: 'button', class: 'fc-btn ghost small', text: 'Ordner wählen', onclick: () => dirInput.click() })),
      fileInput, dirInput);
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', async e => { e.preventDefault(); drop.classList.remove('over'); take(await swEntriesFromDrop(e.dataTransfer)); });
    async function take(items){
      showMsg('Lese Dateien…', true);
      try{
        manual = await swReadDropped(items);
        manual.candidates.forEach(c => { c.trackLocked = !!c.track && !c.trackFromName; });
        swClassify(manual.candidates);
        showMsg('');
      }catch(err){ showMsg('Dateien konnten nicht gelesen werden.'); return; }
      render();
    }
    const parts = [drop];
    if(manual){
      const cs = manual.candidates;
      const notes = [];
      if(manual.skipped) notes.push(`${manual.skipped} übersprungen (keine LMU-Setup-Datei oder zu groß)`);
      if(manual.tooMany) notes.push(`mehr als ${SW_MAX_FILES} Setups – nur die ersten ${SW_MAX_FILES}`);
      if(!cs.length){
        parts.push(swEl('div', { class: 'fc-empty' }, swEl('p', { text: 'Keine LMU-Setups (.svm) gefunden.' + (notes.length ? ' ' + notes.join(' · ') : '') })));
      }else if(cs.length === 1){
        parts.push(renderSingle(cs[0]));
        if(notes.length) parts.push(swEl('p', { class: 'sw-note', text: notes.join(' · ') }));
      }else{
        const count = st => cs.filter(c => c.status === st).length;
        parts.push(swEl('div', { class: 'sw-up-chips' },
          swEl('span', { class: 'sw-chip sw-p-race', text: count('new') + ' neu' }),
          count('notrack') ? swEl('span', { class: 'sw-chip sw-p-quali', text: count('notrack') + ' Strecke fehlt' }) : null,
          count('exists') ? swEl('span', { class: 'sw-chip', text: count('exists') + ' schon in Pitwall' }) : null,
          count('batchdup') ? swEl('span', { class: 'sw-chip', text: count('batchdup') + ' doppelt' }) : null,
          count('tooold') ? swEl('span', { class: 'sw-chip', text: count('tooold') + ' zu alt' }) : null),
          swEl('div', { class: 'sw-up-filters' }, gameSelect()),
          swEl('div', { class: 'sw-up-scroll' }, swUploadTable(cs, false)),
          notes.length ? swEl('p', { class: 'sw-note', text: notes.join(' · ') }) : null,
          swUploadFooter(cs.filter(c => c.pick && c.status === 'new').length, () => doUpload(cs), cs));
      }
    }
    swReplace(body, ...parts);
  }
  function renderSingle(c){
    if(c.pick === undefined) c.pick = true;
    const field = (label, ctrl) => swEl('div', { class: 'field' }, swEl('label', { text: label }), ctrl);
    const ro = v => swEl('input', { type: 'text', value: v, disabled: true });
    const nameIn = swEl('input', { type: 'text', value: c.name, maxlength: '80', oninput: e => { c.name = e.target.value; } });
    const gs = swEl('select', { onchange: e => { c.game = e.target.value; } });
    const gl = swGameList();
    if(c.game && !gl.includes(c.game)) gl.unshift(c.game);
    gl.forEach(g => gs.appendChild(swEl('option', { value: g, text: 'LMU ' + g + (g === swCurrentGame() ? ' (aktuell)' : ''), selected: g === (c.game || game) })));
    const box = swEl('div', { class: 'sw-single' },
      swEl('div', { class: 'sw-single-file' }, swEl('b', { text: c.fileName }), swEl('span', { text: ` · ${c.parsed.carName} · Fahrzeugversion ${c.parsed.carVersion === '0' ? '?' : c.parsed.carVersion} erkannt` })),
      swEl('div', { class: 'sw-single-grid' },
        field('Fahrzeug', ro(c.parsed.carName)),
        field('Strecke', trackSelect(c, () => { swClassify(manual.candidates); render(); })),
        swEl('div', { class: 'field' }, swEl('label', { text: c.gameFromName ? 'Spielversion (aus dem Namen erkannt)' : 'Spielversion' }), gs),
        field('Fahrzeugversion (aus der Datei)', ro(c.parsed.carVersion === '0' ? 'unbekannt' : c.parsed.carVersion)),
        field('Zweck', purposeSelect(c)),
        field('Name', nameIn)),
      c.status === 'exists' ? swEl('div', { class: 'fc-dup' }, swEl('span', { text: statusText(c) + ' – schon in Pitwall.' })) : null,
      c.status === 'notrack' ? swEl('p', { class: 'sw-note', text: 'Die Strecke steht nicht in der Datei – bitte wählen.' }) : null,
      c.status === 'tooold' ? swEl('div', { class: 'fc-dup' }, swEl('span', { text: statusText(c) + '. Pitwall behält pro Auto und Strecke nur die drei neuesten Fahrzeugversionen.' })) : null,
      swUploadFooter(c.status === 'new' ? 1 : 0, () => doUpload([c])));
    return box;
  }
  function render(){
    paintTabs();
    showMsg('');
    if(tab === 'folder') renderFolder(); else renderManual();
  }
  render();
}

// ---- Clean up the LMU folder ----------------------------------------------
async function swOpenCleanup(){
  if(!(await swRequestFolderAccess())) return;
  await swScanFolder();
  const { modal, close } = swModal('LMU-Ordner aufräumen', true);
  // 1) Same content twice in one track folder: keep the newest file.
  const byHash = new Map();
  swLocal.forEach(f => { if(!byHash.has(f.hash)) byHash.set(f.hash, []); byHash.get(f.hash).push(f); });
  const copies = [];
  byHash.forEach(list => {
    if(list.length < 2) return;
    list.sort((a, b) => b.lastModified - a.lastModified);
    list.slice(1).forEach(f => copies.push({ f, keep: list[0], pick: true }));
  });
  const copySet = new Set(copies.map(c => c.f));
  // 2) Older car version than the newest known one (only on request).
  const olds = swLocal.filter(f => !copySet.has(f) && swCompareVersions(f.parsed.carVersion, swLatestCarVersion(f.parsed.carKey)) < 0)
    .map(f => ({ f, pick: false }));
  const body = swEl('div', { class: 'sw-up-body' });
  swAppend(modal, swEl('div', { class: 'sw-up-top' }, swEl('h3', { class: 'pitwall-modal-title', text: 'LMU-Ordner aufräumen' }),
    swEl('button', { type: 'button', class: 'sw-x', 'aria-label': 'Schließen', text: '×', onclick: close })), body);
  const section = (num, title, sub, items, cols) => {
    const boxes = [];
    const allBox = swEl('input', { type: 'checkbox', 'aria-label': 'Alle', checked: items.length > 0 && items.every(i => i.pick), disabled: !items.length,
      onchange: e => { items.forEach(i => { i.pick = e.target.checked; }); boxes.forEach(b => { b.checked = e.target.checked; }); paintButton(); } });
    const table = swEl('table', { class: 'sw-up-table sw-clean-table' },
      swEl('thead', {}, swEl('tr', {}, swEl('th', { class: 'c-cb' }, allBox), swEl('th', { class: 'c-track', text: 'Strecke' }), swEl('th', { class: 'c-file', text: 'Datei' }), swEl('th', { class: 'c-status', text: cols }))),
      swEl('tbody', {}, items.map(i => swEl('tr', {},
        swEl('td', {}, (() => { const b = swEl('input', { type: 'checkbox', checked: i.pick, 'aria-label': 'Löschen: ' + i.f.fileName, onchange: e => { i.pick = e.target.checked; allBox.checked = items.every(x => x.pick); paintButton(); } }); boxes.push(b); return b; })()),
        swEl('td', { text: swTrackLabel(i.f.track) }), swEl('td', { class: 'sw-up-file', text: i.f.fileName }),
        swEl('td', { class: 'sw-note', text: i.keep ? 'gleich wie „' + i.keep.fileName + '“ (bleibt)' : i.f.parsed.carName + ' ' + i.f.parsed.carVersion + ' (aktuell ' + swLatestCarVersion(i.f.parsed.carKey) + ')' })))));
    return swEl('section', { class: 'sw-up-group' }, swEl('h4', {}, swEl('span', { class: 'fc-num', text: num + ' ' }), title, ' ', swEl('span', { text: items.length ? `${items.length} ${items.length === 1 ? 'Datei' : 'Dateien'}` : 'nichts gefunden' })),
      swEl('p', { class: 'sw-note', text: sub }), items.length ? swEl('div', { class: 'sw-up-scroll short' }, table) : null);
  };
  let delBtn = null;
  const pickedCount = () => copies.filter(c => c.pick).length + olds.filter(o => o.pick).length;
  const paintButton = () => {
    const n = pickedCount();
    delBtn.disabled = !n;
    delBtn.textContent = n ? `${n} ${n === 1 ? 'Datei' : 'Dateien'} löschen` : 'Nichts ausgewählt';
  };
  function render(){
    swReplace(body, 
      swEl('p', { class: 'sw-up-info', text: `${swLocal.length} Dateien, ${byHash.size} verschiedene Setups.` }),
      section('01', 'Gleicher Inhalt doppelt im Ordner', 'Nur Kopien – von jedem Setup bleibt eine Datei (die neueste).', copies, 'Kopie von'),
      section('02', 'Ältere Fahrzeugversion', 'Nur auf Wunsch: Setups für eine ältere Version des Autos passen oft nicht mehr.', olds, 'Fahrzeugversion'),
      swEl('div', { class: 'fc-dup' }, swEl('span', { text: 'Löschen ist endgültig – der Browser legt nichts in den Papierkorb.' })),
      swEl('div', { class: 'sw-up-foot' }, swEl('span', { class: 'sw-note' }),
        swEl('button', { type: 'button', class: 'fc-btn ghost', text: 'Abbrechen', onclick: close }),
        delBtn = swEl('button', { type: 'button', class: 'fc-btn danger', onclick: async () => {
          const items = copies.filter(c => c.pick).concat(olds.filter(o => o.pick)).map(i => i.f);
          const ok = await pitwallConfirm(`${items.length} ${items.length === 1 ? 'Datei' : 'Dateien'} endgültig aus dem LMU-Ordner löschen?`, { confirmText: 'Endgültig löschen', danger: true });
          if(!ok) return;
          if(!(await swEnsureWrite())){ await pitwallAlert('Pitwall darf im Setup-Ordner nichts ändern – bitte im Browser „Änderungen speichern“ erlauben.'); return; }
          let done = 0, failed = 0;
          for(const f of items){
            if(!/\.svm$/i.test(f.fileName) || !(await swInSettings(f.dirHandle))){ failed++; continue; }
            try{ await f.dirHandle.removeEntry(f.fileName); done++; }catch(e){ failed++; }
          }
          close();
          await swScanFolder();
          swRender();
          await pitwallAlert(`${done} ${done === 1 ? 'Datei' : 'Dateien'} gelöscht` + (failed ? `, ${failed} fehlgeschlagen` : '') + '.');
        } })));
    paintButton();
  }
  render();
}

window.swOpenUpload = swOpenUpload;
window.swSetFilterQuery = (v) => { swFilter.q = v; swRender(); };
window.swSetSort = (v) => { swFilter.sort = v; swRender(); };
window.swRenderFolderBar = swRenderFolderBar;
} // end if(document)
