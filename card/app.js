import * as THREE from './lib/three.module.min.js';
import { squarePose } from './qr-pose.js?v=2';
import { Diorama, FlowerShower, loadTextures, CARD_H, HINGE } from './scene.js?v=2';

const $ = id => document.getElementById(id), show = (id, on) => $(id).classList.toggle('off', !on);
const q = new URLSearchParams(location.search), stage = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .02, 60); camera.matrixAutoUpdate = false;
const S = { mode: null, dio: null, shower: null, seen: false, lastSeen: 0, played: false, target: null, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), video: null };
window.__ar = S; S.camera = camera; S.renderer = renderer;

/* card space (x right, y up the card, z out of it) <- scene space (y out of the card, z towards the reader) */
const CARD_FROM_SCENE = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, CARD_H / 2 - HINGE, 0);

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h;
  if (S.mode === 'ar' && S.pw) {                              // match the lens to the part of the video that is on screen (object-fit: cover)
    const shownH = Math.max(h, w * S.ph / S.pw); camera.fov = 2 * Math.atan((S.ph / 2 / S.focal) * (h / shownH)) * 180 / Math.PI;
  } else camera.fov = w / h < .8 ? 44 : 34;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// Seen from high above, upright layers would show only their top edges, so they lean back to keep facing the viewer.
const LEAN_FROM = 48 * Math.PI / 180, LEAN_MAX = 46 * Math.PI / 180, eye = new THREE.Vector3();
function lean(dt) { eye.setFromMatrixPosition(camera.matrix); const up = Math.atan2(eye.y - .3, Math.hypot(eye.x, eye.z - .4)), to = Math.min(LEAN_MAX, Math.max(0, (up - LEAN_FROM) * 1.1)); S.dio.lean += (to - S.dio.lean) * (1 - Math.exp(-dt * 5)); }

function open() { S.played = true; S.dio.play(); S.shower.play(); show('guide', false); S.toolsAt = performance.now() + 5200; }
$('replay').onclick = () => open();

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; if (!S.dio) return;
  if (S.mode === 'ar') track(now, dt); else if (S.mode === 'view') orbit(dt); if (S.mode && scene.visible) lean(dt);
  if (S.freeze !== undefined) { S.dio.pose(S.freeze); S.shower.t = S.freeze - 1e-4; S.shower.update(1e-4, camera.aspect); } else { if (S.played) S.dio.update(dt); S.shower.update(dt, camera.aspect); }
  const tools = S.mode && S.played && now > S.toolsAt && (S.mode === 'view' || scene.visible); if (tools !== S.tools) show('tools', S.tools = tools);
  draw();
}
function draw() {
  if (S.dio.shadowsDirty || S.freeze !== undefined) renderer.shadowMap.needsUpdate = true;
  renderer.clear(); if (scene.visible) renderer.render(scene, camera); if (S.shower.active) { renderer.clearDepth(); renderer.render(S.shower.scene, S.shower.cam); }
}

/* ---------- AR ---------- */
const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
function onPose(world) {
  if (!world) { S.seen = false; return; }
  // tracker units are target pixels, origin at the card's lower left. Bring to card widths, origin at the centre.
  m4.fromArray(world).decompose(v3, qt, sc); const [w, h] = S.dims; const c = new THREE.Vector3(w / 2, h / 2, 0).applyQuaternion(qt).add(v3).divideScalar(w);
  const now = performance.now(); S.cardAt = now; if (S.src === 'qr' && ++S.cardHits < 4) return;   // be sure it is really the card before leaving the QR
  place('card', c, qt); S.seen = true;
}
function place(src, p, q) {
  const now = performance.now(), gap = now - S.lastSeen, swap = S.src !== src; S.target = { p: p.clone(), q: q.clone() };
  if (swap || gap > 900 || !S.played) { S.pos.copy(p); S.quat.copy(q); }
  S.src = src; S.lastSeen = now; S.cardHits = 0; if (S.print) S.print.visible = src === 'qr';
  if (swap || !S.played || gap > 6000) open(); else show('guide', false);
}

