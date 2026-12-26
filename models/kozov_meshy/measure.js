// node measure.js new.msh [anim,...] : closed surfaces, weights and bones of the model, then hands, soles and height against the original in the animations
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {defects} = require('./mesh.js');
const DIR = '../_test_anim/pliki/', B = A.bfr(DIR + 'kozov.bfr'),
      L = [ '../orig_all/kozov.msh', process.argv[2] ].map(A.load), M = L.map(o => o[6]), N = L[1];
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a.reduce((t, x, k) => t + x * b[k], 0),
      len = a => Math.sqrt(dot(a, a)),
      cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      deg = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / len(a) / len(b)))) * 180 / Math.PI,
      median = a => a.slice().sort((x, y) => x - y)[a.length >> 1];

const keys = N.map(o => new Set(o.verts.map(A.key))), id = new Map();
const faces = o => o.faces
                       .map(f => f.map(i => {
                           const k = A.key(o.verts[i]);
                           if (!id.has(k))
                               id.set(k, id.size);
                           return [ id.get(k) ];
                       }))
                       .filter(([ a, b, c ]) => a[0] !== b[0] && b[0] !== c[0] && a[0] !== c[0]);
console.log('trojkaty', N.map(o => o.faces.length).join(' '), 'razem', N.reduce((t, o) => t + o.faces.length, 0),
    '| punkty', N.map(o => o.verts.length).join(' '), '| wplywy',
    N.map(o => o.verts.reduce((t, v) => t + v.w.length, 0)).join(' '));
for (const [n, F] of [[ 'cialo z kolnierzem', faces(N[6]).concat(faces(N[1])) ],
         ...[2, 3, 4, 5].map(k => ['obiekt ' + k, faces(N[k])])]) {
    const {open, multi} = defects(F);
    console.log(n, 'krawedzie otwarte', open, 'wielokrotne', multi);
}
let worst = 0, clash = 0;
N.forEach(o => {
    const seen = new Map();
    for (const v of o.verts) {
        worst = Math.max(worst, Math.abs(100 - v.w.reduce((t, w) => t + w[1], 0)));
        const k = A.key(v),
              s = JSON.stringify(v.w.map(([ b, w ]) => [b, Math.round(w * 10)]).sort((x, y) => x[0] - y[0]));
        if (seen.has(k) && seen.get(k) !== s)
            clash++;
        seen.set(k, s);
    }
});
console.log('najwieksze odchylenie sumy wag od 100:', worst.toExponential(1),
    '| punkty w tym samym miejscu z innymi wagami:', clash);
const shared = [];
for (let i = 0; i < 7; i++)
    for (let k = i + 1; k < 7; k++) {
        const n = [...keys[i] ].filter(x => keys[k].has(x)).length;
        if (n)
            shared.push(`${i}-${k}: ${n}`);
    }
console.log('wspolne punkty miedzy obiektami:', shared.join(', ') || 'brak');
const used = L.map(l => {
    const m = {};
    l.forEach(o => o.verts.forEach(v => v.w.forEach(([ b, w ]) => m[b] = Math.max(m[b] || 0, w))));
    return m;
});
console.log('kosci oryginalu bez punktow w nowym:', Object.keys(used[0]).filter(b => !used[1][b]).join() || 'brak',
    '| najwieksza waga w nowym ponizej 25:',
    Object.entries(used[1])
            .filter(e => e[1] < 25)
            .map(e => e[0] + ' (' + e[1].toFixed(0) + ', oryginal ' + (used[0][e[0]] || 0).toFixed(0) + ')')
            .join(', ') ||
        'brak');

// two slices across a hand: wrist and knuckles; the thumb of the new model (z > -.6) does not exist in the original
const SLICE = [ [ [ 11.78, 11.88 ], [ 12.86, 12.96 ] ], [ [ 11.7, 12 ], [ 12.78, 13.08 ] ] ];
const hand = (m, side) =>
    SLICE[m].map(([ a, b ]) => M[m].verts.flatMap(
                     ({p}, i) => p[0] * side >= a && p[0] * side <= b && p[1] > 18 && (!m || p[2] < -.6) ? [ i ] : []));
