// PITWALL Trophäenschrank – 3D-Darstellung (three.js), Quelle von vendor/trophy3d.js. Neu bauen:
//   npm i three@0.188 esbuild (in einem Ordner außerhalb des Repos, NODE_PATH darauf setzen)
//   esbuild trophy3d/engine.js --bundle --minify --format=iife --global-name=PitwallTrophy --outfile=vendor/trophy3d.js
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { CATALOG, PATTERNS, make, adjust, std, textTex, plate } from './models.js';

export { CATALOG, PATTERNS };

export const SLOTS = 15;
const D = 1.3, RH = 1.5, CW = 1.05, SH = 0.15;
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };

function envScene() {
  const s = new T.Scene(); s.add(new T.Mesh(new T.BoxGeometry(20, 12, 20), new T.MeshBasicMaterial({ color: '#2a2e36', side: T.BackSide })));
  const soft = (w, h, x, y, z, c, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  soft(7, 2.2, 0, 5.4, 3, '#fff3de', 9); soft(1.3, 8, -7, 1, 5, '#ffffff', 7); soft(1.3, 8, 7, 1, 4, '#dfe9ff', 6); soft(9, 1.6, 0, -2.4, 8, '#ffd9a0', 2.2); soft(4, 3, 4, 2, 8, '#ffffff', 3.2); soft(3, 4, -4.5, 1, 8, '#fff2dd', 2.6); soft(9, 5, 0, 1, -9, '#565d69', 1);
  return s;
}

function setup(R) {
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.08; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap;
  const S = new T.Scene(), pm = new T.PMREMGenerator(R), env = pm.fromScene(envScene(), .02); S.environment = env.texture; S.environmentIntensity = 1; pm.dispose(); return [S, env];
}
const kill = (o) => o.traverse(n => { n.geometry?.dispose(); (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => { if (m && !m.userData.shared) { m.map?.dispose(); m.dispose(); } }); });

// Eigenes Bild und eigenes Modell eines Eintrags laden: done(tex, scene)
const scenes = new WeakMap();
const parse = (buf) => { if (!scenes.has(buf)) scenes.set(buf, new GLTFLoader().parseAsync(buf.slice(0), '').then(g => g.scene)); return scenes.get(buf); };
const picks = new Set(CATALOG.filter(c => c[4].includes('b')).map(c => c[0]));
function assets(it, done) {
  if (it.f === 'eigen' && it.glb) { parse(it.glb).then(s => done(undefined, s), () => done()); return; }
  if (!it.b || !picks.has(it.f)) { done(); return; }
  const im = new Image(); im.onload = () => { const t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; done(t); }; im.onerror = () => done(); im.src = it.b;
}

// Weniger Flächen: Punkte auf ein Raster legen, zusammengefallene Dreiecke weglassen
const MAX_TRIS = 60000;
function thin(geo, cells) {
  const p = geo.attributes.position, uv = geo.attributes.uv, n = geo.index ? geo.index.count : p.count, at = (i) => geo.index ? geo.index.getX(i) : i;
  geo.computeBoundingBox(); const b = geo.boundingBox, q = b.getSize(new T.Vector3()), step = Math.max(q.x, q.y, q.z) / cells || 1, map = new Map(), to = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i) - b.min.x, p.getY(i) - b.min.y, p.getZ(i) - b.min.z].map(v => Math.round(v / step)).join() + (uv ? '|' + Math.round(uv.getX(i) * 12) + ',' + Math.round(uv.getY(i) * 12) : ''); if (!map.has(k)) map.set(k, i); to[i] = map.get(k); }
  const same = (i, j) => i === j || (Math.abs(p.getX(i) - p.getX(j)) + Math.abs(p.getY(i) - p.getY(j)) + Math.abs(p.getZ(i) - p.getZ(j)) < step * 1e-3);
  const part = (from, count) => { const idx = []; for (let i = from; i < from + count; i += 3) { const [x, y, z] = [to[at(i)], to[at(i + 1)], to[at(i + 2)]]; if (!same(x, y) && !same(y, z) && !same(x, z)) idx.push(x, y, z); } return idx; };
  const out = geo.clone(), idx = []; out.clearGroups();
  for (const g of geo.groups.length ? geo.groups : [{ start: 0, count: n, materialIndex: 0 }]) { const a = part(g.start, Math.min(g.count, n - g.start)); if (geo.groups.length) out.addGroup(idx.length, a.length, g.materialIndex); for (const v of a) idx.push(v); }
  out.setIndex(idx); return out;
}
const triangles = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

