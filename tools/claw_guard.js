// node claw_guard.js in.msh orig.msh out.msh  - Cutter Pill: each hand + claws may only use its own arm bones (claw tips were bound to the opposite hand)
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, orig, out] = process.argv.slice(2);
const HANDS = [
    {seed : [ .9, -4.7, 4.2 ], own : [ 5, 6, 7, 8, 9 ], arm : [ 3, 4, 5, 6, 7, 8, 9 ]},
    {seed : [ -4, -5.2, 3.2 ], own : [ 12, 13, 14, 15, 16 ], arm : [ 10, 11, 12, 13, 14, 15, 16 ]}
];
const load = f => {
    const c = readChunks(fs.readFileSync(f)), r = [];
    c.forEach((x, i) => {
        if (x.type === 4)
            r.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
    });
    return [ c, r ];
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
      dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
const [ch, no] = load(inp), [, oo ] = load(orig), n = no.reduce((a, b) => a.verts.length > b.verts.length ? a : b);
const id = new Map(), w = n.verts.map(v => {
    const k = v.p.map(x => x.toFixed(4)).join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
}),
      N = id.size, P = [], W = [];
n.verts.forEach((v, i) => {
    P[w[i]] = v.p;
    W[w[i]] = new Map(v.w);
});
const adj = Array.from({length : N}, () => new Set());
for (const f of n.faces)
    for (let k = 0; k < 3; k++) {
        const a = w[f[k]], b = w[f[(k + 1) % 3]];
        if (a !== b) {
            adj[a].add(b);
            adj[b].add(a);
        }
    }
const cross = () => {
    let c = 0;
    for (const m of W) {
        const a = [...m.keys() ];
        if (HANDS[0].arm.some(b => a.includes(b)) && HANDS[1].arm.some(b => a.includes(b)))
            c++;
    }
    return c;
};
const span = () => {
    let c = 0;
    for (let i = 0; i < N; i++)
        for (const j of adj[i])
            if (HANDS[0].arm.includes(dom([...W[i] ])) && HANDS[1].arm.includes(dom([...W[j] ])))
                c++;
    return c;
};
console.log('przed: punkty z wagami obu rak', cross(), 'krawedzie miedzy rekami', span());
const D = new Float64Array(N).fill(1e9), lab = new Int8Array(N).fill(-1), B = [], push = (d, v) => {
    (B[Math.floor(d * 20)] ??= []).push([ d, v ]);
};
HANDS.forEach((h, l) => {
    let b = 0, m = 1e9;
    for (let i = 0; i < N; i++) {
        const d = dist(P[i], h.seed);
        if (d < m) {
            m = d;
            b = i;
        }
    }
    D[b] = 0;
    lab[b] = l;
    push(0, b);
    console.log('dlon', l, 'start', P[b].map(x => x.toFixed(1)).join(' '));
});
for (let b = 0; b < B.length; b++)
    for (let q = 0; B[b] && q < B[b].length; q++) {
        const [d, v] = B[b][q];
        if (d > D[v])
            continue;
        for (const u of adj[v]) {
            const e = d + dist(P[v], P[u]);
            if (e < D[u]) {
                D[u] = e;
                lab[u] = lab[v];
                push(e, u);
            }
        }
    }
const cl = (p, a, b, c) => {
    const s = (x, y) => [x[0] - y[0], x[1] - y[1], x[2] - y[2]], d = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2],
          ab = s(b, a), ac = s(c, a), ap = s(p, a), d1 = d(ab, ap), d2 = d(ac, ap);
    if (d1 <= 0 && d2 <= 0)
        return [ 1, 0, 0 ];
    const bp = s(p, b), d3 = d(ab, bp), d4 = d(ac, bp);
    if (d3 >= 0 && d4 <= d3)
        return [ 0, 1, 0 ];
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
        const v = d1 / (d1 - d3);
        return [ 1 - v, v, 0 ];
    }
    const cp = s(p, c), d5 = d(ab, cp), d6 = d(ac, cp);
    if (d6 >= 0 && d5 <= d6)
        return [ 0, 0, 1 ];
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
        const t = d2 / (d2 - d6);
        return [ 1 - t, 0, t ];
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
        const t = (d4 - d3) / ((d4 - d3) + (d5 - d6));
        return [ 0, 1 - t, t ];
    }
    const e = 1 / (va + vb + vc);
    return [ 1 - (vb + vc) * e, vb * e, vc * e ];
};
const TR = oo.flatMap(o => o.faces.map(f => f.map(i => o.verts[i]))), ch2 = [];
for (let i = 0; i < N; i++) {
    const h = HANDS[lab[i]];
    if (!h)
        continue;
    const own = new Set(h.own), other = new Set(HANDS[1 - lab[i]].arm);
    if (D[i] < 5 && (P[i][2] > 3.4 || [...W[i].keys() ].some(b => own.has(b)))) {
        if (![...W[i].keys()].some(b => !h.arm.includes(b)))
            continue;
        let bd = 1e18, bw;
        for (const t of (h.tr ??= TR.filter(t => t.every(v => v.w.every(x => own.has(x[0])))))) {
            const c = cl(P[i], t[0].p, t[1].p, t[2].p),
                  q = [ 0, 1, 2 ].map(k => t[0].p[k] * c[0] + t[1].p[k] * c[1] + t[2].p[k] * c[2]), d = dist(q, P[i]);
            if (d < bd) {
                bd = d;
                bw = [ t, c ];
            }
        }
        const m = new Map();
        bw[0].forEach((v, k) => {
            for (const [b, x] of v.w)
                m.set(b, (m.get(b) || 0) + x * bw[1][k]);
        });
        W[i] = m;
        ch2.push(i);
    } else if ([...W[i].keys() ].some(b => other.has(b)) && D[i] < 9) {
        for (const b of [...W[i].keys()])
            if (other.has(b) && W[i].size > 1)
                W[i].delete(b);
    }
}
const S = new Set(ch2);
for (let it = 0; it < 4; it++) {
    const nw = ch2.map(i => {
        const r = new Map(), nb = [...adj[i] ];
        for (const [b, x] of W[i])
            r.set(b, x * .5);
        for (const j of nb)
            for (const [b, x] of W[j])
                r.set(b, (r.get(b) || 0) + x * .5 / nb.length);
        return r;
    });
    ch2.forEach((i, k) => W[i] = nw[k]);
}
console.log('poprawiono punktow', ch2.length, ' po: obie rece', cross(), 'krawedzie', span());
n.verts.forEach((v, i) => {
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
    const r = writeObject(no[k++]);
    for (const q of [4, 5, 6, 7])
        res.push(r[q]);
    i += 3;
}
fs.writeFileSync(out, Buffer.concat(res));
let b = '';
for (const v of n.verts)
    b += `v ${v.p.join(' ')}\n`;
for (const v of n.verts) {
    const x = dom(v.w);
    b += `vt ${((x * 7) % 16 + .5) / 16} ${1 - (((x * 7) >> 4) % 16 + .5) / 16}\n`;
}
fs.writeFileSync(out + '.bones.obj', b + n.faces.map(f => 'f ' + f.map(i => `${i + 1}/${i + 1}`).join(' ')).join('\n'));
