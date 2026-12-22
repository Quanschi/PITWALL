// PITWALL Trophäenschrank – 3D-Modelle. Alles entsteht aus Code, keine Modelldateien.
// Ein Eintrag (it): f Modell, c/c2 Farben, m Oberfläche, p Muster, k Nummer,
// t Titel, x Ergebnis, o Ort, d Datum, n Zitat; tex = eigenes Bild (oder nichts).
import * as T from 'three';

// [Schlüssel, Name, Gruppe, Suchwörter, Optionen, Vorgabe [Farbe, Farbe 2, Oberfläche, Muster]]
// Optionen: 2 zweite Farbe, p Muster, k Nummer, b eigenes Bild ist auf dem Modell zu sehen
export const CATALOG = [
  ['aufsteller', 'Eigenes Bild als Figur', 'Eigenes', 'foto logo sticker aufsteller', 'b', ['#F4F2EC', '', 0, 0]],
  ['bild', 'Eigenes Bild im Rahmen', 'Eigenes', 'foto rahmen screenshot', 'b', ['#F2B632', '', 1, 0]],
  ['zitat', 'Zitat oder Notiz', 'Eigenes', 'zettel spruch funk', '', ['#F2B632', '', 0, 0]],
  ['eigen', 'Eigenes 3D-Modell', 'Eigenes', 'glb stl datei upload hochladen', '', ['#D5DAE0', '', 0, 0]],
  ['helm', 'Rennhelm', 'Rennsport', 'kopf fahrer visier', '2pkb', ['#15171b', '#E3241B', 0, 3]],
  ['auto', 'GT3-Auto', 'Rennsport', 'wagen lmgt3 fahrzeug', '2pkb', ['#CC2116', '#F4F2EC', 0, 2]],
  ['prototyp', 'Prototyp', 'Rennsport', 'hypercar lmp2 lmp3 wagen auto fahrzeug', '2pkb', ['#2C6BD6', '#F4F2EC', 0, 3]],
  ['lenkrad', 'Lenkrad', 'Rennsport', 'steuer wheel', '2', ['#23262C', '#E3241B', 3, 0]],
  ['reifen', 'Reifen', 'Rennsport', 'rad slick', '', ['#F2B632', '', 0, 0]],
  ['felge', 'Felge', 'Rennsport', 'rad alu', '', ['#C27A43', '', 1, 0]],
  ['bremse', 'Bremsscheibe', 'Rennsport', 'sattel bremse', '', ['#E3241B', '', 0, 0]],
  ['kolben', 'Kolben', 'Rennsport', 'motor motorschaden pleuel', '', ['#D5DAE0', '', 1, 0]],
  ['headset', 'Headset', 'Rennsport', 'funk spotter kopfhörer', '2', ['#23262C', '#FFB020', 0, 0]],
  ['tafel', 'Boxentafel', 'Rennsport', 'pit board stopp', '2k', ['#F2B632', '#FFD84A', 0, 0]],
  ['ampel', 'Startampel', 'Rennsport', 'start licht rot', '2', ['#23262C', '#FF2A1A', 0, 0]],
  ['flagge', 'Zielflagge', 'Rennsport', 'fahne kariert ziel', '2b', ['#F4F2EC', '#15171b', 0, 0]],
  ['kegel', 'Leitkegel', 'Rennsport', 'pylone hütchen abflug', '2', ['#FF6A13', '#F4F2EC', 0, 0]],
  ['kanister', 'Kanister', 'Rennsport', 'sprit tank benzin leer', '', ['#E3241B', '', 0, 0]],
  ['stoppuhr', 'Stoppuhr', 'Rennsport', 'zeit bestzeit rekord runde', '', ['#D5DAE0', '', 1, 0]],
  ['pokal', 'Henkelpokal', 'Pokale', 'sieg cup gold', '', ['#F2B632', '', 1, 0]],
  ['kelch', 'Siegerkelch', 'Pokale', 'pokal cup modern', '2', ['#D5DAE0', '#F2B632', 1, 0]],
  ['stern', 'Stern', 'Pokale', 'star auszeichnung', '', ['#F2B632', '', 1, 0]],
  ['teller', 'Teller', 'Pokale', 'platte schale', '', ['#D5DAE0', '', 1, 0]],
  ['medaille', 'Medaille', 'Pokale', 'orden band', '2b', ['#F2B632', '#2C6BD6', 1, 0]],
  ['kranz', 'Lorbeerkranz', 'Pokale', 'sieger lorbeer', '2', ['#1FA653', '#F2B632', 0, 0]],
  ['kristall', 'Kristall', 'Pokale', 'glas', '', ['#9CCBFF', '', 0, 0]],
  ['champagner', 'Champagner', 'Pokale', 'sekt flasche podium feier', '2b', ['#1E4D2B', '#F2B632', 0, 0]],
  ['schildkroete', 'Schildkröte', 'Kurioses', 'slow car club maskottchen turtle langsam', '2pkb', ['#3F8F2F', '#9BCB3C', 0, 7]],
  ['dose', 'Getränkedose', 'Kurioses', 'energy drink', '2pkb', ['#15171b', '#1FA653', 1, 3]],
  ['becher', 'Kaffeebecher', 'Kurioses', 'tasse kaffee nacht 24h', '2pkb', ['#F4F2EC', '#E3241B', 0, 1]],
];

const V = (x, y) => new T.Vector2(x, y);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

export function std(color, rough, metal, o) { return new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...o }); }
const FINISH = { // Oberfläche: Lack, Metall, Matt, Carbon
  0: { roughness: .42, metalness: 0, clearcoat: .8, clearcoatRoughness: .07, envMapIntensity: .42 },
  1: { roughness: .2, metalness: 1 },
  2: { roughness: .78, metalness: 0, envMapIntensity: .5 },
  3: { roughness: .3, metalness: .35, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: .8 },
};
let weave;
function carbon() { // Gewebe als Rauheits-/Reliefkarte, dunkelt die Farbe ab
  if (!weave) { weave = textTex(64, 64, (g) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const a = (x + y) % 4 < 2; const q = g.createLinearGradient(x * 8, y * 8, x * 8 + (a ? 8 : 0), y * 8 + (a ? 0 : 8)); q.addColorStop(0, a ? '#777' : '#333'); q.addColorStop(1, a ? '#bbb' : '#555'); g.fillStyle = q; g.fillRect(x * 8, y * 8, 8, 8); } }); weave.wrapS = weave.wrapT = T.RepeatWrapping; weave.repeat.set(9, 9); weave.shared = true; }
  return weave;
}
export function paint(hex, fin = 0, map = null) {
  const o = { ...FINISH[fin] || FINISH[0], color: map ? '#ffffff' : hex };
  if (map) o.map = map;
  if (fin === 3) { if (map) o.bumpMap = carbon(); else { o.map = carbon(); o.color = new T.Color(hex).multiplyScalar(1.6); } o.bumpScale = .4; }
  return new T.MeshPhysicalMaterial(o);
}
const P = (it, map) => paint(it.c, it.m, map), Q = (it) => paint(it.c2, it.m === 3 ? 0 : it.m);
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const lathe = (pts, m, seg = 56) => mesh(new T.LatheGeometry(pts.map(p => V(p[0], p[1])), seg), m);

export function textTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
function fit(g, text, font, size, max) {
  let s = size; do { g.font = font.replace('$', s); s -= 2; } while (g.measureText(text).width > max && s > 12);
}
export function plate(text, sub, w, h, dark) {
  const tex = textTex(Math.round(w * 640), Math.round(h * 640), (g, cw, ch) => {
    const gr = g.createLinearGradient(0, 0, cw, ch);
    (dark ? ['#1b1e24', '#262a32', '#1b1e24'] : ['#b9932f', '#f3dc92', '#b48c2c']).forEach((c, i) => gr.addColorStop(i / 2, c));
    g.fillStyle = gr; g.fillRect(0, 0, cw, ch);
    g.fillStyle = dark ? '#E9E7E1' : '#2a2008'; g.textAlign = 'center'; g.textBaseline = 'middle';
    fit(g, text, "700 $px Rajdhani, sans-serif", ch * (sub ? .52 : .74), cw * .92);
    g.fillText(text, cw / 2, ch * (sub ? .36 : .54));
    if (sub) { fit(g, sub, "600 $px Inter, sans-serif", ch * .27, cw * .9); g.fillText(sub, cw / 2, ch * .76); }
  });
  const m = new T.Mesh(new T.PlaneGeometry(w, h), dark ? new T.MeshBasicMaterial({ map: tex, toneMapped: false }) : new T.MeshStandardMaterial({ map: tex, roughness: .35, metalness: .55 }));
  return m;
}
function base(it, w, h, d) {
  const g = new T.Group();
  g.add(mesh(new T.BoxGeometry(w, h, d), new T.MeshPhysicalMaterial({ color: '#15171b', roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }), 0, h / 2));
  g.add(mesh(new T.BoxGeometry(w + .02, .014, d + .02), std('#F2B632', .3, 1), 0, h));
  const p = plate(it.x || it.t || ' ', [it.o, fmtDate(it.d)].filter(Boolean).join(' · '), w * .86, h * .78); p.position.set(0, h * .48, d / 2 + .003); g.add(p);
  g.children.forEach(o => { o.userData.base = true; });
  return g;
}
const fmtDate = (d) => d ? d.split('-').reverse().join('.') : '';

