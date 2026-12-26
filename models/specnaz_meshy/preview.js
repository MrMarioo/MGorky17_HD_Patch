// node preview.js out.png YAW PITCH "frame[@weapon],..." CELL "[BONE:]x,y,z,HALF|-" model.msh texture.png [model.msh texture.png ...] : one row per model, posed by the game animations; frame 0 = rest pose, BONE: = close-up following a bone, MODEL=name of the original (specnaz)
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js'),
      W0 = require('./attach.js'), {readPng} = require('../../tools/pngread.js');
const NAME = process.env.MODEL || 'specnaz', [ out, yaw, pitch, fr, cell, box, ...files ] = process.argv.slice(2);
const C = +cell, K = fr.split(',').map(x => [parseInt(x), x.split('@')[1]]), y = +yaw, e = +pitch;
const PT = W0.points('../orig_all/' + NAME + '.msh'), B = A.bfr('../_test_anim/pliki/' + NAME + '.bfr');
const FW = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ], R = [ Math.cos(y), 0, -Math.sin(y) ];
const U = [ FW[1] * R[2] - FW[2] * R[1], FW[2] * R[0] - FW[0] * R[2], FW[0] * R[1] - FW[1] * R[0] ];
const dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const rows = [];
for (let i = 0; i < files.length; i += 2)
    rows.push(A.load(files[i]).map(o => ({o, t : readPng(files[i + 1])})));
const W = C * K.length, H = C * rows.length, px = Buffer.alloc(W * H * 3, 50), SS = 2, c = C * SS;
const pose = (o, k) => k ? A.poseG(o, B, k) : o.verts.map(v => v.p);
rows.forEach((M, ro) => K.forEach(([ k, gun ], ci) => {
    const all = M.map(q => ({...q, V : pose(q.o, k)}));
    if (gun) {
        const g = W0.weapon(gun, NAME), at = W0.frame(PT.two_hands, B, k);
        for (const o of g.o)
            all.push({
                o,
                t : readPng('../../textures/new/' + g.tex + '.png'),
                V : o.verts.map(v => W0.place(at, v.p.map(x => x * g.k)))
            });
    }
    const ref = rows[0].flatMap(q => pose(q.o, k)), lim = a => [Math.min(...a), Math.max(...a)];
    const [x0, x1] = lim(ref.map(p => dt(p, R))), [ y0, y1 ] = lim(ref.map(p => dt(p, U)));
    let z = c * .9 / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (box && box !== '-') {
        const [bone, at] = box.includes(':') ? box.split(':') : [ '', box ], b = at.split(',').map(Number);
        if (bone && k) {
            const m = B.mat(k, +bone);
            b.splice(0, 3, ...[0, 1, 2].map(i => m[i] * b[0] + m[3 + i] * b[1] + m[6 + i] * b[2] + m[9 + i]));
        }
        z = c / 2 / b[3];
        cx = dt(b, R);
        cy = dt(b, U);
    }
    const zb = new Float32Array(c * c).fill(-1e9), im = new Float32Array(c * c * 3).fill(50);
    for (const {o, V, t} of all) {
        const P = V.map(p => [c / 2 + (dt(p, R) - cx) * z, c / 2 - (dt(p, U) - cy) * z, dt(p, FW)]);
        for (const f of o.faces) {
            const [a, d, g] = f.map(i => P[i]), u = f.map(i => o.verts[i].uv);
            const D = (d[1] - g[1]) * (a[0] - g[0]) + (g[0] - d[0]) * (a[1] - g[1]);
            if (Math.abs(D) < 1e-9)
                continue;
            const w = f.map(i => V[i]), p1 = w[1].map((x, i) => x - w[0][i]), p2 = w[2].map((x, i) => x - w[0][i]);
            const n = [ p1[1] * p2[2] - p1[2] * p2[1], p1[2] * p2[0] - p1[0] * p2[2], p1[0] * p2[1] - p1[1] * p2[0] ];
            const h = .5 + .6 * Math.abs(dt(n, FW) * .8 + n[1] * .5) / (Math.hypot(...n) || 1);
            const xa = Math.max(0, Math.floor(Math.min(a[0], d[0], g[0]))),
                  xb = Math.min(c - 1, Math.max(a[0], d[0], g[0])),
                  ya = Math.max(0, Math.floor(Math.min(a[1], d[1], g[1]))),
                  yb = Math.min(c - 1, Math.max(a[1], d[1], g[1]));
            for (let yy = ya; yy <= yb; yy++)
                for (let xx = xa; xx <= xb; xx++) {
                    const r = ((d[1] - g[1]) * (xx - g[0]) + (g[0] - d[0]) * (yy - g[1])) / D,
                          v = ((g[1] - a[1]) * (xx - g[0]) + (a[0] - g[0]) * (yy - g[1])) / D, q = 1 - r - v;
                    if (r < 0 || v < 0 || q < 0)
                        continue;
                    const Z = r * a[2] + v * d[2] + q * g[2], m = yy * c + xx;
                    if (Z <= zb[m])
                        continue;
                    zb[m] = Z;
                    const [X, Y] = [ 0, 1 ].map(j => {
                        const s = r * u[0][j] + v * u[1][j] + q * u[2][j], n = j ? t.h : t.w;
                        return Math.min(n - 1, Math.floor((s - Math.floor(s)) * n));
                    });
                    for (let j = 0; j < 3; j++)
                        im[m * 3 + j] = Math.min(255, 255 * Math.pow(t.px[(Y * t.w + X) * 3 + j] / 255, .7) * h);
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
