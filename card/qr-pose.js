// Position and tilt of a flat pattern from where its corners are in the picture, kept calm over time.
import * as THREE from './lib/three.module.min.js';
import { at, solve } from './plane-track.js?v=4';
const v = new THREE.Vector3(), dq = new THREE.Quaternion(), ax = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
const nudge = (P, d) => { const l = Math.hypot(d[0], d[1], d[2]); dq.setFromAxisAngle(l ? ax.set(d[0] / l, d[1] / l, d[2] / l) : ax.set(1, 0, 0), l); return { q: P.q.clone().premultiply(dq).normalize(), p: new THREE.Vector3(P.p.x + d[3], P.p.y + d[4], P.p.z + d[5]) }; };
const cost = r => r.reduce((s, x) => s + x * x, 0);
function residual(P, pts, uv) { const r = []; pts.forEach(([x, y], i) => { v.set(x, -y, 0).applyQuaternion(P.q).add(P.p); r.push(v.x / -v.z - uv[i][0], v.y / -v.z - uv[i][1]); }); return r; }
function refine(P, pts, uv, turns = 12) {
  let r = residual(P, pts, uv), c = cost(r), mu = 1e-4;
  for (let k = 0; k < turns; k++) {
    const J = []; for (let j = 0; j < 6; j++) { const d = [0, 0, 0, 0, 0, 0]; d[j] = 1e-5; J.push(residual(nudge(P, d), pts, uv).map((x, i) => (x - r[i]) / 1e-5)); }
    const A = J.map((a, i) => J.map((b, j) => a.reduce((s, x, n) => s + x * b[n], 0) * (i === j ? 1 + mu : 1))), g = J.map(a => -a.reduce((s, x, n) => s + x * r[n], 0)), d = solve(A, g); if (!d) break;
    const Q = nudge(P, d), rq = residual(Q, pts, uv), cq = cost(rq); if (cq < c) { const done = c - cq < c * 1e-4; P = Q; r = rq; c = cq; mu = Math.max(mu * .3, 1e-9); if (done) break; } else mu *= 8;
  }
  return { q: P.q, p: P.p, err: Math.sqrt(c / pts.length) };
}
const mirror = P => { const n = Z.clone().applyQuaternion(P.q), l = P.p.clone().normalize(), m = n.clone().sub(l.clone().multiplyScalar(2 * n.dot(l))).negate(); return { q: P.q.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(n, m)), p: P.p.clone() }; };
const faces = P => P.p.z < 0 && v.copy(Z).applyQuaternion(P.q).dot(P.p) < 0;

/** A flat pattern has two possible tilts that look almost alike. Both are followed, and the other one is taken only on lasting evidence. */
export class Pose {
  constructor(ex, ey) { this.pts = [[-ex, -ey], [ex, -ey], [ex, ey], [-ex, ey]]; this.A = this.B = null; this.n = 0; }
  update(H, focal, w, h) {
    const uv = this.pts.map(p => at(H, ...p)).map(([x, y]) => [(x - w / 2) / focal, -(y - h / 2) / focal]);
    if (!this.A) {
      const a = [(H[0] - w / 2 * H[6]) / focal, -(H[3] - h / 2 * H[6]) / focal, -H[6]], b = [(H[1] - w / 2 * H[7]) / focal, -(H[4] - h / 2 * H[7]) / focal, -H[7]], c = [(H[2] - w / 2) / focal, -(H[5] - h / 2) / focal, -1];
      const x = new THREE.Vector3(...a), y = new THREE.Vector3(...b).negate(), s = 2 / (x.length() + y.length()), p = new THREE.Vector3(...c).multiplyScalar(s); x.normalize(); const z = new THREE.Vector3().crossVectors(x, y).normalize(); y.crossVectors(z, x);
      const P = refine({ q: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)), p }, this.pts, uv, 20), M = refine(mirror(P), this.pts, uv, 20), c2 = [P, M].filter(faces).sort((a, b) => a.err - b.err); if (!c2.length) return null;
      this.A = c2[0]; this.B = c2[1] || c2[0]; this.ea = this.A.err; this.eb = this.B.err; this.n = 0;
    } else {
      const A = refine(this.A, this.pts, uv, 6); if (!faces(A)) { this.A = null; return null; } this.A = A; let B = refine(this.B, this.pts, uv, 6); if (!faces(B) || B.q.angleTo(A.q) < .04) B = refine(mirror(A), this.pts, uv, 10); this.B = faces(B) ? B : A;
      this.ea += (this.A.err - this.ea) * .06; this.eb += (this.B.err - this.eb) * .06; if (++this.n > 12 && this.eb < this.ea * .7 && this.B.q.angleTo(this.A.q) > .06) { [this.A, this.B, this.ea, this.eb] = [this.B, this.A, this.eb, this.ea]; this.n = 0; }
    }
    return this.A;
  }
}

/** Calm while the phone is held still, quick when it really moves. The speed is itself smoothed, so noise does not count as movement. */
const k = (dt, hz) => 1 - Math.exp(-dt * 2 * Math.PI * hz);
export class Calm {
  constructor() { this.t = 0; }
  reset() { this.t = 0; }
  step(P, now) {
    const s = [P.p.x / -P.p.z, P.p.y / -P.p.z, Math.log(-P.p.z)];
    if (!this.t || now - this.t > 600) { this.t = now; this.s = s; this.raw = s.slice(); this.vs = [0, 0, 0]; this.q = P.q.clone(); this.rq = P.q.clone(); this.vq = new THREE.Vector3(); return this.out(); }
    const dt = Math.max(.008, (now - this.t) / 1000), T = Calm.tune; this.t = now;
    for (let i = 0; i < 3; i++) this.vs[i] += ((s[i] - this.raw[i]) / dt - this.vs[i]) * k(dt, T.speedHz); this.raw = s;
    const move = Math.hypot(this.vs[0], this.vs[1]), a = k(dt, T.xy + T.xyMove * move), z = k(dt, T.z + T.zMove * Math.abs(this.vs[2])); this.s[0] += (s[0] - this.s[0]) * a; this.s[1] += (s[1] - this.s[1]) * a; this.s[2] += (s[2] - this.s[2]) * z;
    if (P.q.dot(this.rq) < 0) P.q.set(-P.q.x, -P.q.y, -P.q.z, -P.q.w); dq.copy(P.q).multiply(this.rq.clone().invert()); v.set(dq.x, dq.y, dq.z).multiplyScalar(2 / dt); this.vq.lerp(v, k(dt, T.speedHz)); this.rq.copy(P.q);
    this.q.slerp(P.q, k(dt, T.tilt + T.tiltMove * this.vq.length())); return this.out();
  }
  out() { const z = -Math.exp(this.s[2]); return { p: new THREE.Vector3(this.s[0] * -z, this.s[1] * -z, z), q: this.q.clone() }; }
}
Calm.tune = { speedHz: 1.5, xy: 14, xyMove: 80, z: 3, zMove: 40, tilt: 3, tiltMove: 18 };
