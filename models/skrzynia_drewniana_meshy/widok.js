// node widok.js out.png CELL "yaw,pitch;..." model1 texture1 [model2 texture2 ...] : one row per model (.msh or .obj), orthographic views at one scale; BACK=1 paints faces seen from behind magenta, ZOOM=x enlarges
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [out, cell, views, ...rows] = process.argv.slice(2), V = views.split(';').map(v => v.split(',').map(Number)),
                         C = +cell, SS = 3, c = C * SS;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const obj = f => {
    const P = [], T = [], F = [];
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
        const x = l.trim().split(/\s+/);
        if (x[0] === 'v')
            P.push(x.slice(1, 4).map(Number));
        else if (x[0] === 'vt')
            T.push([ +x[1], 1 - x[2] ]);
        else if (x[0] === 'f')
            F.push(x.slice(1, 4).map(q => parseInt(q) - 1));
    }
    return [ {verts : P.map((p, i) => ({p, uv : T[i]})), faces : F} ];
};
const W = C * V.length, H = C * rows.length / 2, px = Buffer.alloc(W * H * 3);
for (let ro = 0; ro < rows.length / 2; ro++) {
    const f = rows[ro * 2], t = readPng(rows[ro * 2 + 1]), O = f.endsWith('.obj') ? obj(f) : A.load(f),
          lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
    let vol = 0;
    for (const o of O) {
        for (const v of o.verts)
            v.p.forEach((x, k) => {
                lo[k] = Math.min(lo[k], x);
                hi[k] = Math.max(hi[k], x);
            });
        for (const q of o.faces) {
            const [a, b, d] = q.map(i => o.verts[i].p);
            vol += a[0] * (b[1] * d[2] - b[2] * d[1]) + a[1] * (b[2] * d[0] - b[0] * d[2]) +
                   a[2] * (b[0] * d[1] - b[1] * d[0]);
        }
    }
    const mid = lo.map((x, k) => (x + hi[k]) / 2), R = Math.hypot(...hi.map((x, k) => (x - lo[k]) / 2)),
          z = c * .47 / R * (+process.env.ZOOM || 1), sg = Math.sign(vol);
    console.log(f, 'zakres', lo.map(x => x.toFixed(3)).join(), hi.map(x => x.toFixed(3)).join(), 'objetosc',
        (vol / 6).toFixed(1), 'trojkaty', O.map(o => o.faces.length).join('+'));
    V.forEach(([ y, e ], vi) => {
        const Fw = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ],
              X = [ Math.cos(y), 0, -Math.sin(y) ],
              U = [ Fw[1] * X[2] - Fw[2] * X[1], Fw[2] * X[0] - Fw[0] * X[2], Fw[0] * X[1] - Fw[1] * X[0] ],
              zb = new Float32Array(c * c).fill(-1e9), im = new Float32Array(c * c * 3).fill(55);
        for (const o of O) {
            const P = o.verts.map(v => {
                const p = v.p.map((x, k) => x - mid[k]);
                return [ c / 2 + dot(p, X) * z, c / 2 - dot(p, U) * z, dot(p, Fw) ];
            });
            for (const q of o.faces) {
                const [a, d, g] = q.map(i => P[i]), u = q.map(i => o.verts[i].uv), w = q.map(i => o.verts[i].p),
                             D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
                if (Math.abs(D) < 1e-9)
                    continue;
                const p = w[1].map((x, i) => x - w[0][i]), r = w[2].map((x, i) => x - w[0][i]),
                      n = [ p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0] ].map(
                          x => x * sg),
                      l = Math.hypot(...n) || 1, h = .55 + .6 * Math.abs(dot(n, Fw) * .75 + n[1] * .5) / l,
                      bad = process.env.BACK && dot(n, Fw) < 0;
                for (let yy = Math.max(0, Math.floor(Math.min(a[1], d[1], g[1])));
                     yy <= Math.min(c - 1, Math.max(a[1], d[1], g[1])); yy++)
                    for (let xx = Math.max(0, Math.floor(Math.min(a[0], d[0], g[0])));
                         xx <= Math.min(c - 1, Math.max(a[0], d[0], g[0])); xx++) {
                        const b1 = ((d[1] - g[1]) * (xx - g[0]) + (g[0] - d[0]) * (yy - g[1])) / D,
                              b2 = ((g[1] - a[1]) * (xx - g[0]) + (a[0] - g[0]) * (yy - g[1])) / D, b3 = 1 - b1 - b2;
                        if (b1 < 0 || b2 < 0 || b3 < 0)
                            continue;
                        const Z = b1 * a[2] + b2 * d[2] + b3 * g[2], k = yy * c + xx;
                        if (Z <= zb[k])
                            continue;
                        zb[k] = Z;
                        const m = x => x - Math.floor(x),
                              i = (Math.floor(m(b1 * u[0][1] + b2 * u[1][1] + b3 * u[2][1]) * t.h) * t.w +
                                      Math.floor(m(b1 * u[0][0] + b2 * u[1][0] + b3 * u[2][0]) * t.w)) *
                                  3;
                        for (let j = 0; j < 3; j++)
                            im[k * 3 + j] =
                                bad ? [ 255, 0, 255 ][j] : Math.min(255, 255 * Math.pow(t.rgb[i + j] / 255, .7) * h);
                    }
            }
        }
        for (let yy = 0; yy < C; yy++)
            for (let xx = 0; xx < C; xx++)
                for (let j = 0; j < 3; j++) {
                    let s = 0;
                    for (let q = 0; q < SS * SS; q++)
                        s += im[((yy * SS + (q / SS | 0)) * c + xx * SS + q % SS) * 3 + j];
                    px[((ro * C + yy) * W + vi * C + xx) * 3 + j] = s / SS / SS;
                }
    });
}
fs.writeFileSync(out, SL.png({w : W, h : H, rgb : px, a : Buffer.alloc(W * H, 255)}));
