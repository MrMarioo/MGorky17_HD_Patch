// node pose_folds.js source.obj posed.obj : folds made by glb_pose.js, i.e. edges that are flat in the source mesh and sharply folded after posing (vertices are matched by uv)
const fs = require('fs'), rd = f => {
    const V = [], T = [], F = [];
    for (const q of fs.readFileSync(f, 'utf8').split('\n')) {
        if (q.startsWith('v '))
            V.push(q.split(' ').slice(1, 4).map(Number));
        else if (q.startsWith('vt'))
            T.push(q.split(' ').slice(1, 3).join());
        else if (q[0] === 'f')
            F.push(q.trim().split(' ').slice(1, 4).map(x => x.split('/').map(n => n - 1)));
    }
    return {V, T, F};
};
const a = rd(process.argv[2]), b = rd(process.argv[3]), pos = new Map();
a.V.forEach((v, i) => pos.set(a.T[i], v));
const S = b.V.map((v, i) => pos.get(b.T[i]));
const sub = (p, q) => p.map((x, k) => x - q[k]), nr = (A, B, C) => {
    const e = sub(B, A), g = sub(C, A),
          n = [ e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0] ],
          l = Math.hypot(...n) || 1;
    return n.map(x => x / l);
};
const E = new Map(), kk = v => v.join();
let miss = 0, ar = 0;
b.F.forEach((f, fi) => {
    const t = f.map(x => x[0]);
    if (t.some(i => !S[i])) {
        miss++;
        return;
    }
    for (let k = 0; k < 3; k++) {
        const p = kk(b.V[t[k]]), q = kk(b.V[t[(k + 1) % 3]]), e = p < q ? p + '|' + q : q + '|' + p;
        (E.get(e) || E.set(e, []).get(e)).push(t);
    }
});
const dt = (x, y) => x[0] * y[0] + x[1] * y[1] + x[2] * y[2], R = {};
let n = 0;
for (const l of E.values()) {
    if (l.length !== 2)
        continue;
    const [x, y] = l, s = dt(nr(...x.map(i => S[i])), nr(...y.map(i => S[i]))),
              d = dt(nr(...x.map(i => b.V[i])), nr(...y.map(i => b.V[i])));
    if (s > .5 && d < -.3) {
        n++;
        const c = b.V[x[0]].map(v => Math.round(v / 1.5) * 1.5).join();
        R[c] = (R[c] || 0) + 1;
    }
}
console.log('zagiete krawedzie', n, 'bez pary', miss,
    '| miejsca:', Object.entries(R).sort((x, y) => y[1] - x[1]).slice(0, 14).map(e => e[0] + ' x' + e[1]).join('  '));
