// node anim_test.js orig.msh new.msh anim.bfr [from] [to] - edge stretch in a real game animation
const A = require('./anim_lib.js'), [ of, nf, bf, a0, a1 ] = process.argv.slice(2), B = A.bfr(bf), F = +(a0 || 0),
      E = +(a1 || B.n - 1), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
for (const [s, f] of [[ 'ORYGINAL', of ], [ 'NOWY', nf ]]) {
    const o = A.load(f).reduce((a, b) => a.verts.length > b.verts.length ? a : b), R = [], pairs = new Map();
    for (let k = F; k <= E; k += 2) {
        const P = A.poseG(o, B, k);
        let mx = 0, n = 0, at;
        for (const t of o.faces)
            for (let e = 0; e < 3; e++) {
                const a = t[e], b = t[(e + 1) % 3], r = d(o.verts[a].p, o.verts[b].p), x = d(P[a], P[b]) - r;
                if (x > 1.5) {
                    n++;
                    const bs = [ a, b ]
                                   .map(i => o.verts[i].w.reduce((m, y) => y[1] > m[1] ? y : m, [ -1, -1 ])[0])
                                   .sort((p, q) => p - q)
                                   .join('-');
                    pairs.set(bs, (pairs.get(bs) || 0) + 1);
                }
                if (x > mx) {
                    mx = x;
                    at = [ a, b ];
                }
            }
        R.push([
            k, mx, n,
            at ? at.map(a => o.verts[a].w.map(q => q[0] + ':' + q[1].toFixed(0)).join('+') + ' @' +
                             o.verts[a].p.map(x => x.toFixed(1)))
                     .join('  |  ')
               : ''
        ]);
    }
    console.log(s, 'max po klatkach:',
        R.filter((_, i) => i % 5 === 0).map(x => x[0] + ':' + x[1].toFixed(1) + '/' + x[2]).join(' '));
    [...R].sort((a, b) => b[1] - a[1]).slice(0, 4).forEach(x => console.log('   ', x[0], x[1].toFixed(1), x[2], x[3]));
    console.log(
        '    pary kosci:', [...pairs ].sort((a, b) => b[1] - a[1]).slice(0, 10).map(x => x.join(':')).join(' '));
}