/* ---------- opening from the QR code alone ---------- */
const QR_FILL = .60, QR_DOWN = .30;                           // on a lone QR code the card opens at 60% of the screen's width, a little below the code's centre
async function qrLoop() {
  if (S.qrOn) return; S.qrOn = true; const wk = new Worker('qr-worker.js?v=2'), ask = () => new Promise((ok, no) => { wk.onmessage = e => ok(e.data); wk.onerror = no; const d = S.pctx.getImageData(0, 0, S.pw, S.ph); wk.postMessage({ buf: d.data.buffer, w: S.pw, h: S.ph }, [d.data.buffer]); });
  let first = 0, was = null; const rest = ms => new Promise(r => setTimeout(r, ms));
  try { while (S.mode === 'ar') {
    const now = performance.now(); if (!S.pctx || now - (S.cardAt || -1e9) < 1500) { first = 0; await rest(200); continue; }     // the whole card is in view, no need for the code
    const w = S.pw, h = S.ph, f = S.focal, r = await ask(); if (!r || !/pixter/i.test(r.text) || w !== S.pw) { if (now - first > 1500) first = 0; await rest(S.src === 'qr' ? 15 : 60); continue; }
    first = first || now; const side = Math.max(Math.hypot(r.c[1][0] - r.c[0][0], r.c[1][1] - r.c[0][1]), Math.hypot(r.c[3][0] - r.c[0][0], r.c[3][1] - r.c[0][1]));
    // a small code may belong to a card that is fully in view: give the card a moment to be found first
    if (S.src !== 'qr' && side < w * .17 && performance.now() - first < 1600) { await rest(60); continue; }
    const P = squarePose(r.c, f, w, h, S.src === 'qr' ? was : null); if (P && P.err < .02 && performance.now() - (S.cardAt || -1e9) > 600) {
      was = P.q.clone(); if (S.src !== 'qr' || performance.now() - S.lastSeen > 2500) S.qrScale = Math.min(6, Math.max(.8, QR_FILL * -P.p.z * 2 * Math.tan(camera.fov * Math.PI / 360) * Math.min(camera.aspect, .62)));
      place('qr', P.p.divideScalar(S.qrScale).add(v3.set(0, -QR_DOWN, 0).applyQuaternion(P.q)), P.q); }
    await rest(10);
  } } catch (e) { console.warn('QR reader stopped', e); } finally { wk.terminate(); S.qrOn = false; }
}
function track(now, dt) {
  if (S.proc && S.video.readyState >= 2) S.pctx.drawImage(S.video, 0, 0, S.pw, S.ph);
  if (S.target) {
    // glide to the tracked pose: quick for real movement, calm for jitter
    const move = S.pos.distanceTo(S.target.p) * 9 + S.quat.angleTo(S.target.q) * 7, k = 1 - Math.exp(-dt * Math.min(60, 10 + move * 160)); S.pos.lerp(S.target.p, k); S.quat.slerp(S.target.q, k);
    camera.matrix.compose(S.pos, S.quat, one).multiply(CARD_FROM_SCENE).invert(); camera.matrixWorldNeedsUpdate = true;
  }
  const held = S.played && now - S.lastSeen < 1100 || S.seen; scene.visible = !!S.target && held;
  if (S.played && !held) { $('hint').textContent = 'Point back at the card or its QR code'; show('guide', true); }
}
async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no camera'), { name: 'Unsupported' });
  const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } } });
  const v = S.video || document.createElement('video'); v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.autoplay = true; v.srcObject = stream; stage.prepend(v); S.video = v;
  if (!v.videoWidth) await new Promise(r => v.addEventListener('loadedmetadata', r, { once: true })); await v.play().catch(() => {});
}
async function startTracker() {
  const { C: Controller } = await S.lib; S.ctl?.dispose?.();
  const v = S.video, k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight)); S.pw = Math.round(v.videoWidth * k / 2) * 2; S.ph = Math.round(v.videoHeight * k / 2) * 2; S.vw = v.videoWidth;
  S.proc = Object.assign(document.createElement('canvas'), { width: S.pw, height: S.ph }); S.pctx = S.proc.getContext('2d', { willReadFrequently: true }); S.pctx.drawImage(v, 0, 0, S.pw, S.ph);
  const c = S.ctl = new Controller({ inputWidth: S.pw, inputHeight: S.ph, maxTrack: 1, warmupTolerance: 2, missTolerance: 8, filterMinCF: .001, filterBeta: 1000, onUpdate: d => { if (d.type === 'updateMatrix') onPose(d.worldMatrix); } });
  // phone main cameras see about 63 degrees along the long side (the library assumes 45), and the right lens keeps the scene upright on the card
  S.focal = Math.max(S.pw, S.ph) / 2 / Math.tan(63 / 2 * Math.PI / 180); c.projectionTransform = [[S.focal, 0, S.pw / 2], [0, S.focal, S.ph / 2], [0, 0, 1]]; c.projectionMatrix = c._glProjectionMatrix({ projectionTransform: c.projectionTransform, width: S.pw, height: S.ph, near: 10, far: 1e5 });
  S.dims = c.addImageTargetsFromBuffer(await S.mind).dimensions[0]; await c.dummyRun(S.proc); c.processVideo(S.proc); resize();
}
async function startAR() {
  show('stop', false); show('load', true); document.body.classList.remove('view');
  try { await startCamera(); } catch (e) { return stopped(e); }
  S.mode = 'ar'; S.played = false; S.target = null; S.seen = false; S.src = null; S.cardHits = 0; $('loadmsg').textContent = 'Getting the flowers ready…';
  try { await ready; await startTracker(); } catch (e) { console.error(e); return stopped(Object.assign(e, { name: 'Tracker' })); }
  // turning the phone changes the picture's shape, so the tracker is set up again
  S.video.onresize = () => { if (S.video.videoWidth !== S.vw) startTracker(); };
  $('hint').textContent = 'Point at the card or its QR code'; show('load', false); show('guide', true); qrLoop(); await makePrint(); S.print.visible = S.src === 'qr';
}
function stopped(e) {
  show('load', false); show('stop', true); S.mode = null;
  $('stopmsg').textContent = { NotAllowedError: 'The card opens through your camera. Allow camera access for this page, then try again. The picture never leaves your phone.', Unsupported: 'This browser can’t use the camera. Open this page in Safari on iPhone or Chrome on Android.', NotFoundError: 'No camera found on this device. You can still look at the card in 3D.', NotReadableError: 'Another app is using the camera. Close it, then try again.', Tracker: 'Card scanning could not start on this phone. You can still look at the card in 3D.' }[e.name] || 'The camera did not start. Try again, or look at the card in 3D.';
}

