const fs = require('fs'), A = require('../tools/anim_lib.js'), {readChunks} = require('../tools/msh_smooth.js'),
      L = require('../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [m, ys, out, ks, SS] = process.argv.slice(2), S = +(SS || 4), K = ks.split(',').map(Number), N = K.length,
                       YW = ys.split(',').map(Number), W = 1920, H = 1080, CW = W / N, CH = 540, top = 62, bot = 52,
                       pit = +(process.env.PIT || .18);
const B = A.bfr(`${__dirname}/ruch/${m}.bfr`),
      cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]), nr = a => {
          const l = Math.hypot(...a) || 1;
          return a.map(x => x / l);
      };
const M = [ 'przed', 'po' ].map(k => {
    const f = `${__dirname}/${k}/${m}.msh`,
          tx = readChunks(fs.readFileSync(f))
                   .filter(x => x.type === 9)
                   .map(x => x.raw.toString('latin1').match(/[\w#@.\-]+(?=\.3df)/i)[0].toLowerCase()),
          O = A.load(f);
    if (O.length !== tx.length)
        throw Error(`obiekty ${O.length} tekstury ${tx.length}`);
    return O.map((o, i) => ({o, t : readPng(`${__dirname}/${k}/${tx[i]}.png`)}));
});
const cam = K.map((_, i) => {
    const y = YW[i % YW.length], F = [ Math.sin(y) * Math.cos(pit), Math.sin(pit), Math.cos(y) * Math.cos(pit) ],
          R = [ Math.cos(y), 0, -Math.sin(y) ], U = cr(F, R);
    return {
        F,
        R,
        U,
        key : nr(U.map((u, j) => u * .75 + F[j] * .55 - R[j] * .55)),
        fil : nr(U.map((u, j) => u * .1 + F[j] * .6 + R[j] * .8))
    };
});
const P = M.map(q => K.map(k => q.map(({o}) => A.poseG(o, B, k)))), box = K.map((_, i) => {
    const b = [ 1e9, -1e9, 1e9, -1e9 ], c = cam[i];
    for (const q of P)
        for (const o of q[i])
            for (const p of o) {
                const x = dt(p, c.R), y = dt(p, c.U);
                b[0] = Math.min(b[0], x);
                b[1] = Math.max(b[1], x);
                b[2] = Math.min(b[2], y);
                b[3] = Math.max(b[3], y);
            }
    return b;
});
const sc = Math.min(...box.map(b => Math.min(CW * .92 / (b[1] - b[0]), (CH - top - bot) / (b[3] - b[2])))) * S;
const O = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i++) {
    O[i * 3] = 29;
    O[i * 3 + 1] = 32;
    O[i * 3 + 2] = 35;
}
M.forEach((q, r) => K.forEach((_, ci) => {
    const c = cam[ci], b = box[ci], w = CW * S, h = CH * S, Z = new Float32Array(w * h).fill(-1e9),
          C = new Uint8Array(w * h * 3);
    q.forEach(({o, t}, oi) => {
        const V = P[r][ci][oi], kk = o.verts.map(v => v.p.map(x => x.toFixed(3)).join()), nm = new Map();
        let vol = 0;
        for (const f of o.faces) {
            const p0 = f.map(i => o.verts[i].p);
            vol += dt(p0[0], cr(p0[1], p0[2]));
            const p = f.map(i => V[i]), n = cr(sub(p[1], p[0]), sub(p[2], p[0]));
            for (const i of f) {
                const g = nm.get(kk[i]) || [ 0, 0, 0 ];
                nm.set(kk[i], g.map((v, j) => v + n[j]));
            }
        }
        const sg = vol < 0 ? -1 : 1;
        const Q = V.map(p => [w / 2 + (dt(p, c.R) - (b[0] + b[1]) / 2) * sc, (CH - bot) * S - (dt(p, c.U) - b[2]) * sc,
                            dt(p, c.F)]),
              sh = V.map((_, i) => {
                  const n = nr(nm.get(kk[i]) || [ 0, 1, 0 ]).map(x => x * sg);
                  return (.42 + .75 * Math.max(0, dt(n, c.key)) + .22 * Math.max(0, dt(n, c.fil))) * 1.25;
              }),
              g = (x, y) => (Math.max(0, Math.min(t.h - 1, y)) * t.w + Math.max(0, Math.min(t.w - 1, x))) * 3;
        for (const f of o.faces) {
            const [a, d, e] = f.map(i => Q[i]), T = f.map(i => o.verts[i].uv), I = f.map(i => sh[i]),
                         D = (d[1] - e[1]) * (a[0] - e[0]) + (e[0] - d[0]) * (a[1] - e[1]);
            if (Math.abs(D) < 1e-9)
                continue;
            for (let Y = Math.max(0, Math.ceil(Math.min(a[1], d[1], e[1])));
                 Y <= Math.min(h - 1, Math.max(a[1], d[1], e[1])); Y++)
                for (let X = Math.max(0, Math.ceil(Math.min(a[0], d[0], e[0])));
                     X <= Math.min(w - 1, Math.max(a[0], d[0], e[0])); X++) {
                    const r1 = ((d[1] - e[1]) * (X - e[0]) + (e[0] - d[0]) * (Y - e[1])) / D,
                          r2 = ((e[1] - a[1]) * (X - e[0]) + (a[0] - e[0]) * (Y - e[1])) / D, r3 = 1 - r1 - r2;
                    if (r1 < 0 || r2 < 0 || r3 < 0)
                        continue;
                    const z = r1 * a[2] + r2 * d[2] + r3 * e[2], i = Y * w + X;
                    if (z <= Z[i])
                        continue;
                    Z[i] = z;
                    const tu = (r1 * T[0][0] + r2 * T[1][0] + r3 * T[2][0]) * t.w - .5,
                          tv = (r1 * T[0][1] + r2 * T[1][1] + r3 * T[2][1]) * t.h - .5, iu = Math.floor(tu),
                          iv = Math.floor(tv), fu = tu - iu, fv = tv - iv, q0 = g(iu, iv), q1 = g(iu + 1, iv),
                          q2 = g(iu, iv + 1), q3 = g(iu + 1, iv + 1), l = r1 * I[0] + r2 * I[1] + r3 * I[2];
                    for (let n = 0; n < 3; n++)
                        C[i * 3 + n] = Math.min(255, ((t.rgb[q0 + n] * (1 - fu) + t.rgb[q1 + n] * fu) * (1 - fv) +
                                                         (t.rgb[q2 + n] * (1 - fu) + t.rgb[q3 + n] * fu) * fv) *
                                                         l);
                }
        }
    });
    for (let Y = 0; Y < CH; Y++)
        for (let X = 0; X < CW; X++) {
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
            const j = ((r * CH + Y) * W + ci * CW + X) * 3, al = n / S / S;
            for (let e = 0; e < 3; e++)
                O[j + e] = O[j + e] * (1 - al) + g[e] / n * al;
        }
}));
fs.writeFileSync(out, L.png({w : W, h : H, rgb : O, a : Buffer.alloc(W * H, 255)}));
fs.writeFileSync(out.replace('.png', '.json'),
    JSON.stringify(
        M.map(q => ({tr : q.reduce((a, x) => a + x.o.faces.length, 0), tex : Math.max(...q.map(x => x.t.w))}))));
console.log(m, 'ok');
