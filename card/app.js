import * as THREE from './lib/three.module.min.js';
import { Pose, Calm } from './qr-pose.js?v=7';
import { align, makeTemplate, homography, at, mul } from './plane-track.js?v=7';
import { Diorama, loadTextures, CARD_H, HINGE } from './scene.js?v=7';

const $ = id => document.getElementById(id), show = (id, on) => $(id).classList.toggle('off', !on);
const q = new URLSearchParams(location.search), stage = $('stage');
const VERSION = 'v7', card3D = () => { try { return new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { stuck('This phone’s browser can’t show 3D. Update Chrome, or open this page on another phone.', '3D off'); throw e; } };
const renderer = card3D();
renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, .02, 60); camera.matrixAutoUpdate = false;
const S = { mode: null, dio: null, seen: false, lastSeen: 0, played: false, target: null, pos: new THREE.Vector3(), quat: new THREE.Quaternion(), video: null };
window.__ar = S; S.camera = camera; S.renderer = renderer;

/* card space (x right, y up the card, z out of it) <- scene space (y out of the card, z towards the reader) */
const CARD_FROM_SCENE = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, CARD_H / 2 - HINGE, 0);

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(w, h, false); camera.aspect = w / h;
  if (S.mode === 'ar' && S.pw) {                              // match the lens to the part of the video that is on screen (object-fit: cover)
    const shownH = Math.max(h, w * S.ph / S.pw); camera.fov = 2 * Math.atan((S.ph / 2 / S.focal) * (h / shownH)) * 180 / Math.PI;
  } else camera.fov = w / h < .8 ? 44 : 34;
  camera.updateProjectionMatrix(); fitBack();
}
addEventListener('resize', resize);

// Seen from high above, upright layers would show only their top edges, so they lean back to keep facing the viewer.
const LEAN_FROM = 48 * Math.PI / 180, LEAN_MAX = 46 * Math.PI / 180, eye = new THREE.Vector3();
function lean(dt) { eye.setFromMatrixPosition(camera.matrix); const up = Math.atan2(eye.y - .3, Math.hypot(eye.x, eye.z - .4)), to = Math.min(LEAN_MAX, Math.max(0, (up - LEAN_FROM) * 1.1)); S.dio.lean += (to - S.dio.lean) * (1 - Math.exp(-dt * 5)); }

function open() { rewindFilm(); S.played = true; S.dio.play(); show('guide', false); S.toolsAt = performance.now() + 4200; loadFilm(); }
$('replay').onclick = () => open();

