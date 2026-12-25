'use strict';
const fs = require('fs'), zlib = require('zlib'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, ji, texf, out, outT, rs] = process.argv.slice(2), [ RX, RY, RW, RH ] = rs.split(',').map(Number),
                                 C = +(process.env.C || 0.4), RR = +(process.env.RR || 5),
                                 OFF = +(process.env.OFF || 0.15), PL = +(process.env.PL || 4),
                                 SRC = (process.env.SRC || '1552,384,80').split(',').map(Number);
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw), I = JSON.parse(fs.readFileSync(ji));
const isW = v => v.w.some(x => x[0] >= 22), key = v => v.p.map(x => x.toFixed(4)).join();
const id = new Map(), rec = [];
o.verts.forEach((v, i) => {
    if (isW(v))
        return;
    const k = key(v);
    if (!id.has(k))
        id.set(k, id.size);
    rec[i] = id.get(k);
});
const map = [];
o.faces.forEach((f, fi) => {
    if (f.some(i => isW(o.verts[i])))
        return;
    const g = f.map(i => rec[i]);
    if (new Set(g).size < 3)
        return;
    map.push(fi);
});
const DEL = new Set(I.D.map(k => map[k]));
const dv = new Set();
for (const fi of DEL)
    for (const i of o.faces[fi])
        dv.add(i);
const DV = [...dv ].map(i => o.verts[i]);
let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
for (const v of DV) {
    x0 = Math.min(x0, v.p[0]);
    x1 = Math.max(x1, v.p[0]);
    z0 = Math.min(z0, v.p[2]);
    z1 = Math.max(z1, v.p[2]);
}
x0 -= 3;
z0 -= 3;
x1 += 3;
z1 += 3;
const GW = Math.ceil((x1 - x0) / C) + 1, GH = Math.ceil((z1 - z0) / C) + 1, G = new Float32Array(GW * GH).fill(-1e9),
      FP = new Uint8Array(GW * GH), ci = (x, z) => {
          const X = Math.floor((x - x0) / C), Z = Math.floor((z - z0) / C);
          return X < 0 || Z < 0 || X >= GW || Z >= GH ? -1 : Z * GW + X;
      };
o.faces.forEach((f, fi) => {
    if (f.some(i => isW(o.verts[i])))
        return;
    const P = f.map(i => o.verts[i].p);
    for (let a = 0; a <= 6; a++)
        for (let b = 0; b <= 6 - a; b++) {
            const u = a / 6, v = b / 6, w = 1 - u - v,
                  p = [ 0, 1, 2 ].map(k => P[0][k] * u + P[1][k] * v + P[2][k] * w), c = ci(p[0], p[2]);
            if (c < 0)
                continue;
            if (p[1] > G[c])
                G[c] = p[1];
            if (DEL.has(fi))
                FP[c] = 1;
        }
});
const filt = (S, mx, r) => {
    const o2 = new Float32Array(GW * GH);
    for (let y = 0; y < GH; y++)
        for (let x = 0; x < GW; x++) {
            let v = mx ? -1e9 : 1e9;
            for (let dy = -r; dy <= r; dy++)
                for (let dx = -r; dx <= r; dx++) {
                    if (dx * dx + dy * dy > r * r)
                        continue;
                    const X = x + dx, Y = y + dy;
                    if (X < 0 || Y < 0 || X >= GW || Y >= GH)
                        continue;
                    const q = S[Y * GW + X];
                    v = mx ? Math.max(v, q) : Math.min(v, q);
                }
            o2[y * GW + x] = v;
        }
    return o2;
};
let Hc = filt(filt(G, 1, RR), 0, RR);
for (let it = 0; it < 3; it++) {
    const o2 = new Float32Array(GW * GH);
    for (let y = 0; y < GH; y++)
        for (let x = 0; x < GW; x++) {
            let s = 0, n = 0;
            for (let dy = -2; dy <= 2; dy++)
                for (let dx = -2; dx <= 2; dx++) {
                    const X = x + dx, Y = y + dy;
                    if (X < 0 || Y < 0 || X >= GW || Y >= GH || Hc[Y * GW + X] < -1e8)
                        continue;
                    s += Hc[Y * GW + X];
                    n++;
                }
            o2[y * GW + x] = n ? s / n : -1e9;
        }
    Hc = o2;
}
let F2 = FP.slice();
for (let y = 0; y < GH; y++)
    for (let x = 0; x < GW; x++)
        if (FP[y * GW + x])
            for (const [dx, dy] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
                const X = x + dx, Y = y + dy;
                if (X >= 0 && Y >= 0 && X < GW && Y < GH)
                    F2[Y * GW + X] = 1;
            }
for (let y = 0; y < GH; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < GW; x++)
        if (F2[y * GW + x]) {
            if (a < 0)
                a = x;
            b = x;
        }
    for (let x = a; x <= b && a >= 0; x++)
        F2[y * GW + x] = 1;
}
const RB = new Uint8Array(GW * GH);
o.faces.forEach((f, fi) => {
    if (DEL.has(fi) || f.some(i => isW(o.verts[i])))
        return;
    const P = f.map(i => o.verts[i].p);
    if (Math.max(...P.map(p => p[1])) < (+(process.env.RBY || 8)))
        return;
    for (let a = 0; a <= 6; a++)
        for (let b = 0; b <= 6 - a; b++) {
            const u = a / 6, v = b / 6, w = 1 - u - v,
                  c = ci(P[0][0] * u + P[1][0] * v + P[2][0] * w, P[0][2] * u + P[1][2] * v + P[2][2] * w);
            if (c >= 0)
                RB[c] = 1;
        }
});
const ER = +(process.env.ER || 1);
let RB2 = RB.slice();
for (let e = 0; e < ER; e++) {
    const t = RB2.slice();
    for (let y = 0; y < GH; y++)
        for (let x = 0; x < GW; x++)
            if (t[y * GW + x])
                for (const [dx, dy] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
                    const X = x + dx, Y = y + dy;
                    if (X < 0 || Y < 0 || X >= GW || Y >= GH || !t[Y * GW + X])
                        RB2[y * GW + x] = 0;
                }
}
for (let i = 0; i < GW * GH; i++)
    if (!RB2[i])
        F2[i] = 0;
