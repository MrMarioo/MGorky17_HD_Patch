const fs = require('fs'), A = require('../tools/anim_lib.js'), {readChunks} = require('../tools/msh_smooth.js'),
      L = require('../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const S = 3, PW = 640, PH = 540, ST = __dirname + '/../steam/', bg = rd(__dirname + '/silos.png'),
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]), nr = a => {
          const l = Math.hypot(...a) || 1;
          return a.map(x => x / l);
      };
const O = Buffer.alloc(PW * 3 * PH * 2 * 3), AMB = .51, DIR = 0.823529, pit = .62, KL = nr([ -.75, 1, .35 ]);
const SC = [
    [ 'garcia', 120, .5, 330, [ 480, 420 ], null ],
    [ 'hound', 62, .9, 230, [ 480, 420 ], {p : [ -.95, .75, .75 ], c : [ 1.5, 1.15, .65 ], r : 2.6} ],
    [ 'rc28', 601, .7, 260, [ 480, 420 ], {p : [ .95, .25, .7 ], c : [ 1.6, .62, .18 ], r : 2.4} ]
];
SC.forEach(([ m, k, yw, hp, bc, fl ], ci) => {
    const f = `${ST}po/${m}.msh`,
          tx = readChunks(fs.readFileSync(f))
                   .filter(x => x.type === 9)
                   .map(x => x.raw.toString('latin1').match(/[\w#@.\-]+(?=\.3df)/i)[0].toLowerCase()),
          B = A.bfr(`${ST}ruch/${m}.bfr`), M = A.load(f), R0 = [ Math.cos(yw), 0, -Math.sin(yw) ],
          F0 = [ Math.sin(yw), 0, Math.cos(yw) ];
    const V = M.map(o => A.poseG(o, B, k).map(p => [dt(p, R0), p[1], dt(p, F0)])), all = V.flat(),
          lo = [ 0, 1, 2 ].map(i => Math.min(...all.map(p => p[i]))),
          hi = [ 0, 1, 2 ].map(i => Math.max(...all.map(p => p[i]))), H = hi[1] - lo[1], cx = (lo[0] + hi[0]) / 2,
          cz = (lo[2] + hi[2]) / 2;
    V.forEach(v => v.forEach(p => {
        p[0] = (p[0] - cx) / H;
        p[1] = (p[1] - lo[1]) / H;
        p[2] = (p[2] - cz) / H;
    }));
    const F = [ 0, Math.sin(pit), Math.cos(pit) ], U = [ 0, Math.cos(pit), -Math.sin(pit) ], w = PW * S, h = PH * S,
          sc = hp * S, pr = p => [w / 2 + p[0] * sc, h * .74 - dt(p, U) * sc, dt(p, F)];
    const tri = (P, cb) => {
        const [a, c, q] = P, D = (c[1] - q[1]) * (a[0] - q[0]) + (q[0] - c[0]) * (a[1] - q[1]);
        if (Math.abs(D) < 1e-9)
            return;
        for (let y = Math.max(0, Math.ceil(Math.min(a[1], c[1], q[1])));
             y <= Math.min(h - 1, Math.max(a[1], c[1], q[1])); y++)
            for (let x = Math.max(0, Math.ceil(Math.min(a[0], c[0], q[0])));
                 x <= Math.min(w - 1, Math.max(a[0], c[0], q[0])); x++) {
                const r1 = ((c[1] - q[1]) * (x - q[0]) + (q[0] - c[0]) * (y - q[1])) / D,
                      r2 = ((q[1] - a[1]) * (x - q[0]) + (a[0] - q[0]) * (y - q[1])) / D, r3 = 1 - r1 - r2;
                if (r1 >= 0 && r2 >= 0 && r3 >= 0)
                    cb(y * w + x, r1, r2, r3);
            }
    };
    const cien = (D) => {
        const m0 = new Float32Array(PW * PH);
        const T = new Uint8Array(w * h);
        M.forEach((o, oi) => {
            const P = V[oi].map(p => {
                const t = p[1] / D[1];
                return pr([ p[0] - D[0] * t, 0, p[2] - D[2] * t ]);
            });
            for (const f of o.faces)
                tri(f.map(i => P[i]), i => { T[i] = 1; });
        });
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++)
                if (T[y * w + x])
                    m0[(y / S | 0) * PW + (x / S | 0)] += 1 / S / S;
        let a = m0;
        for (const r of [3, 3, 2])
            for (const ho of [1, 0]) {
                const o = new Float32Array(a.length);
                for (let y = 0; y < PH; y++)
                    for (let x = 0; x < PW; x++) {
                        let t = 0;
                        for (let d = -r; d <= r; d++) {
                            const X = ho ? Math.max(0, Math.min(PW - 1, x + d)) : x,
                                  Y = ho ? y : Math.max(0, Math.min(PH - 1, y + d));
                            t += a[Y * PW + X];
                        }
                        o[y * PW + x] = t / (2 * r + 1);
                    }
                a = o;
            }
        return a;
    };
    for (const nw of [0, 1]) {
        const Z = new Float32Array(w * h).fill(-1e9), C = new Float32Array(w * h * 3), sh = nw ? cien(KL) : null,
              sf = nw && fl ? cien(nr([ fl.p[0], Math.max(.75, fl.p[1]), fl.p[2] ])) : null;
        M.forEach((o, oi) => {
            const v = V[oi], t = rd(`${ST}po/${tx[oi]}.png`), K = o.verts.map(q => q.p.map(x => x.toFixed(3)).join()),
                  nm = new Map();
            let vol = 0;
            for (const f of o.faces) {
                const b = f.map(i => o.verts[i].p);
                vol += dt(b[0], cr(b[1], b[2]));
                const p = f.map(i => v[i]), n = cr(sub(p[1], p[0]), sub(p[2], p[0]));
                for (const i of f) {
                    const g = nm.get(K[i]) || [ 0, 0, 0 ];
                    nm.set(K[i], g.map((x, j) => x + n[j]));
                }
            }
            const sg = vol < 0 ? -1 : 1, P = v.map(pr);
            const I = v.map((p, i) => {
                const n = nr(nm.get(K[i]) || [ 0, 1, 0 ]).map(x => x * sg), d = dt(n, KL);
                let c;
                if (!nw) {
                    const q = AMB + DIR * Math.max(0, d);
                    c = [ q, q, q ];
                } else {
                    const he = .5 + .5 * n[1], ao = .72 + .28 * Math.min(1, p[1] * 2.2);
                    c = [ [ .27, .40 ], [ .27, .43 ], [ .28, .49 ] ].map(([ a, b ]) => (a + (b - a) * he) * ao);
                    const ke = DIR * 1.18 * Math.max(0, d) ** 1.15;
                    c = [ c[0] + ke * 1.03, c[1] + ke, c[2] + ke * .94 ];
                    const ri =
                        Math.max(0, 1 - Math.max(0, dt(n, F))) ** 3 * Math.max(0, n[1] * .5 + .4 + n[0] * .35) * .55;
                    c = [ c[0] + ri * .75, c[1] + ri * .9, c[2] + ri * 1.15 ];
                    if (fl) {
                        const l = sub(fl.p, p), dd = Math.hypot(...l), at = Math.max(0, 1 - (dd / fl.r) ** 2),
                              g = Math.max(0, dt(n, l) / dd) * at;
                        c = c.map((x, j) => x + fl.c[j] * g);
                    }
                }
                return c;
            }),
                  g = (x, y) => (Math.max(0, Math.min(t.h - 1, y)) * t.w + Math.max(0, Math.min(t.w - 1, x))) * 3;
            for (const f of o.faces) {
                const T = f.map(i => o.verts[i].uv), q = f.map(i => I[i]), zz = f.map(i => P[i][2]);
                tri(f.map(i => P[i]), (i, a, b, c) => {
                    const z = a * zz[0] + b * zz[1] + c * zz[2];
                    if (z <= Z[i])
                        return;
                    Z[i] = z;
                    const j = g(Math.floor((a * T[0][0] + b * T[1][0] + c * T[2][0]) * t.w),
                        Math.floor((a * T[0][1] + b * T[1][1] + c * T[2][1]) * t.h));
                    for (let n = 0; n < 3; n++)
                        C[i * 3 + n] = Math.min(
                            255, t.rgb[j + n] * Math.min(nw ? 1.9 : 1, a * q[0][n] + b * q[1][n] + c * q[2][n]));
                });
            }
        });
        for (let y = 0; y < PH; y++)
            for (let x = 0; x < PW; x++) {
                let X = Math.round(bc[0] - PW / 2 / 1.35 + x / 1.35), Y = Math.round(bc[1] - PH * .6 / 1.35 + y / 1.35);
                X = Math.max(0, Math.min(bg.w - 1, X));
                Y = Math.max(0, Math.min(bg.h - 1, Y));
                const q = (Y * bg.w + X) * 3, j = ((nw * PH + y) * PW * 3 + ci * PW + x) * 3;
                let k = 1;
                if (nw) {
                    k = 1 - .62 * sh[y * PW + x];
                    if (sf)
                        k *= 1 - .3 * sf[y * PW + x];
                }
                let n = 0, a = [ 0, 0, 0 ];
                for (let v = 0; v < S; v++)
                    for (let u = 0; u < S; u++) {
                        const i = (y * S + v) * w + x * S + u;
                        if (Z[i] > -1e8) {
                            n++;
                            for (let e = 0; e < 3; e++)
                                a[e] += C[i * 3 + e];
                        }
                    }
                const al = n / S / S;
                for (let e = 0; e < 3; e++)
                    O[j + e] = bg.rgb[q + e] * k * (1 - al) + (n ? a[e] / n : 0) * al;
            }
    }
    console.log(m);
});
fs.writeFileSync(process.argv[2], L.png({w : PW * 3, h : PH * 2, rgb : O, a : Buffer.alloc(PW * 3 * PH * 2, 255)}));