const H = [ -1, 1 ].map(s => [0, 1].map(m => hand(m, s)));
const pose = (Q, [ w, f ], m) => {
    const mid = q => [0, 1, 2].map(
        k => (q.reduce((t, i) => Math.min(t, Q[i][k]), 1e9) + q.reduce((t, i) => Math.max(t, Q[i][k]), -1e9)) / 2);
    const mean = q => [0, 1, 2].map(k => q.reduce((t, i) => t + Q[i][k], 0) / q.length);
    const z = median(f.map(i => M[m].verts[i].p[2])), a = mid(w), b = mid(f), along = sub(b, a),
          across = sub(mean(f.filter(i => M[m].verts[i].p[2] > z)), mean(f.filter(i => M[m].verts[i].p[2] < z)));
    return {at : a.map((x, k) => (x + b[k]) / 2), along, palm : cross(along, across)};
};
const rest = M.map(o => o.verts.map(v => v.p));
['prawa', 'lewa'].forEach((n, s) => {
    const [o, w] = [ 0, 1 ].map(m => pose(rest[m], H[s][m], m));
    console.log(n, 'dlon w pozie modelu: przesuniecie', sub(w.at, o.at).map(x => x.toFixed(2)).join(' '), 'kierunek',
        deg(o.along, w.along).toFixed(0), 'st., wnetrze', deg(o.palm, w.palm).toFixed(0), 'st.');
});
const top = L.map(l => l[6].verts.reduce((t, v) => Math.max(t, v.p[1]), 0)),
      low = L.map(l => l[6].verts.reduce((t, v) => Math.min(t, v.p[1]), 9));
console.log(
    'wysokosc ciala: oryginal', low[0].toFixed(2), top[0].toFixed(2), 'nowy', low[1].toFixed(2), top[1].toFixed(2));

const a = fs.readFileSync(DIR + 'kozov.ani'), an = [], want = process.argv[3] && process.argv[3].split(',');
for (let i = 0, p = 4; i < a.readUInt32LE(0); i++) {
    const l = a.readUInt32LE(p), q = p + 4 + l;
    an.push([ a.toString('latin1', p + 4, q), a.readUInt32LE(q), a.readUInt32LE(q + 4) ]);
    p = q + 16;
    for (let k = a.readUInt32LE(q + 12); k > 0; k--)
        p += 9 + a.readUInt32LE(p);
}
console.log(
    'animacja         prawa: srodek/kierunek/wnetrze   lewa                        najnizszy punkt oryg/nowy   najwieksza roznica');
for (const [n, from, to] of an) {
    if (want && !want.includes(n))
        continue;
    const D = [ [ [], [], [] ], [ [], [], [] ] ], lo = [ [], [] ], diff = [];
    for (let k = from; k <= to && k < B.n; k += Math.max(1, Math.floor((to - from) / 10))) {
        const Q = M.map(o => A.poseG(o, B, k)), y = Q.map(q => q.reduce((t, p) => Math.min(t, p[1]), 1e9));
        y.forEach((v, m) => lo[m].push(v));
        diff.push(y[1] - y[0]);
        for (const s of [0, 1]) {
            const [o, w] = [ 0, 1 ].map(m => pose(Q[m], H[s][m], m));
            D[s][0].push(len(sub(w.at, o.at)));
            D[s][1].push(deg(o.along, w.along));
            D[s][2].push(deg(o.palm, w.palm));
        }
    }
    const f = s => `${median(D[s][0]).toFixed(2)} (do ${Math.max(...D[s][0]).toFixed(2)}) / ${
        median(D[s][1]).toFixed(0)} / ${median(D[s][2]).toFixed(0)} st.`
                       .padEnd(30);
    console.log(n.padEnd(16), f(0), f(1), median(lo[0]).toFixed(2), '/', median(lo[1]).toFixed(2), '  ',
        diff.reduce((p, q) => Math.abs(q) > Math.abs(p) ? q : p).toFixed(2));
}
