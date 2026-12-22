// Quelle von trophy3d.js. Neu bauen (three 0.188 + esbuild installiert):
//   npx esbuild vendor/trophy3d.src.js --bundle --minify --format=iife --global-name=PitwallTrophy --outfile=vendor/trophy3d.js
// PITWALL Trophäenschrank – 3D-Darstellung (three.js). Alle Formen entstehen aus Code, keine Modelldateien.
import * as T from 'three';

export const SLOTS = 15;
export const FORMS = ['Pokal', 'Teller', 'Kristall', 'Helm', 'Auto', 'Reifen', 'Stoppuhr', 'Bild', 'Zitat'];
export const COLORS = [
  ['Gold', '#F2B632', 1], ['Silber', '#D5DAE0', 1], ['Bronze', '#C27A43', 1], ['Schwarz', '#23262C', 0],
  ['Rot', '#CC2116', 0], ['Blau', '#2C6BD6', 0], ['Grün', '#1FA653', 0], ['Weiß', '#ECEBE6', 0],
];
const D = 1.3, RH = 1.5, CW = 1.05, SH = 0.15, SIZES = [0.8, 1, 1.18];
const V = (x, y) => new T.Vector2(x, y);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

function std(color, rough, metal, o) { return new T.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...o }); }
function paint(ci) {
  const [, hex, metal] = COLORS[ci] || COLORS[0];
  return metal ? std(hex, ci === 2 ? .3 : .2, 1) : new T.MeshPhysicalMaterial({ color: hex, roughness: .38, metalness: .15, clearcoat: 1, clearcoatRoughness: .08, envMapIntensity: .5 });
}
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
const lathe = (pts, m, seg = 56) => mesh(new T.LatheGeometry(pts.map(p => V(p[0], p[1])), seg), m);

function textTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t;
}
function fit(g, text, font, size, max) {
  let s = size; do { g.font = font.replace('$', s); s -= 2; } while (g.measureText(text).width > max && s > 12);
}
function plate(text, sub, w, h, dark) {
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
  return g;
}
const fmtDate = (d) => d ? d.split('-').reverse().join('.') : '';

