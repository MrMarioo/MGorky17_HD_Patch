// node measure.js new.msh [MODEL=specnaz] [WEAPON=riffle] : hands (place, direction, side of the palm), distance of the weapon and soles against the original, at rest and in every animation
const fs = require('fs'), A = require('../../tools/anim_lib.js'), W = require('./attach.js');
const [file, NAME = 'specnaz', GUN = 'riffle'] = process.argv.slice(2), orig = '../orig_all/' + NAME + '.msh',
                                     B = A.bfr('../_test_anim/pliki/' + NAME + '.bfr'),
                                     an = W.anims('../_test_anim/pliki/' + NAME + '.ani'),
                                     PT = W.points(orig).two_hands;
const M = [ orig, file ].map(f => A.load(f).sort((a, b) => b.verts.length - a.verts.length)[0]);
const sub = (a, b) => a.map((x, k) => x - b[k]), len = a => Math.hypot(...a),
      dot = (a, b) => a.reduce((t, x, k) => t + x * b[k], 0),
      deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b)))) * 180 / Math.PI,
      med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], f2 = a => a.map(x => x.toFixed(2)).join(' ');

// surface samples of the hands: [face, weights], kept in slices along the arm
const samples = (o, s, from, to) => {
    const r = [], n = 14;
    for (const f of o.faces) {
        const P = f.map(i => o.verts[i].p);
        if (P.every(p => p[0] * s < from) || P.every(p => p[0] * s > to) || P[0][1] < 9)
            continue;
        for (let u = 0; u <= n; u++)
            for (let v = 0; v <= n - u; v++) {
                const w = [ u / n, v / n, (n - u - v) / n ], x = s * (P[0][0] * w[0] + P[1][0] * w[1] + P[2][0] * w[2]);
                if (x >= from && x <= to)
                    r.push([ f, w ]);
            }
    }
    return r;
};
const at = (Q, [ f, w ]) => [0, 1, 2].map(k => Q[f[0]][k] * w[0] + Q[f[1]][k] * w[1] + Q[f[2]][k] * w[2]);
const mid = L => [0, 1, 2].map(k => {
    let a = 1e9, b = -1e9;
    for (const p of L) {
        a = Math.min(a, p[k]);
        b = Math.max(b, p[k]);
    }
    return (a + b) / 2;
});
const SL = [ [ 12.55, 12.65 ], [ 13, 13.1 ] ], H = {};
for (const s of [-1, 1])
    H[s] = M.map(o => SL.map(([ a, b ]) => samples(o, s, a, b)));
const PALM = {
    '-1' : M.map(o => samples(o, -1, 11.9, 14.5)),
    '1' : M.map(o => samples(o, 1, 11.9, 14.5))
};
const rest = M.map(o => o.verts.map(v => v.p));
// turn of the palm around the arm: main axis of its cross-section, weighted by area
const turn = (o, s) => {
    const V = i => o.verts[i].p, L = samples(o, s, 11.95, 12.85).map(q => {
        const [p, r, t] = q[0].map(V), u = sub(r, p), v = sub(t, p),
                     ar = Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]);
        return [...at(o.verts.map(x => x.p), q), ar ];
    });
    const n = L.reduce((t, p) => t + p[3], 0), c = [ 0, 1, 2 ].map(k => L.reduce((t, p) => t + p[k] * p[3], 0) / n);
    const m = (i, k) => L.reduce((t, p) => t + (p[i] - c[i]) * (p[k] - c[k]) * p[3], 0) / n;
    return Math.atan2(2 * m(1, 2), m(2, 2) - m(1, 1)) / 2 * 180 / Math.PI;
};
for (const s of [-1, 1]) {
    const c = M.map((_, m) => H[s][m].map(L => mid(L.map(q => at(rest[m], q))))),
          y = M.map((_, m) => PALM[s][m].map(q => at(rest[m], q))), pl = M.map(o => turn(o, s)),
          w = M.map((o, m) => [[ 11.9, 12.1 ], [ 12.8, 13 ]].map(
                        ([ p, q ]) => mid(samples(o, s, p, q).map(z => at(rest[m], z))))),
          lim = (L, k) => [L.reduce((t, p) => Math.min(t, p[k]), 99), L.reduce((t, p) => Math.max(t, p[k]), -99)];
    console.log(s < 0 ? 'prawa' : 'lewa ', 'dlon w pozie modelu: przesuniecie przy nadgarstku',
        f2(sub(c[1][0], c[0][0])), '| przy kostkach', f2(sub(c[1][1], c[0][1])), '| kierunek',
        deg(sub(w[0][1], w[0][0]), sub(w[1][1], w[1][0])).toFixed(1),
        'st., obrot przekroju wokol osi reki (nowy razem z kciukiem)', pl.map(x => x.toFixed(1)).join(' -> '),
        'st. | wymiary x y z',
        [ 0, 1, 2 ]
            .map(k => f2(lim(y[0], k)).replace(' ', '..') + ' -> ' + f2(lim(y[1], k)).replace(' ', '..'))
            .join(' ; '));
}
const hy =
    M.map(o => f2([ Math.min(...o.verts.map(v => v.p[1])), Math.max(...o.verts.map(v => v.p[1])) ]).replace(' ', '..'));
