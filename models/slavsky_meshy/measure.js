// node measure.js new.msh : hands (position and direction), soles and height against the original, in the pose of the model and in animations
const fs = require('fs'), A = require('../../tools/anim_lib.js');
const DIR = '../_test_anim/pliki/', B = A.bfr(DIR + 'slavsky.bfr');
const M = [ '../orig_all/slavsky.msh', process.argv[2] ].map(
    f => A.load(f).sort((a, b) => b.verts.length - a.verts.length)[0]);
const sub = (a, b) => a.map((x, k) => x - b[k]), len = a => Math.hypot(...a),
      dot = (a, b) => a.reduce((t, x, k) => t + x * b[k], 0);
const deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b)))) * 180 / Math.PI;
const med = a => a.sort((x, y) => x - y)[a.length >> 1];

// slice of a hand: middle of the bounding box of the vertices between two distances along the arm
const HAND = {
    '0' : [ [ 11.8, 11.9 ], [ 12.88, 12.95 ] ],
    '1' : [ [ 11.7, 12 ], [ 12.8, 13.1 ] ]
};
const box = q => [0, 1, 2].map(k => (Math.min(...q.map(p => p[k])) + Math.max(...q.map(p => p[k]))) / 2);
// the thumb of the new model lies in front of z = -.565 and does not exist in the original
const ring = (o, m, side, z) => {
    const [from, to] = HAND[m][z], r = [];
    o.verts.forEach((v, i) => {
        const x = v.p[0] * side;
        if (x >= from && x <= to && (m === '0' || v.p[2] < -.565))
            r.push(i);
    });
    return r;
};
const R = {};
for (const side of [-1, 1])
    for (const m of [0, 1])
        for (const z of [0, 1])
            R[[ side, m, z ]] = ring(M[m], '' + m, side, z);
const at = (Q, side, m, z) => box(R[[ side, m, z ]].map(i => Q[i]));

const a = fs.readFileSync(DIR + 'slavsky.ani'), an = [];
for (let i = 0, p = 4; i < a.readUInt32LE(0); i++) {
    const l = a.readUInt32LE(p), q = p + 4 + l;
    an.push([ a.toString('latin1', p + 4, q), a.readUInt32LE(q), a.readUInt32LE(q + 4) ]);
    p = q + 16;
    for (let k = a.readUInt32LE(q + 12); k > 0; k--)
        p += 9 + a.readUInt32LE(p);
}
const rest = M.map(o => o.verts.map(v => v.p));
for (const side of [-1, 1]) {
    const c = [ 0, 1 ].map(m => [0, 1].map(z => at(rest[m], side, m, z)));
    console.log(side < 0 ? 'prawa' : 'lewa', 'dlon w pozie modelu, nadgarstek: roznica',
        sub(c[1][0], c[0][0]).map(x => x.toFixed(2)).join(' '),
        '| kostki:', sub(c[1][1], c[0][1]).map(x => x.toFixed(2)).join(' '));
}
const hy = M.map(o => [Math.min(...o.verts.map(v => v.p[1])), Math.max(...o.verts.map(v => v.p[1]))]);
console.log(
    'wysokosc: oryginal', hy[0].map(x => x.toFixed(2)).join('..'), 'nowy', hy[1].map(x => x.toFixed(2)).join('..'));
console.log(
    'animacja        prawa: srodek/kierunek   lewa: srodek/kierunek   najnizszy punkt oryg/nowy (mediana)  najwieksza roznica');
for (const [n, a, b] of an) {
    const D = {'-1' : [ [], [] ], '1' : [ [], [] ]}, lo = [ [], [] ], dl = [];
    for (let k = a; k <= b && k < B.n; k += Math.max(1, Math.floor((b - a) / 12))) {
        const Q = M.map(o => A.poseG(o, B, k));
        const y = Q.map(q => Math.min(...q.map(p => p[1])));
        y.forEach((v, m) => lo[m].push(v));
        dl.push(y[1] - y[0]);
        for (const side of [-1, 1]) {
            const c = [ 0, 1 ].map(m => [0, 1].map(z => at(Q[m], side, m, z)));
            const mid = c.map(([ w, f ]) => w.map((x, j) => (x + f[j]) / 2));
            D[side][0].push(len(sub(mid[1], mid[0])));
            D[side][1].push(deg(sub(c[0][1], c[0][0]), sub(c[1][1], c[1][0])));
        }
    }
    const f = s => (med(D[s][0]).toFixed(2) + ' / ' + med(D[s][1]).toFixed(0) + ' st.').padEnd(16);
    console.log(n.padEnd(15), f(-1), '      ', f(1), '     ', med(lo[0]).toFixed(2), '/', med(lo[1]).toFixed(2), '   ',
        dl.reduce((p, q) => Math.abs(q) > Math.abs(p) ? q : p).toFixed(2));
}
