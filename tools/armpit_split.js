// node armpit_split.js in.msh out.msh '[{"arm":[29,30,31],"side":1,"seedX":4.2,"seedY":18.5}]' torsoX yMin yMax fade
// Labels vertices arm/torso by distance along the surface and fades out the other side's weights near the border; removes skin flaps under the armpit.
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, js, tx, y0, y1, fd] = process.argv.slice(2), TX = +tx, Y0 = +y0, Y1 = +y1, FD = +fd;
const ch = readChunks(fs.readFileSync(inp)), ob = [];
ch.forEach((x, i) => {
    if (x.type === 4)
        ob.push(parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw));
});
const m = ob.reduce((a, b) => a.verts.length > b.verts.length ? a : b);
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
const dist = (a, b) => Math.hypot(...P[a].map((x, k) => x - P[b][k])),
      dom = i => [...W[i]].reduce((a, b) => b[1] > a[1] ? b : a)[0];

function dij(seeds) {
    const D = new Float64Array(N).fill(1e9), B = [];
    const pu = (d, v) => { (B[Math.floor(d * 50)] ??= []).push([ d, v ]); };
    for (const [v, d] of seeds)
        if (d < D[v]) {
            D[v] = d;
            pu(d, v);
        }
    for (let b = 0; b < B.length; b++)
        for (let q = 0; B[b] && q < B[b].length; q++) {
            const [d, v] = B[b][q];
            if (d > D[v])
                continue;
            for (const u of adj[v]) {
                const e = d + dist(v, u);
                if (e < D[u]) {
                    D[u] = e;
                    pu(e, u);
                }
            }
        }
    return D;
}

const all = [...Array(N).keys() ], tors = all.filter(i => Math.abs(P[i][0]) < TX && P[i][1] > Y0 && P[i][1] < Y1),
      DT = dij(tors.map(i => [i, 0])), ss = x => {
          x = Math.min(1, Math.max(0, x));
          return x * x * (3 - 2 * x);
      };
for (const A of JSON.parse(js)) {
    const S = new Set(A.arm), seeds = all.filter(i => S.has(dom(i)) && P[i][0] * A.side > A.seedX && P[i][1] < A.seedY),
          DA = dij(seeds.map(i => [i, 0])), lab = all.map(i => DA[i] < DT[i] ? 1 : 0);
    const bd = [];
    for (const i of all)
        for (const u of adj[i])
            if (lab[u] !== lab[i]) {
                bd.push([ i, dist(i, u) / 2 ]);
                break;
            }
    const DB = dij(bd);
    const part = W.map(x => {
        const a = new Map(), t = new Map();
        for (const [b, v] of x)
            (S.has(b) ? a : t).set(b, v);
        return {a, t};
    }),
          sum = x => {
              let s = 0;
              for (const v of x.values())
                  s += v;
              return s;
          };
    const need = i => {
        const s = ss(.5 + (lab[i] ? .5 : -.5) * Math.min(1, DB[i] / FD));
        return s;
    };
    for (const key of ['a', 't']) {
        let left =
            all.filter(i => sum(part[i][key]) < 8 && (key === 'a' ? need(i) > 0 : need(i) < 1) && DB[i] <= FD * 1.01 ||
                            (key === 'a' ? lab[i] && sum(part[i].a) < 8 : !lab[i] && sum(part[i].t) < 8));
        const miss = new Set(left);
        for (let r = 0; r < 80 && miss.size; r++) {
            const add = [];
            for (const i of miss) {
                const g = [...adj[i] ].filter(j => !miss.has(j) && sum(part[j][key]) >= 8);
                if (!g.length)
                    continue;
                const q = new Map();
                for (const j of g) {
                    const s = sum(part[j][key]);
                    for (const [b, v] of part[j][key])
                        q.set(b, (q.get(b) || 0) + v / s * 100 / g.length);
                }
                add.push([ i, q ]);
            }
            if (!add.length)
                break;
            for (const [i, q] of add) {
                part[i][key] = q;
                miss.delete(i);
            }
        }
    }
    let c = 0;
    for (const i of all) {
        const s = need(i), {a, t} = part[i], sa = sum(a), st = sum(t), cur = sum(a) / (sa + st || 1);
        const old = W[i];
        const oa = [...old ].filter(e => S.has(e[0])).reduce((x, e) => x + e[1], 0) /
                   [...old.values() ].reduce((x, y) => x + y, 0);
        if (Math.abs(oa - s) < .02 || (!lab[i] && oa === 0 && DB[i] > FD))
            continue;
        const n = new Map();
        if (sa && s > 0)
            for (const [b, v] of a)
                n.set(b, v / sa * 100 * s);
        if (st && s < 1)
            for (const [b, v] of t)
                n.set(b, (n.get(b) || 0) + v / st * 100 * (1 - s));
        if (!n.size)
            continue;
        W[i] = n;
        if (Math.abs(oa - s) > .3)
            c++;
    }
    console.log('ramie', A.arm[0], 'punkty ramienia', lab.reduce((a, b) => a + b, 0), 'mocno poprawione', c);
}
m.verts.forEach((v, i) => {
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
