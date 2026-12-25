// node judge_fit.js scaled.msh "orig @#judge2.msh" out.msh  - Judge only: labels body parts by surface distance from seeds,
// slides legs onto the original leg centre lines and the ball onto the original ball, then binds each part only to its own bones.
'use strict';
const fs = require('fs');
const {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [inp, orig, out] = process.argv.slice(2);
const objs = f => {
    const c = readChunks(fs.readFileSync(f)), r = [];
    c.forEach((x, i) => {
        if (x.type === 4)
            r.push(parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw));
    });
    return [ c, r ];
};
const [ch, no] = objs(inp), [, oo ] = objs(orig), n = no.reduce((a, b) => a.verts.length > b.verts.length ? a : b),
           om = oo.reduce((a, b) => a.verts.length > b.verts.length ? a : b), ball = oo.find(o => o !== om);
const dom = w => w.reduce((m, x) => x[1] > m[1] ? x : m, [ -1, -1 ])[0],
      dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// welded graph
const id = new Map(), w = n.verts.map(v => {
    const k = v.p.map(x => x.toFixed(4)).join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
}),
      N = id.size, P = [];
n.verts.forEach((v, i) => P[w[i]] = v.p.slice());
const adj = Array.from({length : N}, () => new Set());
for (const f of n.faces)
    for (let k = 0; k < 3; k++) {
        const a = w[f[k]], b = w[f[(k + 1) % 3]];
        if (a !== b) {
            adj[a].add(b);
            adj[b].add(a);
        }
    }
const R = 0, L = 1, ARM = 2, BALL = 3, TOR = 4, HEAD = 5,
      names = [ 'noga P', 'noga L', 'reka', 'kula', 'tulow', 'glowa' ];
