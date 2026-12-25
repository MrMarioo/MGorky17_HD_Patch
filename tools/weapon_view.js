// node weapon_view.js list.txt out.png name1,name2,... [dir=nowe] - original above, new below; the cross marks the hand at (0,0,0)
const fs = require('fs'), {readChunks, parseObject} = require('./msh_smooth.js'), L = require('./spr_lib.js');
const s = fs.readFileSync(__dirname + '/g17tex.js', 'utf8'),
      readPng = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [li, out, ns,
    dir = 'nowe'] = process.argv.slice(2),
          M = new Map(
              fs.readFileSync(li, 'utf8').trim().split(/\r?\n/).map(l => l.trim().split(/\s+/)).map(a => [a[1], a])),
          N = ns.split(','), cw = 600, ch = 250, W = cw * 3, H = N.length * (ch * 2 + 10),
          O = Buffer.alloc(W * H * 3, 48);
const ld = f => {
    const c = readChunks(fs.readFileSync(f)), i = c.findIndex(x => x.type === 4);
    return parseObject(c[i].raw, c[i + 1].raw, c[i + 2].raw, c[i + 3].raw);
};
N.forEach((n, r) => {
    const [src, , tx] = M.get(n), o = ld(`../orig_all/${n}.msh`), q = ld(`${dir}/${n}.msh`), A = [
        [ o, readPng(`tex/${tx}.png`) ],
        [ q, readPng(fs.existsSync(`${dir}/${tx}.png`) ? `${dir}/${tx}.png` : `glb/${src}.png`) ]
    ];
    const all = [...o.verts, ...q.verts ].map(v => v.p), lo = [ 0, 1, 2 ].map(k => Math.min(...all.map(p => p[k]))),
          hi = [ 0, 1, 2 ].map(k => Math.max(...all.map(p => p[k]))), c = lo.map((x, k) => (x + hi[k]) / 2),
          d = hi.map((x, k) => x - lo[k]), ax = [ 0, 1, 2 ].sort((a, b) => d[b] - d[a]),
          e = k => [0, 1, 2].map(i => +(i === k)),
          cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const X = e(ax[0]), Y = e(ax[1]), Z = cr(X, Y), ng = v => v.map(x => -x),
          V = [ [ X, Y, Z ], [ X, ng(Z), Y ], [ ng(X), Y, ng(Z) ] ],
          k = Math.min(cw * .94 / d[ax[0]], ch * .94 / d[ax[1]]),
          dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    A.forEach(([ m, t ], ro) => V.forEach(([ R, U, F ], co) => {
        const x0 = co * cw, y0 = r * (ch * 2 + 10) + ro * ch, B = new Float32Array(cw * ch).fill(-1e9), pt = p => {
            const z = p.map((v, i) => v - c[i]);
            return [ cw / 2 + dt(z, R) * k, ch / 2 - dt(z, U) * k, dt(z, F) ];
        }, P = m.verts.map(v => pt(v.p));
        for (const f of m.faces) {
            const [a, b, g] = f.map(i => P[i]), T = f.map(i => m.verts[i].uv),
                         D = (b[1] - g[1]) * (a[0] - g[0]) + (g[0] - b[0]) * (a[1] - g[1]);
            if (Math.abs(D) < 1e-9)
                continue;
            const u = f.map(i => m.verts[i].p),
                  n = cr(u[1].map((v, i) => v - u[0][i]), u[2].map((v, i) => v - u[0][i])), nl = Math.hypot(...n) || 1,
                  sh = .45 + .65 * Math.abs(dt(n, F.map((v, i) => v * .8 + U[i] * .6)) / nl);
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
                          tx = Math.floor(w(r1 * T[0][0] + r2 * T[1][0] + r3 * T[2][0]) * t.w),
                          ty = Math.floor(w(r1 * T[0][1] + r2 * T[1][1] + r3 * T[2][1]) * t.h), i = (ty * t.w + tx) * 3,
                          j = ((y0 + y) * W + x0 + x) * 3;
                    for (let h = 0; h < 3; h++)
                        O[j + h] = Math.min(255, 255 * Math.pow(t.rgb[i + h] / 255, .75) * sh);
                }
        }
        const h = pt([ 0, 0, 0 ]);
        for (let i = -9; i <= 9; i++)
            for (const [x, y] of [[ h[0] + i, h[1] ], [ h[0], h[1] + i ]]) {
                const xx = Math.round(x), yy = Math.round(y);
                if (xx >= 0 && yy >= 0 && xx < cw && yy < ch) {
                    const j = ((y0 + yy) * W + x0 + xx) * 3;
                    O[j] = 0;
                    O[j + 1] = 255;
                    O[j + 2] = 0;
                }
            }
    }));
});
fs.writeFileSync(out, L.png({w : W, h : H, rgb : O, a : Buffer.alloc(W * H, 255)}));
