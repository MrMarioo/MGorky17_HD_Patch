// Textured preview: node obj_preview_tex.js out.png tex.png a.obj b.obj  (rows = objs, 3 angles each)
'use strict';
// clang-format off: other scripts cut out the code from the next line to OBJS by exact text
const fs=require('fs'),zlib=require('zlib');

// clang-format on

function readPng(file) {
    const b = fs.readFileSync(file);
    let p = 8, w, h, ct, idat = [];
    while (p < b.length) {
        const len = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len);
        if (t === 'IHDR') {
            w = d.readUInt32BE(0);
            h = d.readUInt32BE(4);
            ct = d[9];
        } else if (t === 'IDAT')
            idat.push(d);
        else if (t === 'IEND')
            break;
        p += 12 + len;
    }
    const ch = ct === 6 ? 4 : 3, raw = zlib.inflateSync(Buffer.concat(idat)), st = w * ch, o = Buffer.alloc(w * h * ch);
    for (let y = 0; y < h; y++) {
        const f = raw[y * (st + 1)];
        for (let x = 0; x < st; x++) {
            const a = x >= ch ? o[y * st + x - ch] : 0, u = y ? o[(y - 1) * st + x] : 0,
                  c = (x >= ch && y) ? o[(y - 1) * st + x - ch] : 0;
            let v = raw[y * (st + 1) + 1 + x];
            if (f === 1)
                v += a;
            else if (f === 2)
                v += u;
            else if (f === 3)
                v += (a + u) >> 1;
            else if (f === 4) {
                const pp = a + u - c, pa = Math.abs(pp - a), pb = Math.abs(pp - u), pc = Math.abs(pp - c);
                v += (pa <= pb && pa <= pc) ? a : pb <= pc ? u : c;
            }
            o[y * st + x] = v & 255;
        }
    }
    return {w, h, ch, px : o};
}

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

const OBJS = {};

function load(f) { return OBJS[f] || (OBJS[f] = parseObj(f)); }

function parseObj(f) {
    const V = [], T = [], F = [];
    let mt = 0;
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
        const t = l.trim().split(/\s+/);
        if (t[0] === 'v')
            V.push(t.slice(1, 4).map(Number));
        else if (t[0] === 'vt')
            T.push(t.slice(1, 3).map(Number));
        else if (t[0] === 'usemtl')
            mt = parseInt(t[1].slice(1)) || 0;
        else if (t[0] === 'f') {
            const q = t.slice(1).map(s => {
                const [a, b] = s.split('/');
                return [ parseInt(a) - 1, parseInt(b) - 1 ];
            });
            q.m = mt;
            F.push(q);
        }
    }
    return {V, T, F};
}

const G6 = process.argv.includes('--grid6'), [ out, texf,
    ...objs ] = process.argv.slice(2).filter((a, i, r) => a !== '--grid6' && a !== '--cams' && r[i - 1] !== '--cams'),
      TEX = texf.split('+').map(readPng), tex = TEX[0], S = 600, angles = [ 0.5, 1.75, 3.6 ], W = S * angles.length,
      H = S * (G6 ? 2 : objs.length), img = Buffer.alloc(W * H * 3, 24);
// common framing from first obj
const ref = load(objs[0]);
const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
for (const v of ref.V)
    for (let k = 0; k < 3; k++) {
        if (v[k] < lo[k])
            lo[k] = v[k];
        if (v[k] > hi[k])
            hi[k] = v[k];
    }
const c = lo.map((l, k) => (l + hi[k]) / 2),
      r = Math.max(...hi.map((h, k) => h - lo[k])) * 0.55 / (+process.env.ZOOM || 1);
const CI = process.argv.indexOf('--cams'),
      CUSTOM = CI > 0 ? process.argv[CI + 1].split(';').map(q => q.split(',').map(Number)) : null;
const CAMS=CUSTOM?CUSTOM:G6?[[0.5,-0.45,0,0],[1.75,-0.45,0,1],[3.6,-0.45,0,2],[2.7,-0.9,1,0],[4.6,-0.9,1,1],[5.8,-0.9,1,2]]:objs.flatMap((f,row)=>angles.map((a,col)=>[a,-0.45,row,col]));
CAMS.forEach(([ ang, el, row, col ]) => {
    const {V, T, F} = load(G6 ? objs[0] : objs[row]);
    [0].forEach(() => {
        const zb = new Float32Array(S * S).fill(-1e9), ca = Math.cos(ang), sa = Math.sin(ang), ce = Math.cos(el),
              se = Math.sin(el);
        const P = V.map(v => {
            let x = v[0] - c[0], y = v[1] - c[1], z = v[2] - c[2];
            [x, z] = [ x * ca - z * sa, x * sa + z * ca ];
            [y, z] = [ y * ce - z * se, y * se + z * ce ];
            return [ S / 2 + x / r * S * 0.48, S / 2 - y / r * S * 0.48, z ];
        });
        for (const t of F) {
            const tex = TEX[Math.min(t.m || 0, TEX.length - 1)];
            const a = P[t[0][0]], b = P[t[1][0]], d = P[t[2][0]], ta = T[t[0][1]], tb = T[t[1][1]], td = T[t[2][1]];
            const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1],
                  vz = d[2] - a[2];
            let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
            const nl = Math.hypot(nx, ny, nz) || 1;
            const shade = Math.min(1.15, 0.35 + 0.85 * Math.abs((nx * -0.3 + ny * -0.6 + nz * 0.74) / nl));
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
                    const u = w1 * ta[0] + w2 * tb[0] + w3 * td[0], v = 1 - (w1 * ta[1] + w2 * tb[1] + w3 * td[1]);
                    const tx = Math.min(tex.w - 1, Math.max(0, Math.floor(u * tex.w))),
                          ty = Math.min(tex.h - 1, Math.max(0, Math.floor(v * tex.h)));
                    const ti = (ty * tex.w + tx) * tex.ch;
                    const o = ((row * S + y) * W + col * S + x) * 3;
                    for (let k = 0; k < 3; k++)
                        img[o + k] = Math.min(255, tex.px[ti + k] * shade);
                }
        }
    });
});
fs.writeFileSync(out, png(W, H, img));
