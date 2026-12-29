// Reads the QR code off the main thread, so the animation stays smooth. Answers with its text and four corners.
importScripts('lib/jsQR.js');
let native = null;
if (self.BarcodeDetector && /Android/i.test(navigator.userAgent)) BarcodeDetector.getSupportedFormats().then(f => { if (f.includes('qr_code')) native = new BarcodeDetector({ formats: ['qr_code'] }); }).catch(() => {});
onmessage = async e => {
  const { buf, w, h } = e.data, px = new Uint8ClampedArray(buf); let out = null;
  try {
    const r = jsQR(px, w, h, { inversionAttempts: 'dontInvert' });
    if (r) { const l = r.location; out = { text: r.data, c: [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner].map(p => [p.x, p.y]) }; }
    else if (native) { const f = await Promise.race([native.detect(new ImageData(px, w, h)), new Promise(r => setTimeout(() => r([]), 800))]); if (f.length) out = { text: f[0].rawValue, c: f[0].cornerPoints.map(p => [p.x, p.y]) }; }
  } catch (err) { native = null; }
  postMessage(out);
};
