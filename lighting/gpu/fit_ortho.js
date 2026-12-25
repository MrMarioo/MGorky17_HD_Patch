const b = require('fs').readFileSync(process.argv[2]);
const nv = b.readInt32LE(12), ni = b.readInt32LE(16), ns = b.readInt32LE(20);
const V = [];
for (let i = 0; i < nv; i++)
    V.push([ 0, 1, 2 ].map(k => b.readFloatLE(24 + i * 16 + k * 4)));
const I = [];
for (let i = 0; i < ni; i++)
    I.push(b.readUInt32LE(24 + nv * 16 + i * 4));
let o = 24 + nv * 16 + ni * 4;
const S = [];
for (let i = 0; i < ns; i++)
    S.push([ 0, 1, 2, 3 ].map(k => b.readFloatLE(o + i * 16 + k * 4)));
const p = [...Array(nv).keys() ], f = x => {
    while (p[x] !== x)
        x = p[x] = p[p[x]];
    return x;
};
for (let i = 0; i + 2 < ni; i += 3) {
    const a = f(I[i]);
    p[f(I[i + 1])] = a;
    p[f(I[i + 2])] = a;
}
const C = {};
for (let i = 0; i < nv; i++) {
    const r = f(i);
    (C[r] = C[r] || {n : 0, s : [ 0, 0, 0 ], mn : [ 1e9, 1e9, 1e9 ], mx : [ -1e9, -1e9, -1e9 ]});
    const c = C[r];
    c.n++;
    for (let k = 0; k < 3; k++) {
        c.s[k] += V[i][k];
        c.mn[k] = Math.min(c.mn[k], V[i][k]);
        c.mx[k] = Math.max(c.mx[k], V[i][k]);
    }
}
const K = Object.values(C).filter(c => c.n > 200).map(c => ({
    n : c.n,
    c : [ (c.mn[0] + c.mx[0]) / 2, (c.mn[1] + c.mx[1]) / 2, c.s[2] / c.n ],
    w : c.mx[0] - c.mn[0],
    h : c.mx[1] - c.mn[1]
}));
const pr = w => [.866025 * w[0] - .5 * w[1], .353553 * w[0] + .612372 * w[1] - .707107 * w[2],
    .353553 * w[0] + .612372 * w[1] + .707107 * w[2]];
console.log('czesci', K.length);
for (const k of K)
    console.log(
        ' czesc n', k.n, 'srodek', k.c.map(x => x.toFixed(3)).join(' '), 'rozm', k.w.toFixed(0), k.h.toFixed(0));
for (const s of S) {
    const q = pr(s);
    console.log(' bryla', s.map(x => x.toFixed(0)).join(' '), '-> X', q[0].toFixed(0), 'Y', q[1].toFixed(0), 'Z',
        q[2].toFixed(0));
}
const grid = {};
for (let i = 0; i < nv; i += 3) {
    const k = (V[i][0] >> 3) + ',' + (V[i][1] >> 3);
    (grid[k] = grid[k] || []).push(i);
}
const inS = (s, ox, oy, cb) => {
    const q = pr(s), cx = q[0] + ox, cy = q[1] + oy, r = s[3] * .8;
    for (let gx = (cx - r) >> 3; gx <= (cx + r) >> 3; gx++)
        for (let gy = (cy - r) >> 3; gy <= (cy + r) >> 3; gy++)
            for (const i of grid[gx + ',' + gy] || []) {
                const dx = V[i][0] - cx, dy = V[i][1] - cy;
                if (dx * dx + dy * dy < r * r)
                    cb(i, q);
            }
};
let best = [ -1 ];
for (let ox = -40; ox <= 40; ox += 2)
    for (let oy = -40; oy <= 40; oy += 2) {
        let n = 0;
        for (const s of S)
            inS(s, ox, oy, () => n++);
        if (n > best[0])
            best = [ n, ox, oy ];
    }
