// The pop-up scene. Units: 1 = card width. x right, y up, z towards the viewer, origin at the hinge on the card's back edge.
import * as THREE from './lib/three.module.min.js';

export const CARD_H = 3308 / 2479, HINGE = 0.035;       // hinge sits 3.5% in from the card's top edge
const WALL_H = 1.18;
// Distance of every layer from the garden wall. This is the 3D spacing: change it here.
export const DEPTH = { garden: 0, veil: .075, tagline: .10, logo: .125, arch: .17, love: .27, couple: .38, flowersR: .52, flowersL: .56, blooms: .60, icons: .965 };

// The film: when things happen, in seconds. SHOW is how long the open card is shown before the butterfly leaves for "Cinematic Films".
const SHOW = 6, OPENED = 2.7, LEAVE = OPENED + SHOW, LAND = LEAVE + 1.6, FOLD = LAND + .8, FOLD_FOR = 2.3, LEAP = FOLD + .35, GROW = FOLD + 1.95, GROW_FOR = 1.35, LIT = GROW + GROW_FOR + .1;
export const FILM_AT = LIT + .4;
const TV = { w: 1.09, h: .69, screen: 1.0, legs: .075, z: .54, size: .87 };      // the paper TV. `size` scales all of it: at .87 it is just narrower than the card, so it fits a phone screen that the card fits

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t, a, d) => clamp((t - a) / d);
const outCubic = x => 1 - (1 - x) ** 3, inOut = x => x * x * (3 - 2 * x);
const outBack = (x, s = 1.2) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
let seed = 7; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

const mix = (a, b, k) => a + (b - a) * k;

export async function loadTextures(onProgress = () => {}) {
  const names = ['garden.jpg', 'floor.jpg', 'couple.webp', 'flowers.webp', 'veil_top.webp', 'logo.webp', 'tagline.webp', 'love.webp', 'icon1.webp', 'icon2.webp', 'icon3.webp', 'icon4.webp'];
  const L = new THREE.TextureLoader(), T = {}; let n = 0;
  await Promise.all(names.map(async f => { const t = await L.loadAsync('assets/' + f); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; T[f.split('.')[0]] = t; onProgress(++n / names.length); }));
  return T;
}

/* ---------- arch frame ---------- */
const HW = .405, SPRING = .80, APEX = 1.085, FOILS = 4;
function archPoints() {                                    // right half, from the spring line up to the tip
  const base = k => { const a = k * Math.PI / 2; return [HW * Math.cos(a) ** .82, SPRING + (APEX - SPRING) * Math.sin(a) ** 1.12]; };
  const pts = [[HW, 0], [HW, SPRING - .075], [HW - .028, SPRING - .06], [HW - .028, SPRING - .03]];
  let p = base(0.02); pts.push([p[0] - .012, p[1]]);
  for (let i = 0; i < FOILS; i++) {
    const a = base(.02 + .98 * i / FOILS), b = i === FOILS - 1 ? [0, APEX] : base(.02 + .98 * (i + 1) / FOILS), dx = b[0] - a[0], dy = b[1] - a[1];
    const bulge = i === FOILS - 1 ? .16 : .42, c = [(a[0] + b[0]) / 2 + dy * bulge, (a[1] + b[1]) / 2 - dx * bulge];
    for (let j = 1; j <= 12; j++) { const t = j / 12, u = 1 - t; pts.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]); }
  }
  return [...pts, ...pts.slice(0, -1).reverse().map(([x, y]) => [-x, y])];
}
function archTexture(pts) {
  const W = 1024, H = Math.round(W * WALL_H), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const X = x => (x + .5) * W, Y = y => H - y * W;
  const bg = g.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#fbf3e4'); bg.addColorStop(.55, '#f3e6d0'); bg.addColorStop(1, '#e9d8bd'); g.fillStyle = bg; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(120,88,40,${rnd(0, .05)})`; g.fillRect(rnd(0, W), rnd(0, H), rnd(1, 3), 1); }
  // jasmine vine in the two upper corners, tone on tone
  const vine = m => {
    g.save(); g.translate(m < 0 ? 0 : W, 0); g.scale(-m, 1); g.strokeStyle = 'rgba(184,138,62,.55)'; g.fillStyle = 'rgba(184,138,62,.30)'; g.lineWidth = 2.2; g.lineCap = 'round';
    const curl = (x, y, r, a, d) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const k = i / 40, q = a + d * k * 5.2, rr = r * (1 - k * .82); g.lineTo(x + Math.cos(q) * rr, y + Math.sin(q) * rr); } g.stroke(); };
    const leaf = (x, y, a, s) => { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(s * .5, -s * .34, s, 0); g.quadraticCurveTo(s * .5, s * .34, 0, 0); g.fill(); g.stroke(); g.restore(); };
    const fl = (x, y, s) => { for (let i = 0; i < 6; i++) leaf(x, y, i * Math.PI / 3 + .3, s); g.beginPath(); g.arc(x, y, s * .2, 0, 7); g.fill(); };
    fl(118, 112, 44); curl(215, 105, 46, 2.6, 1); curl(112, 225, 46, -1, -1); fl(300, 92, 26); fl(96, 322, 26);
    for (const [x, y, a] of [[170, 70, -.5], [255, 128, .4], [72, 178, 2.1], [150, 262, .9], [345, 78, -.2], [80, 380, 1.7], [160, 170, .8]]) leaf(x, y, a, 34);
    curl(385, 78, 26, 2.6, 1); curl(84, 432, 26, -1, -1); g.restore();
  }; vine(-1); vine(1);
  const line = (w, col) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); g.lineWidth = w; g.strokeStyle = col; g.lineJoin = 'round'; g.stroke(); };
  line(50, '#b98a3c'); line(44, '#f7ecd8'); line(30, '#c99b4c'); line(16, '#e6c17a');
  g.strokeStyle = '#c0913f'; g.lineWidth = 4; g.strokeRect(17, 17, W - 34, H + 40); g.lineWidth = 1.6; g.strokeRect(27, 27, W - 54, H + 40);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/* ---------- the closed cover and the paper TV ---------- */
