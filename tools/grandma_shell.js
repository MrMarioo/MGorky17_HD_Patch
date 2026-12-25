// node grandma_shell.js in.msh hull.json tex.png orig.msh otex.png out.msh outTex.png [S=0.85]
'use strict';
const fs = require('fs'), zlib = require('zlib'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, hj, texf, om, otf, out, outT, ss = '0.85'] = process.argv.slice(2), S = +ss,
                                               SINK = +(process.env.SINK || 0.1), MRG = +(process.env.MRG || 0.4);
const ps = fs.readFileSync(__dirname + '/obj_preview_tex.js', 'utf8');
const rp = new Function(
    'fs', 'zlib', ps.slice(ps.indexOf('function readPng'), ps.indexOf('const crcT')) + ';return readPng;')(fs, zlib);
const ld = f => {
    const c = readChunks(fs.readFileSync(f)), a = c.findIndex(x => x.type === 4);
    return {c, a, o : parseObject(c[a].raw, c[a + 1].raw, c[a + 2].raw, c[a + 3].raw)};
};
const {c : ch, a : at, o} = ld(inp), O = ld(om).o, H = JSON.parse(fs.readFileSync(hj)), T = rp(texf), OT = rp(otf);
const isW = v => v.w.some(x => x[0] >= 22), C = 0.3;
const grid = tris => {
    const G = new Map();
    tris.forEach((t, ti) => {
        const xs = t.map(p => p[0]), zs = t.map(p => p[2]);
        for (let gx = Math.floor(Math.min(...xs) / C); gx <= Math.floor(Math.max(...xs) / C); gx++)
            for (let gz = Math.floor(Math.min(...zs) / C); gz <= Math.floor(Math.max(...zs) / C); gz++) {
                const k = gx + ',' + gz;
                if (!G.has(k))
                    G.set(k, []);
                G.get(k).push(ti);
            }
    });
    return G;
};
const hits = (tris, G, x, z) => {
    const r = [];
    for (const ti of G.get(Math.floor(x / C) + ',' + Math.floor(z / C)) || []) {
        const [a, b, c] = tris[ti], d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
        if (Math.abs(d) < 1e-12)
            continue;
        const l1 = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
              l2 = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, l3 = 1 - l1 - l2;
        if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6)
            continue;
        r.push({y : l1 * a[1] + l2 * b[1] + l3 * c[1], ti, l : [ l1, l2, l3 ]});
    }
    return r;
};
const WT = o.faces.filter(f => f.every(i => isW(o.verts[i]))).map(f => f.map(i => o.verts[i].p)), WG = grid(WT);
const under = (x, z) => {
    for (const [dx, dz] of [[ 0, 0 ], [ MRG, 0 ], [ -MRG, 0 ], [ 0, MRG ], [ 0, -MRG ]])
        if (hits(WT, WG, x + dx, z + dz).length)
            return true;
    return false;
};
const NYMIN = +(process.env.NYMIN || 0), HV = H.V.map(p => p.slice()), keep = H.F.filter(f => {
    const c = [ 0, 2 ].map(k => f.reduce((s, i) => s + HV[i][k], 0) / 3);
    if (!under(c[0], c[1]))
        return false;
    const [a, b, cc] = f.map(i => HV[i]), u = [ b[0] - a[0], b[1] - a[1], b[2] - a[2] ],
                 v = [ cc[0] - a[0], cc[1] - a[1], cc[2] - a[2] ],
                 n = [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ];
    return Math.abs(n[1]) / Math.hypot(...n) >= NYMIN;
});
const used = [...new Set(keep.flat()) ];
for (const i of used) {
    const p = HV[i];
    p[1] -= SINK;
    const w = hits(WT, WG, p[0], p[2]).map(h => h.y).filter(y => y > p[1] - 0.5);
    if (w.length)
        p[1] = Math.min(p[1], Math.min(...w) - 0.15);
}
const W = T.w, Hh = T.h, B = Buffer.alloc(W * Hh * 3);
const smp = (I, u, v) => {
    u = Math.max(0, Math.min(I.w - 1.001, u));
    v = Math.max(0, Math.min(I.h - 1.001, v));
    const x = Math.floor(u), y = Math.floor(v), fx = u - x, fy = v - y, r = [ 0, 0, 0 ];
    for (const [dx, dy, w] of [
             [ 0, 0, (1 - fx) * (1 - fy) ], [ 1, 0, fx * (1 - fy) ], [ 0, 1, (1 - fx) * fy ], [ 1, 1, fx * fy ]]) {
        const k = ((y + dy) * I.w + x + dx) * I.ch;
        for (let c = 0; c < 3; c++)
            r[c] += I.px[k + c] * w;
    }
    return r;
};
for (let y = 0; y < Hh; y++)
    for (let x = 0; x < W; x++) {
        const r = x < W * S && y < Hh * S ? smp(T, (x + .5) / S - .5, (y + .5) / S - .5) : [ 0, 0, 0 ];
        for (let c = 0; c < 3; c++)
            B[(y * W + x) * 3 + c] = r[c];
    }
for (const v of o.verts)
    v.uv = v.uv.map(u => u * S);
let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
for (const i of used) {
    x0 = Math.min(x0, HV[i][0]);
    x1 = Math.max(x1, HV[i][0]);
    z0 = Math.min(z0, HV[i][2]);
    z1 = Math.max(z1, HV[i][2]);
}
const PAD = 6, bw = W * (1 - S) - 2 * PAD, sc = Math.min(bw / (x1 - x0), (Hh - 2 * PAD) / (z1 - z0)), U0 = W * S + PAD,
      V0 = PAD, uv = (x, z) => [(U0 + (x - x0) * sc) / W, (V0 + (z - z0) * sc) / Hh];