// Hochgeladenes Modell (.glb/.stl) prüfen und klein machen: nur Formen und Farben, Texturen bis 512 px
export async function prepareModel(buf, name) {
  let root;
  if (/\.stl$/i.test(name)) { const g = new STLLoader().parse(buf); g.rotateX(-Math.PI / 2); g.computeVertexNormals(); const m = new T.MeshStandardMaterial(); m.name = 'pitwall-lack'; root = new T.Group(); root.add(new T.Mesh(g, m)); }
  else { root = (await new GLTFLoader().parseAsync(buf, '')).scene; }
  const out = new T.Group(); let tris = 0; root.updateMatrixWorld(true);
  root.traverse(n => {
    if (!n.isMesh || !n.visible) return; const g = n.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    const geo = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) if (g.attributes[k]) geo.setAttribute(k, g.attributes[k]); if (g.index) geo.setIndex(g.index); if (!geo.attributes.normal) geo.computeVertexNormals(); g.groups.forEach(q => geo.addGroup(q.start, q.count, q.materialIndex));
    const strip = (m) => { const o = new T.MeshStandardMaterial({ color: m.color, map: m.map || null, roughness: m.roughness ?? .6, metalness: m.metalness ?? 0, emissive: m.emissive, emissiveMap: m.emissiveMap || null, vertexColors: m.vertexColors, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest, side: m.side }); o.name = m.name === 'pitwall-lack' ? m.name : ''; [o.map, o.emissiveMap].forEach(t => { if (t) t.userData.mimeType = 'image/webp'; }); return o; };
    const o = new T.Mesh(geo, Array.isArray(n.material) ? n.material.map(strip) : strip(n.material)); o.applyMatrix4(n.matrixWorld); out.add(o);
  });
  if (!tris) throw new Error('leer'); if (tris > 3e6) throw new Error('zu groß');
  if (tris > MAX_TRIS) for (const o of out.children) {
    const max = Math.max(200, triangles(o.geometry) / tris * MAX_TRIS); let g = o.geometry; if (triangles(g) <= max) continue;
    for (let c = 220; c > 6; c *= .8) { g = thin(o.geometry, c); if (triangles(g) <= max) break; }
    o.geometry = g; g.deleteAttribute('normal'); if (!g.groups.length) o.geometry = mergeVertices(toCreasedNormals(g, .7)); else g.computeVertexNormals();
  }
  else for (const o of out.children) if (!o.geometry.index && !o.geometry.groups.length) o.geometry = mergeVertices(o.geometry);
  const box = new T.Box3().setFromObject(out, true).getSize(new T.Vector3()); if (!(Math.max(box.x, box.y, box.z) > 0)) throw new Error('leer');
  return new GLTFExporter().parseAsync(out, { binary: true, maxTextureSize: 512, onlyVisible: false });
}

// Vorschaubilder für die Auswahl
export function createThumbs(size = 200) {
  const R = new T.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); R.setSize(size, size, false); const [S, env] = setup(R), cam = new T.PerspectiveCamera(24, 1, .1, 20);
  const k = new T.DirectionalLight('#fff6e8', 1.1); k.position.set(-2, 4, 5); S.add(k);
  return {
    draw: (it) => new Promise(res => assets(it, (tex, scene) => {
      const m = make(it, tex, scene); S.add(m); const b = new T.Box3().setFromObject(m, true), c = b.getCenter(new T.Vector3()), s = b.getSize(new T.Vector3()), d = Math.max(s.y, s.x * .95) / 2 / Math.tan(12 * Math.PI / 180) * 1.12 + s.z / 2;
      cam.position.set(c.x - d * .1, c.y + d * .16, c.z + d); cam.lookAt(c); R.render(S, cam); const url = R.domElement.toDataURL('image/webp', .85); S.remove(m); kill(m); res(url);
    })),
    dispose() { env.dispose(); R.dispose(); R.forceContextLoss(); },
  };
}

