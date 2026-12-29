// Reads the QR code off the main thread, so the animation stays smooth. Answers with its text, four corners and its black and white squares.
importScripts('lib/jsQR.js');
let native = null;
if (self.BarcodeDetector && /Android/i.test(navigator.userAgent)) BarcodeDetector.getSupportedFormats().then(f => { if (f.includes('qr_code')) native = new BarcodeDetector({ formats: ['qr_code'] }); }).catch(() => {});
function map(c) { const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = c, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, a = x1 - x2, b = x3 - x2, d = y1 - y2, e = y3 - y2, D = a * e - b * d, g = (sx * e - b * sy) / D, h = (a * sy - sx * d) / D; return (u, v) => { const w = g * u + h * v + 1; return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w]; }; }
function squares(px, w, h, c, n) {
  const m = map(c), v = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [a, b] of [[.5, .5], [.35, .5], [.65, .5], [.5, .35], [.5, .65]]) { const [X, Y] = m((x + a) / n, (y + b) / n), o = (Math.min(h - 1, Math.max(0, Y | 0)) * w + Math.min(w - 1, Math.max(0, X | 0))) * 4; s += px[o] + px[o + 1] + px[o + 2]; } v[y * n + x] = s; }
  const S = 6, bits = new Uint8Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let lo = 1e9, hi = -1; for (let j = Math.max(0, y - S); j <= Math.min(n - 1, y + S); j++) for (let i = Math.max(0, x - S); i <= Math.min(n - 1, x + S); i++) { const q = v[j * n + i]; if (q < lo) lo = q; if (q > hi) hi = q; } bits[y * n + x] = v[y * n + x] < (lo + hi) / 2 ? 1 : 0; }
  // the three corner marks tell whether the size was right
  let good = 0; for (const [ox, oy] of [[0, 0], [n - 7, 0], [0, n - 7]]) for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) { const r = Math.max(Math.abs(x - 3), Math.abs(y - 3)); good += bits[(oy + y) * n + ox + x] === (r === 2 ? 0 : 1); } return { n, bits, good: good / 147 };
}
onmessage = async e => {
  const { buf, w, h } = e.data, px = new Uint8ClampedArray(buf); let out = null, sizes = [];
  try {
    const r = jsQR(px, w, h, { inversionAttempts: 'dontInvert' });
    if (r) { const l = r.location; out = { text: r.data, c: [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map(p => [p.x, p.y]) }; sizes = [17 + 4 * r.version]; }
    else if (native) { const f = await Promise.race([native.detect(new ImageData(px, w, h)), new Promise(r => setTimeout(() => r([]), 800))]); if (f.length) { out = { text: f[0].rawValue, c: f[0].cornerPoints.map(p => [p.x, p.y]) }; sizes = [25, 29, 33, 37, 41]; } }
    if (out) out.squares = sizes.map(n => squares(px, w, h, out.c, n)).sort((a, b) => b.good - a.good)[0];
  } catch (err) { native = null; }
  postMessage(out);
};