const OF = O.faces.filter(f => !f.some(i => O.verts[i].w.some(x => x[0] >= 22 && x[1] > 0.5))),
      OTR = OF.map(f => f.map(i => O.verts[i].p)), OG = grid(OTR);
const pw = Math.ceil((x1 - x0) * sc), ph = Math.ceil((z1 - z0) * sc), fill = new Uint8Array(pw * ph),
      col = new Float32Array(pw * ph * 3);
for (let j = 0; j < ph; j++)
    for (let i = 0; i < pw; i++) {
        const x = x0 + (i + .5) / sc, z = z0 + (j + .5) / sc, h = hits(OTR, OG, x, z);
        if (!h.length)
            continue;
        const t = h.reduce((a, b) => b.y > a.y ? b : a), f = OF[t.ti];
        const u = f.reduce((s, k, n) => s + O.verts[k].uv[0] * t.l[n], 0),
              v = f.reduce((s, k, n) => s + O.verts[k].uv[1] * t.l[n], 0);
        const r = smp(OT, u * OT.w - .5, v * OT.h - .5);
        col.set(r, (j * pw + i) * 3);
        fill[j * pw + i] = 1;
    }
for (let it = 0; it < 400; it++) {
    let ch2 = 0;
    const nf = fill.slice();
    for (let j = 0; j < ph; j++)
        for (let i = 0; i < pw; i++) {
            if (fill[j * pw + i])
                continue;
            let s = [ 0, 0, 0 ], n = 0;
            for (const [a, b] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
                const I = i + a, J = j + b;
                if (I < 0 || J < 0 || I >= pw || J >= ph || !fill[J * pw + I])
                    continue;
                for (let c = 0; c < 3; c++)
                    s[c] += col[(J * pw + I) * 3 + c];
                n++;
            }
            if (n) {
                for (let c = 0; c < 3; c++)
                    col[(j * pw + i) * 3 + c] = s[c] / n;
                nf[j * pw + i] = 1;
                ch2++;
            }
        }
    fill.set(nf);
    if (!ch2)
        break;
}
for (let j = -PAD; j < ph + PAD; j++)
    for (let i = -PAD; i < pw + PAD; i++) {
        const X = Math.round(U0) + i, Y = V0 + j;
        if (X < 0 || Y < 0 || X >= W || Y >= Hh)
            continue;
        const k = (Math.max(0, Math.min(ph - 1, j)) * pw + Math.max(0, Math.min(pw - 1, i))) * 3;
        for (let c = 0; c < 3; c++)
            B[(Y * W + X) * 3 + c] = Math.round(col[k + c]);
    }
const BV = o.verts.filter(v => !isW(v) && v.p[1] > 8), near = p => {
    let b = null, d = 1e9;
    for (const q of BV) {
        const e = (q.p[0] - p[0]) ** 2 + (q.p[1] - p[1]) ** 2 + (q.p[2] - p[2]) ** 2;
        if (e < d) {
            d = e;
            b = q;
        }
    }
    return b;
};
const key = p => p.map(x => x.toFixed(4)).join(), taken = new Set(o.verts.map(v => key(v.p))), tpl = BV[0],
      map = new Map();
let nudged = 0;
for (const i of used) {
    const p = HV[i];
    while (taken.has(key(p))) {
        p[1] -= 0.002;
        nudged++;
    }
    taken.add(key(p));
    const v = JSON.parse(JSON.stringify(tpl));
    v.p = p;
    v.uv = uv(p[0], p[2]);
    v.w = JSON.parse(JSON.stringify(near(p).w));
    o.verts.push(v);
    map.set(i, o.verts.length - 1);
}
let flip = 0;
for (const f of keep) {
    let t = f.map(i => map.get(i));
    const P = t.map(i => o.verts[i].p),
          ny = (P[1][2] - P[0][2]) * (P[2][0] - P[0][0]) - (P[1][0] - P[0][0]) * (P[2][2] - P[0][2]);
    o.faces.push(t);
}
const nY = fs2 => fs2.reduce((s, f) => {
    const [a, b, c] = f.map(i => o.verts[i].p);
    return s + ((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]));
}, 0);
const wf = o.faces.filter(f => f.every(i => isW(o.verts[i]))), sf = o.faces.slice(o.faces.length - keep.length);
const ref = nY(wf.filter(f => {
    const [a, b, c] = f.map(i => o.verts[i].p);
    return true;
}));
if (Math.sign(nY(sf)) !== Math.sign(ref)) {
    for (const f of sf) {
        const t = f[1];
        f[1] = f[2];
        f[2] = t;
    }
    flip = 1;
}
const w = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((x, i) => i >= at && i < at + 4 ? w[x.type] : x.raw)));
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
const raw = Buffer.alloc((W * 3 + 1) * Hh);
for (let y = 0; y < Hh; y++)
    B.copy(raw, y * (W * 3 + 1) + 1, y * W * 3, (y + 1) * W * 3);
const ih = Buffer.alloc(13);
ih.writeUInt32BE(W, 0);
ih.writeUInt32BE(Hh, 4);
ih[8] = 8;
ih[9] = 2;
fs.writeFileSync(outT, Buffer.concat([
    Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]), ck('IHDR', ih), ck('IDAT', zlib.deflateSync(raw)),
    ck('IEND', Buffer.alloc(0))
]));
console.log('skorupa trojkaty', keep.length, 'NYMIN', NYMIN, 'punkty', used.length, 'px/jedn', sc.toFixed(1),
    'odsuniete', nudged, 'odwrocone', flip, 'razem trojkatow', o.faces.length);
