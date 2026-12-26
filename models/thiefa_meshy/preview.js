// node preview.js out.png YAW PITCH "frame,frame,..." CELL "BONE:x,y,z,HALF" model1 tex1 [model2 tex2 ...] : one row per model, posed by the game animations; frame -1 = rest pose; the close-up follows BONE ("" = whole figure)
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [out, yaw, pitch, frames, cell, box, ...files] = process.argv.slice(2);
const C = +cell, K = frames.split(',').map(Number), y = +yaw, e = +pitch, SS = 2, c = C * SS;
const FW = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ], R = [ Math.cos(y), 0, -Math.sin(y) ];
const U = [ FW[1] * R[2] - FW[2] * R[1], FW[2] * R[0] - FW[0] * R[2], FW[0] * R[1] - FW[1] * R[0] ];
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const B = A.bfr('../_test_anim/pliki/thiefa.bfr'), ref = A.load('../orig_all/thiefa.msh')[0];
const posed = (o, k) => k < 0 ? o.verts.map(v => v.p) : A.poseG(o, B, k);
const rows = [];
for (let i = 0; i < files.length; i += 2)
    rows.push({o : A.load(files[i])[0], t : readPng(files[i + 1])});
const W = C * K.length, H = C * rows.length, px = Buffer.alloc(W * H * 3, 50);
const range = a => [a.reduce((p, q) => Math.min(p, q)), a.reduce((p, q) => Math.max(p, q))];
rows.forEach(({o, t}, ro) => K.forEach((fk, ci) => {
    const V = posed(o, fk), whole = posed(ref, fk);
    let [x0, x1] = range(whole.map(p => dt(p, R))), [ y0, y1 ] = range(whole.map(p => dt(p, U)));
    let z = c * .88 / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (box) {
        const [bone, at] = box.split(':'), b = at.split(',').map(Number), m = fk < 0 ? null : B.mat(fk, +bone);
        const p = m ? [ 0, 1, 2 ].map(i => m[i] * b[0] + m[3 + i] * b[1] + m[6 + i] * b[2] + m[9 + i]) : b;
        z = c / 2 / b[3];
        cx = dt(p, R);
        cy = dt(p, U);
    }
    const zb = new Float32Array(c * c).fill(-1e9), im = new Float32Array(c * c * 3).fill(50);
    const P = V.map(p => [c / 2 + (dt(p, R) - cx) * z, c / 2 - (dt(p, U) - cy) * z, dt(p, FW)]);
    for (const f of o.faces) {
        const [a, d, g] = f.map(i => P[i]), u = f.map(i => o.verts[i].uv), w = f.map(i => V[i]);
        const D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
        if (Math.abs(D) < 1e-9)
            continue;
        const p = w[1].map((x, i) => x - w[0][i]), q = w[2].map((x, i) => x - w[0][i]);
        const n = [ p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0] ];
        const h = .5 + .6 * Math.abs(dt(n, FW) * .8 + n[1] * .5) / (Math.hypot(...n) || 1);
        const ya = Math.max(0, Math.floor(Math.min(a[1], d[1], g[1]))),
              yb = Math.min(c - 1, Math.max(a[1], d[1], g[1]));
        const xa = Math.max(0, Math.floor(Math.min(a[0], d[0], g[0]))),
              xb = Math.min(c - 1, Math.max(a[0], d[0], g[0]));
        for (let yy = ya; yy <= yb; yy++)
            for (let xx = xa; xx <= xb; xx++) {
                const r = ((d[1] - g[1]) * (xx - g[0]) + (g[0] - d[0]) * (yy - g[1])) / D;
                const v = ((g[1] - a[1]) * (xx - g[0]) + (a[0] - g[0]) * (yy - g[1])) / D, s = 1 - r - v;
                if (r < 0 || v < 0 || s < 0)
                    continue;
                const Z = r * a[2] + v * d[2] + s * g[2], k = yy * c + xx;
                if (Z <= zb[k])
                    continue;
                zb[k] = Z;
                const fr = x => x - Math.floor(x), tu = fr(r * u[0][0] + v * u[1][0] + s * u[2][0]);
                const tv = fr(r * u[0][1] + v * u[1][1] + s * u[2][1]);
                const i = (Math.floor(tv * t.h) * t.w + Math.floor(tu * t.w)) * 3;
                for (let j = 0; j < 3; j++)
                    im[k * 3 + j] = Math.min(255, 255 * Math.pow(t.rgb[i + j] / 255, .75) * h);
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
