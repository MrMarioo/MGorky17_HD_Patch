// node garcia_head.js in.msh out.msh [labels.obj] - Garcia only: separates the head (bone 17) from the tail and its three claws, closes both sides of the cut.
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, out, lob] = process.argv.slice(2);
const ch = readChunks(fs.readFileSync(inp)), objs = [];
ch.forEach((x, i) => {
    if (x.type === 4)
        objs.push(parseObject(x.raw, ch[i + 1].raw, ch[i + 2].raw, ch[i + 3].raw));
});
const n = objs.reduce((a, b) => a.verts.length > b.verts.length ? a : b), V = n.verts,
      dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0];
const id = new Map(), P = [], B = [], w = V.map(v => {
    const k = v.p.map(x => x.toFixed(4)).join();
    if (!id.has(k)) {
        id.set(k, P.length);
        P.push(v.p.slice());
        B.push(dom(v.w));
    }
    return id.get(k);
}),
      N = P.length;
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      len = a => Math.hypot(...a), nor = a => {
          const l = len(a) || 1;
          return a.map(x => x / l);
      };
const FN = [], FC = [], em = new Map();
n.faces.forEach((f, i) => {
    const p = f.map(a => P[w[a]]);
    FN.push(nor(cr(sub(p[1], p[0]), sub(p[2], p[0]))));
    FC.push([ 0, 1, 2 ].map(k => (p[0][k] + p[1][k] + p[2][k]) / 3));
    for (let k = 0; k < 3; k++) {
        const a = w[f[k]], b = w[f[(k + 1) % 3]];
        if (a === b)
            continue;
        const e = a < b ? a + ',' + b : b + ',' + a;
        (em.get(e) || em.set(e, []).get(e)).push(i);
    }
});
let sg = 0;
n.faces.forEach((f, i) => { sg += dot(FC[i].map((x, k) => x - [ 0, 18, 3 ][k]), FN[i]); });
sg = Math.sign(sg);
// face graph; crossing a concave crease is expensive, so the border settles in the grooves around the claws
const G = n.faces.map(() => []);
for (const q of em.values())
    for (let a = 0; a < q.length; a++)
        for (let b = a + 1; b < q.length; b++) {
            const i = q[a], j = q[b], d = sub(FC[j], FC[i]), c = 1 - dot(FN[i], FN[j]),
                  conc = dot(d, FN[i]) * sg > 1e-4;
            const cost = len(d) * (1 + (conc ? 25 * c : 2 * c));
            G[i].push([ j, cost ]);
            G[j].push([ i, cost ]);
        }
const HR = FC.map(c => c[2] > 7 && c[1] > 23.5 && Math.abs(c[0]) < 5);
const ext = (s, z0, z1, y0) => {
    let b = -1, m = -1e9;
    FC.forEach((c, i) => {
        if (!HR[i] || c[2] < z0 || c[2] > z1 || c[1] < y0)
            return;
        const v = s(c);
        if (v > m) {
            m = v;
            b = i;
        }
    });
    return b;
};
const tips = [ ext(c => c[0], 7.5, 11, 26), ext(c => -c[0], 7.5, 11.5, 26), ext(c => c[1] + .3 * c[2], 9.5, 14, 29) ];
console.log('czubki szponow', tips.map(i => FC[i].map(x => x.toFixed(2)).join(',')).join(' | '));
const
    near =
        p => {
            let b = 0, m = 1e9;
            FC.forEach((c, i) => {
                const d = len(sub(c, p));
                if (d < m) {
                    m = d;
                    b = i;
                }
            });
            return b;
        },
    HS = JSON.parse(
        process.env.HS ||
        '[[0.4,26.6,13.4],[0.4,29.1,12],[0.4,24.6,9.5],[2.0,26,11],[-1.2,26,11],[0.4,28.2,13],[1.9,28.6,11.8],[-1.1,28.6,11.8],[0.4,25,12.5],[0.4,25.5,7.8],[2,24.5,7],[-1.2,24.5,7],[1.8,26,8.4],[-1.5,26,8.4],[1,23.8,6.5],[-1,23.8,6.5]]');
