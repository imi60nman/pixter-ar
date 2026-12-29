// Holds on to a flat printed pattern (the QR code or the whole card) from one camera picture to the next.
// Every point of the pattern is compared with the picture, so the position is steady to a small part of a pixel.
// Plane coordinates: x right, y down, origin at the pattern's centre, 1 = its width. H maps them to camera picture pixels.
const R = 256, FILL = .74;
export function solve(A, b) { const n = b.length; for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; [b[i], b[p]] = [b[p], b[i]]; if (Math.abs(A[i][i]) < 1e-14) return null; for (let r = i + 1; r < n; r++) { const f = A[r][i] / A[i][i]; if (f) { for (let c = i; c < n; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } } } for (let i = n - 1; i >= 0; i--) { for (let c = i + 1; c < n; c++) b[i] -= A[i][c] * b[c]; b[i] /= A[i][i]; } return b; }
export const mul = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };
const inv = m => { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = a * A + b * B + c * C; return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d].map(x => x / D); };
const norm = H => H.map(x => x / H[8]);
export const at = (H, x, y) => { const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; };
export function homography(src, dst) { const A = [], b = []; src.forEach(([X, Y], i) => { const [x, y] = dst[i]; A.push([X, Y, 1, 0, 0, 0, -x * X, -x * Y]); b.push(x); A.push([0, 0, 0, X, Y, 1, -y * X, -y * Y]); b.push(y); }); const h = solve(A, b); return h && [...h, 1]; }

const cv = Object.assign(document.createElement('canvas'), { width: R, height: R }), cx = cv.getContext('2d', { willReadFrequently: true }), tmp = new Float32Array(R * R);
function blur(d, n) { for (let y = 0; y < n; y++) for (let x = 0, o = y * n; x < n; x++) tmp[o + x] = (d[o + (x ? x - 1 : 0)] + 2 * d[o + x] + d[o + (x < n - 1 ? x + 1 : x)]) / 4; for (let y = 0; y < n; y++) { const o = y * n, u = y ? o - n : o, v = y < n - 1 ? o + n : o; for (let x = 0; x < n; x++) d[o + x] = (tmp[u + x] + 2 * tmp[o + x] + tmp[v + x]) / 4; } }
const mk = () => [new Float32Array(R * R), new Float32Array(R * R / 4), new Float32Array(R * R / 16)];
function pyramid(L) { const p = cx.getImageData(0, 0, R, R).data, a = L[0]; for (let i = 0, j = 0; i < a.length; i++, j += 4) a[i] = p[j] * .3 + p[j + 1] * .59 + p[j + 2] * .11; blur(a, R); for (let l = 1; l < 3; l++) { const s = L[l - 1], d = L[l], n = R >> l, m = n * 2; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * 2 * m + x * 2; d[y * n + x] = (s[o] + s[o + 1] + s[o + m] + s[o + m + 1]) / 4; } blur(d, n); } return L; }
function pick(d, n, x, y) { x = Math.max(0, Math.min(n - 1.001, x - .5)); y = Math.max(0, Math.min(n - 1.001, y - .5)); const i = x | 0, j = y | 0, f = x - i, g = y - j, o = j * n + i; return (d[o] * (1 - f) + d[o + 1] * f) * (1 - g) + (d[o + n] * (1 - f) + d[o + n + 1] * f) * g; }