/* ---------- the song and the film ---------- */
// The song starts as the card opens and runs on into the film, so it has its own player and the film itself is always silent.
// Phones that refuse sound before a touch get it from the first tap anywhere. A phone that will not start the film shows "Play film".
const film = { v: null, on: false, blocked: false }, song = { on: true, buf: null, src: null, ctx: null, asked: 0 }, LOOP = [14.8, 44.8];       // LOOP: the film's part of song.m4a, see build/make_song.py
S.film = film; S.song = song;
function loadFilm() {
  if (film.v) return; const v = film.v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.preload = 'auto'; v.src = 'assets/showreel.mp4?v=6';
  v.style.cssText = 'width:2px;height:2px;inset:auto auto 0 0;opacity:.01;pointer-events:none'; stage.prepend(v);        // some phones only decode a video that is part of the page
  film.tex = new THREE.VideoTexture(v); film.tex.colorSpace = THREE.SRGBColorSpace; film.tex.generateMipmaps = false;
  new THREE.TextureLoader().loadAsync('assets/showreel.jpg?v=6').then(t => { t.colorSpace = THREE.SRGBColorSpace; if (!film.shown) S.dio.setPicture(t); }).catch(() => {});
  v.play().then(() => { if (!film.on) { v.pause(); v.currentTime = 0; } }).catch(() => {});                              // a silent moment of play makes phones fetch it ahead of time
}
function rewindFilm() { const v = film.v; film.on = false; if (v) { v.pause(); v.currentTime = 0; v.playbackRate = 1; } stopSong(); }
function playFilm() { film.v.play().then(() => { film.blocked = false; }).catch(e => { if (e.name !== 'AbortError') film.blocked = true; }); }
function runFilm() {
  const v = film.v; if (!v) return; const on = S.dio.filmOn && scene.visible && !document.hidden;
  if (on !== film.on) { film.on = on; on ? playFilm() : v.pause(); }
  if (on && !film.shown && v.currentTime > 0 && v.readyState >= 2) { film.shown = true; S.dio.setPicture(film.tex); }
}
function loadSong() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older phones */ }          // heard on an iPhone even in silent mode, like any video
  song.ctx = new A(); fetch('assets/song.m4a?v=7').then(r => { if (!r.ok) throw new Error('song ' + r.status); return r.arrayBuffer(); }).then(b => new Promise((ok, no) => song.ctx.decodeAudioData(b, ok, no))).then(b => { song.buf = b; }).catch(e => console.warn('No song', e));
}
const wake = () => { if (song.ctx && song.ctx.state !== 'running') song.ctx.resume().catch(() => {}); };
const songAt = () => { let p = song.from + (song.ctx.currentTime - song.t0) ; if (p > LOOP[1]) p = LOOP[0] + (p - LOOP[0]) % (LOOP[1] - LOOP[0]); return p; };
function stopSong() { const n = song.src; if (!n) return; song.src = null; const t = song.ctx.currentTime; n.gain.gain.cancelScheduledValues(t); n.gain.gain.setTargetAtTime(0, t, .05); try { n.stop(t + .3); } catch (e) { /* already over */ } }
function startSong(at) {
  stopSong(); const c = song.ctx, n = c.createBufferSource(), g = c.createGain(), t = c.currentTime + .02; n.buffer = song.buf; n.loop = true; n.loopStart = LOOP[0]; n.loopEnd = LOOP[1]; n.connect(g); g.connect(c.destination); n.gain = g;
  g.gain.setValueAtTime(at < .3 ? .9 : 0, t); if (at >= .3) g.gain.linearRampToValueAtTime(.9, t + .35); n.start(t, at); song.src = n; song.from = at; song.t0 = t;
}
const quiet = () => song.on && !!song.ctx && song.ctx.state !== 'running';                                             // wanted, but the phone is waiting for a touch
function runSong(now) {
  if (!song.ctx) return; if (quiet() && S.played && now - song.asked > 1000) { song.asked = now; wake(); }
  const want = song.on && !!song.buf && song.ctx.state === 'running' && S.played && scene.visible && !document.hidden && S.freeze === undefined; if (!want) return stopSong();
  const v = film.v, running = film.on && film.shown && !v.paused && v.readyState >= 3, at = running ? 14 + v.currentTime : Math.min(S.dio.t, 43); if (!song.src) return startSong(at);
  if (running) { const d = songAt() - at, off = ((d + 15) % 30 + 30) % 30 - 15; if (Math.abs(off) > 1) startSong(at); else if (now - (film.tuned || 0) > 700) { film.tuned = now; const r = Math.abs(off) < (v.playbackRate === 1 ? .08 : .03) ? 1 : off > 0 ? 1.06 : .94; if (r !== v.playbackRate) v.playbackRate = r; } }      // the silent film follows the song, never the other way round
}
function clock(dt) {                                          // the opening keeps time with the song, also on a slow phone
  if (!song.src || S.dio.t >= 14) return dt; const off = songAt() - (S.dio.t + dt); return Math.abs(off) > 1.5 ? (startSong(S.dio.t), dt) : Math.max(dt * .5, dt + Math.max(-.02, Math.min(.05, off * .3)));
}
for (const e of ['pointerup', 'touchend', 'keydown']) addEventListener(e, ev => { if (ev.target?.id === 'sound') return; if (quiet()) wake(); if (film.blocked) playFilm(); }, { capture: true, passive: true });
$('sound').onclick = () => { if (film.blocked) { song.on = true; playFilm(); } else if (!quiet()) song.on = !song.on; if (song.on) wake(); };
loadSong();

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000); last = now; if (!S.dio) return;
  if (S.mode === 'ar') track(now); else if (S.mode === 'view') orbit(dt); if (S.mode && scene.visible) lean(dt);
  if (S.freeze !== undefined) { S.dio.pose(S.freeze); } else if (S.played && scene.visible) S.dio.update(clock(dt));
  runFilm(); runSong(now);
  const again = !!S.mode && S.played && now > S.toolsAt && (S.mode === 'view' || scene.visible), cam = S.mode === 'view' && !!S.offerCam && again, skip = S.mode === 'ar' && !scene.visible && now - S.lostAt > 9000, mute = quiet(), tv = again || (S.played && scene.visible && (mute || film.blocked)), key = `${again}${cam}${skip}${tv}${song.on}${mute}${film.blocked}`;
  if (key !== S.tools) { S.tools = key; show('replay', again); show('retry', cam); show('noCam', skip); show('sound', tv); $('sound').textContent = film.blocked ? 'Play film' : mute ? 'Tap for sound' : song.on ? 'Sound off' : 'Sound on'; show('tools', again || skip || tv); }
  draw();
}
function draw() {
  if (S.dio.shadowsDirty || S.freeze !== undefined) renderer.shadowMap.needsUpdate = true;
  renderer.clear(); if (S.mode === 'ar' && S.back?.ready && !S.backOff) { renderer.render(S.back.scene, S.back.cam); if (S.back.checks < 12) checkBack(); } if (scene.visible) renderer.render(scene, camera);
}

