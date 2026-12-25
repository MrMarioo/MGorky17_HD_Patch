// Projection bake: node bake_proj.js <ref.png 3xN grid> <frame.obj> <mesh.obj> <row> <oldtex.png> <out.png> [--overlay out_overlay.png] [--size 512]
// The grid image uses the same cameras as obj_preview_tex.js (3 angles, framing from frame.obj).
'use strict';
const fs = require('fs'), zlib = require('zlib');

function readPng(file) {
    const b = fs.readFileSync(file);
    let p = 8, w, h, ct, bd, idat = [];
    while (p < b.length) {
        const len = b.readUInt32BE(p), t = b.toString('latin1', p + 4, p + 8), d = b.subarray(p + 8, p + 8 + len);
        if (t === 'IHDR') {
            w = d.readUInt32BE(0);
            h = d.readUInt32BE(4);
            bd = d[8];
            ct = d[9];
        } else if (t === 'IDAT')
            idat.push(d);
        else if (t === 'IEND')
            break;
        p += 12 + len;
    }
    if (bd !== 8)
        throw Error('bit depth ' + bd);
    const ch = {2 : 3, 6 : 4, 0 : 1, 4 : 2}[ct];
    const raw = zlib.inflateSync(Buffer.concat(idat)), st = w * ch, o = Buffer.alloc(w * h * ch);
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
    const rgb = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++)
        for (let k = 0; k < 3; k++)
            rgb[i * 3 + k] = o[i * ch + (ch < 3 ? 0 : k)];
    return {w, h, px : rgb};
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

function load(f) {
    const V = [], T = [], F = [];
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
        const t = l.trim().split(/\s+/);
        if (t[0] === 'v')
            V.push(t.slice(1, 4).map(Number));
        else if (t[0] === 'vt')
            T.push(t.slice(1, 3).map(Number));
        else if (t[0] === 'f')
            F.push(t.slice(1).map(s => {
                const [a, b] = s.split('/');
                return [ parseInt(a) - 1, parseInt(b) - 1 ];
            }));
    }
    return {V, T, F};
}

const args = process.argv.slice(2), opt = k => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : null;
};
const [refF, frameF, meshF, rowS, oldF, outF] = args, row = +rowS, SZ = +(opt('--size') || 512);
const ref = readPng(refF), old = readPng(oldF), frame = load(frameF), M = load(meshF);
const angles = [ 0.5, 1.75, 3.6 ], S = ref.w / 3; // grid cell size in ref image (preview was 600px cells)
const lo = [ 0, 1, 2 ].map(k => Math.min(...frame.V.map(v => v[k]))),
      hi = [ 0, 1, 2 ].map(k => Math.max(...frame.V.map(v => v[k])));
const c = lo.map((l, k) => (l + hi[k]) / 2), r = Math.max(...hi.map((h, k) => h - lo[k])) * 0.55;
const fit = +(opt('--fitrow') ?? row);

function makeView(col, ang, P, rw = row, el = -0.45) {
    const ca = Math.cos(ang), sa = Math.sin(ang), ce = Math.cos(el), se = Math.sin(el);
    const base = v => {
        let x = v[0] - c[0], y = v[1] - c[1], z = v[2] - c[2];
        [x, z] = [ x * ca - z * sa, x * sa + z * ca ];
        [y, z] = [ y * ce - z * se, y * se + z * ce ];
        return [ S / 2 + x / r * S * 0.48, S / 2 - y / r * S * 0.48, z ];
    };
    const proj = v => {
        const q = base(v);
        return [ col * S + S / 2 + P.sx * (q[0] - S / 2) + P.tx, rw * S + S / 2 + P.sy * (q[1] - S / 2) + P.ty, q[2] ];
    };
    let dx = 0, dy = 0, dz = 1;
    [dy, dz] = [ dy * ce + dz * se, -dy * se + dz * ce ];
    [dx, dz] = [ dx * ca + dz * sa, -dx * sa + dz * ca ];
    const PP = M.V.map(proj), zb = new Float32Array(ref.w * ref.h).fill(-1e9);
    for (const t of M.F) {
        const a = PP[t[0][0]], b = PP[t[1][0]], d = PP[t[2][0]];
        const den = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1]);
        if (Math.abs(den) < 1e-9)
            continue;
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], d[0]))),
              x1 = Math.min(ref.w - 1, Math.ceil(Math.max(a[0], b[0], d[0]))),
              y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], d[1]))),
              y1 = Math.min(ref.h - 1, Math.ceil(Math.max(a[1], b[1], d[1])));
        for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
                const w1 = ((b[1] - d[1]) * (x - d[0]) + (d[0] - b[0]) * (y - d[1])) / den,
                      w2 = ((d[1] - a[1]) * (x - d[0]) + (a[0] - d[0]) * (y - d[1])) / den, w3 = 1 - w1 - w2;
                if (w1 < -0.01 || w2 < -0.01 || w3 < -0.01)
                    continue;
                const z = w1 * a[2] + w2 * b[2] + w3 * d[2], i = y * ref.w + x;
                if (z > zb[i])
                    zb[i] = z;
            }
    }
    return {proj, dir : [ dx, dy, dz ], zb};
}