/* ---------- 3D view without a camera ---------- */
const O = { yaw: -.32, pitch: .42, ty: -.32, tp: .42, idle: 0, down: null };
function orbit(dt) {
  O.idle += dt; if (!O.down && O.idle > 2.5) O.ty = Math.sin((O.idle - 2.5) * .35 - .55) * .5; O.yaw += (O.ty - O.yaw) * Math.min(1, dt * 5); O.pitch += (O.tp - O.pitch) * Math.min(1, dt * 5);
  const r = S.dist || (camera.aspect < .8 ? 3.15 : 2.9), t = new THREE.Vector3(0, .42, .45), p = new THREE.Vector3(Math.sin(O.yaw) * Math.cos(O.pitch), Math.sin(O.pitch), Math.cos(O.yaw) * Math.cos(O.pitch)).multiplyScalar(r).add(t);
  camera.matrix.lookAt(p, t, new THREE.Vector3(0, 1, 0)).setPosition(p); camera.matrixWorldNeedsUpdate = true;
}
S.orbit = O;
$('gl').addEventListener('pointerdown', e => { if (S.mode === 'view') { O.down = [e.clientX, e.clientY, O.ty, O.tp]; $('gl').setPointerCapture(e.pointerId); } });
$('gl').addEventListener('pointermove', e => { if (O.down) { O.ty = Math.max(-1.35, Math.min(1.35, O.down[2] - (e.clientX - O.down[0]) * .006)); O.tp = Math.max(.05, Math.min(1.45, O.down[3] + (e.clientY - O.down[1]) * .005)); O.idle = -4; } });
addEventListener('pointerup', () => O.down = null); addEventListener('pointercancel', () => O.down = null);
async function makePrint() {                                  // the printed card itself, for when there is no real one under the scene
  if (S.print) return; const t = await new THREE.TextureLoader().loadAsync('assets/card.jpg'); if (S.print) return; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  S.print = new THREE.Mesh(new THREE.BoxGeometry(1, .008, CARD_H), [0, 0, 1, 0, 0, 0].map(i => new THREE.MeshBasicMaterial(i ? { map: t } : { color: '#cdbb9b' }))); S.print.position.set(0, -.0045, CARD_H / 2 - HINGE); S.dio.group.add(S.print);
}
async function startView() {
  show('stop', false); show('load', true); $('loadmsg').textContent = 'Getting the flowers ready…'; await ready; S.mode = 'view'; document.body.classList.add('view');
  await makePrint(); S.print.visible = true;
  scene.visible = true; resize(); show('load', false); setTimeout(open, 500);
}

$('retry').onclick = startAR; $('noCam').onclick = startView;
S.lib = import('./lib/controller-mGt1s8dJ.js'); S.mind = fetch('card.mind').then(r => { if (!r.ok) throw new Error('card.mind ' + r.status); return r.arrayBuffer(); }); S.lib.catch(() => {}); S.mind.catch(() => {});
const ready = loadTextures(p => $('bar').style.transform = `scaleX(${p})`).then(T => { S.dio = new Diorama(T); S.dio.group.visible = true; S.shower = new FlowerShower(); scene.add(S.dio.group); scene.visible = false; resize(); requestAnimationFrame(frame); });
ready.catch(e => { console.error(e); $('loadmsg').textContent = 'The card did not load. Check your connection and reload the page.'; });
q.has('view') ? startView() : startAR();
