// node seg_guard.js in.msh orig.msh out.msh spec.json pose.glb.seg.json [smooth=6]
// Keeps only the bones allowed for the limb segment a vertex came from (glb_pose.js); empty vertices copy the nearest allowed original vertex.
'use strict';
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js');
const [i, of, out, sf, lf, sm = '6'] = process.argv.slice(2), S = JSON.parse(fs.readFileSync(sf, 'utf8')),
                                L = JSON.parse(fs.readFileSync(lf, 'utf8'));
const objs = f => {
    const c = readChunks(fs.readFileSync(f)), r = [];
    c.forEach((x, k) => {
        if (x.type === 4)
            r.push([ k, parseObject(x.raw, c[k + 1].raw, c[k + 2].raw, c[k + 3].raw) ]);
    });
    return [ c, r ];
};
const [c, N] = objs(i), O = objs(of)[1].flatMap(x => x[1].verts),
          big = N.reduce((a, b) => a[1].verts.length > b[1].verts.length ? a : b), o = big[1];
let cut = 0, emp = 0, miss = 0;
const id = new Map(), w = o.verts.map(v => {
    const k = v.p.join();
    if (!id.has(k))
        id.set(k, id.size);
    return id.get(k);
}),
      n = id.size, al = Array.from({length : n}, () => new Set()), W = [], P = [],
      E = Array.from({length : n}, () => new Set());
o.verts.forEach((v, k) => {
    const l = L[v.uv[0].toFixed(5) + ',' + v.uv[1].toFixed(5)];
    if (!l)
        miss++;
    else
        for (const s of l)
            for (const b of S.segs[s].bones)
                al[w[k]].add(b);
    W[w[k]] = new Map(v.w);
    P[w[k]] = v.p;
});
for (const f of o.faces)
    for (let k = 0; k < 3; k++) {
        E[w[f[k]]].add(w[f[(k + 1) % 3]]);
        E[w[f[(k + 1) % 3]]].add(w[f[k]]);
    }
const clean = k => {
    const A = al[k];
    if (!A.size)
        return 0;
    let r = 0;
    for (const b of [...W[k].keys()])
        if (!A.has(b)) {
            W[k].delete(b);
            r = 1;
        }
    if (!W[k].size || [...W[k].values() ].reduce((a, b) => a + b, 0) < 1e-3) {
        let bd = 1e9, q;
        for (const v of O) {
            const vw = v.w.filter(e => A.has(e[0]));
            if (!vw.length)
                continue;
            const d = (v.p[0] - P[k][0]) ** 2 + (v.p[1] - P[k][1]) ** 2 + (v.p[2] - P[k][2]) ** 2;
            if (d < bd) {
                bd = d;
                q = vw;
            }
        }
        W[k] = new Map(q);
        emp++;
    }
    return r;
};
const norm = m => {
    const s = [...m.values() ].reduce((a, b) => a + b, 0);
    for (const [b, x] of m)
        m.set(b, x * 100 / s);
    return m;
};
const ch = new Uint8Array(n);
for (let k = 0; k < n; k++) {
    if (clean(k)) {
        cut++;
        ch[k] = 1;
    }
    norm(W[k]);
}
for (let r = 0; r < 2; r++) {
    const z = ch.slice();
    for (let k = 0; k < n; k++)
        if (z[k])
            for (const e of E[k])
                ch[e] = 1;
}
for (let it = 0; it < +sm; it++) {
    const Q = W.map((m, k) => {
        if (!ch[k] || !E[k].size)
            return m;
        const q = new Map();
        for (const [b, x] of m)
            q.set(b, x * .5);
        for (const e of E[k])
            for (const [b, x] of W[e])
                if (!al[k].size || al[k].has(b))
                    q.set(b, (q.get(b) || 0) + x * .5 / E[k].size);
        return norm(q);
    });
    Q.forEach((m, k) => W[k] = m);
}
o.verts.forEach((v, k) => {
    const e = [...W[w[k]] ].sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((t, x) => t + x[1], 0);
    v.w = e.filter(x => x[1] / s > .005).map(x => [x[0], x[1] * 100 / s]);
    const t = v.w.reduce((a, x) => a + x[1], 0);
    v.w.forEach(x => x[1] *= 100 / t);
});
o.verts.forEach(v => {
    if (v.uv[0] > 5)
        v.uv[0] -= 10;
});
const q = writeObject(o);
fs.writeFileSync(out, Buffer.concat(c.map((x, k) => k >= big[0] && k < big[0] + 4 ? q[x.type] : x.raw)));
console.log('punkty', n, 'oczyszczone', cut, 'puste', emp, 'bez etykiety', miss);