/** img covers the plane from -ex..ex by -ey..ey */
export function makeTemplate(img, ex, ey) {
  const s = FILL * R / (2 * Math.max(ex, ey)); cx.fillStyle = '#888'; cx.fillRect(0, 0, R, R); cx.imageSmoothingQuality = 'high';
  let c = img, w = img.width, h = img.height; while (w > 4 * ex * s) { const q = Object.assign(document.createElement('canvas'), { width: w >> 1, height: h >> 1 }); q.getContext('2d').drawImage(c, 0, 0, w >> 1, h >> 1); c = q; w >>= 1; h >>= 1; }
  cx.drawImage(c, R / 2 - ex * s, R / 2 - ey * s, 2 * ex * s, 2 * ey * s); const L = pyramid(mk());
  const levels = [84, 44, 22].map((g, l) => {
    const n = R >> l, k = s / (1 << l), step = 2 * Math.max(ex, ey) / g, X = [], Y = [], T = [], J = [], edge = 1.6 / k;
    for (let y = -ey + edge; y <= ey - edge; y += step) for (let x = -ex + edge; x <= ex - edge; x += step) { const u = n / 2 + x * k, v = n / 2 + y * k, d = L[l], a = (pick(d, n, u + .75, v) - pick(d, n, u - .75, v)) / 1.5 * k, b = (pick(d, n, u, v + .75) - pick(d, n, u, v - .75)) / 1.5 * k; X.push(x); Y.push(y); T.push(pick(d, n, u, v)); J.push(a * x, a * y, a, b * x, b * y, b, -(a * x + b * y) * x, -(a * x + b * y) * y); }
    const N = X.length, m = T.reduce((p, q) => p + q, 0) / N, sd = Math.sqrt(T.reduce((p, q) => p + (q - m) ** 2, 0) / N); return { N, n, l, X: Float32Array.from(X), Y: Float32Array.from(Y), T: Float32Array.from(T, t => (t - m) / sd), J: Float32Array.from(J, j => j / sd), I: new Float32Array(N), W: new Float32Array(N), ok: new Uint8Array(N), rr: new Float32Array(N) };
  }); return { ex, ey, levels };
}

