// Paints a horn/spike texture into an unused atlas strip. v: base (y0) -> tip (y1).
// node paint_horn.js <in.png> <out.png> x0,y0,x1,y1 (uv 0..1)
'use strict';
const fs = require('fs'), zlib = require('zlib'), {readPng} = require('./pngread.js');
const crcT = new Int32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++)
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
});
const crc = b => {
    let c = -1;
    for (const x of b)
        c = crcT[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
};
const chunk = (t, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const td = Buffer.concat([ Buffer.from(t), d ]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([ l, td, c ]);
};
const png = (w, h, rgb) => {
    const raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++)
        rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
    const ih = Buffer.alloc(13);
    ih.writeUInt32BE(w, 0);
    ih.writeUInt32BE(h, 4);
    ih[8] = 8;
    ih[9] = 2;
    return Buffer.concat([
        Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)),
        chunk('IEND', Buffer.alloc(0))
    ]);
};
const [inp, out, r] = process.argv.slice(2), R = r.split(',').map(Number), t = readPng(inp), W = t.w, H = t.h;
// deterministic value noise
let seed = 17;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const G = 64, grid = Array.from({length : G * G}, rnd);
const vn = (x, y) => {
    x = ((x % G) + G) % G;
    y = ((y % G) + G) % G;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, g = (a, b) => grid[((b % G) * G) + (a % G)],
          sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    return (g(x0, y0) * (1 - sx) + g(x0 + 1, y0) * sx) * (1 - sy) +
           (g(x0, y0 + 1) * (1 - sx) + g(x0 + 1, y0 + 1) * sx) * sy;
};
const fbm = (x, y) =>
    vn(x, y) * 0.5 + vn(x * 2.1, y * 2.1) * 0.25 + vn(x * 4.3, y * 4.3) * 0.125 + vn(x * 8.7, y * 8.7) * 0.0625;
const lerp = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k);
const ramp = [
    [ 0, [ 34, 24, 18 ] ], [ 0.25, [ 74, 48, 30 ] ], [ 0.55, [ 138, 92, 48 ] ], [ 0.8, [ 176, 128, 70 ] ],
    [ 1, [ 222, 204, 160 ] ]
];
const col = s => {
    for (let i = 1; i < ramp.length; i++)
        if (s <= ramp[i][0])
            return lerp(ramp[i - 1][1], ramp[i][1], (s - ramp[i - 1][0]) / (ramp[i][0] - ramp[i - 1][0]));
    return ramp.at(-1)[1];
};
const x0 = Math.floor(R[0] * W) - 2, x1 = Math.ceil(R[2] * W) + 2, y0 = Math.floor(R[1] * H) - 2,
      y1 = Math.ceil(R[3] * H) + 2;
for (let y = Math.max(0, y0); y < Math.min(H, y1); y++)
    for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) {
        const u = (x + 0.5 - R[0] * W) / ((R[2] - R[0]) * W),
              v = Math.min(1, Math.max(0, (y + 0.5 - R[1] * H) / ((R[3] - R[1]) * H)));
        const ridge = Math.pow(Math.abs(Math.sin(v * Math.PI * 14 + fbm(u * 3, v * 6) * 2)), 6); // growth rings
        const streak = fbm(u * 10, v * 1.5);                                                     // lengthwise grain
        let s = v * 0.92 + (streak - 0.5) * 0.25 - ridge * 0.18 * (1 - v * 0.6);
        let c = col(Math.max(0, Math.min(1, s)));
        const hl = Math.exp(-Math.pow((u - 0.42) / 0.12, 2)) * 0.35 * (0.4 + v * 0.6); // glossy highlight stripe
        const grime = fbm(u * 6 + 11, v * 12) < 0.35 ? 0.75 : 1;                       // dark pits
        c = c.map(q => Math.min(255, (q * (1 + hl)) * grime * (1 - ridge * 0.25)));
        const i = (y * W + x) * 3;
        for (let k = 0; k < 3; k++)
            t.px[i + k] = Math.round(c[k]);
    }
fs.writeFileSync(out, png(W, H, t.px));
console.log('rog namalowany', x1 - x0, 'x', y1 - y0, 'px');
