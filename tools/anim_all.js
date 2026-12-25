const fs = require('fs'), A = require('./anim_lib.js');
const f = process.argv[2], n = f.replace(/\.msh$/i, '');
const L = fs.readdirSync('pliki'), bf = L.find(x => x.toLowerCase() === (n + '.bfr').toLowerCase()),
      af = L.find(x => x.toLowerCase() === (n + '.ani').toLowerCase());
if (!bf) {
    console.log(f, 'BRAK ruchu');
    process.exit();
}
const B = A.bfr('pliki/' + bf), a = fs.readFileSync('pliki/' + af), an = [];
{
    let p = 4;
    const c = a.readUInt32LE(0);
    for (let i = 0; i < c; i++) {
        const l = a.readUInt32LE(p);
        p += 4;
        const nm = a.toString('latin1', p, p + l);
        p += l;
        const s = a.readUInt32LE(p), e = a.readUInt32LE(p + 4);
        p += 12;
        const k = a.readUInt32LE(p);
        p += 4;
        for (let j = 0; j < k; j++) {
            const m = a.readUInt32LE(p);
            p += 4 + m + 5;
        }
        an.push([ nm, s, e ]);
    }
}
const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const R = {};
for (const [s, p] of [[ 'o', '../orig_all/' + f ], [ 'n', (process.argv[3] || '../raw_all/gfx_3d/' + f) ]]) {
    const O = A.load(p);
    let lo = 1e9, hi = -1e9;
    O.forEach(o => o.verts.forEach(v => {
        lo = Math.min(lo, v.p[1]);
        hi = Math.max(hi, v.p[1]);
    }));
    const U = (R.U ??= (hi - lo) / 30);
    R[s] = {};
    const pre = O.map(o => {
        const s = new Set(), E = [];
        const dom = i => o.verts[i].w.length ? o.verts[i].w.reduce((m, y) => y[1] > m[1] ? y : m)[0] : -1;
        for (const t of o.faces)
            for (let e = 0; e < 3; e++) {
                const a = t[e], b = t[(e + 1) % 3], k = a < b ? a * 1e6 + b : b * 1e6 + a;
                if (a === b || s.has(k))
                    continue;
                s.add(k);
                E.push([ a, b, d(o.verts[a].p, o.verts[b].p) ]);
            }
        return {o, E, dom};
    });
    for (const [nm, s0, e0] of an) {
        const len = e0 - s0 + 1, st = Math.max(1, Math.floor(len / (+process.env.N || 14)));
        let best = {mx : 0, n : 0};
        for (let k = s0; k <= e0 && k < B.n; k += st)
            pre.forEach(({o, E, dom}, q) => {
                const P = A.poseG(o, B, k);
                let mx = 0, c = 0, at;
                const pr = {};
                for (const [a, b, r] of E) {
                    const x = (d(P[a], P[b]) - r) / U;
                    if (x > 1.5) {
                        c++;
                        const z = [ dom(a), dom(b) ].sort((p, q) => p - q).join('-');
                        pr[z] = (pr[z] || 0) + 1;
                    }
                    if (x > mx) {
                        mx = x;
                        at = [ a, b ];
                    }
                }
                if (mx > best.mx)
                    best = {
                        mx,
                        n : c,
                        k,
                        q,
                        pr,
                        at : at.map(i => o.verts[i].p.map(x => x.toFixed(1)).join(' ')).join(' | ')
                    };
            });
        R[s][nm] = best;
    }
}
console.log('##', f, 'kosci', B.nb, 'klatek', B.n);
for (const [nm] of an) {
    const o = R.o[nm], n = R.n[nm];
    const bad = n.mx > 2 && n.mx > o.mx * 1.0;
    console.log(bad ? ' !!' : '   ', nm.padEnd(14), 'oryg', o.mx.toFixed(1) + '/' + o.n, ' nowy',
        n.mx.toFixed(1) + '/' + n.n,
        bad ? `klatka ${n.k} obiekt ${n.q} ${JSON.stringify(n.pr).slice(0, 120)} [${n.at}]` : '');
}
