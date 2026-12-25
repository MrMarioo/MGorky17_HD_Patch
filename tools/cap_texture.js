// node cap_texture.js in.msh tex.png out.msh outTex.png "bones of the skin to copy, e.g. 0,3"
// Caps (faces whose 3 UVs are identical, made when cutting fused limbs) get their own baked spot in unused atlas space:
// skin detail copied from the given bones + colour interpolated from the rim, so the seam does not show.
'use strict';
const fs = require('fs'), zlib = require('zlib');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, texF, out, outT, bs] = process.argv.slice(2), SB = new Set(bs.split(',').map(Number));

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
    const r = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++)
        for (let k = 0; k < 3; k++)
            r[i * 3 + k] = o[i * ch + k];
    return {w, h, px : r};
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
      }, chunk = (t, d) => {
          const l = Buffer.alloc(4);
          l.writeUInt32BE(d.length);
          const td = Buffer.concat([ Buffer.from(t), d ]), c = Buffer.alloc(4);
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
const ch = readChunks(fs.readFileSync(inp)), objs = [];
ch.forEach((x, i) => {
    if (x.type === 4)
        objs.push(parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw));
});
const n = objs.reduce((a, b) => a.verts.length > b.verts.length ? a : b), V = n.verts, T = readPng(texF), S = T.w;
const dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0],
      same = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
