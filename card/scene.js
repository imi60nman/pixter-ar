// The pop-up scene. Units: 1 = card width. x right, y up, z towards the viewer, origin at the hinge on the card's back edge.
import * as THREE from './lib/three.module.min.js';

export const CARD_H = 3308 / 2479, HINGE = 0.035;       // hinge sits 3.5% in from the card's top edge
const WALL_H = 1.18;
// Distance of every layer from the garden wall. This is the 3D spacing: change it here.
export const DEPTH = { garden: 0, veil: .075, tagline: .10, logo: .125, arch: .17, love: .27, couple: .38, flowersR: .52, flowersL: .56, blooms: .60, icons: .965 };

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t, a, d) => clamp((t - a) / d);
const outCubic = x => 1 - (1 - x) ** 3, inOut = x => x * x * (3 - 2 * x);
const outBack = (x, s = 1.2) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
let seed = 7; const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed / 2147483647); };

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
    this.group = new THREE.Group(); this.lean = 0; this.leanDrawn = 0; this.t = 0; this.running = false; this.shadowsDirty = true; const G = this.group; this.o = new THREE.Object3D();
    const [h, d] = lights(); d.castShadow = true; d.shadow.mapSize.set(1536, 1536); const sc = d.shadow.camera; sc.left = -.95; sc.right = .95; sc.top = 1.25; sc.bottom = -.85; sc.near = .2; sc.far = 4.5; d.shadow.radius = 5; d.shadow.bias = -.0012; d.shadow.normalBias = .004; d.target.position.set(0, .35, .35); G.add(h, d, d.target);

    // floor: a clean garden over the printed picture, so the couple really leaves the card
    const fm = document.createElement('canvas'); fm.width = 256; fm.height = 256; { const g = fm.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256); const l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, '#fff'); l.addColorStop(.978, '#fff'); l.addColorStop(1, '#000'); g.fillStyle = l; g.fillRect(1, 1, 254, 255); }
    const FL = 1312 / 1200; this.floorMat = new THREE.MeshBasicMaterial({ map: T.floor, alphaMap: new THREE.CanvasTexture(fm), transparent: true, opacity: 0, depthWrite: false }); this.floorMat.color.setScalar(1.35);
    const flat = (w, l, z, mat, y, ro) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), mat); m.rotation.x = -Math.PI / 2; m.position.set(0, y, z); m.renderOrder = ro; G.add(m); return m; };
    flat(1, FL, FL / 2 - HINGE, this.floorMat, .001, 1);
    this.floorShadow = flat(1, CARD_H, CARD_H / 2 - HINGE, new THREE.ShadowMaterial({ opacity: .42, depthWrite: false }), .002, 2); this.floorShadow.receiveShadow = true;

    // back wall + arch open together like the cover of a card
    const wall = this.wall = new THREE.Group(); G.add(wall);
    const box = new THREE.Mesh(new THREE.BoxGeometry(1, WALL_H, .012), [0, 0, 0, 0, 1, 2].map(i => i === 1 ? new THREE.MeshBasicMaterial({ map: T.garden }) : new THREE.MeshLambertMaterial({ color: i ? '#efe2cb' : '#c9a25a' }))); box.position.set(0, WALL_H / 2, -.006); wall.add(box);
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
    this.icons = [-.345, -.115, .115, .345].map((x, i) => { const g = new THREE.Group(), a = card(pt, .2, 0, 0, 50, { shadow: true, depthWrite: true, alphaTest: .3 }), b = card(T['icon' + (i + 1)], .172, 0, .0155, 51); b.position.z = .012; g.add(a, b); g.position.set(x, .004, DEPTH.icons); G.add(g); return g; });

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
  play() { this.t = 0; this.running = true; this.group.visible = true; }
  update(dt) { this.t += dt; this.pose(this.t); }
  /** whole opening as a function of time, so it can be replayed or checked at any moment */
  pose(t) {
    t = Math.max(0, t - .4);                                // the flowers get a head start, then the card opens behind them
    const D = DEPTH, g = this.group; const lean = this.lean; this.shadowsDirty = t < 5 || Math.abs(lean - this.leanDrawn) > .01; if (this.shadowsDirty) this.leanDrawn = lean;
    this.floorMat.opacity = seg(t, .75, .35);
    // cover lifts up from the card
    const w = seg(t, .85, 1.35); this.wall.visible = t > .8; this.wall.rotation.x = (1 - outBack(inOut(w), .9)) * Math.PI / 2 * .985 - lean * inOut(w); this.wall.position.y = .012 * (1 - w);
    // layers slide apart: this is what gives the depth
    const s = (z, a, d = .9) => z * outBack(seg(t, a, d), 1.1);
    this.arch.position.z = .003 + s(D.arch, 1.7); this.veil.position.z = .004 + s(D.veil, 1.75); this.tag.position.z = .005 + s(D.tagline, 1.9); this.logo.position.z = .006 + s(D.logo, 1.9);
    this.logo.userData.mesh.userData.reveal.value = inOut(seg(t, 2.5, .9)); this.tag.userData.mesh.userData.reveal.value = inOut(seg(t, 2.95, .9));
    // couple: starts lying exactly on its printed place, then stands up and steps back
    const c = outBack(seg(t, 1.55, 1.15), .9), cs = inOut(seg(t, 1.55, 1.25)); this.couple.visible = t > .8; this.couple.rotation.x = -(1 - c) * Math.PI / 2 - lean * clamp(c); this.couple.position.set(0, .006 - .03 * cs, (1166 / 1200 - HINGE) * (1 - cs) + D.couple * cs); this.couple.scale.setScalar(1 / .96 * (1 - cs) + cs);
    const rise = (o, a, z, d = .8) => { const k = seg(t, a, d); o.visible = k > 0; o.position.z = z; o.rotation.x = -lean; o.scale.set(1, Math.max(.001, outBack(k, 1.5)), 1); };
    rise(this.flR, 2.2, D.flowersR); rise(this.flL, 2.3, D.flowersL);
    this.icons.forEach((o, i) => { const k = seg(t, 2.75 + i * .13, .7); o.visible = k > 0; o.rotation.x = -Math.PI / 2 + (Math.PI / 2 - .34 - lean * .55) * outBack(k, 1.7); });
    this.love.position.z = D.love; this.love.rotation.x = -lean; this.love.visible = t > 3.2; this.love.position.y = Math.sin(t * 1.1) * .004;
    const lk = seg(t, 3.3, 1.5); this.love.userData.mesh.userData.reveal.value = inOut(lk);
    // wind
    const wind = Math.sin(t * 1.3) * .012 + Math.sin(t * 2.1 + 1) * .006; this.flL.rotation.z = wind; this.flR.rotation.z = -wind * .8; this.veil.rotation.y = Math.sin(t * .9) * .015;
    const o = this.o;
    for (const { m, list } of this.blooms) { list.forEach((b, i) => { const k = outBack(seg(t, 2.35 + b.d, .7), 2); o.position.set(b.x, b.y, b.z); o.rotation.set(b.rx, b.ry, b.rz + wind * 2); o.scale.setScalar(Math.max(1e-4, b.s * k)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; m.visible = t > 2.3; }
    // drifting petals
    const at = Math.max(0, t - 1.2); this.airP.forEach((p, i) => { const cyc = p.ph + at * p.sp, u = cyc % 1, y = 1.42 - u * 1.55, on = Math.abs(p.x) < .49 && p.z > 0; const yy = on ? Math.max(.008, y) : y - .12, land = on && y < .008; const fade = Math.min(1, u * 9, (1 - u) * 11) * clamp(at * 1.2); o.position.set(p.x + Math.sin(cyc * 9 + p.a) * p.q, yy, p.z + Math.cos(cyc * 7 + p.b) * p.q); land ? o.rotation.set(-Math.PI / 2, 0, p.a) : o.rotation.set(p.a + t * p.w, p.b + t * p.w * .7, p.a); o.scale.setScalar(Math.max(1e-4, p.s * fade)); o.updateMatrix(); this.air.setMatrixAt(i, o.matrix); }); this.air.instanceMatrix.needsUpdate = true;
    // butterfly
    const f = this.fly; f.visible = t > 3.1; if (f.visible) { let x, y, z, flap = Math.sin(t * 21) * .95; const wp = [-.40 + lk * .27, .70 - lk * .05 + Math.sin(t * 6) * .012, D.love + .03]; const q = t - 4.8, e = inOut(clamp(q / 1.6)); const ox = Math.sin(q * .55 + 3.5) * .36, oy = .88 + Math.sin(q * 1.1) * .11, oz = .50 + Math.cos(q * .55 + 3.5) * .17; const i = outCubic(seg(t, 3.1, .3)); x = wp[0] * (1 - e) + ox * e; y = (wp[1] + (1 - i) * .25) * (1 - e) + oy * e; z = wp[2] * (1 - e) + oz * e; f.position.set(x, y * Math.cos(lean), z - y * Math.sin(lean)); f.rotation.set(-.55 - lean, Math.sin(t * .7) * .4, -.35 + Math.sin(t * 1.7) * .25); this.wings[0].rotation.y = -flap; this.wings[1].rotation.y = flap; }
  }
}