console.log('przesuniecie', best[1], best[2], 'wierzcholkow', best[0]);
const P = [];
for (const s of S) {
    let n = 0, sz = 0;
    inS(s, best[1], best[2], i => {
        n++;
        sz += V[i][2];
    });
    if (n > 20)
        P.push([ pr(s)[2], sz / n, n, s[3] ]);
}
for (const q of P)
    console.log(' Z', q[0].toFixed(0), 'z', q[1].toFixed(5), 'n', q[2], 'r', q[3].toFixed(0));
let n = P.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
for (const [x, y] of P) {
    sx += x;
    sy += y;
    sxx += x * x;
    sxy += x * y;
}
const a = (n * sxy - sx * sy) / (n * sxx - sx * sx), c = (sy - a * sx) / n;
console.log('z = ' + a.toExponential(4) + '*Z + ' + c.toFixed(5),
    ' => Z = ' + (1 / a).toFixed(2) + '*z + ' + (-c / a).toFixed(2));
for (const q of P)
    console.log('  blad Z', ((q[1] - c) / a - q[0]).toFixed(1));
{
    const R = [];
    for (const s of S) {
        let n = 0, sz = 0;
        inS(s, best[1], best[2], i => {
            n++;
            sz += V[i][2];
        });
        if (n > 500)
            R.push([ s[0], s[1], s[2], 1, sz / n, n ]);
    }
    const A = [...Array(4) ].map(() => Array(4).fill(0)), B = Array(4).fill(0);
    for (const r of R) {
        const w = Math.sqrt(r[5]);
        for (let i = 0; i < 4; i++) {
            B[i] += w * r[i] * r[4];
            for (let j = 0; j < 4; j++)
                A[i][j] += w * r[i] * r[j];
        }
    }
    const M = A.map((r, i) => [...r, B[i]]);
    for (let i = 0; i < 4; i++) {
        let p = i;
        for (let k = i + 1; k < 4; k++)
            if (Math.abs(M[k][i]) > Math.abs(M[p][i]))
                p = k;
        [M[i], M[p]] = [ M[p], M[i] ];
        for (let k = 0; k < 4; k++)
            if (k !== i) {
                const f = M[k][i] / M[i][i];
                for (let j = i; j < 5; j++)
                    M[k][j] -= f * M[i][j];
            }
    }
    const x = M.map((r, i) => r[4] / r[i]);
    const L = Math.hypot(x[0], x[1], x[2]);
    console.log('z = ', x.map(v => v.toExponential(4)).join(' '), ' kierunek',
        x.slice(0, 3).map(v => (v / L).toFixed(3)).join(' '), '|k|', L.toExponential(4));
    for (const r of R)
        console.log('  bryla', r.slice(0, 3).map(v => v.toFixed(0)).join(' '), 'z', r[4].toFixed(5), 'model',
            (x[0] * r[0] + x[1] * r[1] + x[2] * r[2] + x[3]).toFixed(5));
}
for (const s of S) {
    const P = [];
    inS(s, best[1], best[2], i => P.push(V[i]));
    if (P.length < 300)
        continue;
    let n = P.length, m = [ 0, 0, 0 ];
    for (const v of P)
        for (let k = 0; k < 3; k++)
            m[k] += v[k] / n;
    let sxx = 0, syy = 0, sxy = 0, sxz = 0, syz = 0, szz = 0;
    for (const v of P) {
        const x = v[0] - m[0], y = v[1] - m[1], z = v[2] - m[2];
        sxx += x * x;
        syy += y * y;
        sxy += x * y;
        sxz += x * z;
        syz += y * z;
        szz += z * z;
    }
    const D = sxx * syy - sxy * sxy, a = (sxz * syy - syz * sxy) / D, b = (syz * sxx - sxz * sxy) / D;
    const res = szz - a * sxz - b * syz;
    console.log('bryla', s.slice(0, 3).map(v => v.toFixed(0)).join(' '), 'n', n, 'dz/dX', (a * 1200).toFixed(3),
        'dz/dY', (b * 1200).toFixed(3), '(x1200)', 'R2', (1 - res / szz).toFixed(2), 'z sd',
        Math.sqrt(szz / n) * 1200 | 0);
}
