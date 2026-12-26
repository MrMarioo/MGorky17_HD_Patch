// node fix_uv.js in.msh source.glb texture.png out.msh : triangles that the simplification stretched over a foreign island of the texture get their UVs back from the source surface
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('../../tools/msh_smooth.js'),
      {readPng} = require('../../tools/pngread.js');
const [inp, glb, tf, out] = process.argv.slice(2), b = fs.readFileSync(glb), jl = b.readUInt32LE(12),
                     j = JSON.parse(b.toString('utf8', 20, 20 + jl)), pr = j.meshes[0].primitives[0];
const read = i => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], n = {SCALAR : 1, VEC2 : 2, VEC3 : 3}[a.type],
          sz = {5126 : 4, 5125 : 4, 5123 : 2}[a.componentType], st = v.byteStride || n * sz,
          o = 28 + jl + (v.byteOffset || 0) + (a.byteOffset || 0), r = new Float64Array(a.count * n);
    for (let q = 0; q < a.count; q++)
        for (let k = 0; k < n; k++) {
            const p = o + q * st + k * sz;
            r[q * n + k] = a.componentType === 5126 ? b.readFloatLE(p)
                           : sz === 4               ? b.readUInt32LE(p)
                                                    : b.readUInt16LE(p);
        }
    return r;
};
const P = read(pr.attributes.POSITION), T = read(pr.attributes.TEXCOORD_0), I = read(pr.indices);
const tex = readPng(tf), CELL = .16, grid = new Map(),
      key = (x, y, z) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512, cl = x => Math.floor(x / CELL);
for (let t = 0; t < I.length; t += 3) {
    const lo = [ 0, 1, 2 ].map(k => cl(Math.min(P[I[t] * 3 + k], P[I[t + 1] * 3 + k], P[I[t + 2] * 3 + k]))),
          hi = [ 0, 1, 2 ].map(k => cl(Math.max(P[I[t] * 3 + k], P[I[t + 1] * 3 + k], P[I[t + 2] * 3 + k])));
    for (let x = lo[0]; x <= hi[0]; x++)
        for (let y = lo[1]; y <= hi[1]; y++)
            for (let z = lo[2]; z <= hi[2]; z++) {
                const k = key(x, y, z);
                (grid.get(k) || grid.set(k, []).get(k)).push(t);
            }
}
const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
const closest = (p, a, c, d) => {
    const e = sub(c, a), f = sub(d, a), q = sub(p, a), ee = dot(e, e), ff = dot(f, f), ef = dot(e, f), qe = dot(q, e),
          qf = dot(q, f), D = ee * ff - ef * ef;
    let v = D > 1e-18 ? (ff * qe - ef * qf) / D : 0, w = D > 1e-18 ? (ee * qf - ef * qe) / D : 0;
    v = Math.min(1, Math.max(0, v));
    w = Math.min(1 - v, Math.max(0, w));
    const x = q[0] - e[0] * v - f[0] * w, y = q[1] - e[1] * v - f[1] * w, z = q[2] - e[2] * v - f[2] * w;
    return [ x * x + y * y + z * z, v, w ];
};
// centre and radius of every source triangle, to skip the far ones
const CR = new Float64Array(I.length / 3 * 4);
for (let t = 0; t < I.length; t += 3) {
    const q = t / 3 * 4;
    for (let k = 0; k < 3; k++)
        CR[q + k] = (P[I[t] * 3 + k] + P[I[t + 1] * 3 + k] + P[I[t + 2] * 3 + k]) / 3;
    for (let m = 0; m < 3; m++)
        CR[q + 3] = Math.max(CR[q + 3], Math.hypot(...[0, 1, 2].map(k => P[I[t + m] * 3 + k] - CR[q + k])));
}
// nearest source point that faces the same way
const source = (p, n) => {
    let best = null;
    for (let r = 1; r <= 4 && !best; r++) {
        const c = p.map(cl);
        for (let x = c[0] - r; x <= c[0] + r; x++)
            for (let y = c[1] - r; y <= c[1] + r; y++)
                for (let z = c[2] - r; z <= c[2] + r; z++)
                    for (const t of grid.get(key(x, y, z)) || []) {
                        const m = t / 3 * 4,
                              far = Math.hypot(p[0] - CR[m], p[1] - CR[m + 1], p[2] - CR[m + 2]) - CR[m + 3];
                        if (best && far > 0 && far * far > best.d)
                            continue;
                        const [a, d, e] = [ 0, 1, 2 ].map(k => [0, 1, 2].map(m => P[I[t + k] * 3 + m])), u = sub(d, a),
                                     v = sub(e, a);
                        if (dot([ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ],
                                n) <= 0)
                            continue;
                        const q = closest(p, a, d, e);
                        if (!best || q[0] < best.d)
                            best = {
                                d : q[0],
                                uv : [ 0, 1 ].map(m => T[I[t] * 2 + m] * (1 - q[1] - q[2]) +
                                                       T[I[t + 1] * 2 + m] * q[1] + T[I[t + 2] * 2 + m] * q[2])
                            };
                    }
    }
    return best;
};
const col = uv => {
    const [x, y] =
        uv.map((c, k) => Math.min((k ? tex.h : tex.w) - 1, Math.max(0, Math.floor(c * (k ? tex.h : tex.w)))));
    return [...tex.px.subarray((y * tex.w + x) * 3, (y * tex.w + x) * 3 + 3) ];
};
const diff = (a, c) => Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]);

