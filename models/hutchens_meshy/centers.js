// node centers.js model.obj|model.msh [FROM TO STEP [MIN]] : centre and size of every loop of horizontal cuts, used to read the joints off the model
const fs = require('fs'), A = require('../../tools/anim_lib.js');
const [file, from = '.92', to = '-.95', step = '.04', least = '.025'] = process.argv.slice(2);
const V = [], F = [];
if (file.endsWith('.msh')) {
    const o = A.load(file).pop();
    o.verts.forEach(v => V.push(v.p));
    F.push(...o.faces);
} else
    for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
        const w = l.split(' ');
        if (w[0] === 'v')
            V.push([ +w[1], +w[2], +w[3] ]);
        else if (w[0] === 'f')
            F.push(w.slice(1, 4).map(x => parseInt(x) - 1));
    }
for (let y = +from; y > +to; y -= +step) {
    const next = new Map(), key = p => p.map(x => x.toFixed(6)).join(), pts = new Map();
    const link = (a, b) => {
        for (const [p, q] of [[ a, b ], [ b, a ]]) {
            const k = key(p);
            pts.set(k, p);
            (next.get(k) || next.set(k, []).get(k)).push(key(q));
        }
    };
    for (const f of F) {
        const P = f.map(i => V[i]), q = [];
        for (let e = 0; e < 3; e++) {
            let a = P[e], b = P[(e + 1) % 3];
            if ((a[1] < y) === (b[1] < y))
                continue;
            if (a[1] > b[1])
                [a, b] = [ b, a ];
            const t = (y - a[1]) / (b[1] - a[1]);
            q.push([ a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t ]);
        }
        if (q.length === 2)
            link(q[0], q[1]);
    }
    const seen = new Set(), out = [];
    for (const k of next.keys()) {
        if (seen.has(k))
            continue;
        const st = [ k ], l = [];
        seen.add(k);
        while (st.length) {
            const c = st.pop();
            l.push(pts.get(c));
            for (const n of next.get(c))
                if (!seen.has(n)) {
                    seen.add(n);
                    st.push(n);
                }
        }
        const r = [ 0, 1 ].map(i => [Math.min(...l.map(p => p[i])), Math.max(...l.map(p => p[i]))]);
        if (r[0][1] - r[0][0] > +least)
            out.push(`(${r.map(q => ((q[0] + q[1]) / 2).toFixed(3)).join(' ')} | ${
                r.map(q => (q[1] - q[0]).toFixed(3)).join('x')})`);
    }
    console.log(y.toFixed(2), out.join(' '));
}
