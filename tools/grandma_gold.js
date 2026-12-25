'use strict';
const fs = require('fs'), zlib = require('zlib'), {readChunks, parseObject} = require('./msh_smooth.js');
const [inp, texf, out, my = '15', mg = '1.3'] = process.argv.slice(2), MY = +my, MG = +mg;
const ps = fs.readFileSync(__dirname + '/obj_preview_tex.js', 'utf8');
const rp = new Function('fs', 'zlib',
          ps.slice(ps.indexOf('function readPng'), ps.indexOf('const crcT')) + ';return readPng;')(fs, zlib),
      T = rp(texf);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const isW = v => v.w.some(x => x[0] >= 22),
      WT = o.faces.filter(f => f.every(i => isW(o.verts[i]))).map(f => f.map(i => o.verts[i].p));
const up = p => {
    for (const [a, b, c] of WT) {
        const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
        if (Math.abs(d) < 1e-9)
            continue;
        const l1 = ((b[2] - c[2]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[2] - c[2])) / d,
              l2 = ((c[2] - a[2]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[2] - c[2])) / d, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0)
            continue;
        if (l1 * a[1] + l2 * b[1] + l3 * c[1] > p[1])
            return true;
    }
    return false;
};
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      sb = (a, b) => a.map((x, k) => x - b[k]), NY = +(process.env.NY || 0.3);
const sel = o.faces.map(f => {
    if (f.some(i => isW(o.verts[i])))
        return false;
    const P3 = f.map(i => o.verts[i].p), nn = cr(sb(P3[1], P3[0]), sb(P3[2], P3[0])), nl = Math.hypot(...nn) || 1;
    if (nn[1] / nl < NY)
        return false;
    const c = [ 0, 1, 2 ].map(k => f.reduce((s, i) => s + o.verts[i].p[k], 0) / 3);
    if (c[1] < MY)
        return false;
    for (const [dx, dz] of [[ 0, 0 ], [ MG, 0 ], [ -MG, 0 ], [ 0, MG ], [ 0, -MG ]])
        if (up([ c[0] + dx, c[1], c[2] + dz ]))
            return true;
    return false;
});
const W = T.w, H = T.h, mS = new Uint8Array(W * H), mO = new Uint8Array(W * H);
const ras = (f, m) => {
    const q = f.map(i => [o.verts[i].uv[0] * W, o.verts[i].uv[1] * H]);
    const x0 = Math.max(0, Math.floor(Math.min(...q.map(a => a[0]))) - 1),
          x1 = Math.min(W - 1, Math.ceil(Math.max(...q.map(a => a[0]))) + 1),
          y0 = Math.max(0, Math.floor(Math.min(...q.map(a => a[1]))) - 1),
          y1 = Math.min(H - 1, Math.ceil(Math.max(...q.map(a => a[1]))) + 1);
    const [a, b, c] = q, d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(d) < 1e-9)
        return;
    for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
            const px = x + .5, py = y + .5, l1 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) / d,
                  l2 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) / d, l3 = 1 - l1 - l2,
                  e = -1.5 / Math.sqrt(Math.abs(d));
            if (l1 >= e && l2 >= e && l3 >= e)
                m[y * W + x] = 1;
        }
};
o.faces.forEach((f, i) => ras(f, sel[i] ? mS : mO));
let n = 0, sh = 0;
for (let i = 0; i < W * H; i++) {
    if (mS[i]) {
        if (mO[i])
            sh++;
        else
            n++;
    }
}
const gold = [];
for (let i = 0; i < W * H; i += 7) {
    const k = i * T.ch, r = T.px[k], g = T.px[k + 1], b = T.px[k + 2];
    if (r > g * 1.15 && r > b * 1.8 && r > 70)
        gold.push([ r, g, b, .3 * r + .59 * g + .11 * b ]);
}
gold.sort((a, b) => a[3] - b[3]);
const lum = [];
for (let i = 0; i < W * H; i++)
    if (mS[i] && !mO[i]) {
        const k = i * T.ch;
        lum.push(.3 * T.px[k] + .59 * T.px[k + 1] + .11 * T.px[k + 2]);
    }
const ls = lum.slice().sort((a, b) => a - b);
const rank = l => {
    let lo = 0, hi = ls.length;
    while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (ls[m] < l)
            lo = m + 1;
        else
            hi = m;
    }
    return lo / ls.length;
};
const outB = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) {
    const k = i * T.ch;
    let r = T.px[k], g = T.px[k + 1], b = T.px[k + 2];
    if (mS[i] && !mO[i]) {
        const l = .3 * r + .59 * g + .11 * b, q = gold[Math.min(gold.length - 1, Math.floor(rank(l) * gold.length))];
        r = q[0];
        g = q[1];
        b = q[2];
    }
    outB[i * 3] = r;
    outB[i * 3 + 1] = g;
    outB[i * 3 + 2] = b;
}
const crcT = new Int32Array(256).map((_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++)
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c;
}),
      crc = b => {
          let c = -1;
          for (const x of b)
              c = crcT[(c ^ x) & 255] ^ (c >>> 8);
          return (c ^ -1) >>> 0;
      };
const ck = (t, d) => {
    const l = Buffer.alloc(4);
    l.writeUInt32BE(d.length);
    const td = Buffer.concat([ Buffer.from(t), d ]);
    const c = Buffer.alloc(4);
    c.writeUInt32BE(crc(td));
    return Buffer.concat([ l, td, c ]);
};
const raw = Buffer.alloc((W * 3 + 1) * H);
for (let y = 0; y < H; y++)
    outB.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
const ih = Buffer.alloc(13);
ih.writeUInt32BE(W, 0);
ih.writeUInt32BE(H, 4);
ih[8] = 8;
ih[9] = 2;
fs.writeFileSync(out, Buffer.concat([
    Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), ck('IHDR', ih), ck('IDAT', zlib.deflateSync(raw)),
    ck('IEND', Buffer.alloc(0))
]));
console.log('sciany', sel.filter(Boolean).length, 'piksele przemalowane', n, 'wspolne z innymi (zostaja)', sh);