function paper(g, w, h, top = '#fbf3e4', low = '#ecdcc2') { const b = g.createLinearGradient(0, 0, 0, h); b.addColorStop(0, top); b.addColorStop(1, low); g.fillStyle = b; g.fillRect(0, 0, w, h); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(120,88,40,${Math.random() * .05})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1); } }
function goldLogo(img, w) { const c = document.createElement('canvas'); c.width = w; c.height = Math.round(w * img.height / img.width); const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#a87423'; g.fillRect(0, 0, c.width, c.height); return c; }
const canvasTex = c => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
function coverTexture(logo) {                               // the back of the folded card. Turned round, because its top edge ends up nearest the reader
  const W = 1024, H = Math.round(W * WALL_H), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.translate(W, H); g.rotate(Math.PI); paper(g, W, H);
  g.strokeStyle = '#c0913f'; g.lineWidth = 6; g.strokeRect(26, 26, W - 52, H - 52); g.lineWidth = 2; g.strokeRect(40, 40, W - 80, H - 80);
  const l = goldLogo(logo, 380); g.drawImage(l, (W - l.width) / 2, H * .80); return canvasTex(c);
}
const roundRect = (s, x, y, w, h, r) => { s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };

/* ---------- little 3D flowers and petals (real geometry, so they turn in the light) ---------- */
function petalGeo(w = .62, cup = .28, nx = 4, ny = 7) {
  const g = new THREE.PlaneGeometry(1, 1, nx, ny), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) * 2, v = p.getY(i) + .5, e = 2 * Math.pow(v, .85) - 1, half = w * .5 * Math.sqrt(Math.max(0, 1 - e * e)) * (.42 + .58 * inOut(clamp(v / .55))); p.setXYZ(i, u * half, v, cup * (u * u * .32 + v * v * .55 - .1)); }
  g.computeVertexNormals(); return g;
}
function merge(parts) {                                     // [{geo, color, m}]
  const P = [], N = [], C = [], I = []; let o = 0;
  for (const { geo, color, m, tip } of parts) {
    const g = geo.clone(); if (m) g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, c = new THREE.Color(color), t = new THREE.Color(tip || color), uv = geo.attributes.uv, q = new THREE.Color();
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); q.copy(c).lerp(t, uv.getY(i)); C.push(q.r, q.g, q.b); }
    for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o); o += p.count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}
function flowerGeo(layers) {
  const parts = [];
  layers.forEach(({ n, len, lift, off = 0, w, a, b }, k) => { const pg = petalGeo(w, .34); for (let i = 0; i < n; i++) parts.push({ geo: pg, color: a, tip: b, m: new THREE.Matrix4().makeRotationZ((i + off) * 2 * Math.PI / n).multiply(new THREE.Matrix4().makeRotationX(lift)).multiply(new THREE.Matrix4().makeScale(len, len, len)).multiply(new THREE.Matrix4().makeTranslation(0, .06, k * .03)) }); });
  parts.push({ geo: new THREE.SphereGeometry(.15, 8, 6).scale(1, 1, .6).translate(0, 0, .05), color: '#e09a1c', tip: '#f8cf4a' }); return merge(parts);
}
const GEO = {
  jasmine: flowerGeo([{ n: 7, len: 1, lift: .22, w: .66, a: '#efe6c8', b: '#ffffff' }, { n: 5, len: .66, lift: .6, off: .5, w: .68, a: '#f3ead0', b: '#ffffff' }]),
  rose: flowerGeo([{ n: 6, len: 1, lift: .25, w: .92, a: '#8f1218', b: '#d8323a' }, { n: 5, len: .74, lift: .62, off: .5, w: .95, a: '#a5161d', b: '#e4474b' }, { n: 4, len: .48, lift: 1.0, w: 1, a: '#b51c22', b: '#ee6a62' }]),
  petal: petalGeo(.8, .5, 4, 7).translate(0, -.5, 0), leaf: petalGeo(.42, .5, 2, 5)
};
const vtx = () => new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const tint = () => new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
const PETALS = ['#fffaf0', '#fff4e4', '#ffe3dc', '#f9c9c4', '#fffaf0', '#d5343b', '#f6b95a'], LEAVES = ['#5d7f2c', '#7c9a3d', '#466a22', '#93ad4f'];
const lights = () => { const h = new THREE.HemisphereLight(0xffffff, 0xd9c9a8, 2.1), d = new THREE.DirectionalLight(0xfff3dc, 1.9); d.position.set(-.55, 1.7, 1.5); return [h, d]; };

