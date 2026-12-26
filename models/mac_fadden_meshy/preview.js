// node preview.js out.png YAW PITCH "frame[@weapon@attach],..." [CELL [[BONE:]x,y,z,HALF]] : model in the game (top) and the new one, posed by the game animations; frame 0 = rest pose; BONE: makes the close-up follow a bone; ONLY=o|n draws one kind of row, NEWMSH and NEWTEX replace the files, NEWTEX=a.png;b.png draws the new model once per texture
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js'),
      W0 = require('./attach.js'), s = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [out, yaw, pitch, fr, cell = '640', box] = process.argv.slice(2), C = +cell,
                                          K = fr.split(',').map(x => [parseInt(x), ...x.split('@').slice(1)]), y = +yaw,
                                          e = +pitch;
const N = [ 'mac_fadden' ], GAME = '../raw_all/gfx_3d/mac_fadden.msh', PT = W0.points('../orig_all/mac_fadden.msh');
const FW = [ Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e) ], R = [ Math.cos(y), 0, -Math.sin(y) ],
      U = [ FW[1] * R[2] - FW[2] * R[1], FW[2] * R[0] - FW[0] * R[2], FW[0] * R[1] - FW[1] * R[0] ],
      dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const bfr = N.map(n => A.bfr((process.env.BFR || '../_test_anim/pliki/' + n + '.bfr'))), cache = {},
      tex = f => cache[f] ??= readPng(f);
// Closed opaque jacket instead of the thin cropped top of the original, as in szesc6.js; p is the rest position.
const cover = (p, q) => {
    const jeans = q[2] > q[0] + 5, skin = q[0] - q[2] > 45 && q[0] > 120, y = p[1];
    if (y > 22 || y < 12.5 || (skin && (y > 21.4 || y < 14.2)) || (y < 15.3 && (jeans || skin)))
        return q;
    return Math.abs(p[0] - .05) < .07 && p[2] > .3 ? [ 120, 112, 100 ] : [ 62, 50, 40 ];
};
const rows =
          [
              [ GAME, '../../textures/out_all/mac_fadden.png' ],
              ...(process.env.NEWTEX || 'mf_tex.png').split(';').map(t => [process.env.NEWMSH || '_z_cap.msh', t])
          ].filter((_, k) => !process.env.ONLY || 'on'[Math.min(k, 1)] === process.env.ONLY),
      M = rows.map(
          ([ m, t ]) => [A.load(m).map((o, k, l) => ({o, i : 0, t : tex(t), cv : m === GAME && k === l.length - 1}))]),
      O0 = [ A.load(GAME).map(o => ({o, i : 0})) ];
const W = C * K.length, H = C * rows.length, px = Buffer.alloc(W * H * 3, 50), SS = 2, c = C * SS;
rows.forEach((_, ro) => K.forEach((fk, ci) => {
    const all =
        M[ro].flat().map(q => ({...q, V : fk[q.i] ? A.poseG(q.o, bfr[q.i], fk[q.i]) : q.o.verts.map(v => v.p)}));
    if (fk[1]) {
        const g = W0.weapon(fk[1]), at = W0.frame(PT[fk[2] || 'two_hands'], bfr[0], fk[0]);
        for (const o of g.o)
            all.push({
                o,
                i : 0,
                t : tex(
                    [ 'new', 'out_all' ].map(d => '../../textures/' + d + '/' + g.tex + '.png').find(fs.existsSync)),
                V : o.verts.map(v => W0.place(at, v.p.map(x => x * g.k)))
            });
    }
    const ref = O0.flat().flatMap(q => fk[q.i] ? A.poseG(q.o, bfr[q.i], fk[q.i]) : q.o.verts.map(v => v.p)),
          X = ref.map(p => dt(p, R)), Y = ref.map(p => dt(p, U)),
          lim = a => [a.reduce((p, q) => Math.min(p, q)), a.reduce((p, q) => Math.max(p, q))];
    let [x0, x1] = lim(X), [ y0, y1 ] = lim(Y), z = c * .9 / Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2,
             cy = (y0 + y1) / 2;
    if (box) {
        const [bone, at] = box.includes(':') ? box.split(':') : [ '', box ], b = at.split(',').map(Number);
        if (bone && fk[0]) {
            const m = bfr[0].mat(fk[0], +bone);
            b.splice(0, 3, ...[0, 1, 2].map(i => m[i] * b[0] + m[3 + i] * b[1] + m[6 + i] * b[2] + m[9 + i]));
        }
        z = c / 2 / b[3];
        cx = dt(b, R);
        cy = dt(b, U);
    }
    const zb = new Float32Array(c * c).fill(-1e9), im = new Float32Array(c * c * 3).fill(50);
    for (const {o, V, t, cv} of all) {
        const P = V.map(p => [c / 2 + (dt(p, R) - cx) * z, c / 2 - (dt(p, U) - cy) * z, dt(p, FW)]);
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
                    const Z = r * a[2] + v * d[2] + q * g[2], k = yy * c + xx;
                    if (Z <= zb[k])
                        continue;
                    zb[k] = Z;
                    const m = x => x - Math.floor(x),
                          i = (Math.floor(m(r * u[0][1] + v * u[1][1] + q * u[2][1]) * t.h) * t.w +
                                  Math.floor(m(r * u[0][0] + v * u[1][0] + q * u[2][0]) * t.w)) *
                              3;
                    const col = [ 0, 1, 2 ].map(j => t.rgb[i + j]), z = cv ? cover([ 0, 1,
                        2 ].map(j => r * o.verts[f[0]].p[j] + v * o.verts[f[1]].p[j] + q * o.verts[f[2]].p[j]),
                                                                                 col)
                                                                           : col;
                    for (let j = 0; j < 3; j++)
                        im[k * 3 + j] = Math.min(255, 255 * Math.pow(z[j] / 255, .7) * h);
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
