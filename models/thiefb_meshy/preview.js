// node preview.js out.png "model|texture;..." YAW PITCH "frame,frame,..." [CELL [[BONE:]x,y,z,HALF]] : one row per model (.msh or .obj), posed by the game animation; frame 0 = rest pose; BONE: makes the close-up follow a bone; PLAIN=1 hides the texture; SPLIT=k draws only objects k,k,..
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js'),
      s = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [out, list, yaw, pitch, fr = '0', cell = '640', box] = process.argv.slice(2), C = +cell,
                                                      K = fr.split(',').map(Number), y = +yaw, e = +pitch;
const obj = f => {
    const V = [], T = [], faces = [];
    for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
        const q = l.trim().split(' ');
        if (q[0] === 'v')
            V.push(q.slice(1, 4).map(Number));
        else if (q[0] === 'vt')
            T.push([ +q[1], 1 - q[2] ]);
        else if (q[0] === 'f')
            faces.push(q.slice(1, 4).map(x => parseInt(x) - 1));
    }
    return [ {verts : V.map((p, i) => ({p, uv : T[i], w : [ [ 0, 100 ] ]})), faces} ];
};
const FW = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ], R = [ Math.cos(y), 0, -Math.sin(y) ];
const U = [ FW[1] * R[2] - FW[2] * R[1], FW[2] * R[0] - FW[0] * R[2], FW[0] * R[1] - FW[1] * R[0] ],
      dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const bfr = A.bfr('../_test_anim/pliki/thiefb.bfr'), rows = list.split(';').map(x => x.split('|'));
const only = process.env.SPLIT ? process.env.SPLIT.split(',').map(Number) : null;
const M = rows.map(([ m, t ]) => (m.endsWith('.obj') ? obj(m) : A.load(m))
                                     .filter((_, i, a) => !only || a.length === 1 || only.includes(i))
                                     .map(o => ({o, t : readPng(t)})));
const W = C * K.length, H = C * rows.length, px = Buffer.alloc(W * H * 3, 50), SS = 2, c = C * SS;
rows.forEach((_, ro) => K.forEach((fk, ci) => {
    const all = M[ro].map(q => ({...q, V : fk ? A.poseG(q.o, bfr, fk) : q.o.verts.map(v => v.p)}));
    const lim = f => all.reduce(
        (a, q) => q.V.reduce(([ l, h ], p) => [Math.min(l, dt(p, f)), Math.max(h, dt(p, f))], a), [ 1e9, -1e9 ]);
    const [x0, x1] = lim(R), [ y0, y1 ] = lim(U);
    let z = c * .92 / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (box) {
        const [bone, at] = box.includes(':') ? box.split(':') : [ '', box ], b = at.split(',').map(Number);
        if (bone && fk) {
            const m = bfr.mat(fk, +bone);
            b.splice(0, 3, ...[0, 1, 2].map(i => m[i] * b[0] + m[3 + i] * b[1] + m[6 + i] * b[2] + m[9 + i]));
        }
        z = c / 2 / b[3];
        cx = dt(b, R);
        cy = dt(b, U);
    }
    const zb = new Float32Array(c * c).fill(-1e9), im = new Float32Array(c * c * 3).fill(50);
    for (const {o, V, t} of all) {
        const P = V.map(p => [c / 2 + (dt(p, R) - cx) * z, c / 2 - (dt(p, U) - cy) * z, dt(p, FW)]);
        const N = new Map();
        for (const f of o.faces) {
            const [a, d, g] = f.map(i => V[i]), p1 = d.map((x, i) => x - a[i]), p2 = g.map((x, i) => x - a[i]);
            const n = [ p1[1] * p2[2] - p1[2] * p2[1], p1[2] * p2[0] - p1[0] * p2[2], p1[0] * p2[1] - p1[1] * p2[0] ];
            for (const i of f) {
                const k = A.key(o.verts[i]), m = N.get(k) || [ 0, 0, 0 ];
                N.set(k, m.map((x, q) => x + n[q]));
            }
        }
        for (const f of o.faces) {
            const [a, d, g] = f.map(i => P[i]), u = f.map(i => o.verts[i].uv),
                         D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
            if (Math.abs(D) < 1e-9)
                continue;
            const n = f.map(i => N.get(A.key(o.verts[i])));
            for (let yy = Math.max(0, Math.floor(Math.min(a[1], d[1], g[1])));
                 yy <= Math.min(c - 1, Math.max(a[1], d[1], g[1])); yy++)
                for (let xx = Math.max(0, Math.floor(Math.min(a[0], d[0], g[0])));
                     xx <= Math.min(c - 1, Math.max(a[0], d[0], g[0])); xx++) {
                    const r = ((d[1] - g[1]) * (xx - g[0]) + (g[0] - d[0]) * (yy - g[1])) / D,
                          v = ((g[1] - a[1]) * (xx - g[0]) + (a[0] - g[0]) * (yy - g[1])) / D, q = 1 - r - v;
                    if (r < 0 || v < 0 || q < 0)
                        continue;
                    const Z = r * a[2] + v * d[2] + q * g[2], k = yy * c + xx;
                    if (Z <= zb[k])
                        continue;
                    zb[k] = Z;
                    const m = x => x - Math.floor(x), e = [ 0, 1, 2 ].map(k => n[0][k] * r + n[1][k] * v + n[2][k] * q);
                    const h =
                        .45 + .65 * Math.abs(dt(e, FW) * .7 + e[1] * .5 + dt(e, R) * .3) / (Math.hypot(...e) || 1);
                    const i = (Math.floor(m(r * u[0][1] + v * u[1][1] + q * u[2][1]) * t.h) * t.w +
                                  Math.floor(m(r * u[0][0] + v * u[1][0] + q * u[2][0]) * t.w)) *
                              3;
                    for (let j = 0; j < 3; j++)
                        im[k * 3 + j] =
                            Math.min(255, (process.env.PLAIN ? 200 : 255 * Math.pow(t.rgb[i + j] / 255, .8)) * h);
                }
        }
    }
    for (let yy = 0; yy < C; yy++)
        for (let xx = 0; xx < C; xx++)
            for (let j = 0; j < 3; j++) {
                let a = 0;
                for (let q = 0; q < SS * SS; q++)
                    a += im[((yy * SS + (q / SS | 0)) * c + xx * SS + q % SS) * 3 + j];
                px[((ro * C + yy) * W + ci * C + xx) * 3 + j] = a / SS / SS;
            }
}));
fs.writeFileSync(out, SL.png({w : W, h : H, rgb : px, a : Buffer.alloc(W * H, 255)}));
