const fs = require('fs'), L = require('../tools/spr_lib.js'), Zb = require('./zbf.js');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const bg = rd(__dirname + '/tlo_truck/o.png'), q = Zb.load(__dirname + '/tla/01__port_truck.zbf'), {w, h} = q,
      N = w * h, K = 32, th = 38 * Math.PI / 180, cs = Math.cos(th), sn = Math.sin(th);
let v = Float32Array.from(q.z, x => x / K);
const v0 = v.slice(), HS = 128 / K;
for (let it = 0; it < 60; it++) {
    const o = new Float32Array(N);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            let a = v[i], n = 1;
            const t = (X, Y) => {
                if (X < 0 || Y < 0 || X >= w || Y >= h)
                    return;
                const k = v[Y * w + X];
                if (Math.abs(k - v[i]) < 11) {
                    a += k;
                    n++;
                }
            };
            const d = it % 3 + 1;
            t(x - d, y);
            t(x + d, y);
            t(x, y - d);
            t(x, y + d);
            o[i] = Math.max(v0[i] - HS, Math.min(v0[i] + HS, a / n));
        }
    v = o;
}
const pos = (x, y, d) => [x, -y * cs + d * sn, y * sn + d * cs];
const scr = p => [p[0], -(p[1] * cs) + p[2] * sn, p[1] * sn + p[2] * cs];
const nrm = (x, y) => {
    const i = y * w + x,
          g =
              (a, b, st) => {
                  const p = v[Math.min(N - 1, i + st)] - v[i], m = v[i] - v[Math.max(0, i - st)];
                  return Math.abs(p) < Math.abs(m) ? p : m;
              },
          dx = (g(0, 0, 1) + g(0, 0, 2) / 2 + g(0, 0, 3) / 3) / 3,
          dy = (g(0, 0, w) + g(0, 0, 2 * w) / 2 + g(0, 0, 3 * w) / 3) / 3;
    const A = [ 1, dx * sn, dx * cs ], B = [ 0, -cs + dy * sn, sn + dy * cs ],
          n = [ B[1] * A[2] - B[2] * A[1], B[2] * A[0] - B[0] * A[2], B[0] * A[1] - B[1] * A[0] ],
          l = Math.hypot(...n) || 1;
    return n.map(c => c / l);
};
const P0 = v[300 * w + 300], T = nrm(300, 230);
const sg = T[1] < 0 ? -1 : 1;
console.log('normalna ziemi (ma byc ok. 0,1,0):', T.map(c => (c * sg).toFixed(2)).join());
const lum = new Float32Array(N);
for (let i = 0; i < N; i++)
    lum[i] = .3 * bg.rgb[i * 3] + .59 * bg.rgb[i * 3 + 1] + .11 * bg.rgb[i * 3 + 2];
let bl = lum.slice();
for (let p = 0; p < 3; p++)
    for (const st of [1, w]) {
        const o = new Float32Array(N), r = 9;
        const n = st === 1 ? w : h, m = st === 1 ? h : w, ls = st === 1 ? w : 1;
        for (let l = 0; l < m; l++) {
            let t = 0;
            for (let i = -r; i <= r; i++)
                t += bl[l * ls + Math.max(0, Math.min(n - 1, i)) * st];
            for (let i = 0; i < n; i++) {
                o[l * ls + i * st] = t / (2 * r + 1);
                t += bl[l * ls + Math.min(n - 1, i + r + 1) * st] - bl[l * ls + Math.max(0, i - r) * st];
            }
        }
        bl = o;
    }