/* ---------- opening transition: a full-screen shower of flowers, in front of everything ---------- */
export class FlowerShower {
  constructor() {
    this.scene = new THREE.Scene(); this.scene.add(...lights()); this.cam = new THREE.PerspectiveCamera(50, 1, .1, 20); this.o = new THREE.Object3D(); this.sets = [];
    const add = (geo, mat, n, size, colors) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; this.scene.add(m); const a = [];
      for (let i = 0; i < n; i++) { const z = -rnd(2.2, 5); a.push({ x: rnd(-1.15, 1.15), z, delay: rnd(0, 1) * .55 + rnd(0, 1) * .55, dur: rnd(1.25, 1.75), s: rnd(...size), rx: rnd(0, 6), ry: rnd(0, 6), rz: rnd(0, 6), wx: rnd(-3, 3), wy: rnd(-3, 3), wz: rnd(-1.6, 1.6), sway: rnd(.03, .16), ph: rnd(0, 6) }); if (colors) m.setColorAt(i, new THREE.Color(colors[Math.floor(rnd(0, colors.length))])); }
      this.sets.push({ m, a, flat: geo !== GEO.petal }); };
    add(GEO.jasmine, vtx(), 235, [.13, .29]); add(GEO.rose, vtx(), 84, [.12, .25]); add(GEO.petal, tint(), 340, [.13, .32], PETALS);
    this.t = 99;
  }
  play() { this.t = 0; }
  get active() { return this.t < 3; }
  update(dt, aspect) {
    if (!this.active) return; this.t += dt; this.cam.aspect = aspect; this.cam.updateProjectionMatrix(); const k = Math.tan(25 * Math.PI / 180), o = this.o;
    for (const { m, a, flat } of this.sets) { a.forEach((p, i) => {
      const u = (this.t - p.delay) / p.dur, hh = -p.z * k, hw = hh * Math.max(aspect, .55), s = p.s * (.75 + .25 * Math.min(aspect, 1.6));
      if (u <= 0 || u >= 1) o.scale.setScalar(0); else o.scale.setScalar(s);
      const f = u * .75 + u * u * .25; o.position.set(p.x * hw + Math.sin(this.t * 2 + p.ph) * p.sway * hw, hh + s * 1.2 - f * (2 * hh + s * 2.4), p.z);
      flat ? o.rotation.set(p.wx * .22 * this.t + (p.rx - 3) * .18, p.wy * .22 * this.t + (p.ry - 3) * .18, p.rz + p.wz * this.t) : o.rotation.set(p.rx + p.wx * this.t, p.ry + p.wy * this.t, p.rz + p.wz * this.t);
      o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; }
  }
}

/* ---------- the diorama ---------- */
export class Diorama {
  constructor(T, { preview = false } = {}) {
    this.group = new THREE.Group(); this.lean = 0; this.leanDrawn = 0; this.t = 0; this.running = false; this.shadowsDirty = true; this.seat = new THREE.Vector3(); const G = this.group; this.o = new THREE.Object3D();
    const [h, d] = lights(); d.castShadow = true; d.shadow.mapSize.set(1536, 1536); const sc = d.shadow.camera; sc.left = -.95; sc.right = .95; sc.top = 1.25; sc.bottom = -.85; sc.near = .2; sc.far = 4.5; d.shadow.radius = 5; d.shadow.bias = -.0012; d.shadow.normalBias = .004; d.target.position.set(0, .35, .35); G.add(h, d, d.target);

    // floor: a clean garden over the printed picture, so the couple really leaves the card
    const fm = document.createElement('canvas'); fm.width = 256; fm.height = 256; { const g = fm.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, '#fff'); l.addColorStop(.978, '#fff'); l.addColorStop(1, '#000'); g.fillStyle = l; g.fillRect(1, 1, 254, 255); }
    const FL = 1312 / 1200; this.floorMat = new THREE.MeshBasicMaterial({ map: T.floor, alphaMap: new THREE.CanvasTexture(fm), transparent: true, opacity: 0, depthWrite: false }); this.floorMat.color.setScalar(1.35);
    const flat = (w, l, z, mat, y, ro) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat); m.rotation.x = -Math.PI / 2; m.position.set(0, y, z); m.renderOrder = ro; G.add(m); return m; };
    flat(1, FL, FL / 2 - HINGE, this.floorMat, .001, 1);
    this.floorShadow = flat(1, CARD_H, CARD_H / 2 - HINGE, new THREE.ShadowMaterial({ opacity: .42, depthWrite: false }), .002, 2); this.floorShadow.receiveShadow = true;

    // back wall + arch open together like the cover of a card
    const wall = this.wall = new THREE.Group(); G.add(wall);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, WALL_H, .012), [0, 0, 0, 0, 1, 2].map(i => i === 1 ? new THREE.MeshBasicMaterial({ map: T.garden }) : new THREE.MeshLambertMaterial(i ? { map: coverTexture(T.logo.image) } : { color: '#c9a25a' }))); box.receiveShadow = true; box.position.set(0, WALL_H / 2, -.006); wall.add(box);
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(1, WALL_H), new THREE.ShadowMaterial({ opacity: .36, depthWrite: false })); ws.position.set(0, WALL_H / 2, .002); ws.receiveShadow = true; ws.renderOrder = 3; wall.add(ws);
    const pts = archPoints(), sh = new THREE.Shape(); [[.5, 0], [.5, WALL_H], [-.5, WALL_H], [-.5, 0]].forEach(([x, y], i) => sh[i ? 'lineTo' : 'moveTo'](x, y)); [...pts].reverse().forEach(([x, y]) => sh.lineTo(x, y));
    const ag = new THREE.ExtrudeGeometry(sh, { depth: .022, bevelEnabled: false, curveSegments: 1 }), uv = ag.attributes.uv, ap = ag.attributes.position; for (let i = 0; i < uv.count; i++) uv.setXY(i, ap.getX(i) + .5, ap.getY(i) / WALL_H);
    this.arch = new THREE.Group(); const am = new THREE.Mesh(ag, [new THREE.MeshLambertMaterial({ map: archTexture(pts), color: 0xf4f4f4 }), new THREE.MeshLambertMaterial({ color: '#d2a659' })]); am.castShadow = true; this.arch.add(am); wall.add(this.arch);

    const card = (tex, w, x, yBottom, ro, { flip = false, alphaTest = .01, crop = 1, reveal = false, segs = 1, shadow = false, depthWrite = false } = {}) => {
      const ih = tex.image.height / tex.image.width * w * crop, g = new THREE.PlaneGeometry(w, ih, segs, segs); g.translate(0, ih / 2, 0); if (crop < 1) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - crop + u.getY(i) * crop); }
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest, side: THREE.DoubleSide, depthWrite }), mesh = new THREE.Mesh(g, m); if (reveal) { const U = mesh.userData.reveal = { value: 1 }; m.onBeforeCompile = s => { s.uniforms.uR = U; s.fragmentShader = 'uniform float uR;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', 'diffuseColor.a*=1.-smoothstep(uR*1.2-.2,uR*1.2,vMapUv.x+(1.-vMapUv.y)*.0);\n#include <alphatest_fragment>'); }; }
      if (flip) mesh.scale.x = -1; mesh.position.set(x, yBottom, 0); mesh.renderOrder = ro; const holder = new THREE.Group(); holder.add(mesh); holder.userData.mesh = mesh;
      if (shadow) { mesh.castShadow = true; mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .5, side: THREE.DoubleSide }); } return holder; };

    this.veil = card(T.veil_top, .345, .5 - .345 / 2, WALL_H - .345 * T.veil_top.image.height / T.veil_top.image.width, 10); wall.add(this.veil);
    this.tag = card(T.tagline, .63, 0, .828, 11, { reveal: true }); wall.add(this.tag);
    this.logo = card(T.logo, .345, 0, .872, 12, { reveal: true }); wall.add(this.logo);
    this.love = card(T.love, .235, -.262, .575, 20, { reveal: true }); G.add(this.love);

    // couple: gently rounded so it is not a flat cut-out when seen from the side
    this.couple = card(T.couple, 1100 / 1200 * .96, .0417 * .96, 0, 30, { segs: 28, shadow: true, depthWrite: true, alphaTest: .04 }); { const m = this.couple.userData.mesh, p = m.geometry.attributes.position, w = 1100 / 1200 * .96; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w * 2, y = p.getY(i) / .68; p.setZ(i, .055 * (1 - x * x) * Math.sin(Math.PI * clamp(.18 + y * .82))); } } G.add(this.couple);
    this.flR = card(T.flowers, .35, .335, -.03, 41, { flip: true, shadow: true }); this.flL = card(T.flowers, .37, -.325, -.03, 42, { shadow: true }); G.add(this.flR, this.flL);

    // the four services stand up from their printed places as little gold-edged cards
    const plate = document.createElement('canvas'); plate.width = 420; plate.height = 330; { const g = plate.getContext('2d'); const rr = (i, r) => { g.beginPath(); g.roundRect(i, i, 420 - 2 * i, 330 - 2 * i, r); }; rr(4, 34); g.fillStyle = '#1c2a12'; g.fill(); g.lineWidth = 7; g.strokeStyle = '#d3a855'; g.stroke(); rr(16, 24); g.lineWidth = 1.6; g.strokeStyle = 'rgba(230,195,120,.6)'; g.stroke(); }
    const pt = new THREE.CanvasTexture(plate); pt.colorSpace = THREE.SRGBColorSpace; pt.anisotropy = 8;
    this.icons = [-.345, -.115, .115, .345].map((x, i) => { const g = new THREE.Group(), a = card(pt, .2, 0, 0, 50, { shadow: true, depthWrite: true, alphaTest: .3 }), b = card(T['icon' + (i + 1)], .172, 0, .0155, 51); b.position.z = .012; const spin = new THREE.Group(); spin.add(a, b); g.add(spin); g.userData = { spin, plate: a, icon: b }; g.position.set(x, .004, DEPTH.icons); G.add(g); return g; });

    this.tv = this.makeTV(T); this.icons[1].userData.spin.add(this.tv);

    // 3D blossoms and leaves on the arch and along the ground
    const spots = []; const on = (parent, x, y, z, s, n) => spots.push({ parent, x, y, z, s, n });
    for (let i = 0; i < 26; i++) { const k = i / 25, a = k * Math.PI * .5; on(1, -.462 + .30 * (1 - Math.cos(a)) + rnd(-.022, .022), .77 + .375 * Math.sin(a) + rnd(-.022, .022), rnd(.03, .055), rnd(.017, .034) * (1.15 - Math.abs(k - .55) * .7), i); }
    for (let i = 0; i < 9; i++) on(1, .455 + rnd(-.022, .022), .44 - i * .034 + rnd(-.01, .01), rnd(.03, .05), rnd(.014, .025), i);
    for (let i = 0; i < 44; i++) { const x = -.465 + .93 * (i + rnd(.1, .9)) / 44; on(0, x, rnd(.012, .05) * (1.3 - Math.abs(x)), DEPTH.blooms + rnd(-.05, .075) - Math.abs(x) * .05, rnd(.02, .038), i); }
    for (let i = 0; i < 40; i++) { const x = -.44 + .90 * (i + rnd(.1, .9)) / 40; on(0, x, rnd(.012, .06), DEPTH.couple + rnd(.035, .10), rnd(.018, .034), i); }
    const mk = (geo, mat, n, parent) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = true; m.frustumCulled = false; (parent ? this.arch : G).add(m); return m; };
    this.blooms = [];
    for (const parent of [0, 1]) for (const kind of ['jasmine', 'rose']) { const list = spots.filter(s => s.parent === parent && ((s.n % 4 === 1) === (kind === 'rose'))); this.blooms.push({ m: mk(GEO[kind], vtx(), list.length, parent), list: list.map(s => ({ ...s, rx: parent ? rnd(-.45, .45) : rnd(-1.0, -.25), ry: rnd(-.5, .5), rz: rnd(0, 6), d: rnd(0, .9) })) }); }
    for (const parent of [0, 1]) { const list = spots.filter(s => s.parent === parent).flatMap(s => [0, 1].map(() => ({ ...s, z: s.z - .014, s: s.s * rnd(1.3, 2), rx: parent ? rnd(-.35, .35) : rnd(-.9, .2), ry: rnd(-.4, .4), rz: parent ? rnd(0, 6.28) : rnd(-1.5, 1.5), d: rnd(0, .5) }))); const m = mk(GEO.leaf, tint(), list.length, parent); list.forEach((_, i) => m.setColorAt(i, new THREE.Color(LEAVES[i % 4]))); this.blooms.push({ m, list }); }

    // petals that keep drifting down around the card
    this.air = new THREE.InstancedMesh(GEO.petal, tint(), 54); this.air.frustumCulled = false; G.add(this.air); this.airP = [];
    for (let i = 0; i < 54; i++) { this.airP.push({ x: rnd(-.78, .78), z: rnd(-.12, 1.25), sp: rnd(.13, .24), ph: rnd(0, 1), s: rnd(.018, .036), a: rnd(0, 6), b: rnd(0, 6), w: rnd(.6, 2), q: rnd(.02, .07) }); this.air.setColorAt(i, new THREE.Color(PETALS[i % PETALS.length])); }

    // butterfly: writes in the "love" lettering, then circles the couple
    const wing = document.createElement('canvas'); wing.width = wing.height = 256; { const g = wing.getContext('2d'), r = g.createRadialGradient(0, 130, 10, 60, 120, 200); r.addColorStop(0, '#fff8e2'); r.addColorStop(.5, '#f6c866'); r.addColorStop(1, '#c9781b'); g.fillStyle = r; g.strokeStyle = '#5b3410'; g.lineWidth = 9; g.beginPath(); g.moveTo(4, 128); g.bezierCurveTo(40, 20, 170, -10, 236, 26); g.bezierCurveTo(262, 80, 200, 140, 128, 140); g.bezierCurveTo(196, 160, 200, 220, 150, 244); g.bezierCurveTo(90, 254, 30, 200, 4, 128); g.fill(); g.stroke(); g.lineWidth = 3; for (const [x, y] of [[215, 45], [190, 105], [120, 40], [160, 225], [95, 215]]) { g.beginPath(); g.moveTo(6, 128); g.lineTo(x, y); g.stroke(); } g.fillStyle = '#fff6da'; for (const [x, y] of [[222, 48], [212, 82], [176, 178], [160, 226]]) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); } }
    const wt = new THREE.CanvasTexture(wing); wt.colorSpace = THREE.SRGBColorSpace; const wg = new THREE.PlaneGeometry(.062, .062).translate(.031, 0, 0), wm = new THREE.MeshBasicMaterial({ map: wt, alphaTest: .4, side: THREE.DoubleSide });
    this.fly = new THREE.Group(); this.wings = [1, -1].map(s => { const p = new THREE.Group(), m = new THREE.Mesh(wg, wm); p.scale.x = s; p.add(m); this.fly.add(p); return p; }); this.fly.add(new THREE.Mesh(new THREE.CapsuleGeometry(.0022, .03, 2, 6), new THREE.MeshBasicMaterial({ color: '#4a2a0d' }))); G.add(this.fly);
    this.pose(0);
  }
  /** the paper television that "Cinematic Films" turns into. Built facing backwards: it is the other side of the little card */
  makeTV(T) {
    const g = new THREE.Group(), { w, h, screen: sw, legs } = TV, sh = sw * 9 / 16, sy = legs + h - .045 - sh, lam = (color, o) => new THREE.MeshLambertMaterial({ color, ...o }), put = (geo, mat, x, y, z, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; g.add(m); return m; };
    const c = document.createElement('canvas'); c.width = 1024; c.height = Math.round(1024 * h / w); { const x = c.getContext('2d'), k = 1024 / w; paper(x, c.width, c.height); x.strokeStyle = '#c0913f'; x.lineWidth = 4; x.beginPath(); x.roundRect(11, 11, c.width - 22, c.height - 22, 34); x.stroke(); const l = goldLogo(T.logo.image, 124); x.drawImage(l, (c.width - l.width) / 2, c.height - .018 * k - l.height); }
    const layer = (inset, hole, depth, z, mats) => { const s = roundRect(new THREE.Shape(), -w / 2 + inset, legs + inset, w - 2 * inset, h - 2 * inset, .04), p = roundRect(new THREE.Path(), -sw / 2 - hole, sy - hole, sw + 2 * hole, sh + 2 * hole, .016); s.holes.push(p); const e = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 5 }), u = e.attributes.uv, q = e.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, q.getX(i) / w + .5, (q.getY(i) - legs) / h); return put(e, mats, 0, 0, z); };
    layer(0, .006, .03, .012, [lam('#ffffff', { map: canvasTex(c) }), lam('#d8b26a')]);                       // front sheet
    layer(.012, -.004, .012, 0, [lam('#c99b4c'), lam('#b98a3c')]);                                            // gold sheet behind it, showing as a thin rim
    put(new THREE.ShapeGeometry(roundRect(new THREE.Shape(), -w / 2 + .004, legs + .004, w - .008, h - .008, .04), 5), lam('#e6d3b1', { side: THREE.DoubleSide }), 0, 0, -.004);
    put(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ color: '#17110b' }), 0, sy + sh / 2, .002, false);
    const pic = this.pic = put(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ color: '#000000' }), 0, sy + sh / 2, .004, false); pic.visible = false;
    for (const s of [-1, 1]) { const l = put(new THREE.BoxGeometry(.03, legs + .03, .012), lam('#c99b4c'), s * w * .36, legs / 2, .012); l.rotation.z = s * .22; const a = put(new THREE.BoxGeometry(.011, .24, .006), lam('#d2a659'), s * .062, legs + h + .105, .008); a.rotation.z = -s * .5; put(new THREE.SphereGeometry(.014, 12, 8), lam('#e6c17a'), s * .119, legs + h + .21, .008); const k = put(new THREE.CylinderGeometry(.018, .018, .012, 20), lam('#c99b4c'), .40 + s * .028, legs + .036, .046); k.rotation.x = Math.PI / 2; k.scale.set(.8, 1, .8); }
    put(new THREE.CylinderGeometry(.045, .045, .014, 20, 1, false, -Math.PI / 2, Math.PI), lam('#e6c17a'), 0, legs + h - .002, .012).rotation.x = -Math.PI / 2;
    const fl = [[-.50, .02, .036, 'jasmine'], [-.455, -.01, .030, 'rose'], [-.41, .012, .026, 'jasmine'], [-.525, .068, .026, 'rose'], [-.37, -.004, .02, 'jasmine'], [-.53, .108, .019, 'jasmine']]; fl.forEach(([x, y, s, k], i) => { const m = put(GEO[k], vtx(), x, legs + y, .056); m.scale.setScalar(s); m.rotation.set(-.25, .15 * (i % 3 - 1), i); });
    g.rotation.y = Math.PI; g.visible = false; return g;
  }
  /** what the screen shows: a still at first, the film as soon as it runs */
  setPicture(tex) { const m = this.pic.material; if (!tex || m.map === tex) return; m.map = tex; m.color.set('#ffffff'); m.needsUpdate = true; }
  get filmOn() { return this.running && this.t > FILM_AT; }
  get filmNear() { return this.running && this.t > FOLD; }      // from here on, losing the card for a while must not start everything again
  play() { this.t = 0; this.running = true; this.group.visible = true; }
  update(dt) { this.t += dt; this.pose(this.t); }
  /** whole opening as a function of time, so it can be replayed or checked at any moment */
  pose(t) {
    t = Math.max(0, t - .4);                                // the flowers get a head start, then the card opens behind them
    const now = t, fold = inOut(seg(t, FOLD, FOLD_FOR)), folding = t > FOLD, hero = seg(t, LEAP, .8), grow = seg(t, GROW, GROW_FOR);
    if (folding) t = mix(4.8, .86, fold);                   // folding is the opening played backwards; whatever only sways or drifts keeps using `now`
    const D = DEPTH, g = this.group; const lean = this.lean; this.shadowsDirty = now < 5 || (now > LEAVE && now < LIT + .5) || Math.abs(lean - this.leanDrawn) > .01; if (this.shadowsDirty) this.leanDrawn = lean;
    this.floorMat.opacity = seg(t, .75, .35);
    // cover lifts up from the card
    const w = seg(t, .85, 1.35); this.wall.visible = t > .8; this.wall.rotation.x = (1 - outBack(inOut(w), .9)) * Math.PI / 2 * .985 - lean * inOut(w); this.wall.position.y = .012 * (1 - w);
    // layers slide apart: this is what gives the depth
    const s = (z, a, d = .9) => z * outBack(seg(t, a, d), 1.1);
    this.arch.position.z = .003 + s(D.arch, 1.7); this.veil.position.z = .004 + s(D.veil, 1.75); this.tag.position.z = .005 + s(D.tagline, 1.9); this.logo.position.z = .006 + s(D.logo, 1.9);
    this.logo.userData.mesh.userData.reveal.value = inOut(seg(t, 2.5, .9)); this.tag.userData.mesh.userData.reveal.value = inOut(seg(t, 2.95, .9));
    // couple: starts lying exactly on its printed place, then stands up and steps back
    const c = outBack(seg(t, 1.55, 1.15), .9), cs = inOut(seg(t, 1.55, 1.25)); this.couple.visible = t > .8; this.couple.rotation.x = -(1 - c) * Math.PI / 2 - lean * clamp(c); this.couple.position.set(0, .006 - .03 * cs, (1166 / 1200 - HINGE) * (1 - cs) + D.couple * cs); this.couple.scale.setScalar(1 / .96 * (1 - cs) + cs); if (folding) this.couple.scale.z = clamp((t - .95) / .6, .02);   // flat again before the cover comes down on it
    const rise = (o, a, z, d = .8) => { const k = seg(t, a, d); o.visible = k > 0; o.position.z = z; o.rotation.x = -lean; o.scale.set(1, Math.max(.001, outBack(k, 1.5)), 1); };
    rise(this.flR, 2.2, D.flowersR); rise(this.flL, 2.3, D.flowersL);
    this.icons.forEach((o, i) => { const k = seg(t, 2.75 + i * .13, .7); o.visible = k > 0; o.rotation.x = -Math.PI / 2 + (Math.PI / 2 - .34 - lean * .55) * outBack(k, 1.7); o.scale.setScalar(folding ? Math.max(.001, Math.min(1, k * 5)) : 1); });
    this.love.position.z = D.love; this.love.rotation.x = -lean; this.love.visible = t > 3.2; this.love.position.y = Math.sin(now * 1.1) * .004;
    const lk = seg(t, 3.3, 1.5); this.love.userData.mesh.userData.reveal.value = inOut(lk);
    // wind
    const wind = Math.sin(now * 1.3) * .012 + Math.sin(now * 2.1 + 1) * .006; this.flL.rotation.z = wind; this.flR.rotation.z = -wind * .8; this.veil.rotation.y = Math.sin(now * .9) * .015;
    const o = this.o;
    for (const { m, list } of this.blooms) { list.forEach((b, i) => { const k = outBack(seg(t, 2.35 + b.d, .7), 2); o.position.set(b.x, b.y, b.z); o.rotation.set(b.rx, b.ry, b.rz + wind * 2); o.scale.setScalar(Math.max(1e-4, b.s * k)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; m.visible = t > 2.3; }
    // drifting petals
    const at = Math.max(0, now - 1.2), shut = fold > .9, G0 = shut ? .045 : .008; this.airP.forEach((p, i) => { const cyc = p.ph + at * p.sp, u = cyc % 1, y = 1.42 - u * 1.55, on = Math.abs(p.x) < .49 && p.z > 0; const yy = on ? Math.max(G0, y) : y - .12, land = on && y < G0; const fade = Math.min(1, u * 9, (1 - u) * 11) * clamp(at * 1.2) * (Math.abs(p.x) < .62 && p.z > TV.z - .1 ? 1 - grow : 1); o.position.set(p.x + Math.sin(cyc * 9 + p.a) * p.q, yy, p.z + Math.cos(cyc * 7 + p.b) * p.q); land ? o.rotation.set(-Math.PI / 2, 0, p.a) : o.rotation.set(p.a + now * p.w, p.b + now * p.w * .7, p.a); o.scale.setScalar(Math.max(1e-4, p.s * fade)); o.updateMatrix(); this.air.setMatrixAt(i, o.matrix); }); this.air.instanceMatrix.needsUpdate = true;
    // "Cinematic Films": dips when the butterfly lands on it, leaps clear of the closing cover, then turns round and grows into the TV
    const H = this.icons[1], { spin, plate, icon } = H.userData, up = inOut(hero), G = inOut(grow), ph = .2 * 330 / 420, full = TV.legs + TV.h, wide = TV.w * TV.size, tall = full * TV.size;
    const dip = now > LAND ? Math.exp(-(now - LAND) * 5) * Math.sin((now - LAND) * 15) * .2 : 0;
    const bob = Math.sin((now - LEAP) * 3) * .008 * up * (1 - G), w1 = mix(mix(.2, .36, up), wide, G), h1 = mix(mix(ph, ph * 1.8, up), tall, outBack(grow, .7));
    if (folding) { H.visible = true; H.scale.setScalar(1); }
    if (folding || now > LAND) H.rotation.x = mix(-.34 - lean * .55, -lean, up) - dip;
    H.position.set(mix(-.115, 0, up), mix(mix(.004, .30, up) + .10 * Math.sin(Math.PI * hero), .042, G) + bob, mix(mix(D.icons, 1.26, up), TV.z, G));
    const turn = Math.PI * inOut(seg(grow, .05, .7)), back = Math.cos(turn) < 0; spin.rotation.y = turn; plate.visible = icon.visible = !back; this.tv.visible = back;
    for (const o of [plate, icon]) o.scale.set(w1 / .2, h1 / ph, 1); this.tv.scale.set(w1 / TV.w, h1 / full, w1 / TV.w);
    // the screen comes on like an old set: a bright line that opens up
    const on = now - LIT; this.pic.visible = on > 0; if (on > 0) { const k = outCubic(seg(on, .12, .3)); this.pic.scale.set(outCubic(seg(on, 0, .14)), mix(.012, 1, k), 1); }
    // butterfly: writes the lettering, circles the couple, then sits down on "Cinematic Films" and rides along
    const f = this.fly; f.visible = now > 3.1; if (f.visible) {
      const fk = seg(now, 3.3, 1.5), wp = [-.40 + fk * .27, .70 - fk * .05 + Math.sin(now * 6) * .012, D.love + .03], q = now - 4.8, e = inOut(clamp(q / 1.6)), i = outCubic(seg(now, 3.1, .3));
      const x = wp[0] * (1 - e) + (Math.sin(q * .55 + 3.5) * .36) * e, y = (wp[1] + (1 - i) * .25) * (1 - e) + (.88 + Math.sin(q * 1.1) * .11) * e, z = wp[2] * (1 - e) + (.50 + Math.cos(q * .55 + 3.5) * .17) * e;
      f.position.set(x, y * Math.cos(lean), z - y * Math.sin(lean));
      const go = seg(now, LEAVE, LAND - LEAVE), k = inOut(go), hop = Math.sin(Math.PI * grow), air = Math.max(1 - inOut(seg(go, .85, .15)), Math.min(1, hop * 2.5));      // air: 1 flying, 0 sitting
      if (go > 0) { this.seat.set(.30 * G, h1 + .036, .012 * (1 - G) - .012 * G).applyEuler(H.rotation).add(H.position); f.position.lerp(this.seat, k); f.position.y += Math.sin(Math.PI * k) * .10 + hop * .13; f.position.z += Math.sin(Math.PI * k) * .24 + hop * .08; f.position.x += Math.sin(go * Math.PI * 2) * .07 * (1 - go); }
      const fly = go > 0 ? air : 1, flap = mix(.55 + Math.sin(now * 2.4) * .38, Math.sin(now * 21) * .95, fly);
      f.rotation.set(-.55 * mix(.3, 1, fly) - lean, Math.sin(now * .7) * .4 * mix(.4, 1, fly), mix(-.12, -.35 + Math.sin(now * 1.7) * .25, fly)); this.wings[0].rotation.y = -flap; this.wings[1].rotation.y = flap; f.scale.setScalar(1 + .55 * k);
    }
  }
}
