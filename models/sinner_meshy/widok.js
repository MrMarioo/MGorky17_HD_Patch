// node widok.js out.png YAW PITCH "f1,f2,..." [CELL [x,y,z,HALF | bBONE,HALF]] : original row above the new model in real animation frames; frame -1 = rest pose; NEW=1 draws only the new row, OLD=1 only the original
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js'),
      s = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [out, yaw, pitch, fr, cell = '520', box] = process.argv.slice(2), C = +cell, K = fr.split(',').map(Number),
                                          y = +yaw, e = +pitch, B = A.bfr('../_test_anim/pliki/sinner3.bfr'),
                                          {env} = process;
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      FW = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ], R = [ Math.cos(y), 0, -Math.sin(y) ],
      U = [ FW[1] * R[2] - FW[2] * R[1], FW[2] * R[0] - FW[0] * R[2], FW[0] * R[1] - FW[1] * R[0] ];
const row = (m, t) => ({m : A.load(m), t : readPng(t)}),
      pose = (o, k) => k < 0 ? o.verts.map(v => v.p) : A.poseG(o, B, k);
const old = row('../orig/sinner3.msh', '../../textures/out_all/sinnerr.png'), rows = [];
if (!env.NEW)
    rows.push(old);
if (!env.OLD)
    rows.push(row(env.MSH || '_z_cap.msh', env.TEX || 'sinner_tex.png'));
// centre of the original points that hang on a bone
const OV = old.m.flatMap(o => o.verts), mid = (ref, b) => {
    const L = ref.filter((p, i) => OV[i].w.some(w => w[0] === b && w[1] >= 50));
    return [ 0, 1, 2 ].map(k => L.reduce((t, p) => t + p[k], 0) / L.length);
};
const W = C * K.length, H = C * rows.length, px = Buffer.alloc(W * H * 3, 50), SS = 2, c = C * SS;
rows.forEach(({m, t}, ro) => K.forEach((k, ci) => {
    const ref = old.m.flatMap(o => pose(o, k)), X = ref.map(p => dt(p, R)), Y = ref.map(p => dt(p, U)),
          x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y);
    let z = c * .8 / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (box) {
        const q = box.split(','), b = q[0][0] === 'b' ? [...mid(ref, +q[0].slice(1)), +q[1] ] : q.map(Number);
        z = c / 2 / b[3];
        cx = dt(b, R);
        cy = dt(b, U);
    }
    const zb = new Float32Array(c * c).fill(-1e9), im = new Float32Array(c * c * 3).fill(50);
    for (const o of m) {
        const V = pose(o, k), P = V.map(p => [c / 2 + (dt(p, R) - cx) * z, c / 2 - (dt(p, U) - cy) * z, dt(p, FW)]);
        for (const f of o.faces) {
            const [a, d, g] = f.map(i => P[i]), u = f.map(i => o.verts[i].uv),
                         D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
            if (Math.abs(D) < 1e-9)
                continue;
            const w = f.map(i => V[i]), p1 = w[1].map((x, i) => x - w[0][i]), p2 = w[2].map((x, i) => x - w[0][i]),
                  n = [ p1[1] * p2[2] - p1[2] * p2[1], p1[2] * p2[0] - p1[0] * p2[2], p1[0] * p2[1] - p1[1] * p2[0] ],
                  h = .5 + .6 * Math.abs(dt(n, FW) * .8 + n[1] * .5) / (Math.hypot(...n) || 1);
            for (let yy = Math.max(0, Math.floor(Math.min(a[1], d[1], g[1])));
                 yy <= Math.min(c - 1, Math.max(a[1], d[1], g[1])); yy++)
                for (let xx = Math.max(0, Math.floor(Math.min(a[0], d[0], g[0])));
                     xx <= Math.min(c - 1, Math.max(a[0], d[0], g[0])); xx++) {
                    const r = ((d[1] - g[1]) * (xx - g[0]) + (g[0] - d[0]) * (yy - g[1])) / D,
                          v = ((g[1] - a[1]) * (xx - g[0]) + (a[0] - g[0]) * (yy - g[1])) / D, q = 1 - r - v;
                    if (r < 0 || v < 0 || q < 0)
                        continue;
                    const Z = r * a[2] + v * d[2] + q * g[2], i0 = yy * c + xx;
                    if (Z <= zb[i0])
                        continue;
                    zb[i0] = Z;
                    const md = x => x - Math.floor(x),
                          i = (Math.floor(md(r * u[0][1] + v * u[1][1] + q * u[2][1]) * t.h) * t.w +
                                  Math.floor(md(r * u[0][0] + v * u[1][0] + q * u[2][0]) * t.w)) *
                              3;
                    for (let j = 0; j < 3; j++)
                        im[i0 * 3 + j] = Math.min(255, 255 * Math.pow(t.rgb[i + j] / 255, .7) * h);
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