const caps = new Map();
for (const f of n.faces) {
    const [a, b, c] = f.map(i => V[i].uv);
    if (same(a, b) && same(b, c)) {
        (caps.get(f[2]) || caps.set(f[2], []).get(f[2])).push(f);
    }
}
const isCap = new Set([...caps.values() ].flat()), occ = new Uint8Array(S * S), skin = new Uint8Array(S * S);
let a3 = 0, a2 = 0;
const ras = (f, m) => {
    const q = f.map(i => V[i].uv.map(x => x * S)), [ a, b, c ] = q,
          d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (Math.abs(d) < 1e-9)
        return;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
         y <= Math.min(S - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
             x <= Math.min(S - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
            const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d,
                  v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
            if (u >= -.02 && v >= -.02 && u + v <= 1.02)
                m[y * S + x] = 1;
        }
};
for (const f of n.faces) {
    if (isCap.has(f))
        continue;
    ras(f, occ);
    if (f.every(i => SB.has(dom(V[i].w)))) {
        ras(f, skin);
        const p = f.map(i => V[i].p), u = p[1].map((x, k) => x - p[0][k]), v = p[2].map((x, k) => x - p[0][k]);
        a3 += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
        const q = f.map(i => V[i].uv.map(x => x * S));
        a2 += Math.abs((q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[2][0] - q[0][0]));
    }
}
const dens = Math.sqrt(a2 / a3);
const integ = m => {
    const I = new Int32Array((S + 1) * (S + 1));
    for (let y = 0; y < S; y++) {
        let r = 0;
        for (let x = 0; x < S; x++) {
            r += m[y * S + x];
            I[(y + 1) * (S + 1) + x + 1] = I[y * (S + 1) + x + 1] + r;
        }
    }
    return (x, y, w, h) =>
               I[(y + h) * (S + 1) + x + w] - I[y * (S + 1) + x + w] - I[(y + h) * (S + 1) + x] + I[y * (S + 1) + x];
};
console.log('gestosc', dens.toFixed(0), 'px/jedn., zajetosc atlasu',
    (occ.reduce((a, b) => a + b, 0) / S / S * 100).toFixed(0) + '%, latek', caps.size);
const sk = integ(skin);
let sw = 0, sx, sy;
for (let z = 260; z >= 40 && !sw; z -= 10) {
    let best = -1;
    for (let y = 0; y + z <= S; y += 8)
        for (let x = 0; x + z <= S; x += 8)
            if (sk(x, y, z, z) >= z * z * .999) {
                let m = 0, q = 0, c = 0;
                for (let j = 0; j < z; j += 6)
                    for (let i = 0; i < z; i += 6) {
                        const g = T.px[((y + j) * S + x + i) * 3 + 1];
                        m += g;
                        q += g * g;
                        c++;
                    }
                m /= c;
                const va = q / c - m * m;
                if (va > best) {
                    best = va;
                    sw = z;
                    sx = x;
                    sy = y;
                }
            }
}
console.log('probka skory', sw + 'px w', sx, sy);
if (!sw)
    throw new Error('brak probki');
const mean = [ 0, 0, 0 ], box = (x, y, k) => {
    let s = 0, c = 0;
    const r = 14;
    for (let j = -r; j <= r; j += 4)
        for (let i = -r; i <= r; i += 4) {
            const X = Math.min(sx + sw - 1, Math.max(sx, x + i)), Y = Math.min(sy + sw - 1, Math.max(sy, y + j));
            s += T.px[(Y * S + X) * 3 + k];
            c++;
        }
    return s / c;
};
const refl = t => {
    const m = 2 * (sw - 1);
    t = ((t % m) + m) % m;
    return t < sw ? t : m - t;
};
const rimCol =
    new Map(); // original colour around each rim vertex = colour at its original UV (vertex with the same position in a normal face)
const posUV = new Map();
for (const f of n.faces)
    if (!isCap.has(f))
        for (const i of f)
            posUV.set(V[i].p.map(x => x.toFixed(4)).join(), V[i].uv);
const colAt = uv => {
    const x = Math.round(uv[0] * S), y = Math.round(uv[1] * S), r = [ 0, 0, 0 ];
    let c = 0;
    for (let j = -6; j <= 6; j += 2)
        for (let i = -6; i <= 6; i += 2) {
            const X = x + i, Y = y + j;
            if (X < 0 || Y < 0 || X >= S || Y >= S || !occ[Y * S + X])
                continue;
            for (let k = 0; k < 3; k++)
                r[k] += T.px[(Y * S + X) * 3 + k];
            c++;
        }
    return c ? r.map(v => v / c) : [ 70, 58, 48 ];
};
let k0 = 0;
for (const [ci, F] of [...caps].sort((a, b) => b[1].length - a[1].length)) {
    const ids = [...new Set(F.flat()) ], rim = ids.filter(i => i !== ci), P = rim.map(i => V[i].p), c = V[ci].p;
    let nn = [ 0, 0, 0 ];
    for (const f of F) {
        const a = V[f[0]].p.map((x, k) => x - c[k]), b = V[f[1]].p.map((x, k) => x - c[k]);
        nn[0] += a[1] * b[2] - a[2] * b[1];
        nn[1] += a[2] * b[0] - a[0] * b[2];
        nn[2] += a[0] * b[1] - a[1] * b[0];
    }
    const l = Math.hypot(...nn) || 1;
    nn = nn.map(x => x / l);
    let e1 = Math.abs(nn[1]) < .9 ? [ nn[2], 0, -nn[0] ] : [ 1, 0, 0 ];
    const l1 = Math.hypot(...e1);
    e1 = e1.map(x => x / l1);
    const e2 = [ nn[1] * e1[2] - nn[2] * e1[1], nn[2] * e1[0] - nn[0] * e1[2], nn[0] * e1[1] - nn[1] * e1[0] ];
    const pr = p => {
        const d = p.map((x, k) => x - c[k]);
        return [ d[0] * e1[0] + d[1] * e1[1] + d[2] * e1[2], d[0] * e2[0] + d[1] * e2[1] + d[2] * e2[2] ];
    };
    const q = new Map(ids.map(i => [i, pr(V[i].p)])), xs = [...q.values() ],
          lo = [ 0, 1 ].map(k => Math.min(...xs.map(p => p[k]))),
          hi = [ 0, 1 ].map(k => Math.max(...xs.map(p => p[k])));
    let sc = dens, at = null;
    const free = integ(occ);
    while (!at && sc > 4) {
        const w = Math.ceil((hi[0] - lo[0]) * sc) + 12, h = Math.ceil((hi[1] - lo[1]) * sc) + 12;
        for (let y = 0; y + h <= S && !at; y += 3)
            for (let x = 0; x + w <= S; x += 3)
                if (!free(x, y, w, h)) {
                    at = [ x, y, w, h ];
                    break;
                }
        if (!at)
            sc *= .85;
    }
    if (!at) {
        console.log('brak miejsca na latke', F.length);
        continue;
    }
    const [x0, y0, W, H] = at, rc = rim.map(i => [...q.get(i).map((v, k) => (v - lo[k]) * sc + 6),
                                                colAt(posUV.get(V[i].p.map(x => x.toFixed(4)).join()) || V[i].uv)]);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            let s = 0, r = [ 0, 0, 0 ];
            for (const [a, b, co] of rc) {
                const w = 1 / ((x - a) ** 2 + (y - b) ** 2 + 16) ** 1.5;
                s += w;
                for (let k = 0; k < 3; k++)
                    r[k] += co[k] * w;
            }
            const X = Math.round(sx + refl(x + k0 * 37)), Y = Math.round(sy + refl(y + k0 * 53)),
                  o = ((y0 + y) * S + x0 + x) * 3;
            for (let k = 0; k < 3; k++)
                T.px[o + k] = Math.max(0, Math.min(255, r[k] / s + (T.px[(Y * S + X) * 3 + k] - box(X, Y, k))));
        }
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
            occ[(y0 + y) * S + x0 + x] = 1;
    for (const i of ids) {
        const p = q.get(i);
        V[i].uv = [ (x0 + 6 + (p[0] - lo[0]) * sc) / S, (y0 + 6 + (p[1] - lo[1]) * sc) / S ];
    }
    console.log('latka', F.length, 'tr. miejsce', at.join(','), 'skala', (sc / dens).toFixed(2));
    k0++;
}
const res = [];
let k = 0;
for (let i = 0; i < ch.length; i++) {
    if (ch[i].type !== 4) {
        res.push(ch[i].raw);
        continue;
    }
    const r = writeObject(objs[k++]);
    for (const q of [4, 5, 6, 7])
        res.push(r[q]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
fs.writeFileSync(outT, png(S, S, T.px));
