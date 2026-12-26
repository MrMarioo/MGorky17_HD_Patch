// node measure.js [model.msh] : weights and bones, hands against the original in the frame of the weapon, soles, hem of the dress against the thighs, hair against the back, over all animation frames
const A = require('../../tools/anim_lib.js'), W0 = require('./attach.js');
const file = process.argv[2] || '_z_cap.msh', ORIG = '../orig_all/hutchens.msh';
const N = A.load(file).at(-1), O = A.load(ORIG).at(-1), B = A.bfr('../_test_anim/pliki/hutchens.bfr');
const f2 = x => x.toFixed(2), sub = (a, b) => a.map((x, i) => x - b[i]), len = v => Math.hypot(...v);
const mean = l => [0, 1, 2].map(c => l.reduce((s, p) => s + p[c], 0) / l.length);
const at = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[3 + i] * p[1] + m[6 + i] * p[2] + m[9 + i]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sums = N.verts.map(v => v.w.reduce((s, w) => s + w[1], 0)),
      bones = o => new Set(o.verts.flatMap(v => v.w.map(w => w[0])));
const lost = [...new Set(A.load(ORIG).flatMap(o => [...bones(o)])) ].filter(b => !bones(N).has(b));
console.log('sumy wag', f2(Math.min(...sums)), f2(Math.max(...sums)), ' zgubione kosci:', lost.join(' ') || 'brak',
    ' obiekty', A.load(file).length);

const HAND = {
    L : [ 11, 12 ],
    R : [ 18, 19, 20 ]
};
const inHand = (o, k) =>
    o.verts.map((v, i) => i)
        .filter(i => o.verts[i].w.reduce((s, w) => s + (HAND[k].includes(w[0]) ? w[1] : 0), 0) > 50);
const spots = k => ({o : inHand(O, k), n : inHand(N, k)});
const box =
    (o, l) => [0, 1, 2].map(c => [Math.min(...l.map(i => o.verts[i].p[c])), Math.max(...l.map(i => o.verts[i].p[c]))]);
for (const k of 'LR') {
    const s = spots(k), a = box(O, s.o), b = box(N, s.n);
    console.log('dlon', k, 'oryg', a.map(x => x.map(f2).join('..')).join('  '), '| nowa',
        b.map(x => x.map(f2).join('..')).join('  '));
}
const PT = W0.points(ORIG);
const near = (o, l, V, p) => Math.min(...l.map(i => len(sub(V[i], p))));
const REST = {
    o : O.verts.map(v => v.p),
    n : N.verts.map(v => v.p)
};
const ANIM = {
    pistol : [ 1860, 1936 ],
    axe : [ 2709, 2762 ],
    baseball : [ 108, 188 ],
    knife_throw : [ 1261, 1311 ],
    szabla : [ 2392, 2441 ],
    grenade : [ 812, 914 ],
    walk : [ 2763, 2790 ],
    death : [ 448, 494 ],
    crouch : [ 365, 447 ],
    kladka : [ 1209, 1260 ]
};
const R = spots('R'), L = spots('L'), grip = m => (Array.isArray(PT.one_hand) ? PT.one_hand : PT.one_hand.at);
const soles = (o, side) =>
    o.verts.map((v, i) => i).filter(i => o.verts[i].p[1] < .5 && Math.sign(o.verts[i].p[0]) === side);
const F = {
    o : [ soles(O, 1), soles(O, -1) ],
    n : [ soles(N, 1), soles(N, -1) ]
};

// dress: cloth above the hem, thighs just below it
const cloth = N.verts.map(v => v.p[1] > 10.6 && v.p[1] < 12.6 && Math.abs(v.p[0]) < 2.75);
const EDGE = new Map(), key = v => v.p.map(x => x.toFixed(4)).join();
for (const f of N.faces)
    for (let k = 0; k < 3; k++) {
        const e = [ f[k], f[(k + 1) % 3] ];
        if (e.every(i => cloth[i]))
            EDGE.set(e.map(i => key(N.verts[i])).sort().join('|'), e);
    }
const edges = [...EDGE.values() ].filter(([ a, b ]) => len(sub(REST.n[a], REST.n[b])) > .12);
const hair = N.verts.map((v, i) => i).filter(i => REST.n[i][2] < -2.2 && REST.n[i][1] > 18.3 && REST.n[i][1] < 21),
      back = N.verts.map((v, i) => i)
                 .filter(i => REST.n[i][1] > 17 && REST.n[i][1] < 21 && REST.n[i][2] < -1.2 && REST.n[i][2] > -2.2 &&
                              Math.abs(REST.n[i][0]) < 1.8);
const gap = V => Math.min(...hair.filter((_, k) => !(k % 4)).map(i => {
    const p = V[i];
    let d = 1e9, q = null;
    for (const j of back) {
        const e = len(sub(V[j], p));
        if (e < d)
            d = e, q = V[j];
    }
    return d;
}));
console.log('odstep wlosow od plecow w spoczynku (najmniejszy)', f2(gap(REST.n)));
for (const [name, [ a, b ]] of Object.entries(ANIM)) {
    let hR = 0, hL = 0, low = [ 9, 9 ], stretch = 0, gO = 0, gN = 0, g = 9, count = 0;
    for (let k = a; k <= b; k += 3) {
        const Vo = A.poseG(O, B, k), Vn = A.poseG(N, B, k), m = (V, l) => mean(l.map(i => V[i]));
        hR = Math.max(hR, len(sub(m(Vo, R.o), m(Vn, R.n))));
        hL = Math.max(hL, len(sub(m(Vo, L.o), m(Vn, L.n))));
        low =
            [ Math.min(low[0], ...F.o.flat().map(i => Vo[i][1])), Math.min(low[1], ...F.n.flat().map(i => Vn[i][1])) ];
        for (const [i, j] of edges)
            stretch = Math.max(stretch, len(sub(Vn[i], Vn[j])) / len(sub(REST.n[i], REST.n[j])));
        if (Array.isArray(PT.one_hand?.at || PT.one_hand)) {
            const p = at(B.mat(k, 19), grip());
            gO += near(O, R.o, Vo, p);
            gN += near(N, R.n, Vn, p);
        }
        g = Math.min(g, gap(Vn));
        count++;
    }
    console.log(name.padEnd(12), 'srodek dloni P', f2(hR), 'L', f2(hL), ' najnizsza podeszwa oryg', f2(low[0]), 'nowa',
        f2(low[1]), ' brzeg sukienki rozciagniety x', f2(stretch), ' uchwyt do dloni oryg', f2(gO / count), 'nowa',
        f2(gN / count), ' wlosy-plecy', f2(g));
}