console.log('wysokosc: oryginal', hy[0], 'nowy', hy[1]);

const g = W.weapon(GUN, NAME),
      gun =
          g.o.flatMap(o => o.faces.map(f => [0, 1, 2].map(k => f.reduce((t, i) => t + o.verts[i].p[k], 0) / 3 * g.k)));
const near = (L, G) => {
    let b = 1e9;
    for (const p of L)
        for (const q of G)
            b = Math.min(b, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
    return Math.sqrt(b);
};
const thin = (L, n) => L.filter((_, i) => i % Math.max(1, Math.floor(L.length / n)) === 0);
for (const s of [-1, 1])
    PALM[s] = PALM[s].map(L => thin(L, 250));
console.log(
    'animacja        dlon prawa/lewa: srodek   odstep karabinu prawa, lewa (oryg->nowy)   najnizszy punkt oryg/nowy (mediana)  najwieksza roznica');
for (const [n, a, b] of an) {
    const D = {'-1' : [], '1' : []}, lo = [ [], [] ], dl = [], N = {'-1' : [ [], [] ], '1' : [ [], [] ]};
    for (let k = a; k <= b && k < B.n; k += Math.max(1, Math.floor((b - a) / 8))) {
        const Q = M.map(o => A.poseG(o, B, k)), y = Q.map(q => q.reduce((t, p) => Math.min(t, p[1]), 1e9));
        y.forEach((v, m) => lo[m].push(v));
        dl.push(y[1] - y[0]);
        const fr = n.startsWith('g_') ? W.frame(PT, B, k) : null,
              G = fr ? thin(gun, 1500).map(p => W.place(fr, p)) : null;
        for (const s of [-1, 1]) {
            const c = M.map((_, m) => H[s][m].map(L => mid(L.map(q => at(Q[m], q)))));
            D[s].push(len([ 0, 1, 2 ].map(k => (c[1][0][k] + c[1][1][k] - c[0][0][k] - c[0][1][k]) / 2)));
            if (G)
                M.forEach((_, m) => N[s][m].push(near(PALM[s][m].map(q => at(Q[m], q)), G)));
        }
    }
    const h = s => N[s][0].length ? med(N[s][0]).toFixed(2) + '->' + med(N[s][1]).toFixed(2) : '-';
    console.log(n.padEnd(13), med(D[-1]).toFixed(2), '/', med(D[1]).toFixed(2), '  ', h(-1).padEnd(12), h(1).padEnd(12),
        '  ', med(lo[0]).toFixed(2), '/', med(lo[1]).toFixed(2), '  ',
        dl.reduce((p, q) => Math.abs(q) > Math.abs(p) ? q : p).toFixed(2));
}