// foreground mask of ref (creature brighter than the dark backdrop)
const thr = +(opt('--thr') || 55), fg = new Uint8Array(ref.w * ref.h);
for (let i = 0; i < fg.length; i++)
    fg[i] = Math.max(ref.px[i * 3], ref.px[i * 3 + 1], ref.px[i * 3 + 2]) > thr ? 1 : 0;
if (opt('--fgvar')) {
    const T = +opt('--fgvar'), W = ref.w, H = ref.h, L = new Float64Array((W + 1) * (H + 1)),
          L2 = new Float64Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) {
        let r = 0, r2 = 0;
        for (let x = 0; x < W; x++) {
            const i = (y * W + x) * 3, l = 0.3 * ref.px[i] + 0.59 * ref.px[i + 1] + 0.11 * ref.px[i + 2];
            r += l;
            r2 += l * l;
            L[(y + 1) * (W + 1) + x + 1] = L[y * (W + 1) + x + 1] + r;
            L2[(y + 1) * (W + 1) + x + 1] = L2[y * (W + 1) + x + 1] + r2;
        }
    }
    const R = 4, m = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1), y0 = Math.max(0, y - R),
                  y1 = Math.min(H, y + R + 1), n = (x1 - x0) * (y1 - y0);
            const sm = L[y1 * (W + 1) + x1] - L[y0 * (W + 1) + x1] - L[y1 * (W + 1) + x0] + L[y0 * (W + 1) + x0],
                  sm2 = L2[y1 * (W + 1) + x1] - L2[y0 * (W + 1) + x1] - L2[y1 * (W + 1) + x0] + L2[y0 * (W + 1) + x0];
            m[y * W + x] = Math.sqrt(Math.max(0, sm2 / n - (sm / n) ** 2)) > T ? 1 : 0;
        }
    const morph = (src, r, dil) => {
        const t = new Uint8Array(W * H), o = new Uint8Array(W * H);
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
                let v = dil ? 0 : 1;
                for (let k = -r; k <= r && (dil ? !v : v); k++) {
                    const xx = x + k;
                    if (xx < 0 || xx >= W)
                        continue;
                    if (dil ? src[y * W + xx] : !src[y * W + xx])
                        v = dil ? 1 : 0;
                }
                t[y * W + x] = v;
            }
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
                let v = dil ? 0 : 1;
                for (let k = -r; k <= r && (dil ? !v : v); k++) {
                    const yy = y + k;
                    if (yy < 0 || yy >= H)
                        continue;
                    if (dil ? t[yy * W + x] : !t[yy * W + x])
                        v = dil ? 1 : 0;
                }
                o[y * W + x] = v;
            }
        return o;
    };
    const c = morph(morph(m, 5, true), 5, false);
    fg.set(c);
    if (opt('--fgdump')) {
        const o = Buffer.alloc(W * H * 3);
        for (let i = 0; i < W * H; i++)
            o.fill(fg[i] ? 255 : 0, i * 3, i * 3 + 3);
        fs.writeFileSync(opt('--fgdump'), png(W, H, o));
    }
}
const FIXF = opt('--fit') ? opt('--fit').split(';').map(q => q.split(',').map(Number)) : null,
      FS = +(opt('--fitscale') || 1);
