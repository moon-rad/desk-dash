// Ícones do app da web (PWA), com o mesmo desenho do ícone Android (scripts/make-icons.mjs). Sem dependências.
import zlib from 'node:zlib';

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
/** PNG quadrado do ícone. maskable = fundo cheio até a borda, com o símbolo dentro da área segura. */
export function webIcon(S, maskable) {
  const buf = Buffer.alloc(S * S * 4);
  for (let y = 0; y < S; y++) { const c = mix(BG_TOP, BG_BOT, y / (S - 1)); for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255; } }
  symbol(S, maskable ? 0.44 : 0.56, buf);
  if (!maskable) {
    const r = S / 2, rr = S * 0.22;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const qx = Math.abs(x + 0.5 - r) - (r - rr), qy = Math.abs(y + 0.5 - r) - (r - rr);
      const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
      const i = (y * S + x) * 4; buf[i + 3] = Math.round(buf[i + 3] * cover(d));
    }
  }
  return encodePNG(S, S, buf);
}