export const build = {
  pokal(it, tex) {
    const g = base(it, .52, .2, .44), m = P(it);
    const y = .2, cup = lathe([[0, 0], [.17, 0], [.175, .025], [.12, .05], [.05, .09], [.035, .16], [.06, .2], [.035, .24], [.05, .28], [.15, .34], [.22, .45], [.25, .6], [.262, .74], [.275, .76], [.262, .775], [.245, .76], [.235, .6], [.2, .46], [.12, .37], [0, .35]], m, 72);
    cup.position.y = y; g.add(cup);
    for (const s of [-1, 1]) {
      const c = new T.CatmullRomCurve3([[.235, .68], [.36, .73], [.42, .62], [.37, .48], [.27, .42], [.17, .38]].map(p => new T.Vector3(p[0] * s, p[1] + y, 0)));
      g.add(mesh(new T.TubeGeometry(c, 40, .02, 12), m));
    }
    const ring = mesh(new T.TorusGeometry(.247, .008, 10, 64), m, 0, y + .58); ring.rotation.x = Math.PI / 2; g.add(ring);
    return g;
  },
  teller(it, tex) {
    const g = base(it, .56, .16, .36), m = P(it), p = new T.Group();
    const disk = lathe([[0, 0], [.25, 0], [.27, .02], [.3, .05], [.41, .075], [.425, .085], [.415, .097], [.3, .07], [.26, .035], [0, .03]], m, 80); p.add(disk);
    for (const r of [.33, .37]) { const t = mesh(new T.TorusGeometry(r, .004, 8, 80), m, 0, .02 + (r - .3) * .23 + .058); t.rotation.x = Math.PI / 2; p.add(t); }
    const tx = textTex(512, 512, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(20,16,6,.82)'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const words = (it.t || '').split(' '), lines = ['']; words.forEach(x => { const l = lines[lines.length - 1]; if (l && (l + ' ' + x).length > 11 && lines.length < 3) lines.push(x); else lines[lines.length - 1] = (l + ' ' + x).trim(); });
      lines.forEach((l, i) => { fit(c, l, '700 $px Rajdhani, sans-serif', 92, 420); c.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * 92); });
    });
    const f = new T.Mesh(new T.CircleGeometry(.25, 48), new T.MeshStandardMaterial({ map: tx, transparent: true, roughness: .6 })); f.rotation.x = -Math.PI / 2; f.position.y = .037; p.add(f);
    p.rotation.x = Math.PI / 2 - .2; p.position.set(0, .59, -.06); g.add(p);
    for (const s of [-1, 1]) { const a = mesh(new T.CylinderGeometry(.012, .012, .34, 10), std('#2a2d33', .4, .8), s * .17, .3, .0); a.rotation.x = -.2; g.add(a); const k = mesh(new T.SphereGeometry(.022, 14, 10), std('#F2B632', .3, 1), s * .17, .215, .075); g.add(k); }
    return g;
  },
  kristall(it, tex) {
    const g = base(it, .5, .16, .36), hex = it.c;
    const s = new T.Shape(); [[-.2, 0], [.2, 0], [.27, .52], [.08, .8], [-.21, .62]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p));
    const geo = new T.ExtrudeGeometry(s, { depth: .13, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 }); geo.translate(0, .03, -.065);
    const glass = new T.MeshPhysicalMaterial({ color: new T.Color(hex).lerp(new T.Color('#dff1ff'), .6), roughness: .03, metalness: 0, transparent: true, opacity: .36, envMapIntensity: 2.2, clearcoat: 1, side: T.DoubleSide, flatShading: true, depthWrite: false });
    const b = mesh(geo, glass, 0, .16); b.castShadow = false; g.add(b);
    const e = new T.LineSegments(new T.EdgesGeometry(geo, 20), new T.LineBasicMaterial({ color: new T.Color(hex).lerp(new T.Color('#fff'), .65), transparent: true, opacity: .55 })); e.position.y = .16; g.add(e);
    const tx = textTex(512, 512, (c, w) => { c.clearRect(0, 0, w, w); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, it.x || it.t || '', '700 $px Rajdhani, sans-serif', 170, 470); c.fillText(it.x || it.t || '', w / 2, 210); if (it.o) { fit(c, it.o, '600 $px Inter, sans-serif', 54, 420); c.fillText(it.o, w / 2, 320); } });
    const p = new T.Mesh(new T.PlaneGeometry(.38, .38), new T.MeshBasicMaterial({ map: tx, transparent: true, opacity: .95, toneMapped: false })); p.position.set(.01, .52, .1); p.renderOrder = 3; g.add(p);
    return g;
  },
  auto(it, tex) {
    const g = base(it, .92, .13, .56), skin = P(it, carSkin(it, tex)), m = P(it), c = new T.Group(), blk = std('#101216', .55, .2);
    const ex = (pts, w, mat, bev, curve) => { const s = new T.Shape(); if (curve) { s.moveTo(...pts[0]); s.splineThru(pts.slice(1).map(p => V(...p))); } else pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); const e = new T.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 5, curveSegments: 40 }); e.translate(0, 0, -(w - bev * 2) / 2); return mesh(e, mat); };
    // Karosserie (vorne = +x)
    const body = new T.Shape(); body.moveTo(-.4, .06); body.lineTo(-.355, .06); body.absarc(-.255, .065, .088, Math.PI, 0, true); body.lineTo(.17, .05); body.absarc(.262, .065, .088, Math.PI, 0, true); body.lineTo(.43, .05); body.quadraticCurveTo(.45, .08, .42, .11); body.quadraticCurveTo(.3, .165, .14, .175); body.lineTo(-.2, .195); body.quadraticCurveTo(-.36, .2, -.42, .185); body.quadraticCurveTo(-.43, .1, -.4, .06);
    const bg = new T.ExtrudeGeometry(body, { depth: .31, bevelEnabled: true, bevelSize: .02, bevelThickness: .035, bevelSegments: 6, curveSegments: 32 }); bg.translate(0, 0, -.155); c.add(mesh(carUV(bg), skin));
    c.add(ex([[-.33, .19], [-.17, .265], [-.02, .29], [.05, .275], [.19, .17]], .27, new T.MeshPhysicalMaterial({ color: '#0b0d12', roughness: .08, metalness: .5, clearcoat: 1 }), .03));
    c.add(ex([[-.24, .255], [-.14, .29], [-.02, .306], [.04, .296], [-.02, .286], [-.16, .272]], .25, m, .012));
    c.add(ex([[.36, .035], [.47, .035], [.475, .048], [.36, .055]], .4, blk, .004)); c.add(ex([[-.44, .04], [.4, .04], [.4, .055], [-.44, .065]], .39, blk, .004));
    const wing = ex([[-.47, .325], [-.35, .335], [-.35, .345], [-.47, .345]], .4, blk, .004); c.add(wing);
    for (const s of [-1, 1]) { c.add(mesh(new T.BoxGeometry(.05, .13, .008), blk, -.39, .265, s * .1)); c.add(mesh(new T.BoxGeometry(.13, .06, .008), m, -.41, .33, s * .2)); const l = mesh(new T.SphereGeometry(.024, 16, 10), new T.MeshStandardMaterial({ color: '#fff', emissive: '#dfeaff', emissiveIntensity: 1.6 }), .405, .125, s * .135); l.scale.set(1.3, .6, 1); c.add(l); c.add(mesh(new T.BoxGeometry(.008, .016, .1), new T.MeshStandardMaterial({ color: '#f22', emissive: '#ff2a1a', emissiveIntensity: 1.8 }), -.441, .165, s * .11)); }
    for (const x of [-.255, .262]) for (const s of [-1, 1]) {
      const w = mesh(new T.CylinderGeometry(.076, .076, .07, 36), std('#141518', .85, 0), x, .076, s * .158); w.rotation.x = Math.PI / 2; c.add(w);
      const r = mesh(new T.CylinderGeometry(.052, .052, .073, 32), std('#3a3e46', .35, 1), x, .076, s * .158); r.rotation.x = Math.PI / 2; c.add(r); for (let i = 0; i < 5; i++) { const q = mesh(new T.BoxGeometry(.098, .012, .076), std('#d5dae0', .25, 1), x, .076, s * .1585); q.rotation.z = i * Math.PI / 5; c.add(q); }
    }
    c.scale.setScalar(.94); c.position.y = .137; c.rotation.y = -.5; g.add(c); return g;
  },
  reifen(it, tex) {
    const g = base(it, .54, .16, .42), w = new T.Group(), ru = std('#17181b', .82, 0), rim = std('#33373f', .32, 1), a = it.c;
    w.add(lathe([[.2, -.13], [.33, -.135], [.365, -.115], [.375, -.08], [.375, .08], [.365, .115], [.33, .135], [.2, .13]], ru, 80));
    for (const s of [-1, 1]) { const r = mesh(new T.RingGeometry(.292, .318, 72), new T.MeshStandardMaterial({ color: a, roughness: .5, side: T.DoubleSide }), 0, s * .1352); r.rotation.x = -s * Math.PI / 2; w.add(r); }
    w.add(lathe([[.21, -.12], [.2, .06], [.215, .125], [.2, .13], [.18, .06], [.18, -.12]], rim, 64));
    for (let i = 0; i < 10; i++) { const sp = mesh(new T.BoxGeometry(.165, .022, .026), rim, 0, .075); const h = new T.Group(); sp.position.x = .11; h.add(sp); h.rotation.y = i * Math.PI / 5; w.add(h); }
    w.add(mesh(new T.CylinderGeometry(.045, .05, .07, 24), std(a, .3, .8), 0, .085));
    w.rotation.x = Math.PI / 2; w.position.y = .55; const o = new T.Group(); o.add(w); o.rotation.y = -.5; g.add(o); return g;
  },
  stoppuhr(it, tex) {
    const g = base(it, .5, .16, .36), m = P(it), w = new T.Group();
    const b = lathe([[0, -.05], [.27, -.05], [.3, -.03], [.31, 0], [.3, .035], [.285, .05], [.27, .05], [.265, .035], [0, .035]], m, 80); b.rotation.x = Math.PI / 2; w.add(b);
    const tx = textTex(640, 640, (c, s) => {
      const r = s / 2; c.fillStyle = '#F4F2EA'; c.fillRect(0, 0, s, s); c.translate(r, r); c.fillStyle = '#17191d'; c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let i = 0; i < 60; i++) { c.save(); c.rotate(i * Math.PI / 30); c.fillRect(i % 5 ? -2 : -5, -r * .97, i % 5 ? 4 : 10, i % 5 ? 22 : 40); c.restore(); }
      c.font = '700 54px Rajdhani, sans-serif'; for (let i = 1; i <= 12; i++) { const a = i * Math.PI / 6; c.fillText(i * 5, Math.sin(a) * r * .73, -Math.cos(a) * r * .73); }
      c.fillStyle = '#17191d'; c.beginPath(); c.roundRect(-150, 40, 300, 96, 14); c.fill(); c.fillStyle = '#FFB020'; const z = it.x || '0:00,0'; fit(c, z, "700 $px 'JetBrains Mono', monospace", 74, 270); c.fillText(z, 0, 91);
      c.fillStyle = '#D8392B'; c.save(); c.rotate((parseFloat((z.split(':')[1] || '0').replace(',', '.')) || 0) * Math.PI / 30); c.beginPath(); c.moveTo(-7, 50); c.lineTo(7, 50); c.lineTo(3, -r * .82); c.lineTo(-3, -r * .82); c.fill(); c.restore(); c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill();
    });
    const f = new T.Mesh(new T.CircleGeometry(.265, 64), new T.MeshPhysicalMaterial({ map: tx, roughness: .4, clearcoat: 1, clearcoatRoughness: .03 })); f.position.z = .037; w.add(f);
    w.add(mesh(new T.CylinderGeometry(.03, .03, .08, 24), m, 0, .345)); w.add(mesh(new T.CylinderGeometry(.052, .052, .05, 28), m, 0, .4));
    for (const s of [-1, 1]) { const k = mesh(new T.CylinderGeometry(.028, .028, .07, 20), m, s * .225, .245); k.rotation.z = -s * .75; w.add(k); }
    w.position.set(0, .52, -.02); w.rotation.x = -.1; g.add(w); g.add(mesh(new T.CylinderGeometry(.03, .05, .1, 24), std('#2a2d33', .4, .8), 0, .2, -.02)); return g;
  },
  zitat(it, tex) {
    const g = new T.Group(), a = it.c, w = .8, h = .82, f = new T.Group();
    const map = textTex(800, 820, (c, cw, ch) => {
      c.fillStyle = '#F4EFE1'; c.fillRect(0, 0, cw, ch); c.fillStyle = a; c.fillRect(0, 0, cw, 26); c.fillStyle = '#1d1f24'; c.textAlign = 'center'; c.textBaseline = 'middle';
      const txt = it.n || it.t || '', wrap = (px) => { c.font = `700 ${px}px Caveat, cursive`; const L = ['']; txt.split(/\s+/).forEach(x => { const l = (L[L.length - 1] + ' ' + x).trim(); if (L[L.length - 1] && c.measureText(l).width > cw * .86) L.push(x); else L[L.length - 1] = l; }); return L; };
      let px = 130, L = wrap(px); while ((L.length * px * .95 > ch * .72 || L.some(l => c.measureText(l).width > cw * .9)) && px > 40) { px -= 5; L = wrap(px); }
      L.forEach((l, i) => c.fillText(l, cw / 2, ch * .47 + (i - (L.length - 1) / 2) * px * .95));
      c.fillStyle = '#6b6658'; c.font = '600 34px Inter, sans-serif'; c.fillText([it.o, fmtDate(it.d)].filter(Boolean).join(' · '), cw / 2, ch * .92);
    });
    f.add(mesh(new T.BoxGeometry(w, h, .02), std('#e6dfcb', .9, 0), 0, 0, -.012));
    const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map, roughness: .85, emissive: '#fff', emissiveMap: map, emissiveIntensity: .12 })); f.add(p);
    f.position.set(0, h / 2 + .06, 0); f.rotation.x = -.14; g.add(f);
    g.add(mesh(new T.BoxGeometry(.6, .07, .2), new T.MeshPhysicalMaterial({ color: '#15171b', roughness: .3, clearcoat: 1 }), 0, .035, .03)); g.add(mesh(new T.BoxGeometry(.62, .012, .21), std('#F2B632', .3, 1), 0, .074, .03)); return g;
  },
  bild(it, tex) {
    const g = new T.Group(), wide = !tex || tex.image.width >= tex.image.height * .95, ar = tex ? tex.image.width / tex.image.height : 1.4;
    const w = wide ? .82 : .84 * Math.max(ar, .55), h = wide ? .82 / Math.min(ar, 1.8) : .84, m = P(it), f = new T.Group(), b = .045;
    for (const [bw, bh, x, y] of [[w + b * 2, b, 0, h / 2 + b / 2], [w + b * 2, b, 0, -h / 2 - b / 2], [b, h, -w / 2 - b / 2, 0], [b, h, w / 2 + b / 2, 0]]) f.add(mesh(new T.BoxGeometry(bw, bh, .05), m, x, y));
    f.add(mesh(new T.BoxGeometry(w, h, .02), std('#15171b', .7, 0), 0, 0, -.015));
    const map = tex || textTex(840, 600, (c, cw, ch) => { c.fillStyle = '#1B1E24'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#E9E7E1'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, it.t || '', '700 $px Rajdhani, sans-serif', 110, cw * .86); c.fillText(it.t || '', cw / 2, ch * .46); c.fillStyle = '#FFB020'; c.font = "500 40px 'JetBrains Mono', monospace"; c.fillText(fmtDate(it.d), cw / 2, ch * .66); });
    const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map, roughness: .5, emissive: '#fff', emissiveMap: map, emissiveIntensity: .28 })); p.position.z = .004; f.add(p);
    f.position.set(0, h / 2 + b + .012, 0); f.rotation.x = -.12; g.add(f);
    const leg = mesh(new T.BoxGeometry(.12, h * .8, .012), std('#15171b', .7, 0), 0, h * .38, -.14); leg.rotation.x = .25; g.add(leg); return g;
  },
};


