// Simple software renderer for .obj previews (flat-shaded, z-buffered), writes PNG.
// node obj_preview.js out.png a.obj b.obj ...   (each obj rendered from 3 angles, one row per obj)
'use strict';
const fs = require('fs'), zlib = require('zlib');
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

function png(w, h, rgb) {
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
}

function load(f) {
    const V = [], F = [];
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
        const t = l.trim().split(/\s+/);
        if (t[0] === 'v')
            V.push(t.slice(1, 4).map(Number));
        else if (t[0] === 'f')
            F.push(t.slice(1).map(s => parseInt(s) - 1));
    }
    return {V, F};
}

const [out, ...objs] = process.argv.slice(2), S = 360, angles = [ 0.6, 2.2, 3.9 ], W = S * angles.length,
            H = S * objs.length, img = Buffer.alloc(W * H * 3, 30);
objs.forEach((f, row) => {
    const {V, F} = load(f);
    const c = [ 0, 1, 2 ].map(k => V.reduce((s, v) => s + v[k], 0) / V.length);
    const r = Math.max(...V.map(v => Math.hypot(v[0] - c[0], v[1] - c[1], v[2] - c[2])));
    angles.forEach((ang, col) => {
        const zb = new Float32Array(S * S).fill(-1e9), ca = Math.cos(ang), sa = Math.sin(ang), el = -0.35,
              ce = Math.cos(el), se = Math.sin(el);
        const P = V.map(v => {
            let x = v[0] - c[0], y = v[1] - c[1], z = v[2] - c[2];
            [x, z] = [ x * ca - z * sa, x * sa + z * ca ];
            [y, z] = [ y * ce - z * se, y * se + z * ce ];
            return [ S / 2 + x / r * S * 0.45, S / 2 - y / r * S * 0.45, z ];
        });
        for (const t of F) {
            const [a, b, d] = t.map(i => P[i]);
            const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1],
                  vz = d[2] - a[2];
            let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            const nl = Math.hypot(nx, ny, nz) || 1;
            nx /= nl;
            ny /= nl;
            nz /= nl;
            const shade = Math.min(1, 0.25 + 0.75 * Math.abs(nx * -0.4 + ny * -0.5 + nz * 0.77));
            const minx = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))),
                  maxx = Math.min(S - 1, Math.ceil(Math.max(a[0], b[0], d[0]))),
                  miny = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))),
                  maxy = Math.min(S - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
            const den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]);
            if (Math.abs(den) < 1e-9)
                continue;
            for (let y = miny; y <= maxy; y++)
                for (let x = minx; x <= maxx; x++) {
                    const w1 = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / den,
                          w2 = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / den, w3 = 1 - w1 - w2;
                    if (w1 < 0 || w2 < 0 || w3 < 0)
                        continue;
                    const z = w1 * a[2] + w2 * b[2] + w3 * d[2], zi = y * S + x;
                    if (z <= zb[zi])
                        continue;
                    zb[zi] = z;
                    const o = ((row * S + y) * W + col * S + x) * 3;
                    img[o] = 210 * shade;
                    img[o + 1] = 170 * shade;
                    img[o + 2] = 110 * shade;
                }
        }
    });
});
fs.writeFileSync(out, png(W, H, img));
