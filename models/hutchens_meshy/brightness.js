// node brightness.js model.msh texture.png [model.msh texture.png ...] : mean colour of skin, hair, dress and shoes over the surface of the rest pose; first pair may be the original
const fs = require('fs'), A = require('../../tools/anim_lib.js'),
      g17 = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    g17.slice(0, g17.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const kind = (p, [ r, g, b ]) => {
    const [x, y, z] = p, light = .299 * r + .587 * g + .114 * b;
    if (y < 1.5)
        return y > .5 ? 'buty' : null;
    if (y > 2.6 && y < 10.4)
        return 'nogi';
    if (y > 22.8 && r > 2.3 * b && r - b > 60)
        return 'wlosy';
    if (y > 22.8 && y < 24.8 && z > .1 && Math.abs(x + .1) < .8)
        return 'twarz';
    if (y > 11.4 && y < 13 && Math.abs(x) > 2.9 && light > 60)
        return 'dlonie';
    return y > 14 && y < 18 && Math.abs(x) < 1.5 ? 'sukienka' : null;
};
const a = process.argv.slice(2);
for (let q = 0; q < a.length; q += 2) {
    const t = readPng(a[q + 1]), sum = {};
    for (const o of A.load(a[q]))
        for (const f of o.faces) {
            const v = f.map(i => o.verts[i]), e = [ 1, 2 ].map(k => v[k].p.map((x, c) => x - v[0].p[c]));
            const area = Math.hypot(e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2],
                             e[0][0] * e[1][1] - e[0][1] * e[1][0]) /
                         2;
            const n = Math.max(3, Math.min(40, Math.ceil(Math.sqrt(area) * 25)));
            for (let i = 0; i < n; i++)
                for (let j = 0; j < n - i; j++) {
                    const g = [ (i + 1 / 3) / n, (j + 1 / 3) / n ], w = [ 1 - g[0] - g[1], ...g ],
                          at = k => v.reduce((s, x, c) => s + k(x) * w[c], 0);
                    const m = x => x - Math.floor(x),
                          k = (Math.floor(m(at(x => x.uv[1])) * t.h) * t.w + Math.floor(m(at(x => x.uv[0])) * t.w)) * 3;
                    const c = [ t.rgb[k], t.rgb[k + 1], t.rgb[k + 2] ],
                          name = kind([ 0, 1, 2 ].map(d => at(x => x.p[d])), c);
                    if (!name)
                        continue;
                    const r = sum[name] ??= [ 0, 0, 0, 0 ], s = area / (n * n);
                    c.forEach((x, d) => r[d] += x * s);
                    r[3] += s;
                }
        }
    console.log(a[q], a[q + 1]);
    for (const [k, r] of Object.entries(sum).sort()) {
        const c = r.slice(0, 3).map(x => x / r[3]);
        console.log('  ' + k.padEnd(9), 'jasnosc', (.299 * c[0] + .587 * c[1] + .114 * c[2]).toFixed(1).padStart(6),
            ' rgb', c.map(x => x.toFixed(0)).join(' '), ' pow.', r[3].toFixed(1));
    }
}