const CAMS=args.includes('--grid6')?[[0.5,-0.45,0,0],[1.75,-0.45,0,1],[3.6,-0.45,0,2],[2.7,-0.9,1,0],[4.6,-0.9,1,1],[5.8,-0.9,1,2]]:angles.map((a,col)=>[a,-0.45,row,col]);
const VSEL = opt('--views') ? new Set(opt('--views').split(',').map(Number)) : null;
const views = CAMS.map(([ ang, el, rw, col ], vi) => {
    if (VSEL && !VSEL.has(vi))
        return null;
    if (FIXF) {
        const [sx, sy, tx, ty] = FIXF[vi];
        return makeView(col, ang, {sx, sy, tx : tx * FS, ty : ty * FS}, rw, el);
    }
    const v0 = makeView(col, ang, {sx : 1, sy : 1, tx : 0, ty : 0}, rw, el), D = 3, cw = Math.floor(S / D),
          ox = Math.round(col * S), oy = Math.round(rw * S);
    // base silhouette in cell coords (downsampled)
    const base = new Uint8Array(cw * cw);
    let baseA = 0;
    for (let y = 0; y < cw; y++)
        for (let x = 0; x < cw; x++) {
            const i = (oy + y * D) * ref.w + ox + x * D;
            if (i < v0.zb.length && v0.zb[i] > -1e9) {
                base[y * cw + x] = 1;
                baseA++;
            }
        }
    const fgc = [];
    for (let y = 0; y < cw; y++)
        for (let x = 0; x < cw; x++) {
            const yy = oy + y * D, xx = ox + x * D;
            if (yy < ref.h && fg[yy * ref.w + xx])
                fgc.push([ x * D, y * D ]);
        }
    const score = P => {
        let inter = 0;
        for (const [x, y] of fgc) {
            const bx = Math.round(((x - S / 2 - P.tx) / P.sx + S / 2) / D),
                  by = Math.round(((y - S / 2 - P.ty) / P.sy + S / 2) / D);
            if (bx >= 0 && by >= 0 && bx < cw && by < cw && base[by * cw + bx])
                inter++;
        }
        const mA = baseA * P.sx * P.sy;
        return inter / (fgc.length + mA - inter);
    };
    let best = {sx : 1, sy : 1, tx : 0, ty : 0}, bs = score(best);
    for (let s = 1.0; s <= 2.4; s += 0.05)
        for (let ar = 0.8; ar <= 1.4; ar += 0.05)
            for (let tx = -S * 0.3; tx <= S * 0.3; tx += S * 0.02)
                for (let ty = -S * 0.35; ty <= S * 0.3; ty += S * 0.02) {
                    const P = {sx : s, sy : s * ar, tx, ty}, sc = score(P);
                    if (sc > bs) {
                        bs = sc;
                        best = P;
                    }
                }
    // refine
    for (let it = 0; it < 3; it++) {
        const st = [ 0.02, 0.02, S * 0.005, S * 0.005 ];
        for (let k = -3; k <= 3; k++)
            for (const key of ['sx', 'sy', 'tx', 'ty']) {
                const P = {...best};
                P[key] += k * st[[ 'sx', 'sy', 'tx', 'ty' ].indexOf(key)];
                const sc = score(P);
                if (sc > bs) {
                    bs = sc;
                    best = P;
                }
            }
    }
    console.log('widok', vi, 'IoU', bs.toFixed(3),
        JSON.stringify(Object.fromEntries(Object.entries(best).map(([ k, v ]) => [k, +v.toFixed(2)]))));
    return makeView(col, ang, best, rw, el);
});
const VV = views.filter(Boolean);
// overlay: silhouette edges of the mesh drawn over ref
const ov = opt('--overlay');
if (ov) {
    const o = Buffer.from(ref.px);
    for (const v of VV)
        for (let y = 1; y < ref.h - 1; y++)
            for (let x = 1; x < ref.w - 1; x++) {
                const i = y * ref.w + x, in0 = v.zb[i] > -1e9;
                if (in0 !== (v.zb[i + 1] > -1e9) || in0 !== (v.zb[i + ref.w] > -1e9)) {
                    o[i * 3] = 0;
                    o[i * 3 + 1] = 255;
                    o[i * 3 + 2] = 0;
                }
            }
    fs.writeFileSync(ov, png(ref.w, ref.h, o));
}
// bake
const acc = new Float32Array(SZ * SZ * 4), sample = (x, y) => {
    x = Math.max(0, Math.min(ref.w - 2, x));
    y = Math.max(0, Math.min(ref.h - 2, y));
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, o = [ 0, 0, 0 ];
    for (let k = 0; k < 3; k++) {
        const p = (yy, xx) => ref.px[(yy * ref.w + xx) * 3 + k];
        o[k] = (p(y0, x0) * (1 - fx) + p(y0, x0 + 1) * fx) * (1 - fy) +
               (p(y0 + 1, x0) * (1 - fx) + p(y0 + 1, x0 + 1) * fx) * fy;
    }
    return o;
};
for (const t of M.F) {
    const A = t.map(([ vi, ti ]) => ({p : M.V[vi], u : M.T[ti][0] * SZ, v : (1 - M.T[ti][1]) * SZ}));
    const e1 = [ 0, 1, 2 ].map(k => A[1].p[k] - A[0].p[k]), e2 = [ 0, 1, 2 ].map(k => A[2].p[k] - A[0].p[k]);
    let n = [ e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0] ];
    const nl = Math.hypot(...n) || 1;
    n = n.map(q => q / nl);
    const den = (A[1].v - A[2].v) * (A[0].u - A[2].u) + (A[2].u - A[1].u) * (A[0].v - A[2].v);
    if (Math.abs(den) < 1e-9)
        continue;
    const x0 = Math.max(0, Math.floor(Math.min(A[0].u, A[1].u, A[2].u)) - 1),
          x1 = Math.min(SZ - 1, Math.ceil(Math.max(A[0].u, A[1].u, A[2].u)) + 1),
          y0 = Math.max(0, Math.floor(Math.min(A[0].v, A[1].v, A[2].v)) - 1),
          y1 = Math.min(SZ - 1, Math.ceil(Math.max(A[0].v, A[1].v, A[2].v)) + 1);
    for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
            const px = x + 0.5, py = y + 0.5;
            let w1 = ((A[1].v - A[2].v) * (px - A[2].u) + (A[2].u - A[1].u) * (py - A[2].v)) / den,
                w2 = ((A[2].v - A[0].v) * (px - A[2].u) + (A[0].u - A[2].u) * (py - A[2].v)) / den, w3 = 1 - w1 - w2;
            if (w1 < -0.08 || w2 < -0.08 || w3 < -0.08)
                continue;
            w1 = Math.max(0, w1);
            w2 = Math.max(0, w2);
            w3 = Math.max(0, w3);
            const s = w1 + w2 + w3;
            w1 /= s;
            w2 /= s;
            w3 /= s;
            const P = [ 0, 1, 2 ].map(k => w1 * A[0].p[k] + w2 * A[1].p[k] + w3 * A[2].p[k]);
            for (const V of VV) {
                const f = Math.abs(n[0] * V.dir[0] + n[1] * V.dir[1] + n[2] * V.dir[2]);
                if (f < 0.25)
                    continue;
                const q = V.proj(P), xi = Math.round(q[0]), yi = Math.round(q[1]);
                if (xi < 0 || yi < 0 || xi >= ref.w || yi >= ref.h)
                    continue;
                if (q[2] < V.zb[yi * ref.w + xi] - r * 0.03)
                    continue;
                if (!fg[yi * ref.w + xi])
                    continue;
                const col = sample(q[0], q[1]), w = Math.pow(f, 12), i = (y * SZ + x) * 4;
                acc[i] += col[0] * w;
                acc[i + 1] += col[1] * w;
                acc[i + 2] += col[2] * w;
                acc[i + 3] += w;
            }
        }
}
const out = Buffer.alloc(SZ * SZ * 3);
let cov = 0;
for (let y = 0; y < SZ; y++)
    for (let x = 0; x < SZ; x++) {
        const i = (y * SZ + x), ox = Math.min(old.w - 1, (x * old.w / SZ) | 0),
              oy = Math.min(old.h - 1, (y * old.h / SZ) | 0), oi = (oy * old.w + ox) * 3;
        if (acc[i * 4 + 3] > 0) {
            cov++;
            for (let k = 0; k < 3; k++)
                out[i * 3 + k] = Math.min(255, acc[i * 4 + k] / acc[i * 4 + 3]);
        } else
            for (let k = 0; k < 3; k++)
                out[i * 3 + k] = old.px[oi + k];
    }
fs.writeFileSync(outF, png(SZ, SZ, out));
console.log('pokrycie tekstur:', (100 * cov / SZ / SZ).toFixed(1) + '%');
