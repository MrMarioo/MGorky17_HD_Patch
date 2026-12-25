// node claw_fix.js in.msh out.msh orig.msh '[{"claw":5,"arm":[3,4],"foreign":[6,7,8],"tip":[x,y,z]}]' [fade=0.6]
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, orig, js, fd = '0.6'] = process.argv.slice(2), FD = +fd;
const ch = readChunks(fs.readFileSync(inp)), ob = [];
ch.forEach((x, i) => {
    if (x.type === 4)
        ob.push(parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw));
});
const m = ob.reduce((a, b) => a.verts.length > b.verts.length ? a : b);
const J = readChunks(fs.readFileSync(orig)).find(x => x.type === 1).raw,
      joint = k => [0, 1, 2].map(q => J.readFloatLE(12 + k * 12 + q * 4));
const id = new Map(), w = m.verts.map(v => {
    const k = v.p.map(x => x.toFixed(4)).join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
}),
      N = id.size, P = [], W = [];
m.verts.forEach((v, i) => {
    P[w[i]] = v.p;
    W[w[i]] = new Map(v.w);
});
const adj = Array.from({length : N}, () => new Set());
for (const f of m.faces)
    for (let k = 0; k < 3; k++) {
        const a = w[f[k]], b = w[f[(k + 1) % 3]];
        if (a !== b) {
            adj[a].add(b);
            adj[b].add(a);
        }
    }
const d3 = (a, b) => Math.hypot(...a.map((x, k) => x - b[k])), all = [...Array(N).keys() ], changed = new Set();
for (const C of JSON.parse(js)) {
    const near = (p, F = () => true) => all.filter(F).reduce((a, b) => d3(P[b], p) < d3(P[a], p) ? b : a);
    const tip = near(C.tip);
    const D = new Float64Array(N).fill(1e9), Q = new Set([ tip ]);
    D[tip] = 0;
    while (Q.size) {
        let v = -1;
        for (const q of Q)
            if (v < 0 || D[q] < D[v])
                v = q;
        Q.delete(v);
        if (D[v] > 8)
            continue;
        for (const u of adj[v]) {
            const e = D[v] + d3(P[v], P[u]);
            if (e < D[u]) {
                D[u] = e;
                Q.add(u);
            }
        }
    }
    const jp = joint(C.claw), el = near(jp, i => D[i] < 1e8),
          ring = all.filter(i => D[i] < 1e8 && d3(P[i], P[el]) < .5),
          L = ring.reduce((a, i) => a + D[i], 0) / ring.length;
    let n = 0, far = 0;
    for (const i of all) {
        if (D[i] > L + 3)
            continue;
        let t = Math.min(1, Math.max(0, (L + FD / 2 - D[i]) / FD));
        t = t * t * (3 - 2 * t);
        const r = new Map();
        let s = 0;
        for (const [b, x] of W[i])
            if (!C.foreign.includes(b) && b !== C.claw) {
                r.set(b, x);
                s += x;
            }
        if (!s) {
            r.set(C.arm[C.arm.length - 1], 1);
            s = 1;
        }
        const o = new Map();
        for (const [b, x] of r)
            if (t < 1)
                o.set(b, x / s * 100 * (1 - t));
        if (t > 0)
            o.set(C.claw, 100 * t);
        W[i] = o;
        changed.add(i);
        n++;
    }
    console.log('szpon', C.claw, 'czubek', P[tip].map(x => x.toFixed(2)).join(' '), 'staw',
        jp.map(x => x.toFixed(2)).join(' '), 'dlugosc', L.toFixed(2), 'punkty', n);
}
m.verts.forEach((v, i) => {
    if (!changed.has(w[i]))
        return;
    const a = [...W[w[i]] ].filter(e => e[1] > 1).sort((x, y) => y[1] - x[1]).slice(0, 4),
          s = a.reduce((t, e) => t + e[1], 0);
    v.w = a.map(([ b, x ]) => [b, x * 100 / s]);
});
const res = [];
let k = 0;
for (let i = 0; i < ch.length; i++) {
    if (ch[i].type !== 4) {
        res.push(ch[i].raw);
        continue;
    }
    const r = writeObject(ob[k++]);
    for (const q of [4, 5, 6, 7])
        res.push(r[q]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