const D = new Float64Array(FC.length).fill(1e9), L = new Int8Array(FC.length).fill(-1), Q = [];
const push = (d, i) => {
    const k = Math.floor(d * 50);
    (Q[k] ??= []).push([ d, i ]);
};
const seed = (i, l) => {
    D[i] = 0;
    L[i] = l;
    push(0, i);
};
FC.forEach((c, i) => {
    const b = n.faces[i].map(a => B[w[a]]);
    if (c[2] < 5.5 || c[1] < 20 || Math.abs(c[0]) > 5 ||
        (c[1] > 28.2 && (c[2] < 7.6 || b.every(x => x < 10 || x > 17))))
        seed(i, 0);
});
for (const t of tips)
    seed(t, 0);
for (const h of HS)
    seed(near(h), 1);
for (let b = 0; b < Q.length; b++)
    for (let q = 0; Q[b] && q < Q[b].length; q++) {
        const [d, i] = Q[b][q];
        if (d > D[i])
            continue;
        for (const [j, c] of G[i])
            if (d + c < D[j]) {
                D[j] = d + c;
                L[j] = L[i];
                push(D[j], j);
            }
    }
// smooth the border: majority vote of neighbours
for (let it = 0; it < 6; it++) {
    const M = L.slice();
    G.forEach((g, i) => {
        if (!D[i])
            return;
        let s = 0;
        const u = new Set(g.map(x => x[0]));
        for (const j of u)
            s += L[j] ? 1 : -1;
        if (s >= 2)
            M[i] = 1;
        else if (s <= -2)
            M[i] = 0;
    });
    L.set(M);
}
for (const l of [0, 1]) {
    const seen = new Uint8Array(L.length), C = [];
    for (let i = 0; i < L.length; i++)
        if (L[i] === l && !seen[i]) {
            const st = [ i ], q = [];
            seen[i] = 1;
            while (st.length) {
                const a = st.pop();
                q.push(a);
                for (const [j] of G[a])
                    if (L[j] === l && !seen[j]) {
                        seen[j] = 1;
                        st.push(j);
                    }
            }
            C.push(q);
        }
    C.sort((a, b) => b.length - a.length);
    console.log(l ? 'glowa' : 'reszta', 'czesci', C.map(q => q.length).slice(0, 8).join(','));
    for (const q of C.slice(1))
        if (q.length < 150)
            for (const i of q)
                L[i] = 1 - l;
}
console.log('trojkaty glowy', L.filter(x => x === 1).length);
if (lob) {
    let s = '', t = '';
    n.faces.forEach((f, i) => {
        for (const a of f) {
            s += 'v ' + V[a].p.join(' ') + '\n';
            t += L[i] ? 'vt 0.03 0.97\n' : 'vt 0.47 0.97\n';
        }
    });
    fs.writeFileSync(lob,
        s + t +
            n.faces.map((_, i) => `f ${i * 3 + 1}/${i * 3 + 1} ${i * 3 + 2}/${i * 3 + 2} ${i * 3 + 3}/${i * 3 + 3}`)
                .join('\n') +
            '\n');
}
// split vertices, weights: head = 100% bone 17, the rest never uses bone 17
const hm = new Map(), lw = new Map();
const rest = v => {
    const a = v.w.filter(x => x[0] !== 17), s = a.reduce((t, x) => t + x[1], 0);
    return s > 20 ? a.map(([ b, x ]) => [b, x * 100 / s]) : null;
};
const claw = p => {
    let b = 10, m = 1e9;
    for (const [q, k] of [[ FC[tips[0]], 13 ], [ FC[tips[1]], 11 ], [ FC[tips[2]], 15 ]]) {
        const d = len(sub(p, q));
        if (d < m) {
            m = d;
            b = k;
        }
    }
    return m < 2.2 ? b : 10;
};
const rf = [];
n.faces.forEach((f, i) => {
    if (L[i]) {
        n.faces[i] = f.map(a => {
            if (!hm.has(a)) {
                hm.set(a, V.length);
                V.push({...V[a], p : V[a].p.slice(), w : [ [ 17, 100 ] ]});
                w.push(w[a]);
            }
            return hm.get(a);
        });
    } else
        rf.push(...f);
});
for (const a of new Set(rf)) {
    if (V[a].p[2] > 7 && V[a].w.some(x => x[0] === 17)) {
        V[a].w = rest(V[a]) || [ [ claw(V[a].p), 100 ] ];
    }
}
// close both sides: boundary loops of each part, fan with a slightly sunken centre and one flat UV (cap_texture.js paints them later)
for (const l of [1, 0]) {
    const he = new Map(), src = new Map();
    n.faces.forEach((f, i) => {
        if (L[i] !== l)
            return;
        for (let k = 0; k < 3; k++)
            he.set(w[f[k]] + ',' + w[f[(k + 1) % 3]], f[k]);
    });
    const nx = new Map();
    const other = new Set();
    n.faces.forEach((f, i) => {
        if (i < L.length && L[i] !== l)
            for (let k = 0; k < 3; k++)
                other.add(w[f[k]] + ',' + w[f[(k + 1) % 3]]);
    });
    for (const [e, a] of he) {
        const [x, y] = e.split(',').map(Number);
        if (!he.has(y + ',' + x) && other.has(y + ',' + x)) {
            (nx.get(y) || nx.set(y, []).get(y)).push(x);
            src.set(x, a);
        }
    }
    let loops = [];
    while (true) {
        const st = [...nx ].find(([, v ]) => v.length);
        if (!st)
            break;
        const path = [ st[0] ];
        let c = st[0];
        while (nx.get(c) && nx.get(c).length) {
            c = nx.get(c).pop();
            const k = path.indexOf(c);
            if (k >= 0) {
                loops.push(path.splice(k));
                path.push(c);
            } else
                path.push(c);
        }
        if (path.length > 2)
            console.log('  otwarta sciezka', path.length);
    }
    loops = loops.filter(q => q.length > 2);
    const rep = new Map();
    n.faces.forEach((f, i) => {
        if (i < L.length && L[i] === l)
            for (const a of f)
                rep.set(w[a], a);
    });
    for (const q of loops) {
        const vs = q.map(j => V[rep.get(j)]), c = [ 0, 1, 2 ].map(k => vs.reduce((s, v) => s + v.p[k], 0) / vs.length),
              m = new Map();
        vs.forEach(v => v.w.forEach(([ b, x ]) => m.set(b, (m.get(b) || 0) + x)));
        const a = [...m ].sort((x, y) => y[1] - x[1]).slice(0, 4), t = a.reduce((s, x) => s + x[1], 0),
              uv = vs[0].uv.slice(), b = V.length;
        vs.forEach(v => V.push({...v, p : v.p.slice(), uv : uv.slice(), w : v.w.map(x => x.slice())}));
        V.push({...vs[0], p : c, uv : uv.slice(), w : a.map(([ z, x ]) => [z, x * 100 / t])});
        for (let i = 0; i < q.length; i++)
            n.faces.push([ b + i, b + (i + 1) % q.length, b + q.length ]);
    }
    console.log(l ? 'glowa' : 'reszta', 'zamkniete petle', loops.map(q => q.length).sort((a, b) => b - a).join(','));
}
{
    const m = new Map(), nv = [];
    for (const t of n.faces)
        for (let k = 0; k < 3; k++) {
            if (!m.has(t[k])) {
                m.set(t[k], nv.length);
                nv.push(V[t[k]]);
            }
            t[k] = m.get(t[k]);
        }
    n.verts = nv;
    console.log('po:', nv.length, 'wierzch.', n.faces.length, 'tr.');
}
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
