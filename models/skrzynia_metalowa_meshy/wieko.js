// node wieko.js in.png shape.json out.png : gives the lid the hue of the walls (its brightness stays) and measures its painted diagonal bars, which Meshy left flat
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), {W, CELL, PAD, FACES} = require('./uklad.js');
const lib = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [src, shape, out] = process.argv.slice(2), t = readPng(src), S = JSON.parse(fs.readFileSync(shape)),
                   d = Buffer.from(t.rgb), IN = CELL - 2 * PAD, LUM = [ .299, .587, .114 ];
const mean = n => {
    const s = [ 0, 0, 0 ], [ cx, cy ] = FACES[n].at;
    for (let y = PAD; y < CELL - PAD; y++)
        for (let x = PAD; x < CELL - PAD; x++)
            for (let g = 0; g < 3; g++)
                s[g] += d[((cy * CELL + y) * W + cx * CELL + x) * 3 + g];
    return s.map(x => x / IN / IN);
};
const lum = c => c.reduce((a, x, g) => a + x * LUM[g], 0), wall = [ 'front', 'right', 'back' ].map(mean),
      m = [ 0, 1, 2 ].map(g => (wall[0][g] + wall[1][g] + wall[2][g]) / 3), l = mean('lid'),
      f = m.map((x, g) => x / l[g] * lum(l) / lum(m));
const [cx, cy] = FACES.lid.at;
const at = (u, v) => {
    const k = ((cy * CELL + Math.round(PAD + v * IN)) * W + cx * CELL + Math.round(PAD + u * IN)) * 3;
    return lum([ d[k], d[k + 1], d[k + 2] ]);
};
S.lid.bars = [ 1, -1 ].map(s => {
    const L = [];
    for (let i = 0; i < 300; i++) {
        const u = .17 + .66 * i / 300, v0 = .5 + s * (u - .5), h = [];
        if (Math.abs(u - .5) < .05)
            continue;
        for (let e = -36; e <= 36; e++) {
            let a = 0;
            for (let r = -6; r <= 6; r++)
                a += at(u + r * .002, v0 + e * .001 + s * r * .002);
            h.push(a);
        }
        const top = Math.max(...h), low = Math.min(...h);
        let sw = 0, sv = 0;
        h.forEach((x, e) => {
            const q = Math.max(0, x - low - (top - low) * .6);
            sw += q;
            sv += q * (v0 + (e - 36) * .001);
        });
        L.push([ u, sv / sw ]);
    }
    const fit = L => {
        const mu = L.reduce((a, p) => a + p[0], 0) / L.length, mv = L.reduce((a, p) => a + p[1], 0) / L.length,
              k = L.reduce((a, p) => a + (p[0] - mu) * (p[1] - mv), 0) / L.reduce((a, p) => a + (p[0] - mu) ** 2, 0);
        return u => mv + k * (u - mu);
    };
    let V = fit(L);
    for (let r = 0; r < 4; r++)
        V = fit(L.filter(p => Math.abs(p[1] - V(p[0])) < .012));
    return {a : [ .118, V(.118) ], b : [ .882, V(.882) ], err : 0};
});
for (let y = 0; y < CELL; y++)
    for (let x = 0; x < CELL; x++)
        for (let g = 0; g < 3; g++) {
            const k = ((cy * CELL + y) * W + cx * CELL + x) * 3 + g;
            d[k] = Math.min(255, Math.round(d[k] * f[g]));
        }
fs.writeFileSync(shape, JSON.stringify(S));
fs.writeFileSync(out, SL.png({w : W, h : W, rgb : d, a : Buffer.alloc(W * W, 255)}));
const txt = c => c.map(x => x.toFixed(1)).join(' ');
console.log('sciany', txt(m), '| wieko', txt(l), '->', txt(mean('lid')), '| listwy wieka',
    S.lid.bars.map(b => [...b.a, ...b.b].map(x => x.toFixed(3)).join('/')).join(' '));