/* ---------- AR ---------- */
const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), qt = new THREE.Quaternion(), sc = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), calm = new Calm(); S.calm = Calm;
const QR_FILL = .60, QR_DOWN = .30;                           // on a lone QR code the card opens at 60% of the screen's width, a little below the code's centre
const ON_CARD = { x: -.359, y: .4943, wfolio: 203 / 2479, github: 198 / 2479 };         // where the QR code is printed on the card, in card widths from the card's centre
const fromCard = side => [1 / side, 0, -ON_CARD.x / side, 0, 1 / side, -ON_CARD.y / side, 0, 0, 1];
const corners = (x, y) => [[-x, -y], [x, -y], [x, y], [-x, y]];

function place(src, P, now) {                                 // P: the pattern's own position, in its own widths
  const gap = now - S.lastSeen, swap = S.src !== src; if (swap || gap > 600 || !S.played) calm.reset(); const c = calm.step(P, now);
  if (src === 'qr') {
    if (swap || gap > 2500 || !S.qrScale) S.qrScale = Math.min(6, Math.max(.8, QR_FILL * -P.p.z * 2 * Math.tan(camera.fov * Math.PI / 360) * Math.min(camera.aspect, .62)));
    c.p.divideScalar(S.qrScale).add(v3.set(0, -QR_DOWN, 0).applyQuaternion(c.q));
  }
  S.target = c; camera.matrix.compose(c.p, c.q, one).multiply(CARD_FROM_SCENE).invert(); camera.matrixWorldNeedsUpdate = true;
  S.src = src; S.lastSeen = now; if (S.print) S.print.visible = src === 'qr';
  if (!S.played || ((swap || gap > 6000) && !S.dio.filmNear)) open(); else show('guide', false);
}
function lock(src, t, H) { S.lock = { src, t, H, pose: new Pose(src === 'qr' ? .5 : .5, src === 'qr' ? .5 : CARD_H / 2), vel: [0, 0], miss: 0, tried: 0, born: performance.now() }; S.ctl?.stopProcessVideo?.(); }
function wholeCard(H) {                                       // is that QR code the one printed on the card, with the card around it?
  if (!S.cardT || !S.codeSide) return null; const r = align(S.video, S.vw, S.vh, mul(H, fromCard(S.codeSide)), S.cardT, { near: [ON_CARD.x, ON_CARD.y, .3, .6, 1] }); if (r.cover > .3) S.lock.tried++;   // too little of the card in view says nothing yet, so it does not count as a try
  return r.corr > .6 && r.cover > .3 ? r.H : null;
}
function onPicture(now) {                                     // a new camera picture: find the pattern in it and draw both together
  const v = S.video; S.back.tex.needsUpdate = true; S.back.ready = true; S.onframe?.(v); if (S.ctl?.processingVideo) S.pctx.drawImage(v, 0, 0, S.pw, S.ph);
  if (S.found && !S.lock) { const f = S.found, r = align(v, S.vw, S.vh, f.H, f.t, { wide: true }); if (r.corr > .55) { lock(f.src, f.t, r.H); S.lock.small = f.small; S.found = null; } else if (++f.tries > 5) { S.found = null; if (f.src === 'card') S.cardFails = (S.cardFails || 0) + 1; } }
  const L = S.lock, t0 = performance.now(); if (!L) return;
  const c0 = at(L.H, 0, 0), guess = mul([1, 0, L.vel[0], 0, 1, L.vel[1], 0, 0, 1], L.H), r = align(v, S.vw, S.vh, guess, L.t, { wide: L.miss > 0, lite: S.lite });
  if (r.corr < .5 || r.cover < .15) { L.vel = [0, 0]; if (++L.miss > 10) S.lock = null; return; }
  const c1 = at(r.H, 0, 0); S.ms = (S.ms || 0) * .95 + (performance.now() - t0) * .05; if (S.ms > 15) S.lite = true; L.vel = L.miss ? [0, 0] : [(c1[0] - c0[0]) * .8, (c1[1] - c0[1]) * .8]; L.miss = 0; L.H = r.H; S.corr = r.corr;
  if (L.src === 'qr' && S.codeSide && L.tried < 20 && now - (L.at || 0) > (S.played ? 350 : 90)) { L.at = now; const H = wholeCard(r.H); if (H) { lock('card', S.cardT, H); return; } }
  if (L.src === 'qr' && L.small && S.src !== 'qr' && now - L.born < 900) return;    // a small code is probably on a card: give that a moment
  const P = L.pose.update(L.H, S.focal * S.vw / S.pw, S.vw, S.vh); if (P && P.err < .03) place(L.src, P, now);
}