const build = {
  Pokal(it) {
    const g = base(it, .52, .2, .44), m = paint(it.c);
    const y = .2, cup = lathe([[0, 0], [.17, 0], [.175, .025], [.12, .05], [.05, .09], [.035, .16], [.06, .2], [.035, .24], [.05, .28], [.15, .34], [.22, .45], [.25, .6], [.262, .74], [.275, .76], [.262, .775], [.245, .76], [.235, .6], [.2, .46], [.12, .37], [0, .35]], m, 72);
    cup.position.y = y; g.add(cup);
    for (const s of [-1, 1]) {
      const c = new T.CatmullRomCurve3([[.235, .68], [.36, .73], [.42, .62], [.37, .48], [.27, .42], [.17, .38]].map(p => new T.Vector3(p[0] * s, p[1] + y, 0)));
      g.add(mesh(new T.TubeGeometry(c, 40, .02, 12), m));
    }
    const ring = mesh(new T.TorusGeometry(.247, .008, 10, 64), m, 0, y + .58); ring.rotation.x = Math.PI / 2; g.add(ring);
    return g;
  },
  Teller(it) {
    const g = base(it, .56, .16, .36), m = paint(it.c), p = new T.Group();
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
  Kristall(it) {
    const g = base(it, .5, .16, .36), hex = COLORS[it.c]?.[1] || '#fff';
    const s = new T.Shape(); [[-.2, 0], [.2, 0], [.27, .52], [.08, .8], [-.21, .62]].forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p));
    const geo = new T.ExtrudeGeometry(s, { depth: .13, bevelEnabled: true, bevelSize: .03, bevelThickness: .03, bevelSegments: 1 }); geo.translate(0, .03, -.065);
    const glass = new T.MeshPhysicalMaterial({ color: new T.Color(hex).lerp(new T.Color('#dff1ff'), .6), roughness: .03, metalness: 0, transparent: true, opacity: .36, envMapIntensity: 2.2, clearcoat: 1, side: T.DoubleSide, flatShading: true, depthWrite: false });
    const b = mesh(geo, glass, 0, .16); b.castShadow = false; g.add(b);
    const e = new T.LineSegments(new T.EdgesGeometry(geo, 20), new T.LineBasicMaterial({ color: new T.Color(hex).lerp(new T.Color('#fff'), .65), transparent: true, opacity: .55 })); e.position.y = .16; g.add(e);
    const tx = textTex(512, 512, (c, w) => { c.clearRect(0, 0, w, w); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, it.x || it.t || '', '700 $px Rajdhani, sans-serif', 170, 470); c.fillText(it.x || it.t || '', w / 2, 210); if (it.o) { fit(c, it.o, '600 $px Inter, sans-serif', 54, 420); c.fillText(it.o, w / 2, 320); } });
    const p = new T.Mesh(new T.PlaneGeometry(.38, .38), new T.MeshBasicMaterial({ map: tx, transparent: true, opacity: .95, toneMapped: false })); p.position.set(.01, .52, .1); p.renderOrder = 3; g.add(p);
    return g;
  },
  Helm(it) {
    const g = base(it, .52, .16, .5), m = paint(it.c), h = new T.Group();
    const geo = new T.SphereGeometry(.3, 64, 48), p = geo.attributes.position, v = new T.Vector3();
    for (let i = 0; i < p.count; i++) { // Kugel zu Helm: unten eingezogen, Kinn nach vorn
      v.fromBufferAttribute(p, i); const low = Math.max(0, -v.y / .3);
      if (v.z > 0) v.z *= 1 + .22 * Math.sin(Math.min(1, low * 1.25) * Math.PI * .5);
      v.x *= .9 - .1 * low; if (v.y < -.2) v.y = -.2 - (-.2 - v.y) * .3; v.z *= 1.04; p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals(); h.add(mesh(geo, m));
    const vis = new T.SphereGeometry(.307, 48, 16, Math.PI * .5 - 1.22, 2.44, 1.2, .56), q = vis.attributes.position;
    for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i); const low = Math.max(0, -v.y / .3); if (v.z > 0) v.z *= 1 + .22 * Math.sin(Math.min(1, low * 1.25) * Math.PI * .5); v.x *= .905 - .1 * low; v.z *= 1.045; q.setXYZ(i, v.x, v.y, v.z); }
    vis.computeVertexNormals(); h.add(mesh(vis, new T.MeshPhysicalMaterial({ color: '#0b0d12', roughness: .06, metalness: .6, clearcoat: 1, side: T.DoubleSide, envMapIntensity: 1.6 })));
    const sc = it.c === 7 || it.c === 1 ? '#D8392B' : it.c === 0 ? '#15171b' : '#F4F2EC';
    for (const x of [-.055, .055]) { const st = mesh(new T.TorusGeometry(.291, .013, 8, 60, 2.7), std(sc, .4, .1), x, .0); st.rotation.set(0, Math.PI / 2, 0); st.scale.set(1.035, .995, 1); st.rotation.z = 0; const w = new T.Group(); w.add(st); st.rotation.y = -Math.PI / 2; w.rotation.x = -.62; h.add(w); }
    for (const s of [-1, 1]) { const k = mesh(new T.CylinderGeometry(.035, .035, .02, 24), std('#2a2d33', .4, .8), s * .272, .02, .06); k.rotation.z = Math.PI / 2; h.add(k); }
    h.position.y = .405; h.rotation.y = -.5; g.add(h); return g;
  },
  Auto(it) {
    const g = base(it, .92, .13, .56), m = paint(it.c), c = new T.Group(), blk = std('#101216', .55, .2);
    const ex = (pts, w, mat, bev, curve) => { const s = new T.Shape(); if (curve) { s.moveTo(...pts[0]); s.splineThru(pts.slice(1).map(p => V(...p))); } else pts.forEach((p, i) => i ? s.lineTo(...p) : s.moveTo(...p)); const e = new T.ExtrudeGeometry(s, { depth: w - bev * 2, bevelEnabled: true, bevelSize: bev, bevelThickness: bev, bevelSegments: 5, curveSegments: 40 }); e.translate(0, 0, -(w - bev * 2) / 2); return mesh(e, mat); };
    // Karosserie (vorne = +x)
    const body = new T.Shape(); body.moveTo(-.4, .06); body.lineTo(-.355, .06); body.absarc(-.255, .065, .088, Math.PI, 0, true); body.lineTo(.17, .05); body.absarc(.262, .065, .088, Math.PI, 0, true); body.lineTo(.43, .05); body.quadraticCurveTo(.45, .08, .42, .11); body.quadraticCurveTo(.3, .165, .14, .175); body.lineTo(-.2, .195); body.quadraticCurveTo(-.36, .2, -.42, .185); body.quadraticCurveTo(-.43, .1, -.4, .06);
    const bg = new T.ExtrudeGeometry(body, { depth: .31, bevelEnabled: true, bevelSize: .02, bevelThickness: .035, bevelSegments: 6, curveSegments: 32 }); bg.translate(0, 0, -.155); c.add(mesh(bg, m));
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
  Reifen(it) {
    const g = base(it, .54, .16, .42), w = new T.Group(), ru = std('#17181b', .82, 0), rim = std('#33373f', .32, 1), a = COLORS[it.c]?.[1];
    w.add(lathe([[.2, -.13], [.33, -.135], [.365, -.115], [.375, -.08], [.375, .08], [.365, .115], [.33, .135], [.2, .13]], ru, 80));
    for (const s of [-1, 1]) { const r = mesh(new T.RingGeometry(.292, .318, 72), new T.MeshStandardMaterial({ color: a, roughness: .5, side: T.DoubleSide }), 0, s * .1352); r.rotation.x = -s * Math.PI / 2; w.add(r); }
    w.add(lathe([[.21, -.12], [.2, .06], [.215, .125], [.2, .13], [.18, .06], [.18, -.12]], rim, 64));
    for (let i = 0; i < 10; i++) { const sp = mesh(new T.BoxGeometry(.165, .022, .026), rim, 0, .075); const h = new T.Group(); sp.position.x = .11; h.add(sp); h.rotation.y = i * Math.PI / 5; w.add(h); }
    w.add(mesh(new T.CylinderGeometry(.045, .05, .07, 24), std(a, .3, .8), 0, .085));
    w.rotation.x = Math.PI / 2; w.position.y = .55; const o = new T.Group(); o.add(w); o.rotation.y = -.5; g.add(o); return g;
  },
  Stoppuhr(it) {
    const g = base(it, .5, .16, .36), m = paint(it.c), w = new T.Group();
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
  Zitat(it) {
    const g = new T.Group(), a = COLORS[it.c]?.[1], w = .8, h = .82, f = new T.Group();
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
  Bild(it, tex) {
    const g = new T.Group(), wide = !tex || tex.image.width >= tex.image.height * .95, ar = tex ? tex.image.width / tex.image.height : 1.4;
    const w = wide ? .82 : .84 * Math.max(ar, .55), h = wide ? .82 / Math.min(ar, 1.8) : .84, m = paint(it.c), f = new T.Group(), b = .045;
    for (const [bw, bh, x, y] of [[w + b * 2, b, 0, h / 2 + b / 2], [w + b * 2, b, 0, -h / 2 - b / 2], [b, h, -w / 2 - b / 2, 0], [b, h, w / 2 + b / 2, 0]]) f.add(mesh(new T.BoxGeometry(bw, bh, .05), m, x, y));
    f.add(mesh(new T.BoxGeometry(w, h, .02), std('#15171b', .7, 0), 0, 0, -.015));
    const map = tex || textTex(840, 600, (c, cw, ch) => { c.fillStyle = '#1B1E24'; c.fillRect(0, 0, cw, ch); c.fillStyle = '#E9E7E1'; c.textAlign = 'center'; c.textBaseline = 'middle'; fit(c, it.t || '', '700 $px Rajdhani, sans-serif', 110, cw * .86); c.fillText(it.t || '', cw / 2, ch * .46); c.fillStyle = '#FFB020'; c.font = "500 40px 'JetBrains Mono', monospace"; c.fillText(fmtDate(it.d), cw / 2, ch * .66); });
    const p = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map, roughness: .5, emissive: '#fff', emissiveMap: map, emissiveIntensity: .28 })); p.position.z = .004; f.add(p);
    f.position.set(0, h / 2 + b + .012, 0); f.rotation.x = -.12; g.add(f);
    const leg = mesh(new T.BoxGeometry(.12, h * .8, .012), std('#15171b', .7, 0), 0, h * .38, -.14); leg.rotation.x = .25; g.add(leg); return g;
  },
};

