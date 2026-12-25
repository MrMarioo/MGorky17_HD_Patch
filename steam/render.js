const fs = require('fs'), {readChunks, parseObject} = require('../tools/msh_smooth.js'),
      L = require('../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [m, yaw, out, pit = '0.15'] = process.argv.slice(2), S = 4, W = 1920, H = 1080, PW = 960, top = 130, bot = 130;
const ld = k => {
    const c = readChunks(fs.readFileSync(`${__dirname}/${k}/${m}.msh`)),
          tx = c.filter(x => x.type === 9)
                   .map(x => x.raw.toString('latin1').match(/[\w#@.\-]+(?=\.3df)/i)[0].toLowerCase()),
          r = [];
    c.forEach((x, i) => {
        if (x.type === 4)
            r.push({
                ...parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw),
                t : readPng(`${__dirname}/${k}/${tx[r.length]}.png`)
            });
    });
    return r;
};
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]), nr = a => {
          const l = Math.hypot(...a) || 1;
          return a.map(x => x / l);
      };
const y = +yaw, e = +pit, F = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ],
      R = [ Math.cos(y), 0, -Math.sin(y) ], U = cr(F, R), A = [ ld('przed'), ld('po') ];
const box = M => {
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const o of M)
        for (const v of o.verts) {
            const x = dt(v.p, R), z = dt(v.p, U);
            a0 = Math.min(a0, x);
            a1 = Math.max(a1, x);
            b0 = Math.min(b0, z);
            b1 = Math.max(b1, z);
        }
    return [ a0, a1, b0, b1 ];
};
const a = box(A[0]), b = box(A[1]),
      B = [ Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3]) ],
      k = Math.min(PW * .88 / (B[1] - B[0]), (H - top - bot) / (B[3] - B[2])) * S;
const key = nr(U.map((u, i) => u * .75 + F[i] * .55 - R[i] * .55)),
      fil = nr(U.map((u, i) => u * .1 + F[i] * .6 + R[i] * .8));
const O = Buffer.alloc(W * H * 3);
for (let Y = 0; Y < H; Y++)
    for (let X = 0; X < W; X++) {
        const u = (X % PW - PW / 2) / PW, v = (Y - H * .5) / H,
              g = process.env.PLASKIE ? .35 : Math.max(0, 1 - Math.hypot(u * 1.25, v * 1.25)), j = (Y * W + X) * 3;
        O[j] = 16 + 38 * g;
        O[j + 1] = 18 + 40 * g;
        O[j + 2] = 20 + 44 * g;
    }
