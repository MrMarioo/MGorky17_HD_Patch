// node szesc6.js MODEL texture.png out.png [YAW0] : six orthographic views of a person at one scale (front, side, back, three slanted), with a margin and even light; POSE=anim.bfr,frame shows an animation frame; the top is drawn as a plain closed jacket
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [model, texture, out, yaw0 = '0'] = process.argv.slice(2), t = readPng(texture),
                                   O = A.load('../orig_all/' + model + '.msh');
const VIEWS = [ [ 0, .05 ], [ Math.PI / 2, .05 ], [ Math.PI, .05 ], [ .65, .25 ], [ -.65, .25 ], [ 3.8, .25 ] ],
      C = 800, SS = 2, c = C * SS, W = C * 3, H = C * 2, px = Buffer.alloc(W * H * 3, 60);
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
O.forEach(o => o.verts.forEach(v => v.bind = v.p));
if (process.env.POSE) {
    const [b, k] = process.env.POSE.split(','), B = A.bfr(b);
    for (const o of O) {
        const P = A.poseG(o, B, +k);
        o.verts.forEach((v, i) => v.p = P[i]);
    }
}
const all = O.flatMap(o => o.verts.map(v => v.p)),
      mid = [ 0, 1, 2 ].map(k => (Math.min(...all.map(p => p[k])) + Math.max(...all.map(p => p[k]))) / 2),
      zoom = c * .43 / Math.max(...all.map(p => Math.hypot(p[0] - mid[0], p[1] - mid[1], p[2] - mid[2])));
// bilinear sample; the original textures are only 256 px
const tex = (u, v) => {
    const x = (u - Math.floor(u)) * t.w - .5, y = (v - Math.floor(v)) * t.h - .5, x0 = Math.floor(x),
          y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const at = (a, b, k) => t.rgb[((b + t.h) % t.h * t.w + (a + t.w) % t.w) * 3 + k];
    return [ 0, 1, 2 ].map(k => (at(x0, y0, k) * (1 - fx) + at(x0 + 1, y0, k) * fx) * (1 - fy) +
                                (at(x0, y0 + 1, k) * (1 - fx) + at(x0 + 1, y0 + 1, k) * fx) * fy);
};
// Closed opaque jacket down to the hips instead of the thin cropped top of the original (last object = body without hair); p is the bind position.
const cover = (o, p, q) => {
    const jeans = q[2] > q[0] + 5, skin = q[0] - q[2] > 45 && q[0] > 120, y = p[1];
    if (o !== O[O.length - 1] || y > 22 || y < 12.5 || (skin && (y > 21.4 || y < 14.2)) ||
        (y < 15.3 && (jeans || skin)))
        return q;
    return Math.abs(p[0] - .05) < .07 && p[2] > .3 ? [ 120, 112, 100 ] : [ 62, 50, 40 ];
};
VIEWS.forEach(([ y, e ], ix) => {
    y += +yaw0;
    const F = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ],
          R = [ Math.cos(y), 0, -Math.sin(y) ],
          U = [ F[1] * R[2] - F[2] * R[1], F[2] * R[0] - F[0] * R[2], F[0] * R[1] - F[1] * R[0] ];
    const zb = new Float32Array(c * c).fill(-1e9), im = new Float32Array(c * c * 3).fill(60);
    for (const o of O) {
        const P = o.verts.map(v => {
            const p = v.p.map((x, k) => x - mid[k]);
            return [ c / 2 + dt(p, R) * zoom, c / 2 - dt(p, U) * zoom, dt(p, F) ];
        });
        for (const f of o.faces) {
            const [a, d, g] = f.map(i => P[i]), u = f.map(i => o.verts[i].uv), w = f.map(i => o.verts[i].p),
                         D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
            if (Math.abs(D) < 1e-9)
                continue;
            const p = w[1].map((q, i) => q - w[0][i]), r = w[2].map((q, i) => q - w[0][i]),
                  n = [ p[1] * r[2] - p[2] * r[1], p[2] * r[0] - p[0] * r[2], p[0] * r[1] - p[1] * r[0] ],
                  h = .8 + .3 * Math.abs(dt(n, F)) / (Math.hypot(...n) || 1);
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
                    const e = f.map(i => o.verts[i].bind);
                    const q = cover(o, [ 0, 1, 2 ].map(k => b1 * e[0][k] + b2 * e[1][k] + b3 * e[2][k]),
                        tex(b1 * u[0][0] + b2 * u[1][0] + b3 * u[2][0], b1 * u[0][1] + b2 * u[1][1] + b3 * u[2][1]));
                    for (let j = 0; j < 3; j++)
                        im[k * 3 + j] = Math.min(255, 255 * Math.pow(q[j] / 255, .75) * h);
                }
        }
    }
    const ox = ix % 3 * C, oy = (ix / 3 | 0) * C;
    for (let yy = 0; yy < C; yy++)
        for (let xx = 0; xx < C; xx++)
            for (let j = 0; j < 3; j++) {
                let a = 0;
                for (let q = 0; q < SS * SS; q++)
                    a += im[((yy * SS + (q / SS | 0)) * c + xx * SS + q % SS) * 3 + j];
                px[((oy + yy) * W + ox + xx) * 3 + j] = a / SS / SS;
            }
});
fs.writeFileSync(out, SL.png({w : W, h : H, rgb : px, a : Buffer.alloc(W * H, 255)}));
console.log(out, W, H, 'tekstura', t.w, t.h);