function envScene() {
  const s = new T.Scene(); s.add(new T.Mesh(new T.BoxGeometry(20, 12, 20), new T.MeshBasicMaterial({ color: '#2a2e36', side: T.BackSide })));
  const soft = (w, h, x, y, z, c, i) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(i), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  soft(7, 2.2, 0, 5.4, 3, '#fff3de', 9); soft(1.3, 8, -7, 1, 5, '#ffffff', 7); soft(1.3, 8, 7, 1, 4, '#dfe9ff', 6); soft(9, 1.6, 0, -2.4, 8, '#ffd9a0', 2.2); soft(4, 3, 4, 2, 8, '#ffffff', 3.2); soft(3, 4, -4.5, 1, 8, '#fff2dd', 2.6); soft(9, 5, 0, 1, -9, '#565d69', 1);
  return s;
}

export const isTall = (w, h) => w / Math.max(1, h) < .8;

export function create(canvas, cb = {}) {
  // Quer 5 x 3, hochkant (Handy) 3 x 5 - gleiche 15 Plaetze
  const box = canvas.parentElement, tall = isTall(box.clientWidth, box.clientHeight), COLS = tall ? 3 : 5, ROWS = SLOTS / COLS, W = COLS * CW + .25, H = ROWS * RH + .36, LX = tall ? [0] : [-1.6, 1.6];
  const slotPos = (i) => new T.Vector3((i % COLS - (COLS - 1) / 2) * CW, (ROWS - 1 - Math.floor(i / COLS)) * RH + 0.18 + SH, 0.02);
  const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.08; R.shadowMap.enabled = true; R.shadowMap.type = T.PCFShadowMap; R.shadowMap.autoUpdate = false;
  const S = new T.Scene(), cam = new T.PerspectiveCamera(27, 1, .1, 60);
  const pm = new T.PMREMGenerator(R); const env = pm.fromScene(envScene(), .02); S.environment = env.texture; S.environmentIntensity = 1; pm.dispose();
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

  const blob = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: textTex(128, 128, (g, w) => { const q = g.createRadialGradient(64, 64, 8, 64, 64, 64); q.addColorStop(0, 'rgba(0,0,0,.7)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); }) });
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
  const kill = (o) => o.traverse(n => { n.geometry?.dispose(); (Array.isArray(n.material) ? n.material : [n.material]).forEach(m => { if (m && m !== blob) { m.map?.dispose(); m.dispose(); } }); });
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
        seen.add(it.s); const k = JSON.stringify([it.f, it.c, it.g, it.t, it.x, it.o, it.d, it.n, it.b ? it.b.length + it.b.slice(-24) : 0]); const old = items.get(it.s); if (old && old.k === k) return;
        if (old) { cab.remove(old.w); kill(old.w); }
        const w = new T.Group(), g = new T.Group(); w.position.copy(slotPos(it.s)); w.add(g); const o = { k, w, g, mid: old?.mid || .45, rad: old?.rad || .7 }; items.set(it.s, o); cab.add(w);
        const fill = (tex) => { if (items.get(it.s) !== o) return; const m = build[FORMS[it.f]](it, tex); m.scale.setScalar(SIZES[it.g ?? 1]); const bb = new T.Box3().setFromObject(m, true); g.add(m); o.mid = m.scale.x ? (bb.max.y - bb.min.y) / 2 : .45; o.rad = bb.getSize(X).length() / 2; if (it.s === focus) goto(focus, 300); shadow = true; invalidate(); };
        if (FORMS[it.f] === 'Bild' && it.b) { const im = new Image(); im.onload = () => { const t = new T.Texture(im); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; fill(t); }; im.onerror = () => fill(); im.src = it.b; } else fill();
        const b = new T.Mesh(new T.PlaneGeometry(.95, .75), blob); b.rotation.x = -Math.PI / 2; b.position.y = .004; w.add(b);
        if (it.t) { const p = plate(it.t, '', .9, .1, true); p.position.set(0, -SH / 2, D / 2 - .078); w.add(p); }
      });
      items.forEach((o, s) => { if (!seen.has(s)) { cab.remove(o.w); kill(o.w); items.delete(s); poses.delete(s); } });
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
    info: () => ({ ...R.info.render, parts: [...items].map(([s, o]) => { cab.updateMatrixWorld(true); const b = new T.Box3().setFromObject(o.g, true); return { s, mid: +o.mid.toFixed(2), rad: +o.rad.toFixed(2), minz: +b.min.z.toFixed(2), miny: +(b.min.y - o.w.position.y).toFixed(2) }; }), focus, items: items.size }),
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