const live = mk(); let view = { x: 0, y: 0, k: 1, vw: 0, vh: 0 };
function look(video, vw, vh, H, t) {                          // copy just the part of the picture around the pattern
  const c = [[-t.ex, -t.ey], [t.ex, -t.ey], [t.ex, t.ey], [-t.ex, t.ey]].map(p => at(H, ...p)), xs = c.map(p => p[0]), ys = c.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), side = Math.max(x1 - x0, y1 - y0) / FILL;
  if (!(side > 24 && side < 12 * Math.max(vw, vh))) return false; view = { x: (x0 + x1 - side) / 2, y: (y0 + y1 - side) / 2, k: R / side, vw, vh };
  cx.fillStyle = '#888'; cx.fillRect(0, 0, R, R); cx.imageSmoothingQuality = 'medium'; cx.setTransform(view.k, 0, 0, view.k, -view.x * view.k, -view.y * view.k); cx.drawImage(video, 0, 0, vw, vh); cx.setTransform(1, 0, 0, 1, 0, 0); pyramid(live); return true;
}
function sample(L, H, near) { const { N, n, l, X, Y, I, ok } = L, d = live[l], k = view.k / (1 << l); let c = 0; for (let i = 0; i < N; i++) { const x = X[i], y = Y[i], w = H[6] * x + H[7] * y + H[8], px = (H[0] * x + H[1] * y + H[2]) / w, py = (H[3] * x + H[4] * y + H[5]) / w, u = (px - view.x) * k, v = (py - view.y) * k; if (w > 0 && px > 2 && py > 2 && px < view.vw - 2 && py < view.vh - 2 && u > 1 && v > 1 && u < n - 1 && v < n - 1 && (!near || Math.hypot(x - near[0], y - near[1]) < near[2])) { ok[i] = 1; I[i] = pick(d, n, u, v); c++; } else ok[i] = 0; } return c; }
function score(L, H) { const c = sample(L, H); if (c < L.N * .15) return -1; let a = 0, b = 0, aa = 0, bb = 0, ab = 0; for (let i = 0; i < L.N; i++) if (L.ok[i]) { const p = L.T[i], q = L.I[i]; a += p; b += q; aa += p * p; bb += q * q; ab += p * q; } return (ab - a * b / c) / Math.sqrt(Math.max(1e-6, (aa - a * a / c) * (bb - b * b / c))); }
const shift = (H, dx, dy) => mul([1, 0, dx, 0, 1, dy, 0, 0, 1], H);
function fit(L, H, turns, near) {
  const { N, X, Y, T, J, I, W, ok, rr } = L; W.fill(1); let corr = 0, cover = 0;
  for (let it = 0; it <= turns; it++) {
    const c = sample(L, H, near); cover = c / N; if (c < 40) return { H, corr: 0, cover };
    // brightness, contrast and an uneven light across the pattern
    const M = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], q = [0, 0, 0, 0]; let sw = 0; for (let i = 0; i < N; i++) if (ok[i]) { const w = W[i], v = [1, T[i], X[i], Y[i]]; sw += w; for (let a = 0; a < 4; a++) { q[a] += w * v[a] * I[i]; for (let b = a; b < 4; b++) M[a][b] += w * v[a] * v[b]; } } for (let a = 0; a < 4; a++) { for (let b = 0; b < a; b++) M[a][b] = M[b][a]; M[a][a] += 1e-6 * sw; }
    const g = solve(M, q); if (!g || g[1] < 1.5) return { H, corr: 0, cover };
    let abs = 0, se = 0, tm = 0, tt = 0; for (let i = 0; i < N; i++) if (ok[i]) { const r = rr[i] = (I[i] - g[0] - g[2] * X[i] - g[3] * Y[i]) / g[1] - T[i]; abs += Math.abs(r); se += r * r; tm += T[i]; tt += T[i] * T[i]; }
    corr = Math.sqrt(1 / (1 + se / Math.max(1e-6, tt - tm * tm / c))); if (it === turns) break;
    const cut = 2.2 * 1.25 * abs / c + 1e-4, A = new Float64Array(64), b = new Float64Array(8);
    for (let i = 0, o = 0; i < N; i++, o += 8) if (ok[i]) { const r = rr[i], z = r / cut, w = W[i] = 1 / (1 + z * z); for (let a = 0; a < 8; a++) { const e = w * J[o + a]; b[a] += e * r; for (let m = a; m < 8; m++) A[a * 8 + m] += e * J[o + m]; } }
    const S = Array.from({ length: 8 }, (_, a) => Array.from({ length: 8 }, (_, m) => (a <= m ? A[a * 8 + m] : A[m * 8 + a]) * (a === m ? 1.0005 : 1))), d = solve(S, Array.from(b)); if (!d || d.some(x => !isFinite(x) || Math.abs(x) > .6)) return { H, corr: 0, cover };
    const G = norm(mul(H, inv([1 + d[0], d[1], d[2], d[3], 1 + d[4], d[5], d[6], d[7], 1]))); let far = 0; for (const [x, y] of [[-.5, -.5], [.5, .5], [.5, -.5], [-.5, .5]]) { const p = at(H, x, y), r = at(G, x, y); far = Math.max(far, Math.hypot(p[0] - r[0], p[1] - r[1])); } H = G; if (far * view.k < .03) turns = it + 1;
  }
  return { H, corr, cover };
}
/** One camera picture. wide: also search around the expected place. near: [x, y, r...] start next to that point and grow outwards. */
export function align(video, vw, vh, H, t, { wide = false, near = null, lite = false } = {}) {
  if (!look(video, vw, vh, H, t)) return { H, corr: 0, cover: 0 }; const [L0, L1, L2] = t.levels;
  if (near) for (const r of near.slice(2)) H = fit(L1, H, 4, [near[0], near[1], r]).H;
  let c = fit(L2, H, 6);
  if (c.corr < (wide ? .8 : .62)) { let best = -1, B = H; const u = R / view.k * .03; for (let y = -5; y <= 5; y++) for (let x = -5; x <= 5; x++) { const G = shift(H, x * u, y * u), s = score(L2, G); if (s > best) { best = s; B = G; } } const e = fit(L2, B, 8); if (e.corr > c.corr) c = e; }
  if (c.corr < .3) return { ...c, corr: 0 }; c = fit(L1, c.H, 5); if (c.corr < .3) return { ...c, corr: 0 }; return fit(L0, c.H, lite ? 1 : 4);
}
