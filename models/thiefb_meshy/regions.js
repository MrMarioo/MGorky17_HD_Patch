// node regions.js "model.msh|texture;..." : mean brightness and colour of the same body regions, weighted by surface area
const fs = require('fs'), A = require('../../tools/anim_lib.js'), s = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const REG = {
    cap : (x, y, z) => y > 25.7,
    fur : (x, y, z) => y > 24.1 && y < 25.3 && z < .3,
    face : (x, y, z) => y > 23.1 && y < 25 && z > 1.5 && Math.abs(x) < .95,
    neck : (x, y, z) => y > 22.7 && y < 23.6 && z < .9,
    hands : (x, y, z) => y < 13.6 && Math.abs(x) > 4.4,
    'belly stripes' : (x, y, z) => y > 16.6 && y < 19.2 && z > .8 && Math.abs(x) < 1.7,
    sleeves : (x, y, z) => y > 14.8 && y < 18.4 && Math.abs(x) > 3.3,
    backpack : (x, y, z) => z < -2.3 && y > 18.8 && y < 22.6,
    holster : (x, y, z) => x < -3.05 && y > 9.8 && y < 14 && Math.abs(x) < 4.2,
    trousers : (x, y, z) => y > 4.6 && y < 14.8 && Math.abs(x) < 2.6,
    boots : (x, y, z) => y < 1.3
};
const rows = process.argv[2].split(';').map(r => {
    const [m, t] = r.split('|'), T = readPng(t), sum = {};
    for (const o of A.load(m))
        for (const f of o.faces) {
            const v = f.map(i => o.verts[i]), [ a, b, c ] = v.map(q => q.p), e = b.map((x, k) => x - a[k]),
                  g = c.map((x, k) => x - a[k]);
            const area =
                      Math.hypot(e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]) / 2,
                  n = Math.max(1, Math.ceil(Math.sqrt(area * 150)));
            for (let i = 0; i < n; i++)
                for (let j = 0; j < n; j++) {
                    let p = (i + .5) / n, q = (j + .5) / n;
                    if (p + q > 1)
                        [p, q] = [ 1 - p, 1 - q ];
                    const w = [ 1 - p - q, p, q ],
                          P = [ 0, 1, 2 ].map(k => w.reduce((r, x, l) => r + x * v[l].p[k], 0)),
                          [ u, h ] = [ 0, 1 ].map(k => w.reduce((r, x, l) => r + x * v[l].uv[k], 0));
                    const at =
                              (Math.floor((h - Math.floor(h)) * T.h) * T.w + Math.floor((u - Math.floor(u)) * T.w)) * 3,
                          C = [ 0, 1, 2 ].map(k => T.rgb[at + k]);
                    for (const [r, test] of [...Object.entries(REG), [ 'whole', () => true ]])
                        if (test(...P)) {
                            const z = sum[r] ??= [ 0, 0, 0, 0, 0 ], d = area / n / n,
                                  L = C[0] * .299 + C[1] * .587 + C[2] * .114;
                            C.forEach((x, k) => z[k] += x * d);
                            z[3] += d;
                            z[4] += L * L * d;
                        }
                }
        }
    return sum;
});
for (const r of [...Object.keys(REG), 'whole'])
    console.log(r.padEnd(14),
        rows.map(q => {
                const [a, b, c, w, l2] = q[r] || [ 0, 0, 0, 1, 0 ], L = (a * .299 + b * .587 + c * .114) / w;
                return 'L ' + L.toFixed(0).padStart(3) + ' +-' +
                       Math.sqrt(Math.max(0, l2 / w - L * L)).toFixed(0).padStart(2) + ' rgb ' +
                       [ a, b, c ].map(x => (x / w).toFixed(0)).join(',').padEnd(12);
            })
            .join(' | '));