const info = {};
A.forEach((M, q) => {
    const w = PW * S, h = H * S, Z = new Float32Array(w * h).fill(-1e9), C = new Uint8Array(w * h * 3);
    let tr = 0;
    const tex = new Set();
    for (const o of M) {
        tr += o.faces.length;
        const t = o.t;
        tex.add(t.w + 'x' + t.h);
        const K = o.verts.map(v => v.p.map(x => x.toFixed(3)).join()), nm = new Map();
        for (const f of o.faces) {
            const p = f.map(i => o.verts[i].p), n = cr(sub(p[1], p[0]), sub(p[2], p[0]));
            for (const i of f) {
                const g = nm.get(K[i]) || [ 0, 0, 0 ];
                nm.set(K[i], g.map((v, j) => v + n[j]));
            }
        }
        let vol = 0;
        for (const f of o.faces) {
            const p = f.map(i => o.verts[i].p);
            vol += dt(p[0], cr(p[1], p[2]));
        }
        const sg = vol < 0 ? -1 : 1;
        const P = o.verts.map(v => [w / 2 + (dt(v.p, R) - (B[0] + B[1]) / 2) * k,
                                  (H / 2 + 10) * S - (dt(v.p, U) - (B[2] + B[3]) / 2) * k, dt(v.p, F)]),
              sh = o.verts.map((v, i) => {
                  const n = nr(nm.get(K[i]) || [ 0, 1, 0 ]).map(x => x * sg);
                  return .42 + .75 * Math.max(0, dt(n, key)) + .22 * Math.max(0, dt(n, fil));
              });
        for (const f of o.faces) {
            const [c, d, g] = f.map(i => P[i]), T = f.map(i => o.verts[i].uv), I = f.map(i => sh[i]),
                         D = (d[1] - g[1]) * (c[0] - g[0]) + (g[0] - d[0]) * (c[1] - g[1]);
            if (Math.abs(D) < 1e-9)
                continue;
            for (let Y = Math.max(0, Math.ceil(Math.min(c[1], d[1], g[1])));
                 Y <= Math.min(h - 1, Math.max(c[1], d[1], g[1])); Y++)
                for (let X = Math.max(0, Math.ceil(Math.min(c[0], d[0], g[0])));
                     X <= Math.min(w - 1, Math.max(c[0], d[0], g[0])); X++) {
                    const r1 = ((d[1] - g[1]) * (X - g[0]) + (g[0] - d[0]) * (Y - g[1])) / D,
                          r2 = ((g[1] - c[1]) * (X - g[0]) + (c[0] - g[0]) * (Y - g[1])) / D, r3 = 1 - r1 - r2;
                    if (r1 < 0 || r2 < 0 || r3 < 0)
                        continue;
                    const z = r1 * c[2] + r2 * d[2] + r3 * g[2], i = Y * w + X;
                    if (z <= Z[i])
                        continue;
                    Z[i] = z;
                    const tu = (r1 * T[0][0] + r2 * T[1][0] + r3 * T[2][0]) * t.w - .5,
                          tv = (r1 * T[0][1] + r2 * T[1][1] + r3 * T[2][1]) * t.h - .5, iu = Math.floor(tu),
                          iv = Math.floor(tv), fu = tu - iu, fv = tv - iv, cx = v => Math.max(0, Math.min(t.w - 1, v)),
                          cy = v => Math.max(0, Math.min(t.h - 1, v)), q0 = (cy(iv) * t.w + cx(iu)) * 3,
                          q1 = (cy(iv) * t.w + cx(iu + 1)) * 3, q2 = (cy(iv + 1) * t.w + cx(iu)) * 3,
                          q3 = (cy(iv + 1) * t.w + cx(iu + 1)) * 3, l = (r1 * I[0] + r2 * I[1] + r3 * I[2]) * 1.25;
                    for (let n = 0; n < 3; n++)
                        C[i * 3 + n] = Math.min(255, ((t.rgb[q0 + n] * (1 - fu) + t.rgb[q1 + n] * fu) * (1 - fv) +
                                                         (t.rgb[q2 + n] * (1 - fu) + t.rgb[q3 + n] * fu) * fv) *
                                                         l);
                }
        }
    }
    for (let Y = 0; Y < H; Y++)
        for (let X = 0; X < PW; X++) {
            let n = 0, g = [ 0, 0, 0 ];
            for (let v = 0; v < S; v++)
                for (let u = 0; u < S; u++) {
                    const i = (Y * S + v) * w + X * S + u;
                    if (Z[i] > -1e8) {
                        n++;
                        for (let e = 0; e < 3; e++)
                            g[e] += C[i * 3 + e];
                    }
                }
            if (!n)
                continue;
            const j = (Y * W + q * PW + X) * 3, al = n / S / S;
            for (let e = 0; e < 3; e++)
                O[j + e] = O[j + e] * (1 - al) + g[e] / n * al;
        }
    info[q] = {tr, tex : [...tex ].join(' + ')};
});
fs.writeFileSync(out, L.png({w : W, h : H, rgb : O, a : Buffer.alloc(W * H, 255)}));
fs.writeFileSync(out.replace('.png', '.json'), JSON.stringify(info));
console.log(m, JSON.stringify(info));
