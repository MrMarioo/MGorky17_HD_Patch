const fs = require('fs'), {readChunks, parseObject} = require('../tools/msh_smooth.js'),
      L = require('../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [out, SS] = process.argv.slice(2), S = +(SS || 3), W = 3840, H = 2160, CW = 768, CH = 270,
            O = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) {
    O[i * 3] = 186;
    O[i * 3 + 1] = 190;
    O[i * 3 + 2] = 194;
}
const UST =
    fs.existsSync(__dirname + '/bron/ust.json') ? JSON.parse(fs.readFileSync(__dirname + '/bron/ust.json')) : {};
const mo = __dirname + '/../models/',
      LI = fs.readFileSync(mo + 'bron/lista.txt', 'utf8').trim().split(/\r?\n/).map(l => l.trim().split(/\s+/)),
      ld = f => {
          const c = readChunks(fs.readFileSync(f)), i = c.findIndex(x => x.type === 4);
          return parseObject(c[i].raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw);
      };
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      sub = (a, b) => a.map((v, i) => v - b[i]), nr = a => {
          const l = Math.hypot(...a) || 1;
          return a.map(x => x / l);
      }, ng = v => v.map(x => -x), mix = (a, b, t) => a.map((v, i) => v * Math.cos(t) + b[i] * Math.sin(t));
