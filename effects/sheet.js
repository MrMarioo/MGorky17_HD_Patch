const fs = require('fs'), path = require('path'), L = require('../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8');
const g = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') +
                                      ';return {decode3df,parse3df};')(require);
const [dir, out] = process.argv.slice(2), C = 96, rows = [];
for (const e of fs.readdirSync(dir).sort()) {
    const fs3 = fs.readdirSync(path.join(dir, e)).filter(f => f.endsWith('.3df')).sort();
    rows.push({
        e,
        f : fs3.map(f => {
            const b = fs.readFileSync(path.join(dir, e, f));
            const t = g.decode3df(b);
            return {f, t};
        })
    });
}
const W = Math.max(...rows.map(r => r.f.length)) * C, H = rows.length * (C + 14), rgb = Buffer.alloc(W * H * 3, 30);
rows.forEach((r, ri) => {
    console.log(r.e, r.f.map(x => x.f + ':' + x.t.w + 'x' + x.t.h + ':' + x.t.H.fmt).join(' '));
    r.f.forEach((x, ci) => {
        const t = x.t;
        for (let y = 0; y < C; y++)
            for (let X = 0; X < C; X++) {
                const i = ((y * t.h / C | 0) * t.w + (X * t.w / C | 0)) * 3,
                      o = ((ri * (C + 14) + y) * W + ci * C + X) * 3;
                for (let k = 0; k < 3; k++)
                    rgb[o + k] = t.rgb[i + k];
            }
    });
});
fs.writeFileSync(out, L.png({w : W, h : H, rgb, a : Buffer.alloc(W * H, 255)}));