const near = p => {
    let b = null, d = 1e9;
    for (const q of DV) {
        const e = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2;
        if (e < d) {
            d = e;
            b = q;
        }
    }
    return b;
};
const VI = new Map(), tpl = o.verts.find(v => !isW(v));
let lz0 = 1e9, lz1 = -1e9, lx0 = 1e9, lx1 = -1e9;
for (let y = 0; y < GH; y++)
    for (let x = 0; x < GW; x++)
        if (F2[y * GW + x]) {
            lz0 = Math.min(lz0, z0 + y * C);
            lz1 = Math.max(lz1, z0 + (y + 1) * C);
            lx0 = Math.min(lx0, x0 + x * C);
            lx1 = Math.max(lx1, x0 + (x + 1) * C);
        }
const M = 3 / 2048, uvOf = (x, z) => [(RX / 2048 + M) + (z - lz0) / (lz1 - lz0) * (RW / 2048 - 2 * M),
                        (RY / 2048 + M) + (x - lx0) / (lx1 - lx0) * (RH / 2048 - 2 * M)];
const hAt = (X, Y) => {
    let s = 0, n = 0;
    for (const [a, b] of [[ 0, 0 ], [ -1, 0 ], [ 0, -1 ], [ -1, -1 ]]) {
        const x = X + a, y = Y + b;
        if (x < 0 || y < 0 || x >= GW || y >= GH || Hc[y * GW + x] < -1e8)
            continue;
        s += Hc[y * GW + x];
        n++;
    }
    return n ? s / n : null;
};
const vtx = (X, Y) => {
    const k = X + ',' + Y;
    if (VI.has(k))
        return VI.get(k);
    const x = x0 + X * C, z = z0 + Y * C, h = hAt(X, Y);
    if (h === null)
        return -1;
    const p = [ x, h - OFF, z ], v = JSON.parse(JSON.stringify(tpl));
    v.p = p;
    v.uv = uvOf(x, z);
    v.w = JSON.parse(JSON.stringify(near(p).w));
    o.verts.push(v);
    VI.set(k, o.verts.length - 1);
    return o.verts.length - 1;
};
o.faces = o.faces.filter((f, fi) => !DEL.has(fi));
let nt = 0;
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      sb = (a, b) => a.map((x, k) => x - b[k]);
let vol = 0;
for (const f of o.faces) {
    const [a, b, c] = f.map(i => o.verts[i].p);
    vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
}
const want = vol > 0 ? 1 : -1;
for (let y = 0; y < GH; y++)
    for (let x = 0; x < GW; x++) {
        if (!F2[y * GW + x])
            continue;
        const a = vtx(x, y), b = vtx(x + 1, y), c = vtx(x + 1, y + 1), d = vtx(x, y + 1);
        if ([ a, b, c, d ].includes(-1))
            continue;
        for (const t of [[ a, b, c ], [ a, c, d ]]) {
            const n = cr(sb(o.verts[t[1]].p, o.verts[t[0]].p), sb(o.verts[t[2]].p, o.verts[t[0]].p));
            o.faces.push(Math.sign(n[1]) === want ? t : [ t[0], t[2], t[1] ]);
            nt++;
        }
    }
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
const ps = fs.readFileSync(__dirname + '/obj_preview_tex.js', 'utf8');
const rp = new Function('fs', 'zlib',
          ps.slice(ps.indexOf('function readPng'), ps.indexOf('const crcT')) + ';return readPng;')(fs, zlib),
      T = rp(texf), W = T.w, H = T.h, B = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++)
    for (let k = 0; k < 3; k++)
        B[i * 3 + k] = T.px[i * T.ch + k];
const pxPerUnitU = RW / (lz1 - lz0), pxPerUnitV = RH / (lx1 - lx0), [ SX, SY, SS ] = SRC, mir = (t, n) => {
    t = ((t % (2 * n)) + 2 * n) % (2 * n);
    return t < n ? t : 2 * n - 1 - t;
};
for (let y = RY; y < RY + RH; y++)
    for (let x = RX; x < RX + RW; x++) {
        const zu = (x - RX) / pxPerUnitU, xu = (y - RY) / pxPerUnitV, sx = SX + mir(Math.floor(zu / PL * SS), SS),
              sy = SY + mir(Math.floor(xu / PL * SS), SS), k = (sy * W + sx) * T.ch;
        for (let c = 0; c < 3; c++)
            B[(y * W + x) * 3 + c] = T.px[k + c];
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
    B.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
const ih = Buffer.alloc(13);
ih.writeUInt32BE(W, 0);
ih.writeUInt32BE(H, 4);
ih[8] = 8;
ih[9] = 2;
fs.writeFileSync(outT, Buffer.concat([
    Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), ck('IHDR', ih), ck('IDAT', zlib.deflateSync(raw)),
    ck('IEND', Buffer.alloc(0))
]));
console.log('usuniete', DEL.size, 'wieko trojkaty', nt, 'punkty', VI.size, 'z', lz0.toFixed(1), lz1.toFixed(1), 'x',
    lx0.toFixed(1), lx1.toFixed(1));
