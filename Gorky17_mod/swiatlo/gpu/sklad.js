// node sklad.js wynik.raw(.kg obok) sx sy hd_2880.png out.png  -> podglad tla HD ze swiatlem, tak jak w grze (okno 1920x1440)
const fs = require('fs'), L = require('../../tools/spr_lib.js'); const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8');
const rd = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [, , raw, SX, SY, hdf, out] = process.argv; const sx = +SX, sy = +SY, H = rd(hdf), kg = fs.readFileSync(raw + '.kg'), W = 1920, Hh = 1440;
const K = (x, y, c, off) => { x = Math.max(0, Math.min(639, x)); y = Math.max(0, Math.min(479, y)); return (kg.readUInt32LE(off + (y * 640 + x) * 4) >> (16 - 8 * c)) & 255; };
const bil = (fx, fy, c, off) => { const x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0; return (K(x0, y0, c, off) * (1 - ax) + K(x0 + 1, y0, c, off) * ax) * (1 - ay) + (K(x0, y0 + 1, c, off) * (1 - ax) + K(x0 + 1, y0 + 1, c, off) * ax) * ay; };
const o = Buffer.alloc(W * Hh * 3);
for (let Y = 0; Y < Hh; Y++) for (let X = 0; X < W; X++) { const fx = (X + .5) / 3 - .5, fy = (Y + .5) / 3 - .5, hi = ((Y + sy * 3) * 2880 + X + sx * 3) * 3, q = (Y * W + X) * 3;
  for (let c = 0; c < 3; c++) o[q + c] = Math.min(255, Math.round(H.rgb[hi + c] * bil(fx, fy, c, 0) / 255 * 2 + bil(fx, fy, c, 640 * 480 * 4))); }
fs.writeFileSync(out, L.png({ w: W, h: Hh, rgb: o, a: Buffer.alloc(W * Hh, 255) }));