// --- Beklebung: Muster, Nummer und eigenes Bild auf Helm, Auto, Dose ... ---
export const PATTERNS = ['Uni', 'Streifen', 'Schwung', 'Splitter', 'Karo', 'Verlauf', 'Camo', 'Waben'];
const rand = (seed) => { let r = seed; return () => (r = (r * 16807) % 2147483647) / 2147483647; };
const mix = (a, b, t) => '#' + new T.Color(a).lerp(new T.Color(b), t).getHexString();
const light = (hex) => { const c = new T.Color(hex); return c.r * .3 + c.g * .6 + c.b * .1; };
function pattern(g, w, h, it) { // vorne = links
  const { c, c2 } = it, hi = light(c2) > .5 ? '#111318' : '#f4f2ec', poly = (pts, col) => { g.fillStyle = col; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](p[0] * w, p[1] * h)); g.fill(); }, r = rand(77);
  g.fillStyle = c; g.fillRect(0, 0, w, h);
  if (it.p === 1) { g.fillStyle = c2; g.fillRect(0, h * .36, w, h * .11); g.fillRect(0, h * .53, w, h * .11); g.fillStyle = mix(c, c2, .5); g.fillRect(0, h * .49, w, h * .02); }
  if (it.p === 2) {
    const sw = (y, t, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, h * (y + .1)); g.bezierCurveTo(w * .35, h * (y + .22), w * .5, h * (y - .1), w, h * (y - .42)); g.lineTo(w, h * (y - .42 + t)); g.bezierCurveTo(w * .55, h * (y + t * .5), w * .4, h * (y + .3 + t * .3), 0, h * (y + .1 + t * .3)); g.fill(); };
    sw(.62, .5, c2); sw(.52, .07, hi); sw(1.02, .08, mix(c, c2, .5));
  }
  if (it.p === 3) {
    poly([[.12, 1], [.42, .5], [.3, .47], [.78, .05], [.62, .4], [.76, .42], [.36, 1]], c2); poly([[.42, 1], [.72, .56], [.64, .54], [1, .12], [1, .6], [.7, 1]], mix(c2, '#000000', .35)); poly([[.05, .72], [.3, .4], [.24, .38], [.5, .1], [.36, .42], [.42, .44]], hi);
    for (let i = 0; i < 16; i++) { const x = .1 + r() * .85, y = r(), l = .04 + r() * .1; poly([[x, y], [x + l, y - l * 1.1], [x + l * .5, y + l * .25]], [c2, hi, mix(c, c2, .5)][i % 3]); }
  }
  if (it.p === 4) { const n = 9, s = h / n; for (let x = 0; x * s < w; x++) for (let y = 0; y < n; y++) if ((x + y) % 2) { const k = Math.min(1, Math.max(0, x * s / w * 1.5 - .25)); const q = s * k; g.fillStyle = c2; g.fillRect(x * s + (s - q) / 2, y * s + (s - q) / 2, q + .5, q + .5); } }
  if (it.p === 5) { const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(.12, c); q.addColorStop(.88, c2); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  if (it.p === 6) for (let i = 0; i < 42; i++) { const x = r() * w, y = r() * h, s = h * (.07 + r() * .1); g.fillStyle = [c2, mix(c, c2, .5), mix(c, '#000000', .4)][i % 3]; g.beginPath(); for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283, q = s * (.6 + r() * .8); g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q * 1.5, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
  if (it.p === 7) { const s = h / 8; for (let y = -1; y < 10; y++) for (let x = -1; x * s * 1.5 < w + s; x++) { const cx = x * s * 1.5, cy = (y + (x % 2 ? .5 : 0)) * s * .92 * 1.88 / 1.0; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * s * .88, cy + Math.sin(a) * s * .88); } g.closePath(); g.fillStyle = (x * 7 + y * 13) % 5 ? mix(c, c2, .22) : mix(c, c2, .5); g.fill(); g.strokeStyle = c2; g.lineWidth = s * .13; g.stroke(); } }
}
function picture(g, tex, cx, cy, w, h) { const i = tex.image, k = Math.min(w / i.width, h / i.height); g.drawImage(i, cx - i.width * k / 2, cy - i.height * k / 2, i.width * k, i.height * k); }
function number(g, it, cx, cy, s) { // Startnummer auf Feld
  if (!it.k) return; const dark = light(it.c) > .5; g.save(); g.translate(cx, cy); g.fillStyle = dark ? '#111318' : '#f4f2ec'; g.beginPath(); g.roundRect(-s * .62, -s * .5, s * 1.24, s, s * .16); g.fill();
  g.fillStyle = dark ? '#f4f2ec' : '#111318'; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, it.k, 'italic 700 $px Rajdhani, sans-serif', s * .98, s * 1.1); g.fillText(it.k, 0, s * .05); g.restore();
}
// areas: [x, y, w, h, gespiegelt] in Anteilen der Textur
const skinTex = (it, w, h, areas, decals) => textTex(w, h, (g) => {
  for (const [x, y, aw, ah, flip] of areas) { g.save(); g.beginPath(); g.rect(x * w, y * h, aw * w, ah * h); g.clip(); g.translate((flip ? x + aw : x) * w, y * h); if (flip) g.scale(-1, 1); pattern(g, aw * w, ah * h, it); g.restore(); }
  decals?.(g, w, h);
});
// Auto: Textur unten/mitte = Seiten, oben = Draufsicht (vorne +x)
const CX = .48, CY = .36, CZ = .24;
function carUV(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(), side = Math.abs(n.z) > .62;
    [a, b, c].forEach((v, k) => { const u = (v.x + CX) / (2 * CX), f = side ? (n.z > 0 ? 0 : 1) : 2, t = side ? v.y / CY : (v.z + CZ) / (2 * CZ); uv[(i + k) * 2] = f === 1 ? 1 - u : u; uv[(i + k) * 2 + 1] = (f + Math.min(.995, Math.max(.005, f === 2 ? 1 - t : t))) / 3; });
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2)); return g;
}
const carSkin = (it, tex, nx = .5, ny = .36) => skinTex(it, 1024, 1536, [[0, 2 / 3, 1, 1 / 3, true], [0, 1 / 3, 1, 1 / 3, false], [0, 0, 1, 1 / 3, true]], (g, w, h) => {
  const H = h / 3; for (const [i, x] of [[2, nx], [1, 1 - nx]]) { const y = H * i + H * (1 - ny); if (tex) picture(g, tex, w * x, y, w * .24, H * .34); else number(g, it, w * x, y, H * .27); }
  g.save(); g.translate(w * .8, H * .5); g.rotate(Math.PI / 2); if (tex && it.k) number(g, it, 0, 0, H * .3); else if (tex) picture(g, tex, 0, 0, H * .5, w * .16); else number(g, it, 0, 0, H * .3); g.restore();
});