const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
let bad = 0, fixed = 0, left0 = 0;
o.faces.forEach((f, fi) => {
    const V = f.map(q => o.verts[q]), [ a, c, d ] = V.map(v => v.p), u = sub(c, a), v = sub(d, a),
          n = [ u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0] ];
    if (Math.hypot(...n) < 1e-9)
        return;
    const sample = N => {
        const S = [];
        for (let x = 0; x < N; x++)
            for (let y = 0; y < N - x; y++) {
                const r = (x + 1 / 3) / N, s = (y + 1 / 3) / N, w = [ 1 - r - s, r, s ];
                const p = [ 0, 1, 2 ].map(k => a[k] * w[0] + c[k] * w[1] + d[k] * w[2]), q = source(p, n);
                if (q)
                    S.push({w, uv : q.uv, c : col(q.uv)});
            }
        return S;
    };
    const now = V.map(q => q.uv), error = (S, uv) => S.reduce((t, s) => {
        const e = diff(s.c, col([ 0, 1 ].map(k => uv[0][k] * s.w[0] + uv[1][k] * s.w[1] + uv[2][k] * s.w[2])));
        return t + Math.max(0, e - 25) + (e > 55 ? 60 : 0);
    }, 0) / S.length;
    // a corner on a foreign island weighs more than an even difference; a few samples pick the suspicious triangles, the full set repairs them
    const few = sample(8);
    if (few.length < 3 || error(few, now) < 3)
        return;
    const N = 12, S = sample(N), err = uv => error(S, uv), e0 = err(now);
    if (S.length < 5 || e0 < 5)
        return;
    bad++;
    // groups of samples on one island: affine UV fit from each, the best one wins
    const L = Math.max(Math.hypot(...u), Math.hypot(...v)), dens = .03, left = S.slice(), C = [];
    while (left.length) {
        const g = [ left.shift() ];
        for (let k = 0; k < g.length; k++)
            for (let m = left.length - 1; m >= 0; m--)
                if (Math.hypot(left[m].uv[0] - g[k].uv[0], left[m].uv[1] - g[k].uv[1]) < 3 * dens * L / N)
                    g.push(...left.splice(m, 1));
        if (g.length >= 3)
            C.push(g);
    }
    let best = null;
    for (const g of C) {
        const M = [ [ 1e-6, 0, 0 ], [ 0, 1e-6, 0 ], [ 0, 0, 1e-6 ] ], R = [ [ 0, 0 ], [ 0, 0 ], [ 0, 0 ] ];
        const mean = [ 0, 1 ].map(k => g.reduce((t, s) => t + s.uv[k], 0) / g.length);
        for (const s of g)
            for (let r = 0; r < 3; r++) {
                for (let q = 0; q < 3; q++)
                    M[r][q] += s.w[r] * s.w[q];
                for (let k = 0; k < 2; k++)
                    R[r][k] += s.w[r] * (s.uv[k] - mean[k]);
            }
        const E = M.map((r, q) => [...r, ...R[q]]);
        for (let q = 0; q < 3; q++) {
            const h = E[q][q];
            for (let k = q; k < 5; k++)
                E[q][k] /= h;
            for (let r = 0; r < 3; r++)
                if (r !== q) {
                    const z = E[r][q];
                    for (let k = q; k < 5; k++)
                        E[r][k] -= z * E[q][k];
                }
        }
        // at a seam the fit reaches past the island: then it is drawn in towards the middle of the samples
        for (const k of [1, .7, .45, .25, .1]) {
            const uv = E.map(r => [r[3] * k + mean[0], r[4] * k + mean[1]]), e = err(uv);
            if (uv.every(q => q.every(x => x >= 0 && x <= 1)) && (!best || e < best.e * .8))
                best = {e, uv};
        }
    }
    // several islands meet here: one plain colour, the one closest to all the samples
    if (Math.min(e0, best ? best.e : e0) > 12)
        for (const q of S) {
            const uv = [ [ -1, -1 ], [ 1, -1 ], [ 0, 1 ] ].map(t => t.map((x, k) => q.uv[k] + x / 4096)), e = err(uv);
            if (!best || e < best.e * .8)
                best = {e, uv};
        }
    if (Math.min(e0, best ? best.e : e0) > 20)
        left0++;
    if (!best || best.e > e0 * .7)
        return;
    fixed++;
    o.faces[fi] = f.map((q, k) => {
        o.verts.push({...o.verts[q], uv : best.uv[k]});
        return o.verts.length - 1;
    });
});
const used = new Map(), verts = [];
o.faces = o.faces.map(f => f.map(q => {
    if (!used.has(q)) {
        used.set(q, verts.length);
        verts.push(o.verts[q]);
    }
    return used.get(q);
}));
o.verts = verts;
const r = writeObject(o);
fs.writeFileSync(out, Buffer.concat(ch.map((c, k) => k >= at && k < at + 4 ? r[4 + k - at] : c.raw)));
console.log(
    'trojkaty z obca tekstura:', bad, 'poprawione:', fixed, 'zostalo z duzym bledem:', left0, 'punktow', verts.length);
