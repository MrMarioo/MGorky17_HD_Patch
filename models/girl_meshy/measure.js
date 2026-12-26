// node measure.js new.msh : hands, feet, head, hem and height of the new model against the original in all frames, weight sums
const A = require('../../tools/anim_lib.js'), file = process.argv[2];
const B = A.bfr('../_test_anim/pliki/girl.bfr'), O = A.load('../orig_all/girl.msh')[0], N = A.load(file)[0];
const PARTS = {
    'left hand' : [ 30 ],
    'right hand' : [ 26 ],
    'left foot' : [ 2 ],
    'right foot' : [ 5 ],
    head : [ 18 ],
    'left tail' : [ 20 ],
    'right tail' : [ 22 ]
};
const main = v => v.w.reduce((a, b) => b[1] > a[1] ? b : a)[0];
const box = (V, l) => l.reduce((r, i) => r.map((x, k) => k < 3 ? Math.min(x, V[i][k]) : Math.max(x, V[i][k - 3])),
    [ 1e9, 1e9, 1e9, -1e9, -1e9, -1e9 ]);
const centre = b => [0, 1, 2].map(k => (b[k] + b[k + 3]) / 2),
      dist = (a, b) => Math.hypot(...a.map((x, k) => x - b[k]));
const pick = (o, l) => o.verts.map((v, i) => i).filter(i => l.includes(main(o.verts[i])));
const all = o => o.verts.map((v, i) => i), fix = x => x.toFixed(2);
const rest = o => o.verts.map(v => v.p);
console.log(
    'rest box original', box(rest(O), all(O)).map(fix).join(' '), '| new', box(rest(N), all(N)).map(fix).join(' '));
for (const [name, l] of Object.entries(PARTS)) {
    const a = box(rest(O), pick(O, l)), b = box(rest(N), pick(N, l));
    console.log(name.padEnd(11), 'original', a.map(fix).join(' '), '| new', b.map(fix).join(' '));
}
const lowest = (o, side) => pick(o, side > 0 ? PARTS['left hand'] : PARTS['right hand'])
                                .reduce((a, b) => o.verts[b].p[1] < o.verts[a].p[1] ? b : a),
      TIPS = [ 1, -1 ].map(side => [lowest(O, side), lowest(N, side)]);
for (const [name, from, to] of [[ 'walk', 1, 30 ], [ 'idle', 31, 80 ], [ 'cry', 81, 179 ]]) {
    const worst = {}, low = [ 1e9, 1e9 ], sole = [ 0, 0 ], tips = [ 0, 0 ];
    for (let k = from; k <= to; k++) {
        const a = A.poseG(O, B, k), b = A.poseG(N, B, k), ya = box(a, all(O))[1], yb = box(b, all(N))[1];
        TIPS.forEach(([ i, j ], s) => tips[s] = Math.max(tips[s], dist(a[i], b[j])));
        low[0] = Math.min(low[0], ya);
        low[1] = Math.min(low[1], yb);
        if (Math.abs(yb - ya) > Math.abs(sole[0]))
            sole[0] = yb - ya, sole[1] = k;
        for (const [part, l] of Object.entries(PARTS)) {
            const d = dist(centre(box(a, pick(O, l))), centre(box(b, pick(N, l))));
            if (!(worst[part]?.[0] > d))
                worst[part] = [ d, k ];
        }
    }
    console.log(name.padEnd(6), 'lowest point', low.map(fix).join(' / '), 'largest difference', fix(sole[0]), 'frame',
        sole[1], '| centres',
        Object.entries(worst).map(([ p, [ d, k ] ]) => p + ' ' + fix(d) + ' (' + k + ')').join(', '), '| fingertips',
        tips.map(fix).join(' '));
}
// the hem: every point of it in the original against the outermost point of the new hem in the same direction
const around = p => Math.atan2(p[0] + 16.7, p[2] + 9.4), hem = o => pick(o, [ 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 ]);
const PAIRS = hem(O).filter(i => O.verts[i].p[1] < .3).map(i => {
    const p = O.verts[i].p;
    const near = hem(N).filter(j => Math.abs(N.verts[j].p[1] - p[1]) < .7).reduce((m, j) => {
        const q = N.verts[j].p,
              d = Math.abs(Math.sin((around(q) - around(p)) / 2)) * 8 - Math.hypot(q[0] + 16.7, q[2] + 9.4) * .3;
        return d < m[1] ? [ j, d ] : m;
    }, [ -1, 1e9 ]);
    return [ i, near[0] ];
});
for (const [name, from, to] of [[ 'walk', 1, 30 ], [ 'idle', 31, 80 ], [ 'cry', 81, 179 ]]) {
    let far = [ 0 ], path = [ 0 ];
    for (let k = from; k <= to; k++) {
        const a = A.poseG(O, B, k), b = A.poseG(N, B, k);
        for (const [i, j] of PAIRS) {
            const d = dist(a[i], b[j]),
                  e = dist(a[i].map((x, q) => x - O.verts[i].p[q]), b[j].map((x, q) => x - N.verts[j].p[q]));
            if (d > far[0])
                far = [ d, k, main(O.verts[i]) ];
            if (e > path[0])
                path = [ e, k, main(O.verts[i]) ];
        }
    }
    console.log(name.padEnd(6), 'hem: distance to the original', fix(far[0]), 'frame', far[1], 'bone', far[2],
        '| difference of movement', fix(path[0]), 'frame', path[1], 'bone', path[2]);
}
// the game welds vertices at the same place on load, so their weights have to agree
const spots = new Map();
let clash = 0;
N.verts.forEach(v => {
    const k = v.p.join(), w = v.w.map(x => x.join(':')).sort().join();
    if (spots.has(k) && spots.get(k) !== w)
        clash++;
    spots.set(k, spots.get(k) ?? w);
});
console.log('vertices at one place with different weights', clash);
const used = o => new Set(o.verts.flatMap(v => v.w.map(w => w[0]))), n = used(N);
console.log('triangles', O.faces.length, '->', N.faces.length, '| bones missing',
    [...used(O) ].filter(b => !n.has(b)).join(' '), '| bad sums',
    N.verts.filter(v => Math.abs(v.w.reduce((s, w) => s + w[1], 0) - 100) > .01).length, '| influences',
    N.verts.reduce((s, v) => s + v.w.length, 0));