const gain = bl.map(b => Math.max(.45, Math.min(2.6, 66 / (b + 17))));
const at = (x, y, o) => {
    const p = pos(x, y, v[y * w + x]);
    return p.map((c, i) => c + o[i]);
};
const nd = a => {
    const l = Math.hypot(...a);
    return a.map(c => c / l);
};
const PRZ = nd([ -.55, -.10, .83 ]);
const LA = [
    {n : 'lampa baraku', p : at(604, 46, [ 0, 4, 26 ]), c : [ 1, .72, .38 ], m : 6, r : 430, s : 6},
    {n : 'okno prawe', p : at(532, 62, [ 0, 0, 16 ]), c : [ 1, .62, .26 ], m : 3.2, r : 270, s : 16},
    {n : 'okno lewe', p : at(404, 50, [ 0, 0, 16 ]), c : [ 1, .62, .26 ], m : 3.2, r : 270, s : 16},
    {n : 'reflektor L', p : at(686, 249, [ -7, 3, 12 ]), c : [ 1, .93, .74 ], m : 10, r : 620, s : 4, d : PRZ},
    {n : 'reflektor P', p : at(786, 287, [ -7, 3, 12 ]), c : [ 1, .93, .74 ], m : 10, r : 620, s : 4, d : PRZ},
    {n : 'zar w beczce', p : at(389, 350, [ 0, 26, 4 ]), c : [ 1, .36, .08 ], m : 6.5, r : 300, s : 10}
];
const S = 40, E = new Float32Array(N * 3);
let sd = 7;
const rn = () => {
    sd = (sd * 1103515245 + 12345) & 0x7fffffff;
    return sd / 0x7fffffff * 2 - 1;
};
for (const l of LA) {
    const t0 = Date.now(), J = Array.from({length : S}, () => {
        let a;
        do
            a = [ rn(), rn(), rn() ];
        while (Math.hypot(...a) > 1);
        return scr(l.p.map((c, i) => c + a[i] * l.s));
    });
    let ile = 0;
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            if (q.z[i] === 0)
                continue;
            const p = pos(x, y, v[i]), d = l.p.map((c, k) => c - p[k]), D = Math.hypot(...d);
            if (D > l.r)
                continue;
            const n = nrm(x, y);
            let f = (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) * sg / D;
            f = Math.max(0, (f + .12) / 1.12);
            if (f <= 0)
                continue;
            let a = (1 - (D / l.r) ** 2) ** 2 / (1 + (D / (l.r * .33)) ** 2);
            if (l.d) {
                const c = -(l.d[0] * d[0] + l.d[1] * d[1] + l.d[2] * d[2]) / D;
                const k = Math.max(0, Math.min(1, (c - .62) / .34));
                a *= k * k * (3 - 2 * k);
            }
            if (a * f * l.m < .004)
                continue;
            let vis = 0;
            const off = (i * 7 + y * 3) % 3 / 3;
            for (const b of J) {
                const ex = b[0] - x, ey = b[1] - y, ed = b[2] - v[i],
                      st = Math.max(2, Math.ceil(Math.hypot(ex, ey) / 2));
                let ok = 1;
                for (let k = 1; k < st; k++) {
                    const t = (k + off) / st;
                    if (t >= .97)
                        break;
                    const X = Math.round(x + ex * t), Y = Math.round(y + ey * t);
                    if (X < 0 || Y < 0 || X >= w || Y >= h)
                        break;
                    const dd = v[Y * w + X] - (v[i] + ed * t);
                    if (dd > 5 + Math.min(4, k * .3) && dd < 70) {
                        ok = 0;
                        break;
                    }
                }
                vis += ok;
            }
            const e = l.m * a * f * vis / S;
            ile++;
            for (let k = 0; k < 3; k++)
                E[i * 3 + k] += e * l.c[k];
        }
    console.log(l.n, 'pikseli', ile, ((Date.now() - t0) / 1000).toFixed(1) + ' s', 'pozycja',
        l.p.map(c => c.toFixed(0)).join());
}
let G = E;
for (let it = 0; it < 2; it++) {
    const o = new Float32Array(N * 3);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = y * w + x;
            let n = 0, a = [ 0, 0, 0 ];
            for (let u = -1; u <= 1; u++)
                for (let t = -1; t <= 1; t++) {
                    const X = x + t, Y = y + u;
                    if (X < 0 || Y < 0 || X >= w || Y >= h)
                        continue;
                    const j = Y * w + X;
                    if (Math.abs(v[j] - v[i]) > 9)
                        continue;
                    n++;
                    for (let k = 0; k < 3; k++)
                        a[k] += G[j * 3 + k];
                }
            for (let k = 0; k < 3; k++)
                o[i * 3 + k] = a[k] / n;
        }
    G = o;
}
const O = Buffer.alloc(N * 3);
const gl = (x, y, cx, cy, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / r / r);
const okna = [ [ 505, 36, 561, 84 ], [ 377, 24, 431, 72 ] ];
for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
        const i = y * w + x, o = [ 0, 0, 0 ];
        for (let k = 0; k < 3; k++)
            o[k] = bg.rgb[i * 3 + k] * .94 + bg.rgb[i * 3 + k] * gain[i] * G[i * 3 + k] * 1.0;
        for (const [a, b, c, d] of okna)
            if (x >= a && x <= c && y >= b && y <= d) {
                const ed = Math.min(1, Math.min(x - a, c - x, y - b, d - y) / 5),
                      e = ed * (.25 + .75 * Math.min(1, Math.max(0, (lum[i] - Math.max(0, bl[i] - 14)) / 22)));
                o[0] += 205 * e;
                o[1] += 128 * e;
                o[2] += 52 * e;
            }
        const ad = (cx, cy, r, c, m) => {
            const e = gl(x, y, cx, cy, r) * m;
            for (let k = 0; k < 3; k++)
                o[k] += c[k] * e;
        };
        ad(606, 48, 7, [ 255, 215, 150 ], .9);
        ad(606, 48, 46, [ 255, 175, 95 ], .13);
        for (const [a, b] of [[ 686, 249 ], [ 786, 287 ]]) {
            ad(a, b, 6.5, [ 255, 248, 225 ], 1.1);
            ad(a, b, 34, [ 255, 235, 190 ], .17);
        }
        ad(389, 349, 11, [ 255, 120, 25 ], .75);
        ad(389, 345, 36, [ 255, 95, 20 ], .15);
        for (let k = 0; k < 3; k++) {
            const c = o[k];
            O[i * 3 + k] = c < 170 ? c : 170 + 85 * (1 - Math.exp(-(c - 170) / 85));
        }
    }
fs.writeFileSync(process.argv[2], L.png({w, h, rgb : O, a : Buffer.alloc(N, 255)}));
