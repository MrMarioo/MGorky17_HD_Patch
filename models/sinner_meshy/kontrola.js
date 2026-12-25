// node kontrola.js [model.msh] : skipped bones against their neighbours, height in every frame, and where the toothed disc cuts into the body (triangles crossing, per frame)
const A = require('../../tools/anim_lib.js'), B = A.bfr('../_test_anim/pliki/sinner3.bfr');
const O = A.load('../orig/sinner3.msh')[0], N = A.load(process.argv[2] || '_z_cap.msh')[0];
const RANGE = {
    Atak : [ 1, 53 ],
    Lewo : [ 54, 105 ],
    Ogon : [ 106, 268 ],
    Opadanie : [ 269, 288 ],
    Podnoszenie : [ 289, 311 ],
    Prawo : [ 312, 363 ],
    Smierc : [ 364, 403 ],
    Trafienie : [ 404, 430 ],
    Uderzenie : [ 431, 494 ],
    Walk : [ 495, 533 ]
};
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const bones = o => new Set(o.verts.flatMap(v => v.w.map(w => w[0])));
const bo = bones(O), bn = bones(N),
      at = (m, p) => [0, 1, 2].map(i => m[i] * p[0] + m[3 + i] * p[1] + m[6 + i] * p[2] + m[9 + i]);
console.log('kosci oryginal', bo.size, 'nowy', bn.size, 'pominiete', [...bo ].filter(b => !bn.has(b)).join());
for (const [b, nb] of [[ 6, 5 ], [ 10, 9 ], [ 15, 14 ], [ 15, 16 ]]) {
    const V = O.verts.filter(v => v.w.some(w => w[0] === b)), P = V.map(v => [v.p, v.w.find(w => w[0] === b)[1]]);
    let mx = 0, fr = 0;
    for (let k = 1; k < B.n; k++) {
        const m = B.mat(k, b), q = B.mat(k, nb);
        for (const [p, w] of P) {
            const d = Math.hypot(...sub(at(m, p), at(q, p))) * w / 100;
            if (d > mx) {
                mx = d;
                fr = k;
            }
        }
    }
    console.log('kosc', b, 'wzgledem', nb, 'punktow', P.length, 'suma wag',
        (P.reduce((s, x) => s + x[1], 0) / 100).toFixed(1), 'najwiekszy ruch z waga', mx.toFixed(2), 'klatka', fr);
}
const disc = N.faces.filter(t => t.every(i => N.verts[i].w.some(w => w[0] === 17))),
      rest = N.faces.filter(t => !t.some(i => N.verts[i].w.some(w => w[0] === 17)));
// segment against triangle
const hit = (a, b, t) => {
    const e1 = sub(t[1], t[0]), e2 = sub(t[2], t[0]), d = sub(b, a), h = cr(d, e2), q = dot(e1, h);
    if (Math.abs(q) < 1e-12)
        return false;
    const s = sub(a, t[0]), u = dot(s, h) / q, c = cr(s, e1), v = dot(d, c) / q, r = dot(e2, c) / q;
    return u >= 0 && v >= 0 && u + v <= 1 && r >= 0 && r <= 1;
};
for (const n in RANGE) {
    let dl = 0, dh = 0, worst = 0, wf = 0, sum = 0, c = 0;
    const where = new Map();
    for (let k = RANGE[n][0]; k <= RANGE[n][1]; k++) {
        const P = A.poseG(O, B, k), Q = A.poseG(N, B, k),
              y = L => L.reduce((s, p) => [Math.min(s[0], p[1]), Math.max(s[1], p[1])], [ 1e9, -1e9 ]), a = y(P),
              b = y(Q);
        if (Math.abs(b[0] - a[0]) > Math.abs(dl))
            dl = b[0] - a[0];
        if (Math.abs(b[1] - a[1]) > Math.abs(dh))
            dh = b[1] - a[1];
        if (k % 4)
            continue;
        const D = disc.flatMap(t => t.map(i => Q[i])), lo = [ 0, 1, 2 ].map(e => Math.min(...D.map(p => p[e]))),
              hi = [ 0, 1, 2 ].map(e => Math.max(...D.map(p => p[e])));
        const near = rest.map(t => t.map(i => Q[i]))
                         .filter(t => [0, 1, 2].every(e => Math.max(t[0][e], t[1][e], t[2][e]) >= lo[e] &&
                                                           Math.min(t[0][e], t[1][e], t[2][e]) <= hi[e]))
                         .map(t => ({
                             t,
                             l : [ 0, 1, 2 ].map(e => Math.min(t[0][e], t[1][e], t[2][e])),
                             h : [ 0, 1, 2 ].map(e => Math.max(t[0][e], t[1][e], t[2][e]))
                         }));
        let x = 0;
        for (const f of disc) {
            const t = f.map(i => Q[i]), l = [ 0, 1, 2 ].map(e => Math.min(t[0][e], t[1][e], t[2][e])),
                  h = [ 0, 1, 2 ].map(e => Math.max(t[0][e], t[1][e], t[2][e]));
            const g = near.find(r => [0, 1, 2].every(e => r.h[e] >= l[e] && r.l[e] <= h[e]) && ([ 0, 1,
                2 ].some(e => hit(t[e], t[(e + 1) % 3], r.t) || hit(r.t[e], r.t[(e + 1) % 3], t))));
            if (g) {
                x++;
                const p = N.verts[f[0]].p.map(v => v.toFixed(0)).join();
                where.set(p, (where.get(p) || 0) + 1);
            }
        }
        sum += x;
        c++;
        if (x > worst) {
            worst = x;
            wf = k;
        }
    }
    console.log(n.padEnd(12), 'spod', dl.toFixed(2), 'gora', dh.toFixed(2), 'tarcza przecina: srednio',
        (sum / c).toFixed(0), 'najwiecej', worst, 'z', disc.length, 'klatka', wf,
        [...where ].sort((a, b) => b[1] - a[1]).slice(0, 4).map(x => x.join('x')).join(' '));
}