/* ---------- finding the QR code ---------- */
const templates = {};
function qrTemplate(text, { n, bits }) {
  if (templates[text]) return templates[text]; const q = 2, k = 8, c = Object.assign(document.createElement('canvas'), { width: (n + 2 * q) * k, height: (n + 2 * q) * k }), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (bits[y * n + x]) g.fillRect((x + q) * k, (y + q) * k, k, k); return templates[text] = makeTemplate(c, .5 + q / n, .5 + q / n);
}
async function qrLoop() {
  if (S.qrOn) return; S.qrOn = true; const wk = new Worker('qr-worker.js?v=7'), ask = () => new Promise((ok, no) => { wk.onmessage = e => ok(e.data); wk.onerror = no; S.pctx.drawImage(S.video, 0, 0, S.pw, S.ph); const d = S.pctx.getImageData(0, 0, S.pw, S.ph); wk.postMessage({ buf: d.data.buffer, w: S.pw, h: S.ph }, [d.data.buffer]); });
  try { while (S.mode === 'ar') {
    if (S.lock || S.found) { await wait(60); continue; }
    const w = S.pw, k = S.vw / S.pw, r = await ask(); if (!r || !/pixter/i.test(r.text) || w !== S.pw || r.squares.good < .85 || S.lock) { await wait(40); continue; }
    const c = r.c.map(p => [p[0] * k, p[1] * k]), H = homography(corners(.5, .5), c); S.codeSide = /wfolio\.pro\/pixter-ar\/?$/.test(r.text) ? ON_CARD.wfolio : /\/card\/?$/.test(r.text) ? ON_CARD.github : 0;
    if (H) S.found = { src: 'qr', t: qrTemplate(r.text, r.squares), H, tries: 0, small: S.codeSide && Math.hypot(c[1][0] - c[0][0], c[1][1] - c[0][1]) < S.vw * .17 };
  } } catch (e) { console.warn('QR reader stopped', e); } finally { wk.terminate(); S.qrOn = false; }
}

