// node limb_guard.js in.msh orig.msh out.msh "1,2,3;4,5,6;14,15,16,17;18,19,20,21,22" "8,9,10,11,12,23"
// Limbs = bone groups (first bone = the one shared with the torso). Every vertex is assigned to a limb/torso by surface distance
// from the original bone centres; weights of any other limb are removed (stops "wings" between limbs that hang close to each other).
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, orig, out, ls, ts] = process.argv.slice(2);
const load = f => {
    const c = readChunks(fs.readFileSync(f)), r = [];
    c.forEach((x, i) => {
        if (x.type === 4)
            r.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
    });
    return [ c, r ];
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
      dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0], [ ch, no ] = load(inp), [, oo ] = load(orig),
      n = no.reduce((a, b) => a.verts.length > b.verts.length ? a : b);
const L = ls.split(';').map(s => s.split(',').map(Number)), TB = ts.split(',').map(Number), T = L.length,
      limbOf = b => L.findIndex(l => l.includes(b));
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
const cen = {};
for (const o of oo)
    for (const v of o.verts)
        (cen[dom(v.w)] ??= []).push(v.p);
const D = new Float64Array(N).fill(1e9), lab = new Int8Array(N).fill(-1), B = [], push = (d, v) => {
    (B[Math.floor(d * 20)] ??= []).push([ d, v ]);
};
const seed = (b, l) => {
    if (!cen[b])
        return;
    for (const p of cen[b]) {
        let bi = -1, m = 1e9;
        for (let i = 0; i < N; i++) {
            if (dom([...W[i] ]) !== b)
                continue;
            const d = dist(P[i], p);
            if (d < m) {
                m = d;
                bi = i;
            }
        }
        if (bi >= 0 && m < .8) {
            D[bi] = 0;
            lab[bi] = l;
            push(0, bi);
        }
    }
};
L.forEach((l, k) => l.forEach(b => seed(b, k)));
TB.forEach(b => seed(b, T));
// connectivity vote: drop seeds whose surroundings belong to another limb (a seed on the wrong limb is a small island)
for (let r = 0; r < 2; r++) {
    const s = [...lab.keys() ].filter(i => lab[i] >= 0);
    for (const i of s) {
        const near = s.filter(j => j !== i);
        let q = [ [ i, 0 ] ], seen = new Set([ i ]), c = {};
        for (let h = 0; h < q.length; h++) {
            const [v, d] = q[h];
            if (d >= 9)
                continue;
            for (const u of adj[v])
                if (!seen.has(u)) {
                    seen.add(u);
                    q.push([ u, d + 1 ]);
                    const l = limbOf(dom([...W[u] ])), g = l < 0 ? T : l;
                    c[g] = (c[g] || 0) + 1;
                }
        }
        const best = Object.entries(c).sort((a, b) => b[1] - a[1])[0];
        if (best && +best[0] !== lab[i] && best[1] > (c[lab[i]] || 0) * 2) {
            lab[i] = -1;
            D[i] = 1e9;
        }
    }
}
for (let b = 0; b < B.length; b++)
    for (let q = 0; B[b] && q < B[b].length; q++) {
        const [d, v] = B[b][q];
        if (lab[v] < 0 || d > D[v])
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
const ok = (l, b) => {
    const g = limbOf(b);
    if (g < 0 || g === l)
        return true;
    return l === T && L[g][0] === b;
};
let ch1 = 0, emp = [];
for (let i = 0; i < N; i++) {
    const bad = [...W[i].keys() ].filter(b => !ok(lab[i], b));
    if (!bad.length)
        continue;
    ch1++;
    for (const b of bad)
        W[i].delete(b);
    let s = 0;
    for (const x of W[i].values())
        s += x;
    if (s < 30) {
        W[i].clear();
        emp.push(i);
    } else
        for (const [b, x] of W[i])
            W[i].set(b, x * 100 / s);
}
let left = emp;
for (let r = 0; r < 200 && left.length; r++) {
    const nx = [];
    const add = [];
    for (const i of left) {
        const g = [...adj[i] ].filter(j => W[j].size && lab[j] === lab[i]);
        if (!g.length) {
            nx.push(i);
            continue;
        }
        const m = new Map();
        for (const j of g)
            for (const [b, x] of W[j])
                m.set(b, (m.get(b) || 0) + x / g.length);
        add.push([ i, m ]);
    }
    for (const [i, m] of add)
        W[i] = m;
    if (!add.length)
        break;
    left = nx;
}
const cnt = new Array(T + 1).fill(0);
lab.forEach(l => cnt[l]++);
console.log('punkty konczyn/tulowia', cnt.join(' '), ' poprawione', ch1, 'z tego calkiem bledne', emp.length,
    'nierozwiazane', left.length);
for (let r = 0; r < 3; r++) {
    const src = W.map(m => new Map(m));
    for (const i of emp) {
        const m = new Map();
        for (const [b, x] of src[i])
            m.set(b, x * .5);
        const g = [...adj[i] ].filter(j => src[j].size);
        for (const j of g)
            for (const [b, x] of src[j])
                if (ok(lab[i], b))
                    m.set(b, (m.get(b) || 0) + x * .5 / g.length);
        W[i] = m;
    }
}
n.verts.forEach((v, i) => {
    const a = [...W[w[i]] ].filter(e => e[1] > 1).sort((x, y) => y[1] - x[1]).slice(0, 4),
          s = a.reduce((t, e) => t + e[1], 0);
    if (a.length)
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
let a = '';
for (const v of n.verts)
    a += `v ${v.p.join(' ')}\n`;
for (const v of n.verts) {
    const x = dom(v.w);
    a += `vt ${((x * 7) % 16 + .5) / 16} ${1 - (((x * 7) >> 4) % 16 + .5) / 16}\n`;
}
fs.writeFileSync(out + '.bones.obj', a + n.faces.map(f => 'f ' + f.map(i => `${i + 1}/${i + 1}`).join(' ')).join('\n'));
