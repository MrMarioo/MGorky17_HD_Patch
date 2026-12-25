// node cap_flatten.js in.msh out.msh radiusLeg radiusArm "armBones"  - removes the stump left around a cut: every vertex within the given
// surface distance of a cap (faces with 3 identical UVs) is relaxed to a smooth surface spanned by the surrounding, untouched skin.
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, rl, ra, ab] = process.argv.slice(2), AB = new Set(ab.split(',').map(Number));
const ch = readChunks(fs.readFileSync(inp)), objs = [];
ch.forEach((x, i) => {
    if (x.type === 4)
        objs.push(parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw));
});
const n = objs.reduce((a, b) => a.verts.length > b.verts.length ? a : b), V = n.verts;
const dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0], id = new Map(), P = [], B = [],
      w = V.map(v => {
          const k = v.p.map(x => x.toFixed(4)).join();
          if (!id.has(k)) {
              id.set(k, P.length);
              P.push(v.p.slice());
              B.push(dom(v.w));
          }
          return id.get(k);
      }),
      N = P.length, adj = Array.from({length : N}, () => new Set());
for (const f of n.faces)
    for (let k = 0; k < 3; k++) {
        const a = w[f[k]], b = w[f[(k + 1) % 3]];
        if (a !== b) {
            adj[a].add(b);
            adj[b].add(a);
        }
    }
const D = new Float64Array(N).fill(1e9), arm = new Uint8Array(N),
      dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
let q = [];
const u = (a, b) => Math.abs(a[0] - b[0]) < 1e-6 && Math.abs(a[1] - b[1]) < 1e-6;
for (const f of n.faces) {
    const [a, b, c] = f.map(i => V[i].uv);
    if (u(a, b) && u(b, c)) {
        const A = AB.has(dom(V[f[2]].w)) ? 1 : 0;
        for (const i of f) {
            D[w[i]] = 0;
            arm[w[i]] = A;
            q.push(w[i]);
        }
    }
}
while (q.length) {
    const nx = new Set();
    for (const v of q)
        for (const j of adj[v]) {
            const e = D[v] + dist(P[v], P[j]);
            if (e < D[j] && e <= (arm[v] ? +ra : +rl) && B[j] !== 16) {
                D[j] = e;
                arm[j] = arm[v];
                nx.add(j);
            }
        }
    q = [...nx ];
}
const free = [];
for (let i = 0; i < N; i++)
    if (D[i] < 1e8)
        free.push(i);
const F = new Uint8Array(N);
for (const i of free)
    F[i] = 1;
const Q = P.map(p => p.slice());
for (let it = 0; it < 4000; it++) {
    let mx = 0;
    for (const i of free) {
        const m = [ 0, 0, 0 ], k = adj[i].size;
        for (const j of adj[i])
            for (let c = 0; c < 3; c++)
                m[c] += Q[j][c] / k;
        for (let c = 0; c < 3; c++) {
            const d = m[c] - Q[i][c];
            mx = Math.max(mx, Math.abs(d));
            Q[i][c] += d * 1.0;
        }
    }
    if (mx < 1e-5)
        break;
}
let mv = [ 0, 0 ];
for (const i of free)
    mv[arm[i]] = Math.max(mv[arm[i]], dist(P[i], Q[i]));
console.log('wygladzone punkty noga/reka', free.filter(i => !arm[i]).length, free.filter(i => arm[i]).length,
    'najwieksze przesuniecie', mv.map(x => x.toFixed(2)).join(' / '));
V.forEach((v, i) => v.p = Q[w[i]]);
const res = [];
let k = 0;
for (let i = 0; i < ch.length; i++) {
    if (ch[i].type !== 4) {
        res.push(ch[i].raw);
        continue;
    }
    const r = writeObject(objs[k++]);
    for (const z of [4, 5, 6, 7])
        res.push(r[z]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