/* ---------- finding the whole card, when its code is too small or hidden to read ---------- */
function onPose(world) {
  if (S.mode !== 'ar' || !world || S.lock) return; m4.fromArray(world).decompose(v3, qt, sc); const [w, h] = S.dims, k = S.vw / S.pw;
  const px = corners(.5, CARD_H / 2).map(([x, y]) => { const p = new THREE.Vector3((x + .5) * w, h / 2 - y * w, 0).applyQuaternion(qt).add(v3); return [(S.pw / 2 - S.focal * p.x / p.z) * k, (S.ph / 2 + S.focal * p.y / p.z) * k]; }), H = homography(corners(.5, CARD_H / 2), px);
  if (S.cardT && H && (S.cardFails || 0) < 4) { S.found = { src: 'card', t: S.cardT, H, tries: 0 }; return; }
  place('card', { p: new THREE.Vector3(w / 2, h / 2, 0).applyQuaternion(qt).add(v3).divideScalar(w), q: qt.clone() }, performance.now());   // a print too different to hold on to: use the finder's own answer
}
S.step = onPicture;
function track(now) {
  if (S.video.readyState >= 2 && (S.fresh || !S.video.requestVideoFrameCallback)) { S.fresh = false; onPicture(now); }
  scene.visible = S.played && now - S.lastSeen < 800; if (scene.visible) S.lostAt = now;
  if (S.played && !scene.visible) { $('hint').textContent = 'Point back at the card or its QR code'; show('guide', true); }
}
function backdrop(v) {                                        // the camera picture is drawn with the scene, so the two can never be a frame apart
  const tex = new THREE.Texture(v); tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.isVideoTexture = true; tex.update = () => {}; S.back?.tex.dispose();
  const mat = new THREE.ShaderMaterial({ uniforms: { map: { value: tex }, cut: { value: new THREE.Vector2(1, 1) } }, depthTest: false, depthWrite: false, vertexShader: 'uniform vec2 cut; varying vec2 u; void main(){ u = (uv - .5) * cut + .5; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 u; void main(){ gl_FragColor = vec4(texture2D(map, u).rgb, 1.); }' });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; const s = new THREE.Scene(); s.add(m); S.back = { tex, mat, scene: s, cam: new THREE.Camera(), ready: false, checks: 0 };
  const run = S.run, next = () => { if (run !== S.run) return; S.fresh = true; v.requestVideoFrameCallback(next); }; v.requestVideoFrameCallback?.(next); fitBack();
}
// If a phone cannot draw the camera picture this way, the plain video underneath is shown instead.
const onePx = new Uint8Array(4);
function checkBack() {
  if (++S.back.checks % 4) return; const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, d = S.pctx.getImageData(0, 0, S.pw, S.ph).data; let drawn = 0, real = 0;
  for (const [x, y] of [[.5, .5], [.3, .35], [.7, .35], [.3, .65], [.7, .65], [.5, .2], [.5, .8]]) { gl.readPixels(W * x | 0, H * (1 - y) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, onePx); drawn += onePx[0] + onePx[1] + onePx[2]; const o = ((S.ph * y | 0) * S.pw + (S.pw * x | 0)) * 4; real += d[o] + d[o + 1] + d[o + 2]; }
  if (real > 250 && drawn < real * .15) { S.backOff = true; console.warn('Camera backdrop off'); renderer.clear(); }
}
function fitBack() { if (S.back && S.vw) { const a = stage.clientWidth / stage.clientHeight, b = S.vw / S.vh; S.back.mat.uniforms.cut.value.set(Math.min(1, a / b), Math.min(1, b / a)); } }
async function cardTemplate() { if (S.cardT) return; const i = new Image(); i.src = 'assets/card.jpg?v=7'; await i.decode(); S.cardT = makeTemplate(i, .5, CARD_H / 2); }