const black = () => new T.MeshPhysicalMaterial({ color: '#101216', roughness: .5, metalness: .2, clearcoat: .4 });
const glow = (c, i = 1.8) => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: i });
const rot = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
const extr = (shape, depth, bev = .01, seg = 3) => { const e = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: seg, curveSegments: 32 }); e.translate(0, 0, -depth / 2); return e; };
const poly = (pts) => { const s = new T.Shape(); pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); s.closePath(); return s; };
const tube = (pts, r, m, closed, seg = 60) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p)), closed), seg, r, 12, closed), m);
const rrect = (w, h, r) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
const label = (w, h, draw, o = {}) => new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: textTex(Math.round(w * 1000), Math.round(h * 1000), draw), roughness: .5, transparent: true, ...o }));
const word = (g, txt, x, y, size, max, col, font = '700 $px Rajdhani, sans-serif') => { g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; fit(g, txt, font, size, max); g.fillText(txt, x, y); };

// Helmschale: az 0 = vorne, el = Höhe; alle Anbauteile sind Flicken auf dieser Form
function shell(az, el, off = 0, out = new T.Vector3()) {
  const ce = Math.cos(el), dx = Math.sin(az) * ce, dy = Math.sin(el), dz = Math.cos(az) * ce, fr = Math.max(0, Math.cos(az)), low = Math.min(1, Math.max(0, -el / .7));
  let x = dx * .25 * (1 - .13 * low * low), y = dy * .295, z = dz * (dz > 0 ? .3 : .325) * (1 + .3 * low * fr * fr - .1 * low * (1 - fr));
  if (y < -.225) y = -.225 - (-.225 - y) * .12; return out.set(x + dx * off, y + dy * off, z + dz * off);
}
function patch(a0, a1, e0, e1, nu, nv, off, mat) {
  const pos = [], uv = [], idx = [], v = new T.Vector3(), F = (q, t) => typeof q === 'function' ? q(t) : q;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, w = j / nv, az = lerp(a0, a1, u), lo = F(e0, u), hi = F(e1, u), el = lerp(lo, hi, w); shell(az, el, typeof off === 'function' ? off(u, w) : off, v); pos.push(v.x, v.y, v.z); uv.push(u, w); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; idx.push(a, b, c, b, c + 1, c); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return mesh(g, mat);
}
const bump = (h, k = 6) => (u, v) => -.006 + (h + .006) * Math.min(1, k * Math.min(u, 1 - u, v, 1 - v));

// Umriss einer Bildmaske (größte Fläche) als Form in 0..1
function cutout(tex) {
  const im = tex.image, W = im.width, H = im.height, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
  const id = g.getImageData(0, 0, W, H), d = id.data; let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 60) clear++;
  if (clear < W * H * .02) { // kein durchsichtiger Hintergrund: einfarbigen Rand entfernen
    const at = (x, y) => (y * W + x) * 4, q = [at(1, 1), at(W - 2, 1), at(1, H - 2), at(W - 2, H - 2)], diff = (a, r, g2, b) => Math.abs(d[a] - r) + Math.abs(d[a + 1] - g2) + Math.abs(d[a + 2] - b), [r, g2, b] = [d[q[0]], d[q[0] + 1], d[q[0] + 2]];
    if (q.every(a => diff(a, r, g2, b) < 40)) {
      const st = [], seen = new Uint8Array(W * H), push = (x, y) => { const i = y * W + x; if (x < 0 || y < 0 || x >= W || y >= H || seen[i]) return; seen[i] = 1; if (diff(i * 4, r, g2, b) < 70) { d[i * 4 + 3] = 0; st.push(x, y); } };
      for (let x = 0; x < W; x++) { push(x, 0); push(x, H - 1); } for (let y = 0; y < H; y++) { push(0, y); push(W - 1, y); }
      while (st.length) { const y = st.pop(), x = st.pop(); push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
      g.putImageData(id, 0, 0); clear = 1; for (let i = 3; i < d.length; i += 4) if (!d[i]) clear++;
    }
  }
  const map = new T.CanvasTexture(c); map.colorSpace = T.SRGBColorSpace; map.anisotropy = 8;
  if (clear < W * H * .02 || clear > W * H * .985) return { map, pts: null, ar: W / H };
  const k = 110 / Math.max(W, H), w = Math.ceil(W * k) + 10, h = Math.ceil(H * k) + 10, m = new Uint8Array(w * h);
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (d[(y * W + x) * 4 + 3] > 60) { const X = Math.floor(x * k) + 5, Y = Math.floor(y * k) + 5; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) if (a * a + b * b < 11) m[(Y + b) * w + X + a] = 1; }
  // größte zusammenhängende Fläche
  const lab = new Int32Array(w * h); let best = 0, bn = 0, n = 0, start = 0;
  for (let i = 0; i < m.length; i++) if (m[i] && !lab[i]) { n++; const st = [i]; lab[i] = n; let cnt = 0; while (st.length) { const p = st.pop(); cnt++; for (const o of [1, -1, w, -w]) if (m[p + o] && !lab[p + o]) { lab[p + o] = n; st.push(p + o); } } if (cnt > bn) { bn = cnt; best = n; start = i; } }
  const on = (x, y) => x >= 0 && y >= 0 && x < w && y < h && lab[y * w + x] === best, N = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  let x = start % w, y = (start / w) | 0, dir = 0; const sx = x, sy = y, path = [];
  do { path.push([x, y]); let f = 0; for (let i = 0; i < 8; i++) { const t = (dir + 6 + i) % 8; if (on(x + N[t][0], y + N[t][1])) { x += N[t][0]; y += N[t][1]; dir = t; f = 1; break; } } if (!f) break; } while ((x !== sx || y !== sy) && path.length < 4000);
  let p = path.filter((_, i) => i % 3 === 0); for (let q = 0; q < 2; q++) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]]; });
  return { map, ar: W / H, pts: p.map(([a, b]) => [(a - 4.5) / (W * k), 1 - (b - 4.5) / (H * k)]) };
}

