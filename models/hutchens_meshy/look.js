// node look.js model.obj|model.msh texture.png out.png "yaw,pitch[,x,y,z,half];..." [CELL [COLUMNS]] : orthographic views in degrees, optionally a close-up around x,y,z
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [file, texture, out, views, cell = '700', columns = '3'] = process.argv.slice(2);
const t = readPng(texture), C = +cell, SS = 2, c = C * SS, cams = views.split(';').map(v => v.split(',').map(Number));
const V = [], T = [], F = [];
if (file.endsWith('.msh'))
    for (const o of A.load(file)) {
        const b = V.length;
        o.verts.forEach(v => {
            V.push(v.p);
            T.push(v.uv);
        });
        o.faces.forEach(f => F.push(f.map(i => i + b)));
    }
else
    for (const l of fs.readFileSync(file, 'utf8').split('\n')) {
        const w = l.trim().split(/\s+/);
        if (w[0] === 'v')
            V.push([ +w[1], +w[2], +w[3] ]);
        else if (w[0] === 'vt')
            T.push([ +w[1], 1 - w[2] ]);
        else if (w[0] === 'f')
            F.push(w.slice(1, 4).map(x => parseInt(x) - 1));
    }
const lo = [ 1e9, 1e9, 1e9 ], hi = [ -1e9, -1e9, -1e9 ];
V.forEach(p => p.forEach((x, k) => {
    lo[k] = Math.min(lo[k], x);
    hi[k] = Math.max(hi[k], x);
}));
console.log(
    'v', V.length, 'tr', F.length, 'zakres', lo.map((x, k) => x.toFixed(3) + '..' + hi[k].toFixed(3)).join(' '));
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const nx = Math.min(+columns, cams.length), W = nx * C, H = Math.ceil(cams.length / nx) * C;
const px = Buffer.alloc(W * H * 3, 60);
cams.forEach(([ yd, pd, ...box ], ix) => {
    const y = yd / 57.2958, e = pd / 57.2958;
    const N = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ],
          R = [ Math.cos(y), 0, -Math.sin(y) ];
    const U = [ N[1] * R[2] - N[2] * R[1], N[2] * R[0] - N[0] * R[2], N[0] * R[1] - N[1] * R[0] ];
    const mid = box.length ? box.slice(0, 3) : lo.map((x, k) => (x + hi[k]) / 2);
    const z = c / 2 / (box[3] || Math.max(...lo.map((x, k) => hi[k] - x)) * .54);
    const P = V.map(p => {
        const q = p.map((x, k) => x - mid[k]);
        return [ c / 2 + dt(q, R) * z, c / 2 - dt(q, U) * z, dt(q, N) ];
    });
    const zb = new Float32Array(c * c).fill(-1e9), im = new Float32Array(c * c * 3).fill(60);
    for (const f of F) {
        const [a, d, g] = f.map(i => P[i]), u = f.map(i => T[i]), w = f.map(i => V[i]);
        const D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
        if (Math.abs(D) < 1e-9)
            continue;
        const p = w[1].map((x, i) => x - w[0][i]), q = w[2].map((x, i) => x - w[0][i]);
        const n = [ p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0] ];
        const s = dt(n, N) / (Math.hypot(...n) || 1),
              h = .5 + .6 * Math.abs(s * .8 + n[1] / (Math.hypot(...n) || 1) * .3);
        const ya = Math.max(0, Math.floor(Math.min(a[1], d[1], g[1]))),
              yb = Math.min(c - 1, Math.max(a[1], d[1], g[1]));
        const xa = Math.max(0, Math.floor(Math.min(a[0], d[0], g[0]))),
              xb = Math.min(c - 1, Math.max(a[0], d[0], g[0]));
        for (let yy = ya; yy <= yb; yy++)
            for (let xx = xa; xx <= xb; xx++) {
                const r = ((d[1] - g[1]) * (xx - g[0]) + (g[0] - d[0]) * (yy - g[1])) / D;
                const v = ((g[1] - a[1]) * (xx - g[0]) + (a[0] - g[0]) * (yy - g[1])) / D, k = 1 - r - v;
                if (r < 0 || v < 0 || k < 0)
                    continue;
                const Z = r * a[2] + v * d[2] + k * g[2], o = yy * c + xx;
                if (Z <= zb[o])
                    continue;
                zb[o] = Z;
                const fr = x => x - Math.floor(x);
                const i = (Math.floor(fr(r * u[0][1] + v * u[1][1] + k * u[2][1]) * t.h) * t.w +
                              Math.floor(fr(r * u[0][0] + v * u[1][0] + k * u[2][0]) * t.w)) *
                          3;
                for (let j = 0; j < 3; j++)
                    im[o * 3 + j] = Math.min(255, 255 * Math.pow(t.rgb[i + j] / 255, .75) * h);
            }
    }
    for (let yy = 0; yy < C; yy++)
        for (let xx = 0; xx < C; xx++)
            for (let j = 0; j < 3; j++) {
                let a = 0;
                for (let q = 0; q < SS * SS; q++)
                    a += im[((yy * SS + (q / SS | 0)) * c + xx * SS + q % SS) * 3 + j];
                px[(((ix / nx | 0) * C + yy) * W + ix % nx * C + xx) * 3 + j] = a / SS / SS;
            }
});
fs.writeFileSync(out, SL.png({w : W, h : H, rgb : px, a : Buffer.alloc(W * H, 255)}));