/* ---------- starting up: whatever the phone does, the card opens ---------- */
const wait = ms => new Promise(r => setTimeout(r, ms)), fail = (name, msg = name) => Object.assign(new Error(msg), { name });
const stopStream = () => { S.stream?.getTracks().forEach(t => t.stop()); S.stream = null; };
async function pictures(v, ms) { for (const end = performance.now() + ms; performance.now() < end; await wait(60)) if (v.videoWidth && v.readyState >= 2 && v.currentTime > 0) return true; return false; }
async function startCamera(run) {
  if (!navigator.mediaDevices?.getUserMedia) throw fail('Unsupported');
  let last; stopStream();
  // some phones refuse a size, or hand over a camera that never sends a picture: ask again more simply
  for (const video of [{ facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, { facingMode: 'environment' }, { facingMode: { ideal: 'environment' } }]) {
    let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: false, video }); } catch (e) { last = e; if (/NotAllowed|Security|NotFound/.test(e.name)) break; await wait(500); continue; }
    if (run !== S.run) { stream.getTracks().forEach(t => t.stop()); throw fail('Replaced'); }
    const v = S.video || document.createElement('video'); S.stream = stream; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.autoplay = true; v.style.opacity = 0; if (!S.video) stage.prepend(v); S.video = v; v.srcObject = stream; v.play().catch(() => {});
    if (await pictures(v, 4500)) { if (run !== S.run) throw fail('Replaced'); return; }
    if (run !== S.run) throw fail('Replaced'); last = fail('NoPicture'); stopStream(); await wait(400);
  }
  throw last;
}
function readPicture() {                                      // a small copy of the camera picture, for finding the code and the card
  const v = S.video, k = Math.min(1, 800 / Math.max(v.videoWidth, v.videoHeight)); S.pw = Math.round(v.videoWidth * k / 2) * 2; S.ph = Math.round(v.videoHeight * k / 2) * 2; S.vw = v.videoWidth; S.vh = v.videoHeight; S.lock = S.found = null; backdrop(v);
  S.proc = Object.assign(document.createElement('canvas'), { width: S.pw, height: S.ph }); S.pctx = S.proc.getContext('2d', { willReadFrequently: true }); S.pctx.drawImage(v, 0, 0, S.pw, S.ph);
  S.focal = Math.max(S.pw, S.ph) / 2 / Math.tan(63 / 2 * Math.PI / 180); resize();     // phone main cameras see about 63 degrees along the long side
}
function dropTracker() { try { S.ctl?.stopProcessVideo?.(); S.ctl?.dispose?.(); } catch (e) { /* already gone */ } S.ctl = null; }
async function startTracker(run) {
  const { C: Controller } = await S.lib, mind = await S.mind; if (run !== S.run) return; dropTracker();
  const c = S.ctl = new Controller({ inputWidth: S.pw, inputHeight: S.ph, maxTrack: 1, warmupTolerance: 2, missTolerance: 8, filterMinCF: .001, filterBeta: 1000, onUpdate: d => { if (d.type === 'updateMatrix' && S.ctl === c) onPose(d.worldMatrix); } });
  // the library assumes a 45 degree lens; the right one keeps the scene upright on the card
  c.projectionTransform = [[S.focal, 0, S.pw / 2], [0, S.focal, S.ph / 2], [0, 0, 1]]; c.projectionMatrix = c._glProjectionMatrix({ projectionTransform: c.projectionTransform, width: S.pw, height: S.ph, near: 10, far: 1e5 });
  S.dims = c.addImageTargetsFromBuffer(mind).dimensions[0]; await c.dummyRun(S.proc); if (run !== S.run || S.ctl !== c) return; c.processVideo(S.proc);
}
// The heavy whole-card finder runs only while nothing is being followed, and may fail without harm.
async function trackerLater(run) {
  let idle = performance.now(); while (run === S.run && S.mode === 'ar') {
    await wait(200); const now = performance.now(); if (S.lock || S.found || now - S.lastSeen < 300) { idle = now; continue; }
    if (now - idle < (S.played ? 2200 : 1200) || S.trackerOff) continue;
    try { if (!S.ctl) await startTracker(run); else if (!S.ctl.processingVideo) { S.ctl.processVideo(S.proc); } } catch (e) { console.warn('Whole-card tracking is off', e); S.trackerOff = String(e?.message || e); }
  }
}
async function startAR() {
  const run = S.run = (S.run || 0) + 1; note(''); S.offerCam = false; if (S.mode !== 'view') show('load', true);
  // still no camera a moment after the card is ready? Then it opens in 3D now, and moves into the camera when that starts
  ready.then(() => wait(3500)).then(() => { if (run === S.run && S.mode === null) { S.offerCam = true; startView(run); note('Allow the camera to see the card in front of you.'); } }).catch(() => {});
  try { await startCamera(run); await ready; if (run !== S.run) return; } catch (e) { if (run === S.run && e.name !== 'Replaced') cameraOff(e, run); return; }
  document.body.classList.remove('view'); note(''); S.video.style.opacity = 1; readPicture(); S.lostAt = performance.now();
  S.mode = 'ar'; S.played = false; S.target = null; S.src = null; S.lastSeen = -1e9; S.qrScale = 0; S.cardFails = 0; scene.visible = false; O.down = null; if (S.print) S.print.visible = false; resize();
  // turning the phone changes the picture's shape
  S.video.onresize = () => { if (S.mode === 'ar' && S.video.videoWidth !== S.vw) { readPicture(); if (S.ctl) dropTracker(); } };
  $('hint').textContent = 'Point at the card or its QR code'; show('load', false); show('guide', true); qrLoop(); trackerLater(run); cardTemplate().catch(() => {}); darkCheck(run); makePrint().then(() => { S.print.visible = S.mode === 'view' || S.src === 'qr'; }).catch(() => {});
}
async function darkCheck(run) {
  let dark = 0; while (run === S.run && S.mode === 'ar' && !S.played) {
    await wait(500); const d = S.pctx.getImageData(0, 0, S.pw, S.ph).data; let top = 0; for (let i = 0; i < d.length; i += 4004) top = Math.max(top, d[i] + d[i + 1] + d[i + 2]);
    dark = top < 45 ? dark + 1 : 0; if (dark === 6) return cameraOff(fail('BlackPicture'), run);
  }
}
function cameraOff(e, run) {
  console.warn('Camera off', e.name, e.message); stopStream(); S.offerCam = true; const wv = /; wv\)/.test(navigator.userAgent);
  const why = { NotAllowedError: 'Camera access is off. Allow it for this page to see the card in front of you.', Unsupported: 'This browser can’t use the camera. Open the page in Chrome on Android or Safari on iPhone.', NotFoundError: 'No camera found on this device.', NotReadableError: 'Another app is using the camera. Close it, then turn the camera on.', BlackPicture: 'The camera picture is black. Close other camera apps, check nothing covers the lens, then turn it on again.', NoPicture: 'The camera sent no picture. Close other camera apps, then turn it on again.' }[e.name] || 'The camera did not start.';
  const say = () => note(wv ? 'This app can’t use the camera here. Open the page in Chrome.' : why, e.name); if (S.mode === 'view') say(); else startView(run).then(say);
}
function note(text, code) { $('note').textContent = text; if (code) $('note').append(Object.assign(document.createElement('small'), { textContent: `${VERSION} ${code}` })); show('note', !!text); clearTimeout(S.noteT); if (text) S.noteT = setTimeout(() => show('note', false), 9000); }

