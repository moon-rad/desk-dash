// Gera o ícone do Desk Dash (anel de relógio com ponteiros, sobre degradê lilás→roxo)
// em todas as densidades do Android. Roda depois de `npx cap add android`, sem dependências.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(import.meta.dirname, '..');
const res = path.join(root, 'android/app/src/main/res');
if (!fs.existsSync(res)) throw new Error('Pasta res/ não encontrada: rode `npx cap add android` antes.');

const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function encodePNG(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const BG_TOP = [235, 200, 240], BG_BOT = [112, 64, 176];
const INK = [255, 255, 255], ACC = [255, 122, 40];

// distância de um ponto a um segmento
const segDist = (px, py, ax, ay, bx, by) => {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
};
const cover = d => Math.max(0, Math.min(1, 0.5 - d));
// desenha o símbolo (anel + ponteiros + ponto) numa área quadrada de lado S, símbolo ocupando `k` do lado
function symbol(S, k, out, bg) {
  const c = S / 2, R = S * k / 2, th = Math.max(1.5, S * 0.035);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const px = x + 0.5, py = y + 0.5;
    const ring = cover(Math.abs(Math.hypot(px - c, py - c) - R) - th);
    const hand = cover(Math.min(segDist(px, py, c, c, c, c - R * 0.62), segDist(px, py, c, c, c + R * 0.42, c)) - th);
    const dot = cover(Math.hypot(px - c, py - c) - th * 1.9);
    const i = (y * S + x) * 4;
    const blend = (col, a) => { if (a <= 0) return; const da = out[i + 3] / 255, oa = a + da * (1 - a); for (let n = 0; n < 3; n++) out[i + n] = Math.round((col[n] * a + out[i + n] * da * (1 - a)) / oa); out[i + 3] = Math.round(oa * 255); };
    blend(INK, Math.max(ring, hand)); blend(ACC, dot);
  }
}
function foreground(S) { const buf = Buffer.alloc(S * S * 4); symbol(S, 0.42, buf); return buf; }
function legacy(S, round) {
  const buf = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) { const c = mix(BG_TOP, BG_BOT, y / (S - 1)); for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255; } }
  symbol(S, 0.56, buf);
  const r = S / 2, rr = S * 0.22;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let d;
    if (round) d = Math.hypot(x + 0.5 - r, y + 0.5 - r) - r;
    else { const qx = Math.abs(x + 0.5 - r) - (r - rr), qy = Math.abs(y + 0.5 - r) - (r - rr); d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr; }
    const i = (y * S + x) * 4; buf[i + 3] = Math.round(buf[i + 3] * cover(d));
  }
  return buf;
}

const dens = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };
for (const [name, [L, F]] of Object.entries(dens)) {
  const dir = path.join(res, `mipmap-${name}`);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), encodePNG(L, L, legacy(L, false)));
  fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), encodePNG(L, L, legacy(L, true)));
  fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), encodePNG(F, F, foreground(F)));
}
fs.writeFileSync(path.join(res, 'drawable', 'ic_launcher_bg.xml'), `<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient android:angle="270" android:startColor="#EBC8F0" android:endColor="#7040B0"/>
</shape>
`);
for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
  fs.writeFileSync(path.join(res, 'mipmap-anydpi-v26', f), `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_bg"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
</adaptive-icon>
`);
}
fs.rmSync(path.join(res, 'drawable-v24', 'ic_launcher_foreground.xml'), { force: true });
console.log('Ícones gerados em', res);