LI.forEach(([ src, n, tx ], ix) => {
    const row = Math.floor(ix / 5), inrow = row < 3 ? 5 : LI.length - 15, col = ix % 5,
          ox = Math.round((W - inrow * CW) / 2 + col * CW), A = [
              [ ld(mo + `orig_all/${n}.msh`), readPng(`${__dirname}/bron/tex/${tx}.png`) ],
              [ ld(mo + `raw_all/gfx_3d/${n}.msh`), readPng(`${__dirname}/../textures/new/${tx}.png`) ]
          ];
    const all = A.flatMap(a => a[0].verts.map(v => v.p)),
          d = [ 0, 1, 2 ].map(k => Math.max(...all.map(p => p[k])) - Math.min(...all.map(p => p[k]))),
          ax = [ 0, 1, 2 ].sort((a, b) => d[b] - d[a]), e = k => [0, 1, 2].map(i => +(i === k));
    let X = e(ax[0]), Y = e(ax[1]), Z = cr(X, Y);
    const u = UST[n] || '';
    if (u.includes('x')) {
        X = ng(X);
        Z = ng(Z);
    }
    if (u.includes('o')) {
        X = ng(X);
        Y = ng(Y);
    }
    let F = mix(Z, X, .3), R = mix(X, ng(Z), .3);
    const U0 = Y;
    F = mix(F, U0, .18);
    const U = cr(F, R);
    const key = nr(U.map((v, i) => v * .75 + F[i] * .6 - R[i] * .45)),
          fil = nr(U.map((v, i) => v * .1 + F[i] * .6 + R[i] * .8));
    const b = [ 1e9, -1e9, 1e9, -1e9 ];
    for (const p of all) {
        const x = dt(p, R), y = dt(p, U);
        b[0] = Math.min(b[0], x);
        b[1] = Math.max(b[1], x);
        b[2] = Math.min(b[2], y);
        b[3] = Math.max(b[3], y);
    }
    const sc = Math.min(CW * .86 / (b[1] - b[0]), CH * .84 / (b[3] - b[2])) * S, w = CW * S, h = CH * S;
    A.forEach(([ o, t ], r) => {
        const Zb = new Float32Array(w * h).fill(-1e9), C = new Uint8Array(w * h * 3),
              kk = o.verts.map(v => v.p.map(x => x.toFixed(3)).join());
        const px = o.verts.map(v => dt(v.p, R)), py = o.verts.map(v => dt(v.p, U)),
              mx = (Math.min(...px) + Math.max(...px)) / 2, my = (Math.min(...py) + Math.max(...py)) / 2,
              Q = o.verts.map(v => [w / 2 + (dt(v.p, R) - mx) * sc, h / 2 - (dt(v.p, U) - my) * sc, dt(v.p, F)]);
        const fn = o.faces.map(f => {
            const p = f.map(i => o.verts[i].p);
            return cr(sub(p[1], p[0]), sub(p[2], p[0]));
        }),
              at = new Map();
        let vol = 0;
        o.faces.forEach((f, j) => {
            const p = f.map(i => o.verts[i].p);
            vol += dt(p[0], cr(p[1], p[2]));
            for (const i of f) {
                if (!at.has(kk[i]))
                    at.set(kk[i], []);
                at.get(kk[i]).push(j);
            }
        });
        const sg = vol < 0 ? -1 : 1, un = fn.map(nr);
        o.faces.forEach((f, j) => {
            const [a, c, q] = f.map(i => Q[i]), T = f.map(i => o.verts[i].uv), I = f.map(i => {
                const g = [ 0, 0, 0 ];
                for (const k of at.get(kk[i]))
                    if (dt(un[k], un[j]) > .64)
                        for (let z = 0; z < 3; z++)
                            g[z] += fn[k][z];
                const m = nr(g).map(x => x * sg);
                return (.45 + .75 * Math.max(0, dt(m, key)) + .22 * Math.max(0, dt(m, fil))) * 1.25;
            }),
                         D = (c[1] - q[1]) * (a[0] - q[0]) + (q[0] - c[0]) * (a[1] - q[1]);
            if (Math.abs(D) < 1e-9)
                return;
            const g = (x, y) => (Math.max(0, Math.min(t.h - 1, y)) * t.w + Math.max(0, Math.min(t.w - 1, x))) * 3;
            for (let y = Math.max(0, Math.ceil(Math.min(a[1], c[1], q[1])));
                 y <= Math.min(h - 1, Math.max(a[1], c[1], q[1])); y++)
                for (let x = Math.max(0, Math.ceil(Math.min(a[0], c[0], q[0])));
                     x <= Math.min(w - 1, Math.max(a[0], c[0], q[0])); x++) {
                    const r1 = ((c[1] - q[1]) * (x - q[0]) + (q[0] - c[0]) * (y - q[1])) / D,
                          r2 = ((q[1] - a[1]) * (x - q[0]) + (a[0] - q[0]) * (y - q[1])) / D, r3 = 1 - r1 - r2;
                    if (r1 < 0 || r2 < 0 || r3 < 0)
                        continue;
                    const z = r1 * a[2] + r2 * c[2] + r3 * q[2], i = y * w + x;
                    if (z <= Zb[i])
                        continue;
                    Zb[i] = z;
                    const tu = (r1 * T[0][0] + r2 * T[1][0] + r3 * T[2][0]) * t.w - .5,
                          tv = (r1 * T[0][1] + r2 * T[1][1] + r3 * T[2][1]) * t.h - .5, iu = Math.floor(tu),
                          iv = Math.floor(tv), fu = tu - iu, fv = tv - iv, q0 = g(iu, iv), q1 = g(iu + 1, iv),
                          q2 = g(iu, iv + 1), q3 = g(iu + 1, iv + 1), l = r1 * I[0] + r2 * I[1] + r3 * I[2];
                    for (let n = 0; n < 3; n++)
                        C[i * 3 + n] = Math.min(255, ((t.rgb[q0 + n] * (1 - fu) + t.rgb[q1 + n] * fu) * (1 - fv) +
                                                         (t.rgb[q2 + n] * (1 - fu) + t.rgb[q3 + n] * fu) * fv) *
                                                         l);
                }
        });
        for (let y = 0; y < CH; y++)
            for (let x = 0; x < CW; x++) {
                let n = 0, g = [ 0, 0, 0 ];
                for (let v = 0; v < S; v++)
                    for (let u = 0; u < S; u++) {
                        const i = (y * S + v) * w + x * S + u;
                        if (Zb[i] > -1e8) {
                            n++;
                            for (let e = 0; e < 3; e++)
                                g[e] += C[i * 3 + e];
                        }
                    }
                if (!n)
                    continue;
                const j = (((row * 2 + r) * CH + y) * W + ox + x) * 3, al = n / S / S;
                for (let e = 0; e < 3; e++)
                    O[j + e] = O[j + e] * (1 - al) + g[e] / n * al;
            }
    });
});
fs.writeFileSync(out, L.png({w : W, h : H, rgb : O, a : Buffer.alloc(W * H, 255)}));
