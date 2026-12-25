// node smooth_weights.js in.msh out.msh anim.bfr bones(1,4,9,23) [threshold=1.0] [radius=2.2] [iter=40]
// Smooths skin weights only around edges that stretch in the real animation.
const fs = require('fs'), {readChunks, parseObject, writeObject} = require('./msh_smooth.js'),
      A = require('./anim_lib.js');
const [i, o, bf, bs, pr = '1.0', za = '2.2', it = '40'] = process.argv.slice(2),
                                                  KS = new Set(bs.split(',').map(Number)),
                                                  ch = readChunks(fs.readFileSync(i)), B = A.bfr(bf), res = [];
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
for (let q = 0; q < ch.length; q++) {
    if (ch[q].type !== 4) {
        res.push(ch[q].raw);
        continue;
    }
    const ob = parseObject(ch[q].raw, ch[q + 1].raw, ch[q + 2].raw, ch[q + 3].raw);
    const id = new Map(), P = [], W = [], w = ob.verts.map(v => {
        const k = A.key(v);
        if (!id.has(k)) {
            id.set(k, P.length);
            P.push(v.p);
            W.push(new Map(v.w));
        }
        return id.get(k);
    }),
          E = new Map();
    for (const f of ob.faces)
        for (let k = 0; k < 3; k++) {
            const a = w[f[k]], b = w[f[(k + 1) % 3]];
            if (a !== b)
                E.set(a < b ? a + ',' + b : b + ',' + a, a < b ? [ a, b ] : [ b, a ]);
        }
    const N = P.map(() => []);
    for (const [a, b] of E.values()) {
        N[a].push(b);
        N[b].push(a);
    }
    const dom = W.map(m => [...m].reduce((x, y) => y[1] > x[1] ? y : x)[0]);
    const bad = new Uint8Array(P.length);
    let nb = 0;
    const el = [...E.values() ].filter(([ a, b ]) => KS.has(dom[a]) && KS.has(dom[b])).map(([ a,
        b ]) => [a, b, d(P[a], P[b])]);
    const one = [];
    ob.verts.forEach((v, j) => one[w[j]] = j);
    for (let k = 0; k < B.n; k += 5) {
        const Q = A.pose(ob, B, k);
        for (const [a, b, r] of el)
            if (d(Q[one[a]], Q[one[b]]) - r > +pr) {
                bad[a] = bad[b] = 1;
            }
    }
    const D = new Float64Array(P.length).fill(1e9), H = [];
    bad.forEach((x, j) => {
        if (x) {
            D[j] = 0;
            H.push(j);
            nb++;
        }
    });
    for (let h = 0; h < H.length; h++) {
        const a = H[h];
        for (const b of N[a]) {
            const e = D[a] + d(P[a], P[b]);
            if (e < D[b] - 1e-6 && e < +za) {
                D[b] = e;
                H.push(b);
            }
        }
    }
    const M = [...D ].map(x => x < +za ? Math.min(1, 1.4 * (1 - x / +za)) : 0);
    let cur = W;
    for (let t = 0; t < +it; t++) {
        const nx = cur.slice();
        for (let a = 0; a < P.length; a++) {
            if (!M[a] || !N[a].length)
                continue;
            const m = new Map();
            let s = 0;
            for (const b of N[a]) {
                const g = 1 / (d(P[a], P[b]) + .05);
                s += g;
                for (const [z, x] of cur[b])
                    m.set(z, (m.get(z) || 0) + x * g);
            }
            const r = new Map();
            for (const [z, x] of m)
                r.set(z, x / s * M[a] * .8);
            for (const [z, x] of cur[a])
                r.set(z, (r.get(z) || 0) + x * (1 - M[a] * .8));
            nx[a] = r;
        }
        cur = nx;
    }
    console.log('zle punkty', nb, 'zmieniane', M.filter(x => x > 0).length);
    ob.verts.forEach((v, j) => {
        if (!M[w[j]])
            return;
        const e = [...cur[w[j]] ].sort((x, y) => y[1] - x[1]).slice(0, 4), s = e.reduce((x, y) => x + y[1], 0);
        v.w = e.map(([ z, x ]) => [z, x * 100 / s]);
    });
    const r = writeObject(ob);
    for (const z of [4, 5, 6, 7])
        res.push(r[z]);
    q += 3;
}
fs.writeFileSync(o, Buffer.concat(res));