const seeds = [
    [ R, -2.4, 4.1, 1.2 ], [ R, -3, 2, 1.2 ], [ R, -3.7, -1.5, .5 ], [ R, -3.9, -2.8, 1 ], [ L, 3.2, 4.1, .8 ],
    [ L, 3.8, 1.9, .6 ], [ L, 3.8, -1.6, -.5 ], [ L, 4, -2.8, .3 ], [ ARM, 1.95, 6.2, 1.2 ], [ ARM, 1.4, 5, 1.7 ],
    [ ARM, 1.0, 3.9, 2.3 ], [ ARM, .6, 2.9, 3.3 ], [ ARM, 2.4, 8.5, .6 ], [ BALL, .5, .9, 4.3 ], [ BALL, .5, .9, .9 ],
    [ BALL, -1.2, .9, 2.6 ], [ BALL, 2.2, .9, 2.6 ], [ BALL, .5, -.8, 2.6 ], [ BALL, -.5, 2, 2.8 ],
    [ BALL, 1.6, 2, 2.2 ], [ TOR, -.4, 5, 1.4 ], [ TOR, -.4, 5, -2.5 ], [ TOR, -1.8, 6.8, .6 ], [ TOR, 1.2, 6.8, -1 ],
    [ TOR, -.6, 8, -2.5 ], [ TOR, -2.6, 8.5, .5 ], [ TOR, -.5, 11, -1.5 ], [ TOR, -.5, 8, 1.5 ]
];
const D = new Float64Array(N).fill(1e9), lab = new Int8Array(N).fill(-1), B = [];
const push = (d, v) => { (B[Math.floor(d * 20)] ??= []).push([ d, v ]); };
for (const [l, ...p] of seeds) {
    let b = 0, m = 1e9;
    for (let i = 0; i < N; i++) {
        const d = dist(P[i], p);
        if (d < m) {
            m = d;
            b = i;
        }
    }
    D[b] = 0;
    lab[b] = l;
    push(0, b);
}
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
for (let i = 0; i < N; i++) {
    const [x, y, z] = P[i];
    if ((lab[i] === TOR || lab[i] === ARM) && x < .45 && y > (z < 2 ? 11.7 - (z + .5) * .76 : 8.9) &&
        !(x > .1 && z < .8 && y < 13.2 && y > 12.4 && lab[i] === ARM))
        lab[i] = HEAD;
    if (lab[i] === BALL && dist(P[i], [ .5, .9, 2.6 ]) < 1.5)
        continue;
}
// Meshy fused the forearm with the thigh: cut faces joining the arm with leg/torso below the shoulder
const CUTY = 7.6, side = i => lab[i] === ARM ? 1 : (lab[i] === L || lab[i] === R || lab[i] === TOR) ? 2 : 0, cut = [];
{
    const keep = [];
    for (const f of n.faces) {
        const q = f.map(i => w[i]), s = q.map(side);
        if (s.includes(1) && s.includes(2) && (P[q[0]][1] + P[q[1]][1] + P[q[2]][1]) / 3 < CUTY)
            cut.push(f);
        else
            keep.push(f);
    }
    n.faces = keep;
    for (const a of adj)
        a.clear();
    for (const f of keep)
        for (let k = 0; k < 3; k++) {
            const a = w[f[k]], b = w[f[(k + 1) % 3]];
            if (a !== b) {
                adj[a].add(b);
                adj[b].add(a);
            }
        }
    console.log('wycieto trojkatow reka-noga/tulow:', cut.length);
}
// centre lines by height
const sample = [];
for (const f of om.faces) {
    const v = f.map(i => om.verts[i]);
    const bs = v.map(x => dom(x.w));
    const s = bs.every(b => b <= 2) ? R : bs.every(b => b >= 3 && b <= 5) ? L : -1;
    if (s < 0)
        continue;
    const [a, b, c] = v.map(x => x.p);
    for (let i = 0; i <= 30; i++)
        for (let j = 0; j <= 30 - i; j++)
            sample.push([ s, [ 0, 1, 2 ].map(k => a[k] + (b[k] - a[k]) * i / 30 + (c[k] - a[k]) * j / 30) ]);
}
const mid = (pts, y, h) => {
    const q = pts.filter(p => Math.abs(p[1] - y) < h);
    if (q.length < 8)
        return null;
    return [ 0, 2 ].map(k => {
        const s = q.map(p => p[k]).sort((a, b) => a - b);
        return (s[Math.floor(s.length * .03)] + s[Math.floor(s.length * .97)]) / 2;
    });
};
const line = [ R, L ].map(s => {
    const o = sample.filter(x => x[0] === s).map(x => x[1]), q = P.filter((_, i) => lab[i] === s), r = [];
    for (let y = -3; y <= 4.01; y += .5) {
        const a = mid(o, y, .3), b = mid(q, y, .3);
        if (a && b)
            r.push([ y, a[0] - b[0], a[1] - b[1] ]);
    }
    const sm = r.map((_, i) => {
        const z = r.slice(Math.max(0, i - 1), i + 2);
        return [ r[i][0], ...[1, 2].map(k => z.reduce((t, x) => t + x[k], 0) / z.length) ];
    });
    sm.push([ 6.2, 0, 0 ]);
    console.log(names[s], 'przesuniecia y:dx,dz ', sm.map(x => x.map(v => v.toFixed(1)).join('/')).join('  '));
    return sm;
});
const at = (l, y) => {
    if (y <= l[0][0])
        return l[0].slice(1);
    for (let i = 1; i < l.length; i++)
        if (y <= l[i][0]) {
            const t = (y - l[i - 1][0]) / (l[i][0] - l[i - 1][0]);
            return [ 1, 2 ].map(k => l[i - 1][k] * (1 - t) + l[i][k] * t);
        }
    return [ 0, 0 ];
};
const box = q => [0, 1, 2].map(k => {
    const s = q.map(p => p[k]).sort((a, b) => a - b);
    return (s[Math.floor(s.length * .02)] + s[Math.floor(s.length * .98)]) / 2;
}),
      bc = box(P.filter((_, i) => lab[i] === BALL)), oc = box(ball.verts.map(v => v.p)),
      bd = oc.map((x, k) => x - bc[k]);
