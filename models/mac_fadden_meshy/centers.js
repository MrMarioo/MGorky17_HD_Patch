// node centers.js model.obj Y0 Y1 STEP MIN [DIGITS] : centre and size (x z | w x d) of every loop of horizontal cuts
const fs = require('fs');
const [f, y0, y1, st, min, dig = '2'] = process.argv.slice(2), V = [], F = [];
for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    const w = l.split(' ');
    if (w[0] === 'v')
        V.push([ +w[1], +w[2], +w[3] ]);
    else if (w[0] === 'f')
        F.push(w.slice(1, 4).map(x => parseInt(x) - 1));
}
for (let y = +y0; y > +y1; y -= +st) {
    const next = new Map(), pts = new Map(), key = p => p.map(x => x.toFixed(6)).join();
    const link = (a, b) => {
        for (const [p, q] of [[ a, b ], [ b, a ]]) {
            const k = key(p);
            pts.set(k, p);
            (next.get(k) || next.set(k, []).get(k)).push(key(q));
        }
    };
    for (const t of F) {
        const P = t.map(i => V[i]), q = [];
        for (let e = 0; e < 3; e++) {
            let a = P[e], b = P[(e + 1) % 3];
            if ((a[1] < y) === (b[1] < y))
                continue;
            if (a[1] > b[1])
                [a, b] = [ b, a ];
            const k = (y - a[1]) / (b[1] - a[1]);
            q.push([ a[0] + (b[0] - a[0]) * k, a[2] + (b[2] - a[2]) * k ]);
        }
        if (q.length === 2)
            link(q[0], q[1]);
    }
    const seen = new Set(), out = [];
    for (const k of next.keys()) {
        if (seen.has(k))
            continue;
        const todo = [ k ], l = [];
        seen.add(k);
        while (todo.length) {
            const c = todo.pop();
            l.push(pts.get(c));
            for (const n of next.get(c))
                if (!seen.has(n)) {
                    seen.add(n);
                    todo.push(n);
                }
        }
        const r = [ 0, 1 ].map(i => [Math.min(...l.map(p => p[i])), Math.max(...l.map(p => p[i]))]);
        if (Math.max(...r.map(q => q[1] - q[0])) > +min)
            out.push([
                r[0][0], `(${r.map(q => ((q[0] + q[1]) / 2).toFixed(dig)).join(' ')} | ${
                             r.map(q => (q[1] - q[0]).toFixed(dig)).join('x')})`
            ]);
    }
    console.log(y.toFixed(dig), out.sort((a, b) => a[0] - b[0]).map(x => x[1]).join(' '));
}