/* ---------- 3D view without a camera ---------- */
const O = { yaw: -.32, pitch: .42, ty: -.32, tp: .42, idle: 0, down: null, far: 0 };
function orbit(dt) {
  O.idle += dt; if (!O.down && O.idle > 2.5) O.ty = Math.sin((O.idle - 2.5) * .35 - .55) * (S.dio.filmNear ? .22 : .5); O.yaw += (O.ty - O.yaw) * Math.min(1, dt * 5); O.pitch += (O.tp - O.pitch) * Math.min(1, dt * 5);
  O.far += ((S.dio.filmNear ? 1 : 0) - O.far) * Math.min(1, dt * 1.6); const r = S.dist || (camera.aspect < .8 ? 3.15 + .1 * O.far : 2.9), t = new THREE.Vector3(0, .42, .45), p = new THREE.Vector3(Math.sin(O.yaw) * Math.cos(O.pitch), Math.sin(O.pitch), Math.cos(O.yaw) * Math.cos(O.pitch)).multiplyScalar(r).add(t);
  camera.matrix.lookAt(p, t, new THREE.Vector3(0, 1, 0)).setPosition(p); camera.matrixWorldNeedsUpdate = true;
}
S.orbit = O;
$('gl').addEventListener('pointerdown', e => { if (S.mode === 'view') { O.down = [e.clientX, e.clientY, O.ty, O.tp]; $('gl').setPointerCapture(e.pointerId); } });
$('gl').addEventListener('pointermove', e => { if (O.down) { O.ty = Math.max(-1.35, Math.min(1.35, O.down[2] - (e.clientX - O.down[0]) * .006)); O.tp = Math.max(.05, Math.min(1.45, O.down[3] + (e.clientY - O.down[1]) * .005)); O.idle = -4; } });
addEventListener('pointerup', () => O.down = null); addEventListener('pointercancel', () => O.down = null);
async function makePrint() {                                  // the printed card itself, for when there is no real one under the scene
  if (S.print) return; const t = await new THREE.TextureLoader().loadAsync('assets/card.jpg?v=7'); if (S.print) return; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  S.print = new THREE.Mesh(new THREE.BoxGeometry(1, .008, CARD_H), [0, 0, 1, 0, 0, 0].map(i => new THREE.MeshBasicMaterial(i ? { map: t } : { color: '#cdbb9b' }))); S.print.position.set(0, -.0045, CARD_H / 2 - HINGE); S.dio.group.add(S.print);
}
async function startView(run = S.run = (S.run || 0) + 1) {
  await ready; if (run !== S.run || S.mode === 'view') return; dropTracker();
  S.mode = 'view'; S.src = null; S.target = null; S.lock = S.found = null; S.played = false; document.body.classList.add('view'); show('guide', false); if (S.video) S.video.style.opacity = 0;
  scene.visible = true; resize(); S.dio.pose(0); show('load', false); makePrint().then(() => { S.print.visible = S.mode === 'view' || S.src === 'qr'; }).catch(() => {}); setTimeout(() => { if (S.mode === 'view') open(); }, 350);
}
$('retry').onclick = startAR; $('noCam').onclick = () => { S.run++; stopStream(); S.offerCam = true; startView(S.run); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.mode === 'ar' && S.stream?.getTracks().some(t => t.readyState === 'ended')) { S.mode = null; startAR(); } });
S.lib = import('./lib/controller-mGt1s8dJ.js'); S.mind = fetch('card.mind').then(r => { if (!r.ok) throw new Error('card.mind ' + r.status); return r.arrayBuffer(); }); S.lib.catch(() => {}); S.mind.catch(() => {});
const ready = loadTextures(p => $('bar').style.transform = `scaleX(${p})`).then(T => { S.dio = new Diorama(T); S.dio.group.visible = true; scene.add(S.dio.group); scene.visible = false; resize(); requestAnimationFrame(frame); });
ready.catch(e => { console.error(e); stuck('The card did not load. Check your connection, then reload the page.', 'files'); });
q.has('view') ? startView() : startAR();