Object.assign(build, {
  helm(it, tex) {
    const g = base(it, .52, .14, .5), h = new T.Group(), blk = black(), sec = Q(it), W = 2048, H = 1024, X = (az) => (az / (2 * Math.PI) + .5) * W, Y = (el) => (.5 - el / Math.PI) * H;
    const map = skinTex(it, W, H, [[.5, 0, .5, 1, false], [0, 0, .5, 1, true]], (c) => { for (const s of [-1, 1]) if (tex) picture(c, tex, X(s * 1.95), Y(.02), 210, 210); else number(c, it, X(s * 1.95), Y(.0), 190); if (tex) number(c, it, X(0), Y(.72), 120); });
    const skin = P(it, map), sh = patch(-Math.PI, Math.PI, -1.35, Math.PI / 2, 128, 80, 0, skin), uv = sh.geometry.attributes.uv, nn = sh.geometry.attributes.normal;
    for (let j = 0; j <= 80; j++) for (let i = 0; i <= 128; i++) uv.setY(j * 129 + i, (lerp(-1.35, Math.PI / 2, j / 80) / Math.PI) + .5);
    for (let j = 0; j <= 80; j++) { const a = j * 129, b = a + 128, v = new T.Vector3(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize(); nn.setXYZ(a, v.x, v.y, v.z); nn.setXYZ(b, v.x, v.y, v.z); }
    h.add(sh);
    // Visier: Dichtung, verspiegelte Scheibe, Blendstreifen mit Titel
    const lo = (e) => (u) => { const q = Math.abs(u * 2 - 1); return -.3 + e + .2 * q ** 3; }, hi = (e) => (u) => { const q = Math.abs(u * 2 - 1); return .38 - e - .16 * q ** 3; };
    h.add(patch(-1.36, 1.36, lo(-.035), hi(-.035), 64, 14, bump(.007, 14), blk));
    h.add(patch(-1.28, 1.28, lo(.01), hi(.01), 72, 18, bump(.016, 16), new T.MeshPhysicalMaterial({ color: mix(it.c2, '#0a0c12', .72), roughness: .04, metalness: .95, clearcoat: 1, iridescence: 1, iridescenceIOR: 2.1, iridescenceThicknessRange: [180, 420], envMapIntensity: 1.7 })));
    const st = patch(-.98, .98, (u) => .2 - .06 * Math.abs(u * 2 - 1) ** 3, (u) => .355 - .1 * Math.abs(u * 2 - 1) ** 3, 48, 4, .0185, new T.MeshPhysicalMaterial({ map: textTex(1400, 110, (c, w, q) => { c.fillStyle = it.c2; c.fillRect(0, 0, w, q); word(c, (it.t || 'Slow Car Club').toUpperCase(), w / 2, q * .56, q * .86, w * .62, light(it.c2) > .5 ? '#111318' : '#f4f2ec', 'italic 700 $px Rajdhani, sans-serif'); }), roughness: .4, clearcoat: 1 })); h.add(st);
    // Kinn: Mundöffnung mit Lamellen, seitliche Einlässe, Kanten
    h.add(patch(-.42, .42, (u) => -.72 + .05 * Math.abs(u * 2 - 1), (u) => -.47 - .05 * Math.abs(u * 2 - 1), 24, 8, bump(.004, 9), blk));
    for (const e of [-.665, -.6, -.535]) h.add(patch(-.36, .36, e, e + .024, 20, 4, bump(.018, 5), sec));
    for (const s of [-1, 1]) {
      const P2 = (a, b, c, d, nu, nv, off, m) => { const o = patch(s > 0 ? a : -b, s > 0 ? b : -a, s > 0 ? c : (u) => (typeof c === 'function' ? c(1 - u) : c), s > 0 ? d : (u) => (typeof d === 'function' ? d(1 - u) : d), nu, nv, s > 0 ? off : (u, v) => off(1 - u, v), m); h.add(o); return o; };
      P2(.55, .98, (u) => -.68 + .1 * u, (u) => -.5 + .16 * u, 16, 6, bump(.004, 8), blk); P2(.62, .9, (u) => -.6 + .1 * u, (u) => -.57 + .1 * u, 12, 4, bump(.02, 5), sec);
      P2(.5, 2.35, (u) => -.8 + .42 * u, (u) => -.74 + .46 * u, 40, 6, bump(.02, 7), sec); // Kante Wange nach hinten
      P2(.16, .5, .64, 1.02, 16, 14, (u, v) => -.006 + .032 * Math.sin(Math.PI * u) ** .6 * Math.min(1, v * 9) * (1 - v) ** .7, skin.clone()).material = P(it); P2(.215, .445, .635, .69, 10, 4, bump(.021, 3), blk); // Lufteinlass oben
      P2(2.62, 2.95, -.42, -.3, 10, 6, bump(.006, 5), blk);
      const pv = shell(s * 1.36, .03, .012), piv = mesh(new T.CylinderGeometry(.036, .042, .022, 6), sec); piv.position.copy(pv); piv.lookAt(pv.clone().multiplyScalar(3)); piv.rotateX(Math.PI / 2); h.add(piv); const bo = mesh(new T.CylinderGeometry(.015, .015, .032, 20), std('#d5dae0', .25, 1)); bo.position.copy(pv); bo.quaternion.copy(piv.quaternion); h.add(bo);
      const hp = shell(s * 2.3, -.42, .008), hn = mesh(new T.CylinderGeometry(.013, .018, .03, 16), std('#d5dae0', .25, 1)); hn.position.copy(hp); hn.quaternion.copy(piv.quaternion); h.add(hn);
    }
    // Spoiler hinten, Finne, Diffusor
    h.add(patch(Math.PI - 1.0, Math.PI + 1.0, .3, (u) => .82 - .1 * Math.abs(u * 2 - 1), 40, 20, (u, v) => -.006 + .1 * Math.sin(Math.PI * u) ** .55 * (v < .28 ? v / .28 : (1 - v) / .72) ** 1.15, blk)); h.add(patch(Math.PI - .86, Math.PI + .86, .425, .455, 40, 4, (u, v) => .012 + .094 * Math.sin(Math.PI * (.07 + u * .86)) ** .55 + .004 * Math.sin(Math.PI * v), sec));
    h.add(patch(Math.PI - .5, Math.PI + .5, -.66, -.42, 24, 8, bump(.01, 7), blk)); for (const a of [-.3, -.1, .1, .3]) h.add(patch(Math.PI + a - .02, Math.PI + a + .02, -.64, -.44, 4, 8, bump(.032, 3), sec));
    const rim = []; for (let i = 0; i < 40; i++) { const v = shell(i / 40 * 2 * Math.PI, -1.02); rim.push([v.x, v.y, v.z]); } h.add(tube(rim, .014, blk, true, 120)); h.scale.setScalar(1.12);
    h.position.y = .42; h.rotation.y = -.55; g.add(h); return g;
  },
  prototyp(it, tex) {
    const g = base(it, .98, .13, .56), c = new T.Group(), skin = P(it, carSkin(it, tex, .33, .25)), m = P(it), blk = black(), cf = paint('#1b1d22', 3), sec = Q(it), add = (geo, mat = skin) => c.add(mesh(mat === skin ? carUV(geo) : geo, mat));
    const fl = new T.Shape(); fl.moveTo(-.46, -.2); fl.lineTo(.36, -.2); fl.quadraticCurveTo(.48, -.17, .48, 0); fl.quadraticCurveTo(.48, .17, .36, .2); fl.lineTo(-.46, .2); const fg = extr(fl, .012, .004); fg.rotateX(-Math.PI / 2); fg.translate(0, .035, 0); add(fg, cf);
    const tub = new T.Shape(); tub.moveTo(-.44, .05); tub.lineTo(.4, .05); tub.quadraticCurveTo(.47, .06, .45, .085); tub.quadraticCurveTo(.3, .13, .16, .15); tub.lineTo(-.2, .165); tub.lineTo(-.45, .15); tub.closePath(); add(extr(tub, .16, .02, 5));
    for (const s of [-1, 1]) { // Radhäuser
      const f = new T.Shape(); f.moveTo(.13, .05); f.lineTo(.175, .05); f.absarc(.26, .07, .088, Math.PI, 0, true); f.lineTo(.43, .05); f.quadraticCurveTo(.47, .09, .4, .15); f.quadraticCurveTo(.3, .215, .2, .19); f.quadraticCurveTo(.13, .15, .08, .1); f.closePath(); const a = extr(f, .055, .018, 5); a.translate(0, 0, s * .15); add(a);
      const r = new T.Shape(); r.moveTo(-.46, .06); r.lineTo(-.37, .05); r.absarc(-.28, .07, .092, Math.PI, 0, true); r.lineTo(-.02, .05); r.quadraticCurveTo(.04, .08, -.02, .12); r.quadraticCurveTo(-.15, .2, -.28, .2); r.quadraticCurveTo(-.4, .2, -.47, .165); r.closePath(); const b = extr(r, .055, .018, 5); b.translate(0, 0, s * .15); add(b);
      for (let k = 0; k < 3; k++) { const l = mesh(new T.BoxGeometry(.05, .009, .016), glow('#eef4ff', 2.2), .425 - k * .02, .115 + k * .018, s * (.135 + k * .012)); l.rotation.z = -.6; c.add(l); } c.add(mesh(new T.BoxGeometry(.008, .05, .016), glow('#ff2a1a'), -.49, .135, s * .165));
      c.add(mesh(new T.BoxGeometry(.13, .1, .008), m, -.44, .265, s * .19)); const mi = mesh(new T.BoxGeometry(.02, .02, .045), sec, .14, .24, s * .15); c.add(mi); const du = mesh(new T.BoxGeometry(.09, .035, .008), cf, .43, .06, s * .175); c.add(du);
      for (const x of [-.28, .26]) { const w = rot(mesh(new T.CylinderGeometry(.078, .078, .07, 40), std('#141518', .85, 0), x, .078, s * .155), Math.PI / 2); c.add(w); const q = rot(mesh(new T.CylinderGeometry(.054, .054, .073, 32), sec, x, .078, s * .155), Math.PI / 2); c.add(q); c.add(rot(mesh(new T.TorusGeometry(.04, .004, 8, 32), std('#d5dae0', .25, 1), x, .078, s * .193))); }
    }
    const cab = new T.SphereGeometry(1, 40, 24); cab.scale(.2, .125, .105); cab.translate(.02, .165, 0); add(cab, new T.MeshPhysicalMaterial({ color: '#0a0c11', roughness: .05, metalness: .6, clearcoat: 1, envMapIntensity: 1.5 }));
    const roof = new T.SphereGeometry(1, 40, 20, 0, 6.283, 0, .8); roof.scale(.205, .13, .1); roof.translate(-.012, .167, 0); add(roof);
    const fin = poly([[-.02, .27], [-.12, .285], [-.45, .275], [-.46, .15], [-.2, .15]]); add(extr(fin, .006, .004)); const sc = mesh(new T.BoxGeometry(.05, .035, .05), blk, -.02, .3, 0); c.add(sc);
    const wi = extr(poly([[-.5, .3], [-.39, .308], [-.39, .318], [-.5, .322]]), .37, .003); add(wi, cf); add(extr(poly([[-.515, .325], [-.47, .327], [-.47, .334], [-.515, .345]]), .37, .002), sec);
    c.position.y = .137; c.rotation.y = -.5; c.scale.setScalar(.95); g.add(c); return g;
  },
  lenkrad(it) {
    const g = base(it, .54, .14, .34), m = P(it), blk = black(), sec = Q(it), w = new T.Group();
    const s = rrect(.5, .3, .07), gr = (a) => { const o = new T.Path(); o.moveTo(a * .135, -.085); o.lineTo(a * .2, -.06); o.lineTo(a * .2, .07); o.lineTo(a * .15, .09); o.closePath(); return o; }; s.holes.push(gr(1), gr(-1)); w.add(mesh(extr(s, .025, .01, 4), m));
    for (const a of [-1, 1]) { w.add(tube([[a * .2, .155, 0], [a * .262, .13, .01], [a * .272, .03, .015], [a * .258, -.07, .015], [a * .235, -.16, .01], [a * .17, -.17, 0]], .03, std('#1b1c20', .95, 0))); w.add(tube([[a * .273, .06, .015], [a * .268, .0, .016]], .0312, sec, false, 10)); w.add(mesh(new T.BoxGeometry(.11, .07, .008), std('#d5dae0', .3, 1), a * .16, .05, -.05)); }
    const l = label(.2, .115, (c, cw, ch) => { c.fillStyle = '#05070b'; c.fillRect(0, 0, cw, ch); word(c, it.x || 'P1', cw / 2, ch * .52, ch * .62, cw * .9, it.c2); c.fillStyle = '#22c55e'; for (let i = 0; i < 8; i++) { c.fillStyle = i < 4 ? '#22c55e' : i < 6 ? '#FFB020' : '#ff2a1a'; c.fillRect(10 + i * (cw - 20) / 8, 6, (cw - 20) / 8 - 5, 10); } }, { emissive: '#fff', emissiveIntensity: .9 }); l.material.emissiveMap = l.material.map; l.position.set(0, .06, .026); w.add(mesh(extr(rrect(.225, .14, .012), .01, .004), blk, 0, .06, .016)); w.add(l);
    const cols = ['#ff2a1a', '#22c55e', '#2C6BD6', '#FFB020', '#f4f2ec', '#A78BFA']; [[-.1, -.05], [.1, -.05], [-.105, .13], [.105, .13], [-.055, -.1], [.055, -.1]].forEach(([x, y], i) => w.add(rot(mesh(new T.CylinderGeometry(.013, .015, .02, 20), glow(cols[i], .5), x, y, .03), Math.PI / 2)));
    for (const x of [-.045, 0, .045]) { const k = rot(mesh(new T.CylinderGeometry(.017, .02, .026, 10), sec, x, -.045, .034), Math.PI / 2); w.add(k); }
    w.scale.setScalar(1.45); w.position.set(0, .56, .02); w.rotation.set(-.12, -.32, 0); g.add(w); g.add(rot(mesh(new T.CylinderGeometry(.03, .04, .4, 24), std('#2a2d33', .4, .8), 0, .32, -.08), .18)); return g;
  },
  felge(it) {
    const g = base(it, .54, .16, .42), w = new T.Group(), m = P(it), o = new T.Group();
    w.add(lathe([[.33, -.13], [.36, -.13], [.365, -.115], [.33, -.1], [.32, .02], [.33, .1], [.365, .115], [.36, .13], [.335, .13], [.31, .1], [.3, .02], [.31, -.1], [.33, -.13]], m, 90));
    for (let i = 0; i < 10; i++) for (const s of [-1, 1]) { const a = i * Math.PI / 5 + s * .1, b = i * Math.PI / 5; w.add(tube([[Math.cos(b) * .06, .085, Math.sin(b) * .06], [Math.cos(a) * .18, .075, Math.sin(a) * .18], [Math.cos(a) * .315, .1, Math.sin(a) * .315]], .012, m, false, 16)); }
    w.add(mesh(new T.CylinderGeometry(.075, .085, .06, 40), m, 0, .08)); w.add(mesh(new T.CylinderGeometry(.035, .042, .06, 6), std('#E3241B', .3, .8), 0, .115)); for (let i = 0; i < 5; i++) w.add(mesh(new T.CylinderGeometry(.007, .007, .03, 12), std('#15171b', .5, .5), Math.cos(i * 1.2566) * .057, .1, Math.sin(i * 1.2566) * .057));
    w.rotation.x = Math.PI / 2; w.position.y = .54; o.add(w); o.rotation.y = -.5; g.add(o); return g;
  },
  bremse(it) {
    const g = base(it, .54, .16, .4), o = new T.Group(), w = new T.Group(), st = std('#9aa1ab', .32, 1), hot = new T.MeshStandardMaterial({ color: '#8b8f97', roughness: .38, metalness: 1, emissive: '#ff4a12', emissiveIntensity: .12 });
    const d = new T.Shape(); d.absarc(0, 0, .36, 0, Math.PI * 2); const hole = (r, x, y) => { const p = new T.Path(); p.absarc(x, y, r, 0, Math.PI * 2); d.holes.push(p); }; hole(.17, 0, 0); for (let i = 0; i < 24; i++) for (const [r, q] of [[.215, 0], [.262, .08], [.31, .16]]) hole(.0095, Math.cos(i * .2618 + q) * r, Math.sin(i * .2618 + q) * r);
    for (const z of [-.028, .028]) w.add(mesh(extr(d, .012, .002, 1), hot, 0, 0, z)); for (let i = 0; i < 36; i++) { const v = mesh(new T.BoxGeometry(.15, .007, .044), st, Math.cos(i * .1745) * .27, Math.sin(i * .1745) * .27); v.rotation.z = i * .1745 + .3; w.add(v); }
    const b = new T.Shape(); b.absarc(0, 0, .185, 0, Math.PI * 2); const bh = new T.Path(); bh.absarc(0, 0, .06, 0, Math.PI * 2); b.holes.push(bh); w.add(mesh(extr(b, .03, .006), std('#23262c', .35, .8), 0, 0, .03)); for (let i = 0; i < 8; i++) w.add(rot(mesh(new T.CylinderGeometry(.012, .012, .02, 6), std('#d5dae0', .25, 1), Math.cos(i * .785) * .13, Math.sin(i * .785) * .13, .056), Math.PI / 2));
    const k = new T.Shape(); k.absarc(0, 0, .4, .0, 1.25); k.absarc(0, 0, .225, 1.25, .0, true); k.closePath(); w.add(mesh(extr(k, .15, .018, 5), P(it)));
    const t = label(.3, .08, (c, cw, ch) => word(c, (it.x || it.t || 'SCC').toUpperCase(), cw / 2, ch * .55, ch * .95, cw * .95, light(it.c) > .5 ? '#111318' : '#f4f2ec', 'italic 700 $px Rajdhani, sans-serif')); t.position.set(Math.cos(.625) * .31, Math.sin(.625) * .31, .097); t.rotation.z = .625 - Math.PI / 2; w.add(t);
    w.position.y = .55; o.add(w); o.rotation.y = -.45; g.add(o); return g;
  },
  kolben(it) {
    const g = base(it, .46, .16, .4), m = P(it), o = new T.Group(), dk = std('#2a2d33', .4, .8);
    o.add(lathe([[0, .3], [.17, .3], [.2, .31], [.2, .275], [.188, .273], [.188, .258], [.2, .256], [.2, .235], [.188, .233], [.188, .218], [.2, .216], [.2, .195], [.188, .193], [.188, .175], [.2, .173], [.2, .05], [.185, .05], [.185, .15], [0, .15]], m, 72)); for (const y of [.265, .225, .184]) o.add(rot(mesh(new T.TorusGeometry(.194, .006, 8, 64), dk, 0, y), Math.PI / 2)); o.add(rot(mesh(new T.CylinderGeometry(.045, .045, .37, 32), std('#d5dae0', .2, 1), 0, .11), Math.PI / 2));
    const r = new T.Shape(); r.moveTo(-.035, .07); r.lineTo(-.055, -.28); r.lineTo(.055, -.28); r.lineTo(.035, .07); o.add(mesh(extr(r, .04, .01), m)); const rg = (R2, r2, y) => { const s = new T.Shape(); s.absarc(0, 0, R2, 0, Math.PI * 2); const p = new T.Path(); p.absarc(0, 0, r2, 0, Math.PI * 2); s.holes.push(p); return mesh(extr(s, .06, .008), m, 0, y); }; o.add(rg(.065, .045, .11), rg(.115, .075, -.34)); for (const s of [-1, 1]) o.add(mesh(new T.CylinderGeometry(.014, .014, .09, 6), dk, s * .105, -.35));
    o.position.y = .64; o.rotation.set(0, .55, .16); g.add(o); return g;
  },
  headset(it) {
    const g = base(it, .5, .14, .38), m = P(it), sec = Q(it), blk = std('#17181c', .9, 0), o = new T.Group(), arc = (r, y0) => Array.from({ length: 13 }, (_, i) => { const a = Math.PI * i / 12; return [Math.cos(a) * r, y0 + Math.sin(a) * r * 1.12, 0]; });
    for (const z of [-.03, .03]) o.add(tube(arc(.245, .05).map(p => [p[0], p[1], z]), .011, m)); const pad = tube(arc(.215, .07).slice(3, 10), .035, blk); o.add(pad);
    for (const s of [-1, 1]) { const c = new T.Group(); c.add(rot(mesh(new T.CapsuleGeometry(.088, .05, 12, 32), blk, -.03, 0), 0, 0, 0)); const sh = mesh(new T.CapsuleGeometry(.09, .06, 12, 40), m, .03, 0); sh.scale.set(.62, 1, 1.02); c.add(sh); const e = mesh(new T.CapsuleGeometry(.052, .05, 10, 32), sec, .064, 0); e.scale.x = .5; c.add(e); c.scale.x = s; c.position.set(s * .235, .0, 0); o.add(c); }
    o.add(tube([[-.28, -.03, .06], [-.27, -.12, .16], [-.17, -.17, .26], [-.05, -.165, .3]], .008, std('#d5dae0', .3, 1), false, 30)); const mic = mesh(new T.CapsuleGeometry(.024, .035, 8, 20), blk, -.03, -.163, .302); mic.rotation.z = Math.PI / 2; o.add(mic); o.add(rot(mesh(new T.TorusGeometry(.025, .005, 8, 24), sec, -.055, -.163, .302), 0, Math.PI / 2));
    o.scale.setScalar(1.25); o.position.y = .56; o.rotation.y = .5; g.add(o); g.add(mesh(new T.CylinderGeometry(.022, .03, .68, 24), std('#2a2d33', .4, .8), 0, .47)); const top = mesh(new T.CapsuleGeometry(.03, .1, 8, 20), std('#2a2d33', .4, .8), 0, .85); top.rotation.set(0, .5, Math.PI / 2); g.add(top); return g;
  },
  tafel(it) {
    const g = new T.Group(), m = P(it), w = .66, h = .82, o = new T.Group(), led = it.c2;
    o.add(mesh(new T.BoxGeometry(w, h, .03), std('#0c0d10', .7, .1))); for (const s of [-1, 1]) { o.add(mesh(new T.BoxGeometry(.035, h + .035, .05), m, s * w / 2, 0)); o.add(mesh(new T.BoxGeometry(w + .035, .035, .05), m, 0, s * h / 2)); }
    const rows = [it.k || 'BOX', it.x || 'P1', (it.o || it.t || '').toUpperCase()]; const l = label(w - .05, h - .05, (c, cw, ch) => { c.fillStyle = '#0c0d10'; c.fillRect(0, 0, cw, ch); rows.forEach((r, i) => { const y = ch * [.19, .52, .83][i]; if (i) { c.fillStyle = '#23262c'; c.fillRect(16, ch * [0, .35, .68][i], cw - 32, 5); } word(c, r, cw / 2, y + 6, ch * [.3, .36, .2][i], cw * .9, i === 1 ? '#f4f2ec' : led, "700 $px 'JetBrains Mono', monospace"); }); }, { roughness: .8, emissive: '#fff', emissiveIntensity: .75 }); l.material.emissiveMap = l.material.map; l.position.z = .017; o.add(l);
    o.add(mesh(new T.CylinderGeometry(.016, .016, .2, 16), std('#d5dae0', .3, 1), 0, h / 2 + .06)); o.add(rot(mesh(new T.CylinderGeometry(.018, .018, .22, 16), std('#17181c', .9, 0), 0, h / 2 + .15), 0, 0, Math.PI / 2)); o.position.set(0, .47, 0); o.rotation.x = -.13; g.add(o); const leg = rot(mesh(new T.BoxGeometry(.3, .8, .015), std('#2a2d33', .5, .6), 0, .38, -.17), .24); g.add(leg); return g;
  },
  ampel(it) {
    const g = base(it, .9, .14, .34), m = P(it), blk = std('#0c0d10', .6, .2), o = new T.Group(), lamp = glow(it.c2, 1.5);
    o.add(mesh(new T.BoxGeometry(.94, .035, .05), m, 0, .28)); for (let i = 0; i < 5; i++) { const x = (i - 2) * .185; o.add(mesh(extr(rrect(.16, .46, .03), .07, .008), m, x, 0)); for (let r = 0; r < 4; r++) { const y = .165 - r * .11, on = r > 1; o.add(rot(mesh(new T.CylinderGeometry(.046, .046, .02, 32), blk, x, y, .042), Math.PI / 2)); const l = mesh(new T.SphereGeometry(.039, 24, 16), on ? lamp : std('#26282e', .25, .1), x, y, .046); l.scale.z = .45; o.add(l); const v = rot(mesh(new T.CylinderGeometry(.052, .052, .06, 28, 1, true, 0, Math.PI), std('#0c0d10', .6, .2, { side: T.DoubleSide }), x, y, .075), Math.PI / 2, 0, 0); v.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'XYZ'); o.add(v); } }
    for (const s of [-1, 1]) g.add(mesh(new T.BoxGeometry(.035, .74, .035), m, s * .43, .5, -.05)); o.position.set(0, .56, 0); g.add(o); return g;
  },
  flagge(it, tex) {
    const g = base(it, .46, .14, .36), o = new T.Group(), geo = new T.PlaneGeometry(.66, .46, 60, 30), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const u = (p.getX(i) + .33) / .66; p.setZ(i, Math.sin(u * 7.5 + p.getY(i) * 2) * .055 * (.25 + u)); p.setY(i, p.getY(i) - u * u * .05 + Math.sin(u * 5) * .012); } geo.computeVertexNormals();
    const map = textTex(990, 690, (c, w, h) => { const n = 6, s = h / n; for (let y = 0; y < n; y++) for (let x = 0; x * s < w; x++) { c.fillStyle = (x + y) % 2 ? it.c2 : it.c; c.fillRect(x * s, y * s, s + 1, s + 1); } if (tex) { c.fillStyle = it.c; c.beginPath(); c.roundRect(w * .22, h * .16, w * .56, h * .68, 30); c.fill(); picture(c, tex, w / 2, h / 2, w * .52, h * .62); } });
    o.add(mesh(geo, new T.MeshPhysicalMaterial({ map, roughness: .7, sheen: .6, side: T.DoubleSide }), .345, .33)); o.add(mesh(new T.CylinderGeometry(.013, .015, 1.0, 20), std('#d5dae0', .3, 1), 0, .08)); o.add(mesh(new T.SphereGeometry(.027, 24, 16), std('#F2B632', .3, 1), 0, .6)); o.position.set(-.27, .54, 0); o.rotation.z = .06; g.add(o); const f = mesh(new T.CylinderGeometry(.04, .055, .08, 28), std('#F2B632', .3, 1), -.235, .18); g.add(f); g.children[0].scale.x = 1.45; g.children[1].scale.x = 1.45; return g;
  },
  kegel(it) {
    const g = new T.Group(), m = P(it), sec = Q(it), R2 = (y) => .235 - y * .205; g.add(mesh(extr(rrect(.68, .68, .07), .04, .012).rotateX(-Math.PI / 2), std('#17181c', .85, 0), 0, .035)); const seg = (a, b, mat) => g.add(mesh(new T.CylinderGeometry(R2(b), R2(a), b - a, 64), mat, 0, .06 + (a + b) / 2)); seg(0, .2, m); seg(.2, .4, sec); seg(.4, .56, m); seg(.56, .7, sec); seg(.7, .9, m); g.add(lathe([[0, .985], [.03, .985], [.05, .965], [.05, .955]], m));
    const pl = plate(it.x || it.t || ' ', [it.o, fmtDate(it.d)].filter(Boolean).join(' · '), .36, .13); pl.position.set(0, .12, .345); pl.rotation.x = -.35; g.add(pl); return g;
  },
  kanister(it) {
    const g = base(it, .52, .14, .36), m = P(it), o = new T.Group(), s = poly([[-.23, -.3], [.23, -.3], [.23, .17], [.09, .3], [-.23, .3]]); o.add(mesh(extr(s, .17, .025, 5), m)); for (const z of [-1, 1]) for (const a of [-1, 1]) { const r = mesh(new T.BoxGeometry(.62, .028, .014), m, 0, -.02, z * .111); r.rotation.z = a * .86; o.add(r); }
    for (const z of [-.065, 0, .065]) o.add(tube([[-.2, .31, z], [-.17, .375, z], [.0, .375, z], [.035, .31, z]], .0125, m, false, 24)); const cap = mesh(new T.CylinderGeometry(.045, .045, .06, 24), std('#15171b', .5, .3), .185, .275); cap.rotation.z = -.8; o.add(cap); o.add(tube([[.2, .29, 0], [.27, .35, 0], [.33, .34, 0]], .022, std('#15171b', .5, .3), false, 20));
    const l = label(.25, .15, (c, w, h) => { c.fillStyle = '#f4f2ec'; c.beginPath(); c.roundRect(0, 0, w, h, 18); c.fill(); word(c, (it.x || '0,0 L').toUpperCase(), w / 2, h * .55, h * .8, w * .9, '#111318'); }); l.position.set(0, -.02, .121); o.add(l); o.position.y = .48; o.rotation.y = -.45; g.add(o); return g;
  },
  kelch(it) {
    const g = base(it, .44, .2, .44), m = P(it), sec = Q(it), y = .2; const c = lathe([[0, 0], [.15, 0], [.15, .02], [.04, .06], [.028, .16], [.035, .25], [.06, .32], [.11, .42], [.155, .58], [.185, .78], [.18, .785], [.145, .58], [.095, .43], [0, .36]], m, 80); c.position.y = y; g.add(c);
    const prof = [[.03, .15], [.06, .05], [.16, .036], [.25, .045], [.32, .068], [.42, .118], [.58, .163], [.76, .189]], R1 = (h) => { let n = prof.findIndex(q => q[0] >= h); n = Math.max(1, n); const [a, b] = [prof[n - 1], prof[n]]; return lerp(a[1], b[1], (h - a[0]) / (b[0] - a[0])); };
    for (let i = 0; i < 3; i++) { const pt = []; for (let k = 0; k <= 22; k++) { const h = lerp(.3, .76, k / 22), b = i * 2.0944 + k / 22 * 2.2; pt.push([Math.cos(b) * R1(h), y + h, Math.sin(b) * R1(h)]); } g.add(tube(pt, .011, sec, false, 90)); }
    g.add(rot(mesh(new T.TorusGeometry(.183, .008, 10, 72), sec, 0, y + .782), Math.PI / 2)); g.add(mesh(new T.SphereGeometry(.042, 28, 18), sec, 0, y + .25)); return g;
  },
  stern(it) {
    const g = base(it, .46, .18, .38), m = P(it), e = new T.Group();
    const v = [], P3 = Array.from({ length: 10 }, (_, i) => { const a = Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .15 : .35; return [Math.cos(a) * r, Math.sin(a) * r]; }); for (const z of [1, -1]) P3.forEach((p, i) => { const q = P3[(i + 1) % 10]; const t = [[0, 0, z * .1], [...p, 0], [...q, 0]]; if (z < 0) t.reverse(); v.push(...t.flat()); }); const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(v, 3)); bg.computeVertexNormals(); e.add(mesh(bg, m));
    e.position.y = .76; e.rotation.y = -.35; g.add(e); g.add(lathe([[0, .18], [.13, .18], [.13, .2], [.045, .24], [.028, .32], [.05, .46], [.03, .52], [0, .53]], m)); return g;
  },
  medaille(it, tex) {
    const g = base(it, .5, .14, .34), m = P(it), sec = std(it.c2, .75, 0, { side: T.DoubleSide }), o = new T.Group(); for (const s of [-1, 1]) { const r = mesh(new T.BoxGeometry(.085, .5, .006), sec, s * .085, .33, -s * .005); r.rotation.z = -s * .33; o.add(r); const w = mesh(new T.BoxGeometry(.02, .5, .008), std('#f4f2ec', .75, 0), s * .085, .33, -s * .005); w.rotation.z = -s * .33; o.add(w); }
    o.add(rot(mesh(new T.TorusGeometry(.028, .007, 10, 24), m, 0, .125))); o.add(rot(lathe([[0, -.02], [.21, -.02], [.225, -.01], [.225, .01], [.21, .022], [.195, .012], [0, .012]], m, 80), Math.PI / 2)); o.children.at(-1).position.y = -.1;
    const l = new T.Mesh(new T.CircleGeometry(.185, 64), new T.MeshStandardMaterial({ map: textTex(512, 512, (c, w) => { c.clearRect(0, 0, w, w); if (tex) { picture(c, tex, w / 2, w / 2, w * .68, w * .68); return; } word(c, it.x || '1', w / 2, w * .5, 230, w * .7, 'rgba(25,18,4,.85)'); c.strokeStyle = 'rgba(25,18,4,.7)'; c.lineWidth = 7; c.beginPath(); c.arc(w / 2, w / 2, w * .45, 0, 7); c.stroke(); }), transparent: true, roughness: .5 })); l.position.set(0, -.1, .015); o.add(l);
    o.position.set(0, .5, .02); o.rotation.x = -.06; g.add(o); const st = std('#2a2d33', .4, .8); g.add(tube([[-.2, .14, -.05], [-.2, 1.02, -.05]], .012, st, false, 4), tube([[.2, .14, -.05], [.2, 1.02, -.05]], .012, st, false, 4)); g.add(rot(mesh(new T.CylinderGeometry(.018, .018, .46, 16), st, 0, 1.03, -.02), 0, 0, Math.PI / 2)); return g;
  },
  kranz(it) {
    const g = base(it, .52, .16, .36), m = P(it), sec = Q(it), o = new T.Group(), lf = new T.Shape(); lf.moveTo(0, 0); lf.quadraticCurveTo(.045, .06, 0, .15); lf.quadraticCurveTo(-.045, .06, 0, 0); const geo = extr(lf, .004, .004, 2);
    for (const s of [-1, 1]) for (let i = 0; i < 13; i++) { const a = -Math.PI / 2 + s * (.18 + i * .205), x = Math.cos(a) * .3, y = Math.sin(a) * .3; for (const k of [-1, 0, 1]) { const l = mesh(geo, m, x, y, k * .012); l.rotation.set(k * .35, k * .3, a + (s > 0 ? 0 : Math.PI) + k * .55 * s - (s > 0 ? 0 : 0)); l.scale.setScalar(1 - i * .018); o.add(l); } }
    for (const s of [-1, 1]) { const b = mesh(extr(poly([[0, 0], [.05, .02], [.11, -.17], [.07, -.15], [.045, -.18]]), .01, .003), sec, 0, -.28, .035); b.scale.x = s; o.add(b); } o.add(mesh(new T.SphereGeometry(.034, 20, 14), sec, 0, -.29, .04));
    const l = label(.42, .26, (c, w, h) => { word(c, it.x || 'SIEG', w / 2, h * .42, h * .72, w * .95, it.c2); word(c, it.o || '', w / 2, h * .84, h * .2, w * .9, '#f4f2ec', '600 $px Inter, sans-serif'); }, { metalness: .4, emissive: '#fff', emissiveIntensity: .3, side: T.DoubleSide }); l.material.emissiveMap = l.material.map; l.position.z = .01; o.add(l); o.position.y = .62; o.rotation.x = -.08; g.add(o); return g;
  },
  champagner(it, tex) {
    const g = base(it, .42, .14, .42), gl = new T.MeshPhysicalMaterial({ color: it.c, roughness: .08, metalness: .1, clearcoat: 1, envMapIntensity: 1.1 }), sec = paint(it.c2, 1), o = new T.Group(); o.add(lathe([[0, 0], [.15, 0], [.162, .02], [.162, .4], [.15, .48], [.09, .58], [.058, .66], [.05, .78], [0, .78]], gl, 72)); o.add(lathe([[.0915, .585], [.062, .66], [.056, .78], [.062, .785], [.062, .8], [.05, .81]], sec)); o.add(lathe([[.045, .8], [.045, .85], [.062, .87], [.055, .9], [0, .915]], sec));
    const map = textTex(900, 560, (c, w, h) => { c.fillStyle = '#f3ecd8'; c.fillRect(0, 0, w, h); c.strokeStyle = it.c2; c.lineWidth = 14; c.strokeRect(22, 22, w - 44, h - 44); if (tex) picture(c, tex, w / 2, h * .42, w * .7, h * .58); else word(c, it.t || 'Podium', w / 2, h * .42, 170, w * .82, '#1d1f24'); word(c, [it.x, it.o].filter(Boolean).join(' · ') || fmtDate(it.d), w / 2, h * .83, 74, w * .8, '#6b5520', '600 $px Inter, sans-serif'); });
    o.add(mesh(new T.CylinderGeometry(.1635, .1635, .23, 60, 1, true, -1.15, 2.3), std('#fff', .75, 0, { map }), 0, .23)); o.position.y = .14; o.rotation.y = -.15; g.add(o); return g;
  },
  schildkroete(it, tex) {
    const g = base(it, .84, .13, .54), sk = Q(it), dark = std('#111318', .3, .1), o = new T.Group(), map = skinTex(it, 1024, 512, [[0, 0, 1, 1, false]], (c, w, h) => { for (const x of [.25, .75]) if (tex) picture(c, tex, w * x, h * .56, 170, 170); else number(c, it, w * x, h * .56, 120); });
    const dd = new T.SphereGeometry(.27, 64, 32, 0, Math.PI * 2, 0, 1.62); dd.scale(1.16, .9, .92); o.add(mesh(dd, P(it, map), 0, .1)); o.add(rot(mesh(new T.TorusGeometry(.268, .03, 14, 64), sk, 0, .095), Math.PI / 2)); o.children.at(-1).scale.set(1.17, .95, .8);
    const head = new T.Group(); const hd = mesh(new T.SphereGeometry(.105, 36, 24), sk); hd.scale.set(1.12, 1, .95); head.add(hd); for (const s of [-1, 1]) { head.add(mesh(new T.SphereGeometry(.036, 24, 16), std('#fff', .2, 0), .055, .055, s * .055)); head.add(mesh(new T.SphereGeometry(.02, 20, 14), dark, .083, .06, s * .062)); const lid = mesh(new T.SphereGeometry(.0385, 24, 12, 0, 6.28, 0, 1.25), sk, .053, .058, s * .055); lid.rotation.z = -.25; head.add(lid); } head.add(tube([[.09, -.025, -.06], [.117, -.04, 0], [.09, -.025, .06]], .005, dark, false, 20)); head.position.set(.41, .23, 0); o.add(head); o.add(tube([[.25, .1, 0], [.33, .13, 0], [.39, .2, 0]], .062, sk, false, 20));
    for (const s of [-1, 1]) { for (const x of [-.2, .2]) { const f = mesh(new T.CapsuleGeometry(.055, .07, 10, 24), sk, x, .055, s * .2); f.rotation.x = -s * .35; f.scale.set(1.15, .85, 1); o.add(f); } } const t = mesh(new T.ConeGeometry(.035, .12, 20), sk, -.36, .08); t.rotation.z = 1.75; o.add(t); o.position.y = .14; o.rotation.y = -.55; o.scale.setScalar(1.08); g.add(o); return g;
  },
  dose(it, tex) {
    const g = base(it, .42, .14, .42), al = std('#cfd4db', .25, 1), o = new T.Group(), map = skinTex(it, 1024, 768, [[0, 0, 1, 1, false]], (c, w, h) => { for (const x of [.25, .75]) { if (tex) picture(c, tex, w * x, h * .45, w * .36, h * .5); else if (it.k) number(c, it, w * x, h * .4, 230); c.save(); if (it.t) { c.translate(w * x, h * (tex || it.k ? .82 : .5)); c.lineWidth = 14; c.lineJoin = 'round'; fit(c, it.t, 'italic 700 $px Rajdhani, sans-serif', tex || it.k ? 90 : 170, w * .42); c.textAlign = 'center'; c.textBaseline = 'middle'; c.strokeStyle = '#111318'; c.strokeText(it.t, 0, 0); c.fillStyle = '#f4f2ec'; c.fillText(it.t, 0, 0); } c.restore(); } });
    o.add(mesh(new T.CylinderGeometry(.18, .18, .56, 72, 1, true), P(it, map), 0, .35)); o.add(lathe([[0, .015], [.12, .02], [.135, 0], [.15, .01], [.18, .07]], al, 72), lathe([[.18, .63], [.155, .685], [.155, .7], [.147, .7], [.143, .675], [0, .675]], al, 72)); const ring = rot(mesh(new T.TorusGeometry(.028, .008, 8, 28), al, 0, .684, .035), Math.PI / 2); ring.scale.y = 1.3; o.add(ring); o.add(mesh(new T.CylinderGeometry(.012, .012, .016, 14), al, 0, .684)); o.position.y = .14; o.scale.setScalar(1.1); o.rotation.y = Math.PI / 2 + .04; g.add(o); return g;
  },
  becher(it, tex) {
    const g = base(it, .5, .14, .44), m = P(it), o = new T.Group(), map = skinTex(it, 1024, 420, [[0, 0, 1, 1, false]], (c, w, h) => { for (const x of [.25, .75]) if (tex) picture(c, tex, w * x, h * .5, w * .3, h * .82); else if (it.k) number(c, it, w * x, h * .5, 190); else if (it.t) word(c, it.t, w * x, h * .5, 130, w * .32, light(it.c) > .5 ? '#111318' : '#f4f2ec', '700 $px Caveat, cursive'); });
    o.add(mesh(new T.CylinderGeometry(.215, .2, .46, 80, 1, true), P(it, map), 0, .25)); o.add(lathe([[0, .0], [.185, 0], [.2, .02]], m, 72), lathe([[.215, .48], [.21, .49], [.198, .48], [.188, .06], [0, .05]], m, 72)); o.add(mesh(new T.CylinderGeometry(.196, .196, .01, 60), new T.MeshPhysicalMaterial({ color: '#2a1408', roughness: .12, clearcoat: 1 }), 0, .42)); o.add(tube([[0, .4, .2], [0, .42, .31], [0, .27, .37], [0, .12, .31], [0, .1, .195]], .026, m, false, 50)); o.scale.setScalar(1.25); o.position.y = .14; o.rotation.y = Math.PI / 2 - .32; g.add(o); return g;
  },
  aufsteller(it, tex) {
    const g = base(it, .56, .12, .34); if (!tex) { const q = mesh(extr(rrect(.6, .7, .06), .02, .006), P(it), 0, .5); g.add(q); const l = label(.5, .5, (c, w, h) => word(c, it.t || '?', w / 2, h / 2, 150, w * .92, light(it.c) > .5 ? '#111318' : '#f4f2ec')); l.position.set(0, .5, .02); g.add(l); return g; }
    const { map, pts, ar } = cutout(tex), k = Math.min(.95 / ar, .92), w = k * ar, X = (u) => (u - .5) * w, Y = (v) => v * k; const sh = pts ? poly(pts.map(p => [X(p[0]), Y(p[1])])) : (() => { const r = rrect(w, k, .04); return poly(r.getPoints(12).map(p => [p.x, p.y + k / 2])); })();
    const o = new T.Group(), min = pts ? Math.min(...pts.map(p => Y(p[1]))) : 0; o.add(mesh(extr(sh, .03, .005, 2), P(it))); const pr = (z, ry) => { const p = new T.PlaneGeometry(w, k), q = new T.Mesh(p, new T.MeshPhysicalMaterial({ map, transparent: true, alphaTest: .05, roughness: .3, clearcoat: .5, clearcoatRoughness: .05, envMapIntensity: .5, emissive: '#fff', emissiveMap: map, emissiveIntensity: .06 })); q.position.set(0, k / 2, z); q.rotation.y = ry; return q; };
    if (pts) o.add(pr(.0215, 0)); else { const f = new T.ShapeGeometry(sh, 12), a = f.attributes.position, u = f.attributes.uv; for (let i = 0; i < a.count; i++) u.setXY(i, a.getX(i) / w + .5, a.getY(i) / k); const q = pr(.0215, 0); q.geometry = f; q.position.y = 0; o.add(q); } o.position.y = .1 - min; g.add(o); return g;
  },
  eigen(it, tex, scene) {
    const g = base(it, .52, .12, .44); if (!scene) { const q = mesh(new T.BoxGeometry(.42, .42, .42), P(it), 0, .36); g.add(q, new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(.43, .43, .43)), new T.LineBasicMaterial({ color: '#FFB020' }))); g.children.at(-1).position.y = .36; return g; }
    const o = scene.clone(true), bb = new T.Box3().setFromObject(o, true), s = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3()), k = Math.min(.95 / Math.max(s.x, s.z), .92 / s.y), h = new T.Group(); o.traverse(n => { if (n.isMesh) { n.castShadow = n.receiveShadow = true; n.geometry = n.geometry.clone(); if (n.material.name === 'pitwall-lack') n.material = P(it); else n.material = n.material.clone(); n.userData.lib = true; } });
    o.position.sub(new T.Vector3(c.x, bb.min.y, c.z)); h.add(o); h.scale.setScalar(k); h.position.y = .125; g.add(h); return g;
  },
});

// Fertiges Modell: Figur gedreht (r in Grad), Sockel bleibt vorn, Größe g in Prozent
export function make(it, tex, scene) {
  const g = (build[it.f] || build.pokal)(it, tex, scene), fig = new T.Group();
  g.children.filter(o => !o.userData.base).forEach(o => fig.add(o)); g.add(fig); g.userData.fig = fig; adjust(g, it); return g;
}
export function adjust(g, it) { g.userData.fig.rotation.y = (it.r || 0) * Math.PI / 180; g.scale.setScalar((it.g || 100) / 100); }