console.log('kula: srodek nowy', bc.map(x => x.toFixed(2)).join(' '), 'oryg', oc.map(x => x.toFixed(2)).join(' '));
let dp = P.map((p, i) => {
    const l = lab[i];
    if (l === R || l === L) {
        const [a, b] = at(line[l], p[1]);
        return [ a, 0, b ];
    }
    if (l === BALL)
        return bd;
    if (l === ARM && p[1] < 4.6) {
        const t = Math.min(1, (4.6 - p[1]) / 1.8);
        return bd.map(x => x * t);
    }
    return [ 0, 0, 0 ];
});
for (let it = 0; it < 25; it++)
    dp = dp.map((d, i) => {
        if (lab[i] === BALL || !adj[i].size)
            return d;
        const m = [ 0, 0, 0 ];
        for (const j of adj[i])
            for (let k = 0; k < 3; k++)
                m[k] += dp[j][k] / adj[i].size;
        return d.map((x, k) => x * .5 + m[k] * .5);
    });
const Q = P.map((p, i) => p.map((x, k) => x + dp[i][k]));
// weights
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
const ALLOW =
    [ [ 0, 1, 2 ], [ 3, 4, 5 ], [ 11, 12, 13, 14, 15 ], [ 16 ], [ 0, 3, 6, 7, 8, 11, 17 ], [ 9 ] ].map(a => new Set(a));
const TR = om.faces.map(f => f.map(i => om.verts[i])),
      trl = ALLOW.map(A => TR.filter(t => t.some(v => A.has(dom(v.w)))));
let W = Q.map((p, i) => {
    const l = lab[i];
    if (l === BALL)
        return new Map([ [ 16, 100 ] ]);
    if (l === HEAD)
        return new Map([ [ 9, 100 ] ]);
    let bd = 1e18, bw;
    const low = l === TOR && p[1] < CUTY;
    for (const t of trl[l]) {
        if (low && t.some(v => v.w.some(x => x[0] >= 11 && x[0] <= 16)))
            continue;
        const c = cl(p, t[0].p, t[1].p, t[2].p),
              q = [ 0, 1, 2 ].map(k => t[0].p[k] * c[0] + t[1].p[k] * c[1] + t[2].p[k] * c[2]), d = dist(q, p);
        if (d < bd) {
            bd = d;
            bw = [ t, c ];
        }
    }
    const m = new Map();
    bw[0].forEach((v, k) => {
        for (const [b, x] of v.w)
            if (ALLOW[l].has(b) && bw[1][k] > 0)
                m.set(b, (m.get(b) || 0) + x * bw[1][k]);
    });
    if (!m.size)
        bw[0].forEach(v => {
            for (const [b, x] of v.w)
                if (ALLOW[l].has(b))
                    m.set(b, (m.get(b) || 0) + x);
        });
    const s = [...m.values() ].reduce((a, b) => a + b, 0);
    for (const [b, x] of m)
        m.set(b, x * 100 / s);
    return m;
});
for (let it = 0; it < 8; it++)
    W = W.map((m, i) => {
        const nb = [...adj[i] ].filter(j => (lab[i] === BALL) === (lab[j] === BALL));
        if (lab[i] === BALL || !nb.length)
            return m;
        const r = new Map();
        for (const [b, x] of m)
            r.set(b, x * .5);
        for (const j of nb)
            for (const [b, x] of W[j])
                r.set(b, (r.get(b) || 0) + x * .5 / nb.length);
        return r;
    });
n.verts.forEach((v, i) => {
    const j = w[i];
    v.p = Q[j];
    const a = [...W[j] ].filter(e => e[1] > 2).sort((x, y) => y[1] - x[1]).slice(0, 4),
          s = a.reduce((t, e) => t + e[1], 0);
    v.w = a.map(([ b, x ]) => [b, x * 100 / s]);
});
const cnt = {};
lab.forEach(l => cnt[names[l]] = (cnt[names[l]] || 0) + 1);
console.log(cnt);
const mix = n.faces
                .filter(f => {
                    const k = f.filter(i => lab[w[i]] === BALL).length;
                    return k > 0 && k < 3;
                })
                .length;
