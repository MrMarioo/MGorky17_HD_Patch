// node measure_bones.js new.msh [MODEL] : per bone of the original, how far the skin of the new model moves away from the motion of the nearest original vertex
const A = require('../../tools/anim_lib.js'), NAME = process.argv[3] || 'specnaz';
const B = A.bfr('../_test_anim/pliki/' + NAME + '.bfr'),
      main = f => A.load(f).sort((a, b) => b.verts.length - a.verts.length)[0];
const o = main('../orig_all/' + NAME + '.msh'), n = main(process.argv[2]);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = o.verts.map(v => n.verts.reduce((m, q, i) => {
    const d = dist(v.p, q.p);
    return d < m[1] ? [ i, d ] : m;
}, [ 0, 1e9 ]));
const R = {}, sum = m => {
    const s = {};
    for (const v of m.verts)
        for (const [b, w] of v.w)
            s[b] = (s[b] || 0) + w / m.verts.length;
    return s;
};
for (let k = 1; k < B.n; k += 9) {
    const P = A.poseG(o, B, k), Q = A.poseG(n, B, k);
    o.verts.forEach((v, i) => {
        // motion of a point at the same place: the remaining distance at rest is subtracted as a vector length
        const e = Math.max(0, dist(P[i], Q[near[i][0]]) - near[i][1]);
        for (const [b, w] of v.w) {
            const r = R[b] ??= {s : 0, w : 0, mx : 0, k : 0};
            r.s += e * w;
            r.w += w;
            if (w > 30 && e > r.mx) {
                r.mx = e;
                r.k = k;
                r.at = v.p;
            }
        }
    });
}
const so = sum(o), sn = sum(n), tot = n.verts.reduce((m, v) => {
    const s = v.w.reduce((t, [, w ]) => t + w, 0);
    return [ Math.min(m[0], s), Math.max(m[1], s) ];
}, [ 1e9, -1e9 ]);
for (const b of Object.keys(R).map(Number).sort((a, c) => a - c))
    console.log('kosc', String(b).padStart(2), 'udzial oryg', so[b].toFixed(1).padStart(4) + '%', 'nowy',
        (sn[b] || 0).toFixed(1).padStart(4) + '%', 'odchylka ruchu srednio', (R[b].s / R[b].w).toFixed(2), 'najwiecej',
        R[b].mx.toFixed(2), 'klatka', R[b].k, R[b].at ? R[b].at.map(x => x.toFixed(1)).join(' ') : '');
console.log('sumy wag', tot.map(x => x.toFixed(3)).join('..'), 'punktow', n.verts.length, 'trojkatow', n.faces.length,
    'wplywow', n.verts.reduce((t, v) => t + v.w.length, 0));
