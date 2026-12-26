// node measure.js [model.msh] : bones, height, soles, barrel end, hose ends and the skipped bone 7 against the original in all frames
const A = require('../../tools/anim_lib.js'), B = A.bfr('../_test_anim/pliki/sister.bfr'),
      O = A.load('../orig/sister.msh')[0], N = A.load(process.argv[2] || '_z_cap.msh')[0];
const ANIM = {
    walk : [ 1, 30 ],
    unik : [ 31, 80 ],
    turn : [ 81, 120 ],
    idle : [ 121, 179 ],
    death : [ 180, 226 ],
    atak : [ 227, 387 ],
    amb1 : [ 388, 562 ],
    amb2 : [ 563, 681 ],
    hit : [ 682, 716 ]
};
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), f2 = x => x.toFixed(2);
const share = (v, b) => v.w.reduce((s, [ j, w ]) => s + (j === b ? w : 0), 0);
const bones = o => [...new Set(o.verts.flatMap(v => v.w.map(q => q[0])))].sort((a, b) => a - b);
const list = bones(N);
console.log('bones', bones(O).length, '->', list.length, '| missing', bones(O).filter(b => !list.includes(b)).join());
console.log('triangles', O.faces.length, '->', N.faces.length,
    '| weight sums other than 100:', N.verts.filter(v => v.w.reduce((s, q) => s + q[1], 0) !== 100).length);
const range = (P, k) => [P.reduce((m, p) => Math.min(m, p[k]), 1e9), P.reduce((m, p) => Math.max(m, p[k]), -1e9)];
for (let k = 0; k < 3; k++)
    console.log('xyz'[k], [ O, N ].map(o => range(o.verts.map(v => v.p), k).map(f2).join(' .. ')).join('  ->  '));
// middle of the front rim of the weapon, all of it sits on bone 19
const rim = o => {
    const I = o.verts.map((v, i) => i).filter(i => share(o.verts[i], 19) === 100),
          S = JSON.parse(require('fs').readFileSync('bron_uklad.json')), z = S.z || [ 0, 0, 1 ],
          h = i => z.reduce((s, x, k) => s + x * o.verts[i].p[k], 0), top = I.reduce((m, i) => Math.max(m, h(i)), -1e9),
          J = I.filter(i => h(i) > top - .5);
    return P => [0, 1, 2].map(k => {
        const r = J.reduce(([ a, b ], i) => [Math.min(a, P[i][k]), Math.max(b, P[i][k])], [ 1e9, -1e9 ]);
        return (r[0] + r[1]) / 2;
    });
};
const soles = o => [[ 0, 1 ], [ 2, 3 ]].map(L => {
    const I = o.verts.map((v, i) => i).filter(i => L.some(b => share(o.verts[i], b) > 50));
    return P => I.reduce((m, i) => Math.min(m, P[i][1]), 1e9);
});
const ro = rim(O), rn = rim(N), so = soles(O), sn = soles(N);
console.log('barrel end in the model pose', ro(O.verts.map(v => v.p)).map(f2).join(), '->',
    rn(N.verts.map(v => v.p)).map(f2).join());
for (const [name, [ a, b ]] of Object.entries(ANIM)) {
    let barrel = 0, foot = 0, low = [ 1e9, 1e9 ], at = 0;
    for (let k = a; k <= b; k++) {
        const P = A.poseG(O, B, k), Q = A.poseG(N, B, k), d = dist(ro(P), rn(Q));
        barrel = Math.max(barrel, d);
        [0, 1].forEach(i => {
            const e = Math.abs(so[i](P) - sn[i](Q));
            if (e > foot) {
                foot = e;
                at = k;
            }
        });
        low = [ Math.min(low[0], range(P, 1)[0]), Math.min(low[1], range(Q, 1)[0]) ];
    }
    console.log(name.padEnd(6), 'barrel end off by at most', f2(barrel), '| soles', f2(foot), 'frame', at,
        '| lowest point', low.map(f2).join(' -> '));
}
// largest distance between the last ring of a hose and the closest point of the weapon
const gap = (o, hose) => {
    const pick = (b, least) => o.verts.map((v, i) => i).filter(i => share(o.verts[i], b) > least), I = pick(hose, 95),
          W = pick(19, 99.9);
    let worst = 0;
    for (let k = 0; k < B.n; k += 6) {
        const P = A.poseG(o, B, k);
        let near = 1e9;
        for (const i of I)
            for (const j of W)
                near = Math.min(near, dist(P[i], P[j]));
        worst = Math.max(worst, near);
    }
    return f2(worst);
};
for (const hose of [13, 18])
    console.log('hose bone', hose, 'to the weapon, at most', gap(O, hose), '->', gap(N, hose));
// how far each skipped bone moves the original points away from its neighbour
const turn = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[3 + i] * p[1] + m[6 + i] * p[2] + m[9 + i]);
const V7 = O.verts.filter(v => share(v, 7) > 0), D = [];
for (let k = 0; k < B.n; k++)
    for (const v of V7)
        D.push(dist(turn(B.mat(k, 7), v.p), turn(B.mat(k, 8), v.p)));
const part = V7[0] ? share(V7[0], 7) / 100 : 0;
console.log('bone 7:', V7.length, 'points, weights', V7.map(v => share(v, 7)).join(), '| against bone 8 mean',
    f2(D.reduce((a, b) => a + b, 0) / D.length), 'max', f2(Math.max(...D)), '| times its weight: max',
    f2(Math.max(...D) * part));
