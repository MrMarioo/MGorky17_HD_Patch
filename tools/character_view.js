const fs = require('fs'), {readChunks, parseObject} = require('./msh_smooth.js'), L = require('./spr_lib.js');
const s = fs.readFileSync(__dirname + '/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [dir, out, ls] = process.argv.slice(2), N = ls.split(','), cw = 260, ch = 400, CW = cw * 2, W = CW * N.length,
                 H = ch * 2, O = Buffer.alloc(W * H * 3, 48);
const ld = (k, m) => {
    const c = readChunks(fs.readFileSync(`${dir}/${k}/${m}.msh`)),
          tx = c.filter(x => x.type === 9)
                   .map(x => x.raw.toString('latin1').match(/[\w#@.]+(?=\.3df)/i)[0].toLowerCase()),
          r = [];
    c.forEach((x, i) => {
        if (x.type === 4)
            r.push({
                ...parseObject(x.raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw),
                t : readPng(`${dir}/${k}/${tx[r.length]}.png`)
            });
    });
    return r;
};
const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => a.map((v, i) => v - b[i]);
N.forEach((nn, ci) => {
    const [m, yw = '0.5'] = nn.split(':'), A = [ ld('przed', m), ld('po', m) ], V = [ +yw, +yw + Math.PI ].map(y => {
        const e = .15, F = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ],
              R = [ Math.cos(y), 0, -Math.sin(y) ];
        return [ R, cr(F, R), F ];
    });
    V.forEach(([ R, U, F ], vi) => {
        let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
        for (const M of A)
            for (const o of M)
                for (const v of o.verts) {
                    const x = dt(v.p, R), y = dt(v.p, U);
                    a0 = Math.min(a0, x);
                    a1 = Math.max(a1, x);
                    b0 = Math.min(b0, y);
                    b1 = Math.max(b1, y);
                }
        const k = Math.min(cw * .94 / (a1 - a0), ch * .92 / (b1 - b0)),
              l0 = U.map((u, i) => u * .5 + F[i] * .75 + R[i] * .3), ll = Math.hypot(...l0), l = l0.map(x => x / ll);
        A.forEach((M, ro) => {
            const x0 = ci * CW + vi * cw, y0 = ro * ch, B = new Float32Array(cw * ch).fill(-1e9);
            for (const o of M) {
                const t = o.t, K = o.verts.map(v => v.p.map(x => x.toFixed(3)).join()), nm = new Map(),
                      P = o.verts.map(v => [cw / 2 + (dt(v.p, R) - (a0 + a1) / 2) * k,
                                          ch / 2 - (dt(v.p, U) - (b0 + b1) / 2) * k, dt(v.p, F)]);
                for (const f of o.faces) {
                    const q = f.map(i => o.verts[i].p), n = cr(sub(q[1], q[0]), sub(q[2], q[0]));
                    for (const i of f) {
                        const g = nm.get(K[i]) || [ 0, 0, 0 ];
                        nm.set(K[i], g.map((v, j) => v + n[j]));
                    }
                }
                const sh = o.verts.map((v, i) => {
                    const n = nm.get(K[i]) || [ 0, 1, 0 ], d = dt(n, l) / (Math.hypot(...n) || 1);
                    return .5 + .6 * Math.abs(d);
                });
                for (const f of o.faces) {
                    const [a, b, g] = f.map(i => P[i]), T = f.map(i => o.verts[i].uv), S = f.map(i => sh[i]),
                                 D = (b[1] - g[1]) * (a[0] - g[0]) + (g[0] - b[0]) * (a[1] - g[1]);
                    if (Math.abs(D) < 1e-9)
                        continue;
                    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], g[1])));
                         y <= Math.min(ch - 1, Math.max(a[1], b[1], g[1])); y++)
                        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], g[0])));
                             x <= Math.min(cw - 1, Math.max(a[0], b[0], g[0])); x++) {
                            const r1 = ((b[1] - g[1]) * (x - g[0]) + (g[0] - b[0]) * (y - g[1])) / D,
                                  r2 = ((g[1] - a[1]) * (x - g[0]) + (a[0] - g[0]) * (y - g[1])) / D, r3 = 1 - r1 - r2;
                            if (r1 < 0 || r2 < 0 || r3 < 0)
                                continue;
                            const z = r1 * a[2] + r2 * b[2] + r3 * g[2];
                            if (z <= B[y * cw + x])
                                continue;
                            B[y * cw + x] = z;
                            const w = v => Math.max(0, Math.min(.9999, v)),
                                  i = (Math.floor(w(r1 * T[0][1] + r2 * T[1][1] + r3 * T[2][1]) * t.h) * t.w +
                                          Math.floor(w(r1 * T[0][0] + r2 * T[1][0] + r3 * T[2][0]) * t.w)) *
                                      3,
                                  j = ((y0 + y) * W + x0 + x) * 3, q = r1 * S[0] + r2 * S[1] + r3 * S[2];
                            for (let h = 0; h < 3; h++)
                                O[j + h] = Math.min(255, 255 * Math.pow(t.rgb[i + h] / 255, .75) * q);
                        }
                }
            }
        });
    });
});
fs.writeFileSync(out, L.png({w : W, h : H, rgb : O, a : Buffer.alloc(W * H, 255)}));
