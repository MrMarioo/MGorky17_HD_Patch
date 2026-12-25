'use strict';
const fs = require('fs'), {readChunks, parseObject} = require('./msh_smooth.js');
const [inp, out, my = '12'] = process.argv.slice(2), MY = +my;
const ch = readChunks(fs.readFileSync(inp)), at = ch.findIndex(c => c.type === 4),
      o = parseObject(ch[at].raw, ch[at + 1].raw, ch[at + 2].raw, ch[at + 3].raw);
const isW = v => v.w.some(x => x[0] >= 22), key = v => v.p.map(x => x.toFixed(4)).join();
const WT = o.faces.filter(f => f.every(i => isW(o.verts[i]))).map(f => f.map(i => o.verts[i].p));
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      sub = (a, b) => a.map((x, k) => x - b[k]);
const up = p => {
    let best = 1e9;
    for (const [a, b, c] of WT) {
        const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
        if (Math.abs(d) < 1e-9)
            continue;
        const l1 = ((b[2] - c[2]) * (p[0] - c[0]) + (c[0] - b[0]) * (p[2] - c[2])) / d,
              l2 = ((c[2] - a[2]) * (p[0] - c[0]) + (a[0] - c[0]) * (p[2] - c[2])) / d, l3 = 1 - l1 - l2;
        if (l1 < 0 || l2 < 0 || l3 < 0)
            continue;
        const y = l1 * a[1] + l2 * b[1] + l3 * c[1];
        if (y > p[1] && y < best)
            best = y;
    }
    return best;
};
const id = new Map(), P = [], rec = [];
o.verts.forEach((v, i) => {
    if (isW(v))
        return;
    const k = key(v);
    if (!id.has(k)) {
        id.set(k, P.length);
        P.push(v.p);
    }
    rec[i] = id.get(k);
});
const N = P.map(() => [0, 0, 0]), F = [];
o.faces.forEach(f => {
    if (f.some(i => isW(o.verts[i])))
        return;
    const g = f.map(i => rec[i]);
    if (new Set(g).size < 3)
        return;
    const n = cr(sub(P[g[1]], P[g[0]]), sub(P[g[2]], P[g[0]]));
    for (const i of g)
        for (let k = 0; k < 3; k++)
            N[i][k] += n[k];
    F.push(g);
});
const C = +(process.env.C || 0.4), RR = +(process.env.RR || 6), DEP = +(process.env.DEP || 0.6);
let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
for (const p of P) {
    x0 = Math.min(x0, p[0]);
    x1 = Math.max(x1, p[0]);
    z0 = Math.min(z0, p[2]);
    z1 = Math.max(z1, p[2]);
}
const GW = Math.ceil((x1 - x0) / C) + 1, GH = Math.ceil((z1 - z0) / C) + 1, G = new Float32Array(GW * GH).fill(-1e9),
      cell = p => Math.floor((p[2] - z0) / C) * GW + Math.floor((p[0] - x0) / C);
for (const p of P) {
    const c = cell(p);
    if (p[1] > G[c])
        G[c] = p[1];
}
const filt = (S, mx) => {
    const o = new Float32Array(GW * GH);
    for (let y = 0; y < GH; y++)
        for (let x = 0; x < GW; x++) {
            let v = mx ? -1e9 : 1e9;
            for (let dy = -RR; dy <= RR; dy++)
                for (let dx = -RR; dx <= RR; dx++) {
                    if (dx * dx + dy * dy > RR * RR)
                        continue;
                    const X = x + dx, Y = y + dy;
                    if (X < 0 || Y < 0 || X >= GW || Y >= GH) {
                        if (!mx)
                            v = Math.min(v, -1e9);
                        continue;
                    }
                    const q = S[Y * GW + X];
                    v = mx ? Math.max(v, q) : Math.min(v, q);
                }
            o[y * GW + x] = v;
        }
    return o;
};
const Hc = filt(filt(G, 1), 0);
const MODE = process.env.MODE || 'obrys', MG = +(process.env.MG || 0.6);
const T = MODE === 'obrys' ? P.map((p, i) => {
    if (p[1] < MY)
        return false;
    for (const [dx, dz] of [[ 0, 0 ], [ MG, 0 ], [ -MG, 0 ], [ 0, MG ], [ 0, -MG ]]) {
        if (up([ p[0] + dx, p[1], p[2] + dz ]) < 1e8)
            return true;
    }
    return false;
})
                           : P.map((p, i) => {
                                 if (p[1] < MY)
                                     return false;
                                 const c = cell(p);
                                 if (p[1] < G[c] - 0.3)
                                     return false;
                                 return Hc[c] - p[1] > DEP;
                             });
const D = F.map((f, fi) => f.every(i => T[i]) ? fi : -1).filter(x => x >= 0);
fs.writeFileSync(out, JSON.stringify({P, F, D}));
console.log('punkty', P.length, 'trojkaty', F.length, 'rynna', D.length);
