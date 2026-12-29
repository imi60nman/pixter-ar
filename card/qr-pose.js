// Position and tilt of a flat square from its four corners in the picture. Units: 1 = side of the square, origin at its centre.
import * as THREE from './lib/three.module.min.js';
const SQ = [[-.5, .5], [.5, .5], [.5, -.5], [-.5, -.5]];
function solve(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; if (Math.abs(A[i][i]) < 1e-12) return null; for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } } for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i]; } return b; }
const v = new THREE.Vector3(), dq = new THREE.Quaternion(), ax = new THREE.Vector3();
function residual(P, uv) { const r = []; SQ.forEach(([x, y], i) => { v.set(x, y, 0).applyQuaternion(P.q).add(P.p); r.push(v.x / -v.z - uv[i][0], v.y / -v.z - uv[i][1]); }); return r; }
const nudge = (P, d) => { const l = Math.hypot(d[0], d[1], d[2]); dq.setFromAxisAngle(l ? ax.set(d[0] / l, d[1] / l, d[2] / l) : ax.set(1, 0, 0), l); return { q: P.q.clone().premultiply(dq).normalize(), p: new THREE.Vector3(P.p.x + d[3], P.p.y + d[4], P.p.z + d[5]) }; };
const cost = r => r.reduce((s, x) => s + x * x, 0);
function refine(P, uv) {
  let r = residual(P, uv), c = cost(r), mu = 1e-4;
  for (let k = 0; k < 14; k++) {
    const J = []; for (let j = 0; j < 6; j++) { const d = [0, 0, 0, 0, 0, 0]; d[j] = 1e-5; J.push(residual(nudge(P, d), uv).map((x, i) => (x - r[i]) / 1e-5)); }
    const A = J.map((a, i) => J.map((b, j) => a.reduce((s, x, n) => s + x * b[n], 0) * (i === j ? 1 + mu : 1))), g = J.map(a => -a.reduce((s, x, n) => s + x * r[n], 0)), d = solve(A, g); if (!d) break;
    const Q = nudge(P, d), rq = residual(Q, uv), cq = cost(rq); if (cq < c) { const done = c - cq < c * 1e-4; P = Q; r = rq; c = cq; mu = Math.max(mu * .3, 1e-9); if (done) break; } else mu *= 8;
  }
  return { ...P, err: Math.sqrt(c / 4) };
}
/** corners: picture pixels, clockwise from the code's top left. was: the last pose, used to settle the two-way ambiguity of a flat square. */
export function squarePose(corners, focal, w, h, was) {
  const uv = corners.map(([x, y]) => [(x - w / 2) / focal, -(y - h / 2) / focal]), A = [], b = [];
  SQ.forEach(([X, Y], i) => { const [x, y] = uv[i]; A.push([X, Y, 1, 0, 0, 0, -x * X, -x * Y]); b.push(x); A.push([0, 0, 0, X, Y, 1, -y * X, -y * Y]); b.push(y); });
  const H = solve(A, b); if (!H) return null;
  const c1 = new THREE.Vector3(H[0], H[3], -H[6]), c2 = new THREE.Vector3(H[1], H[4], -H[7]), s = 2 / (c1.length() + c2.length()), t = new THREE.Vector3(H[2], H[5], -1).multiplyScalar(s);
  c1.normalize(); const z = new THREE.Vector3().crossVectors(c1, c2.normalize()).normalize(), y = new THREE.Vector3().crossVectors(z, c1), q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(c1, y, z));
  const starts = [{ q, p: t }];
  { const n = z.clone(), look = t.clone().normalize(), m = n.clone().sub(look.clone().multiplyScalar(2 * n.dot(look))).negate(); starts.push({ q: q.clone().premultiply(new THREE.Quaternion().setFromUnitVectors(n, m)), p: t.clone() }); } // the mirrored tilt
  const S = starts.map(P => refine(P, uv)).filter(P => P.p.z < 0 && new THREE.Vector3(0, 0, 1).applyQuaternion(P.q).dot(P.p) < 0).sort((a, b) => a.err - b.err); if (!S.length) return null;
  if (was && S[1] && S[1].err < S[0].err * 1.8 + .0006 && S[1].q.angleTo(was) < S[0].q.angleTo(was) - .1) return S[1];
  return S[0];
}