export const isTall = (w, h) => w / Math.max(1, h) < .8;

export function create(canvas, cb = {}) {
  // Quer 5 x 3, hochkant (Handy) 3 x 5 - gleiche 15 Plaetze
  const box = canvas.parentElement, tall = isTall(box.clientWidth, box.clientHeight), COLS = tall ? 3 : 5, ROWS = SLOTS / COLS, W = COLS * CW + .25, H = ROWS * RH + .36, LX = tall ? [0] : [-1.6, 1.6];
  const slotPos = (i) => new T.Vector3((i % COLS - (COLS - 1) / 2) * CW, (ROWS - 1 - Math.floor(i / COLS)) * RH + 0.18 + SH, 0.02);
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  const [S, env] = setup(R), cam = new T.PerspectiveCamera(27, 1, .1, 60); R.shadowMap.autoUpdate = false;
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  // --- Schrank ---
  const wood = std('#1a1c21', .55, .25), edge = std('#34383f', .35, .9), amber = std('#F2B632', .3, 1), cab = new T.Group(); S.add(cab);
  const slat = textTex(1024, 64, (g, w, h) => { for (let x = 0; x < w; x += 16) { const gr = g.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, '#0d0e11'); gr.addColorStop(.2, '#2b2e35'); gr.addColorStop(.8, '#24272d'); gr.addColorStop(1, '#0d0e11'); g.fillStyle = gr; g.fillRect(x, 0, 16, h); } });
  const back = mesh(new T.PlaneGeometry(W, H), new T.MeshStandardMaterial({ map: slat, roughness: .75 }), 0, H / 2, -D / 2 + .01); cab.add(back);
  for (const s of [-1, 1]) { cab.add(mesh(new T.BoxGeometry(.1, H + .1, D), wood, s * (W / 2 + .05), H / 2)); cab.add(mesh(new T.BoxGeometry(.11, H + .1, .02), edge, s * (W / 2 + .05), H / 2, D / 2)); }
  cab.add(mesh(new T.BoxGeometry(W + .3, .1, D + .1), wood, 0, H + .05)); cab.add(mesh(new T.BoxGeometry(W + .3, .2, D + .08), wood, 0, -.06)); cab.add(mesh(new T.BoxGeometry(W + .3, .015, .01), amber, 0, .03, D / 2 + .045));
  const led = new T.MeshBasicMaterial({ color: new T.Color('#ffe2b0').multiplyScalar(1.5), toneMapped: false });
  const glow = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, map: textTex(8, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,205,130,.42)'); q.addColorStop(.35, 'rgba(255,190,110,.13)'); q.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }) });
  for (let r = 0; r < ROWS; r++) {
    const y = r * RH + .18; cab.add(mesh(new T.BoxGeometry(W, SH, D - .1), wood, 0, y + SH / 2, -.03));
    cab.add(mesh(new T.BoxGeometry(W, .012, .012), amber, 0, y + SH - .006, D / 2 - .075));
    const top = y + RH + (r === ROWS - 1 ? .08 : 0); const l = new T.Mesh(new T.BoxGeometry(W - .1, .02, .03), led); l.position.set(0, top - .012, -D / 2 + .12); cab.add(l);
    const gl = new T.Mesh(new T.PlaneGeometry(W, 1.2), glow); gl.position.set(0, top - .6, -D / 2 + .02); cab.add(gl);
    for (const x of LX) { const p = new T.PointLight('#ffdfae', 1.5, 3.4, 1.7); p.position.set(x, top - .1, .32); cab.add(p); }
  }
  const floor = new T.Mesh(new T.PlaneGeometry(W * 2.9, 7), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: textTex(512, 256, (g, w, h) => { g.scale(1, .5); const q = g.createRadialGradient(w / 2, w / 2, 20, w / 2, w / 2, w / 2); q.addColorStop(0, 'rgba(0,0,0,.75)'); q.addColorStop(.5, 'rgba(0,0,0,.35)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); }) })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.165; S.add(floor);
  const frame = std('#59606c', .3, .9);
  const doors = [-1, 1].map(s => {
    const g = new T.Group(); g.position.set(s * (W / 2 + .02), 0, D / 2 + .02); const w = W / 2;
    const gm = new T.Mesh(new T.PlaneGeometry(w, H - .06), new T.MeshPhysicalMaterial({ color: '#cfe0f0', roughness: .04, metalness: 0, transparent: true, opacity: .1, envMapIntensity: 1.6, side: T.DoubleSide, depthWrite: false })); gm.position.set(-s * w / 2, H / 2 + .03, 0); gm.renderOrder = 5; g.add(gm);
    const sheen = new T.Mesh(gm.geometry, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, map: textTex(256, 448, (c, a, b) => { for (const [x, wd, o] of [[40, 60, .085], [130, 22, .06]]) { c.fillStyle = `rgba(255,255,255,${o})`; c.beginPath(); c.moveTo(x + 90, 0); c.lineTo(x + 90 + wd, 0); c.lineTo(x + wd - 60, b); c.lineTo(x - 60, b); c.fill(); } }) })); sheen.position.copy(gm.position); sheen.renderOrder = 6; g.add(sheen);
    for (const [bw, bh, x, y] of [[.06, H - .06, -s * .03, H / 2 + .03], [.026, H - .06, -s * (w - .016), H / 2 + .03], [w, .055, -s * w / 2, .0675], [w, .055, -s * w / 2, H - .0275]]) g.add(mesh(new T.BoxGeometry(bw, bh, .04), frame, x, y));
    g.add(mesh(new T.BoxGeometry(.026, .62, .03), amber, -s * (w - .06), H / 2, .06)); for (const o of [-.25, .25]) g.add(mesh(new T.BoxGeometry(.018, .03, .05), amber, -s * (w - .06), H / 2 + o, .03));
    g.children.forEach(o => { o.castShadow = false; }); g.userData.s = s; cab.add(g); return g;
  });
  const key = new T.DirectionalLight('#fff6e8', 1.5); key.position.set(-2.6, H / 2 + 4.8, 7.5); key.target.position.set(0, H / 2 - .4, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.bias = -.0006; key.shadow.normalBias = .02;
  Object.assign(key.shadow.camera, { left: -W / 2 - .9, right: W / 2 + .9, top: H / 2 + 1, bottom: -H / 2 - 1, near: 3, far: 18 }); S.add(key, key.target);

  const blob = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: textTex(128, 128, (g, w) => { const q = g.createRadialGradient(64, 64, 8, 64, 64, 64); q.addColorStop(0, 'rgba(0,0,0,.7)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); }) }); blob.userData.shared = true;
  const pads = [], padMat = () => new T.MeshBasicMaterial({ color: '#FFB020', transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  for (let i = 0; i < SLOTS; i++) {
    const p = slotPos(i), g = new T.Group(); g.position.copy(p);
    const ring = new T.Mesh(new T.RingGeometry(.27, .3, 48), padMat()); ring.rotation.x = -Math.PI / 2; ring.position.y = .006; g.add(ring);
    const plus = new T.Group(); for (const [a, b] of [[.2, .026], [.026, .2]]) { const m = new T.Mesh(new T.PlaneGeometry(a, b), ring.material); plus.add(m); } plus.position.set(0, .34, 0); g.add(plus);
    const hit = new T.Mesh(new T.BoxGeometry(CW * .96, 1.2, .9), new T.MeshBasicMaterial({ visible: false })); hit.position.y = .6; hit.userData.slot = i; g.add(hit); cab.add(g); pads.push({ ring, hit, plus });
  }

  // --- Zustand ---
  const items = new Map(); let hover = -1, focus = -1, moving = false, dead = false, raf = 0, anim = [], w = 1, h = 1, inset = [0, 0];
  const view = { yaw: -.16, pitch: .1, zoom: 1, tx: 0, ty: 0 }, cur = { k: 0, door: 0, rad: .7, ins: 0, p: new T.Vector3(), f: new T.Vector3() };
  // Angehobene Trophaeen: l = Hoehe 0..1, ry/rx = Drehung um die eigene Mitte
  const LIFT = .62, out = (s) => (items.get(s)?.rad || .7) + D / 2 - .03, poses = new Map(), pose = (s) => { let p = poses.get(s); if (!p) poses.set(s, p = { l: 0, ry: 0, rx: 0 }); return p; }, midY = (s) => items.get(s)?.mid || .45, X = new T.Vector3();
  function lift(slot, up, wait) {
    const p = pose(slot), l = p.l, ry = up ? p.ry : Math.atan2(Math.sin(p.ry), Math.cos(p.ry)), rx = p.rx; anim = anim.filter(a => a.key !== 'l' + slot && a.key !== 'r' + slot);
    anim.push({ key: 'l' + slot, t0: performance.now() + wait, ms: up ? 800 : 600, fn: (e) => { p.l = lerp(l, up ? 1 : 0, e); if (!up) { p.ry = lerp(ry, 0, e); p.rx = lerp(rx, 0, e); } shadow = true; } });
    if (up && !calm()) anim.push({ key: 'r' + slot, t0: performance.now() + wait + 650, ms: 1900, fn: (e) => { p.ry = ry + e * Math.PI * 2; } });
  }
  const invalidate = () => { if (!raf && !dead) raf = requestAnimationFrame(tick); };
  function to(key, val, ms, wait = 0) { const from = cur[key]; anim = anim.filter(a => a.key !== key); if (!ms) cur[key] = val; else anim.push({ key, from, val, t0: performance.now() + wait, ms }); invalidate(); }
  function goto(slot, ms, wait = 0) { const a = slot >= 0 ? slotPos(slot) : null; if (!a) return; a.y += LIFT + midY(slot); a.z += out(slot); to('rad', items.get(slot)?.rad || .7, ms, wait); const b = cur.k < .02 ? a.clone() : cur.f.clone(); anim = anim.filter(x => x.key !== 'f'); if (!ms || b.equals(a)) cur.f.copy(a); else anim.push({ key: 'f', from: b, val: a, t0: performance.now() + wait, ms, vec: 1 }); invalidate(); }
  function place() {
    const asp = w / h, tan = Math.tan(cam.fov * Math.PI / 360), CH = H + .5;
    const flat = tall && asp > 1 && focus >= 0, fw = (W + .62) / 2 / (tan * asp); // Handy mit offener Karte: auf das Fach statt auf den ganzen Schrank
    const dist = (flat ? fw * 1.5 : Math.max(CH / 2 / tan, fw)) + D / 2 + .15;
    const c0 = new T.Vector3(view.tx, flat ? cur.f.y : H / 2 - .04 + view.ty, 0), d0 = dist * view.zoom * (1 + .2 * cur.door), cy = Math.cos(view.pitch);
    const p0 = new T.Vector3(Math.sin(view.yaw) * cy, Math.sin(view.pitch), Math.cos(view.yaw) * cy).multiplyScalar(d0).add(c0);
    const freeW = Math.max(.3, 1 - inset[0] / w), freeH = Math.max(.35, 1 - inset[1] / h), df = cur.rad * 1.12 / tan / Math.min(freeH, asp * freeW) + .3;
    const p1 = cur.f.clone().add(new T.Vector3(-.12 * df, .13 * df, df));
    const k = cur.k; cam.position.lerpVectors(p0, p1, k); const tg = c0.lerp(cur.f, k); cam.aspect = asp;
    const e = cur.ins; if (e > .001) cam.setViewOffset(w, h, inset[0] / 2 * e, inset[1] / 2 * e, w, h); else cam.clearViewOffset();
    cam.lookAt(tg); cam.updateProjectionMatrix();
  }
  function tick(now) {
    raf = 0; if (dead) return; const n = performance.now();
    anim = anim.filter(a => { const t = Math.min(1, Math.max(0, (n - a.t0) / a.ms)), e = ease(t); if (a.fn) a.fn(e); else if (a.vec) cur[a.key].lerpVectors(a.from, a.val, e); else cur[a.key] = lerp(a.from, a.val, e); return t < 1; });
    draw(); if (anim.length) invalidate();
  }
  function draw() {
    doors.forEach(d => { d.rotation.y = d.userData.s * 2.1 * cur.door; });
    items.forEach((o, s) => { const p = pose(s); o.g.rotation.set(p.rx, p.ry, 0); o.g.position.copy(X.set(0, -o.mid, 0).applyEuler(o.g.rotation)); o.g.position.y += o.mid + LIFT * p.l * p.l; o.g.position.z += out(s) * p.l; });
    pads.forEach((p, i) => { const leer = !items.has(i) && !cb.readonly?.(); p.plus.visible = leer; p.ring.material.opacity = moving ? (leer ? (hover === i ? 1 : .6) : 0) : focus >= 0 ? 0 : hover === i ? 1 : leer ? .3 : 0; });
    place(); if (shadow) { R.shadowMap.needsUpdate = true; shadow = false; } R.render(S, cam);
  }
  let shadow = true;

  const api = {
    set(list) {
      const seen = new Set();
      list.forEach(it => {
        seen.add(it.s); const old = items.get(it.s), k = JSON.stringify([it.f, it.c, it.c2, it.m, it.p, it.k, it.t, it.x, it.o, it.d, it.n, it.b, it.gid]), gr = it.g + '|' + it.r;
        const fitItem = (o) => { const p = o.g.position.clone(), q = o.g.rotation.clone(); o.g.position.set(0, 0, 0); o.g.rotation.set(0, 0, 0); o.w.updateMatrixWorld(true); const bb = new T.Box3().setFromObject(o.g, true); o.g.position.copy(p); o.g.rotation.copy(q); o.mid = (bb.max.y - bb.min.y) / 2; o.rad = bb.getSize(X).length() / 2; if (it.s === focus) goto(focus, 300); shadow = true; invalidate(); };
        if (old && old.k === k) { if (old.gr !== gr) { old.gr = gr; old.it = it; if (old.m) { adjust(old.m, it); fitItem(old); } } return; }
        // Das alte Modell bleibt stehen, bis das neue geladen ist
        const w = new T.Group(), g = new T.Group(); w.position.copy(slotPos(it.s)); w.add(g); const o = { k, gr, it, w, g, mid: old?.mid || .45, rad: old?.rad || .7, old: old && (old.m ? old : old.old) }; if (old && !old.m) { cab.remove(old.w); kill(old.w); } items.set(it.s, o); cab.add(w);
        assets(it, (tex, scene) => { if (dead || items.get(it.s) !== o) return; if (o.old) { cab.remove(o.old.w); kill(o.old.w); o.old = null; } o.m = make(o.it, tex, scene); g.add(o.m); fitItem(o); });
        const b = new T.Mesh(new T.PlaneGeometry(.95, .75), blob); b.rotation.x = -Math.PI / 2; b.position.y = .004; w.add(b);
        if (it.t) { const p = plate(it.t, '', .9, .1, true); p.position.set(0, -SH / 2, D / 2 - .078); w.add(p); }
      });
      items.forEach((o, s) => { if (!seen.has(s)) { [o, o.old].forEach(x => { if (x) { cab.remove(x.w); kill(x.w); } }); items.delete(s); poses.delete(s); } });
      shadow = true; invalidate();
    },
    focus(slot, ins, ms = 900) {
      inset = ins || inset; if (slot === focus && slot >= 0) { to('ins', 1, 300); return; } hover = -1; canvas.style.cursor = '';
      // Erst die Tueren auf, dann heranfahren; zurueck erst wegfahren, dann zu
      const open = cur.door > .9, wait = slot >= 0 && !open ? 850 : 0;
      if (focus >= 0) lift(focus, false, 0);
      if (slot >= 0) { goto(slot, ms * .8, wait); lift(slot, true, wait + (open ? 200 : 550)); }
      focus = slot; to('k', slot >= 0 ? 1 : 0, ms, wait); to('ins', slot >= 0 ? 1 : 0, ms, wait); if (!moving) to('door', slot >= 0 ? 1 : 0, 1100, slot >= 0 ? 0 : 750); canvas.style.touchAction = slot >= 0 ? 'none' : 'pan-y'; invalidate();
    },
    move(on) { moving = on; to('door', on || focus >= 0 ? 1 : 0, 700); },
    reset() { Object.assign(view, { yaw: -.16, pitch: .1, zoom: 1, tx: 0, ty: 0 }); invalidate(); },
    resize() { const r = canvas.parentElement.getBoundingClientRect(), b = canvas.parentElement; w = b.clientWidth || r.width || 1; h = b.clientHeight || r.height || 1; R.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); R.setSize(w, h, false); invalidate(); },
    slotScreen(i) { place(); cam.updateMatrixWorld(); const p = slotPos(i); p.y += .45; p.project(cam); return [(p.x + 1) / 2 * w, (1 - p.y) / 2 * h]; },
    now() { anim.forEach(a => { a.t0 = -1e9; }); cancelAnimationFrame(raf); tick(); },
    info: () => ({ ...R.info.render, parts: [...items].map(([s, o]) => { cab.updateMatrixWorld(true); const b = new T.Box3().setFromObject(o.g, true); return { s, mid: +o.mid.toFixed(2), rad: +o.rad.toFixed(2), size: b.getSize(new T.Vector3()).toArray().map(v => +v.toFixed(2)), maxz: +b.max.z.toFixed(2), minz: +b.min.z.toFixed(2), miny: +(b.min.y - o.w.position.y).toFixed(2) }; }), focus, items: items.size }),
    dispose() { dead = true; cancelAnimationFrame(raf); ro.disconnect(); off.forEach(f => f()); S.traverse(n => { n.geometry?.dispose(); }); env.dispose(); R.dispose(); },
  };

  // --- Bedienung ---
  const ray = new T.Raycaster(), off = [], on = (e, f, o) => { canvas.addEventListener(e, f, o); off.push(() => canvas.removeEventListener(e, f, o)); };
  const pick = (e) => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); if (focus >= 0 && !moving && items.has(focus) && ray.intersectObject(items.get(focus).g, true).length) return focus; const x = ray.intersectObjects(pads.map(p => p.hit))[0]; return x ? x.object.userData.slot : -1; };
  let down = null;
  on('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, drag: false }; try { canvas.setPointerCapture(e.pointerId); } catch (x) {} });
  on('pointermove', (e) => {
    if (down) {
      const dx = e.clientX - down.lx, dy = e.clientY - down.ly; if (!down.drag && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) return; down.drag = true; down.lx = e.clientX; down.ly = e.clientY;
      if (focus >= 0 && !moving) { anim = anim.filter(a => a.key !== 'r' + focus); const p = pose(focus); p.ry += dx * .011; p.rx = Math.max(-1.2, Math.min(1.2, p.rx + dy * .008)); shadow = true; }
      else { view.yaw = Math.max(-.85, Math.min(.85, view.yaw - dx * .005)); view.pitch = Math.max(-.08, Math.min(.5, view.pitch + dy * .004)); }
      canvas.style.cursor = 'grabbing'; invalidate(); return;
    }
    if (e.pointerType === 'touch') return; const s = pick(e), v = moving ? (s >= 0 && !items.has(s) ? s : -1) : focus < 0 && s >= 0 && (items.has(s) || !cb.readonly?.()) ? s : -1;
    if (v !== hover) { hover = v; canvas.style.cursor = v >= 0 ? 'pointer' : 'grab'; invalidate(); }
  });
  on('pointerup', (e) => { const d = down; down = null; canvas.style.cursor = 'grab'; if (!d || d.drag) return; const s = pick(e); if (moving) { if (s >= 0 && !items.has(s)) cb.onSlot?.(s); return; } if (focus >= 0) { if (s !== focus) cb.onAway?.(); return; } if (s >= 0) (items.has(s) ? cb.onPick : cb.onEmpty)?.(s); });
  on('pointercancel', () => { down = null; }); on('pointerleave', () => { if (hover >= 0) { hover = -1; invalidate(); } });
  on('wheel', (e) => {
    if (focus >= 0) return; const z = Math.max(.42, Math.min(1, view.zoom * Math.exp(e.deltaY * .0012))); if (z === view.zoom) return; e.preventDefault();
    const r = canvas.getBoundingClientRect(), nx = (e.clientX - r.left) / r.width * 2 - 1, ny = 1 - (e.clientY - r.top) / r.height * 2, tan = Math.tan(cam.fov * Math.PI / 360), d = cam.position.length(), dz = (view.zoom - z) / view.zoom;
    view.tx = Math.max(-2, Math.min(2, view.tx + nx * d * tan * w / h * dz)); view.ty = Math.max(-1.7, Math.min(1.7, view.ty + ny * d * tan * dz)); if (z === 1) view.tx = view.ty = 0; view.zoom = z; invalidate();
  }, { passive: false });
  const ro = new ResizeObserver(() => api.resize()); ro.observe(canvas.parentElement); canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab'; api.resize();
  return api;
}