console.log('trojkaty laczace kule z reszta:', mix);
{
    const c = {};
    for (let i = 0; i < N; i++)
        if (lab[i] === BALL)
            for (const j of adj[i])
                if (lab[j] !== BALL)
                    c[names[lab[j]]] = (c[names[lab[j]]] || 0) + 1;
    console.log('sasiedzi kuli', c);
}
// cut the ball loose (separate object in the original): faces joining it to the fingers go fully to the ball via duplicated vertices
{
    const isB = n.verts.map((_, i) => lab[w[i]] === BALL), dup = new Map();
    for (const f of n.faces) {
        const k = f.filter(i => isB[i]).length;
        if (!k || k === 3)
            continue;
        for (let q = 0; q < 3; q++)
            if (!isB[f[q]]) {
                if (!dup.has(f[q])) {
                    dup.set(f[q], n.verts.length);
                    const v = n.verts[f[q]];
                    n.verts.push({...v, p : v.p.slice(), w : [ [ 16, 100 ] ]});
                }
                f[q] = dup.get(f[q]);
            }
    }
    const bad = n.faces
                    .filter(f => {
                        const k = f.filter(i => dom(n.verts[i].w) === 16).length;
                        return k && k < 3;
                    })
                    .length;
    console.log('odciecie kuli: dodano', dup.size, 'wierzcholkow, trojkaty laczace po:', bad);
}
// close the holes left by the cut (fan per loop, flat colour taken from the rim)
{
    const W2 = i => i < w.length ? w[i] : -1, he = new Map();
    for (const f of n.faces)
        for (let k = 0; k < 3; k++) {
            const a = W2(f[k]), b = W2(f[(k + 1) % 3]);
            if (a >= 0 && b >= 0)
                he.set(a + ',' + b, f[k]);
        }
    const rim = new Map();
    let ne = 0;
    for (const f of cut)
        for (let k = 0; k < 3; k++) {
            const a = w[f[k]], b = w[f[(k + 1) % 3]];
            if (he.has(b + ',' + a) && !he.has(a + ',' + b)) {
                (rim.get(a) || rim.set(a, []).get(a)).push([ b, he.get(b + ',' + a) ]);
                ne++;
            }
        }
    let loops = 0, open = 0, tri = 0;
    while (true) {
        const st = [...rim ].find(([, v ]) => v.length);
        if (!st)
            break;
        const lp = [ st[0] ];
        let c = st[0], src = st[1][0][1], closed = false;
        for (let g = 0; g < 5000; g++) {
            const o = rim.get(c);
            if (!o || !o.length)
                break;
            c = o.pop()[0];
            if (c === lp[0]) {
                closed = true;
                break;
            }
            const z = lp.indexOf(c);
            if (z > 0) {
                fan(lp.splice(z), src);
            }
            lp.push(c);
        }
        if (lp.length > 2)
            fan(lp, src);
        loops++;
        if (!closed)
            open++;
    }

    function fan(lp, src) {
        if (lp.length < 3)
            return;
        const uv = n.verts[src].uv, b = n.verts.length, rep = lp.map(j => n.verts[w.indexOf(j)]);
        const c = [ 0, 1, 2 ].map(k => rep.reduce((s, v) => s + v.p[k], 0) / rep.length), m = new Map();
        rep.forEach(v => v.w.forEach(([ q, x ]) => m.set(q, (m.get(q) || 0) + x)));
        const a = [...m ].sort((x, y) => y[1] - x[1]).slice(0, 4), t = a.reduce((s, e) => s + e[1], 0);
        rep.forEach(v => n.verts.push({...v, p : v.p.slice(), uv, w : v.w.map(e => [...e])}));
        n.verts.push({...rep[0], p : c, uv, w : a.map(([ q, x ]) => [q, x * 100 / t])});
        for (let i = 0; i < lp.length; i++) {
            n.faces.push([ b + i, b + (i + 1) % lp.length, b + lp.length ]);
            tri++;
        }
    }

    console.log('krawedzie rany', ne, 'petle', loops, 'otwarte', open, 'zaszyto trojkatami', tri);
}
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
let a = '', b = '';
for (const v of n.verts) {
    a += `v ${v.p.join(' ')}\n`;
}
b = a;
for (const v of n.verts) {
    a += `vt ${v.uv[0]} ${1 - v.uv[1]}\n`;
    const x = dom(v.w);
    b += `vt ${((x * 7) % 16 + .5) / 16} ${1 - (((x * 7) >> 4) % 16 + .5) / 16}\n`;
}
const F = n.faces.map(f => 'f ' + f.map(i => `${i + 1}/${i + 1}`).join(' ')).join('\n');
fs.writeFileSync(out + '.after.obj', a + F);
fs.writeFileSync(out + '.bones.obj', b + F);
