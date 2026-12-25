const fs = require('fs'), L = require('../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8');
const rd = new Function('require',
    s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [od, dsc, nd, out] = process.argv.slice(2);
const fr =
    fs.readFileSync(dsc, 'utf8').split(/\r?\n/).filter(l => /\.3df$/i.test(l)).filter((v, i, a) => a.indexOf(v) === i);
const bg = rd(__dirname + '/../lighting/tlo_citadel/o.png');
const G = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') +
                                      ';return {decode3df,parse3df};')(require);
const dec = f => {
    const b = fs.readFileSync(f);
    if (G.parse3df(b).fmt !== 'argb4444') {
        const t = G.decode3df(b);
        const px = [];
        for (let i = 0; i < t.w * t.h; i++)
            px.push([ -1, t.rgb[i * 3] / 255, t.rgb[i * 3 + 1] / 255, t.rgb[i * 3 + 2] / 255 ]);
        return {W : t.w, Hh : t.h, px};
    }
    let p = 0;
    for (let i = 0; i < 4; i++) {
        while (b[p] !== 10)
            p++;
        p++;
    }
    const h = b.toString('latin1', 0, p);
    const W = +h.match(/lod range: \d+ (\d+)/)[1];
    const px = [];
    for (let i = 0; i < W * W; i++) {
        const v = b.readUInt16BE(p + i * 2);
        px.push([ (v >> 12) / 15, (v >> 8 & 15) / 15, (v >> 4 & 15) / 15, (v & 15) / 15 ]);
    }
    return {W, Hh : W, px};
};
const C = 150, K = Math.min(9, fr.length), R = Math.ceil(fr.length / K), W = K * C, H = 2 * R * C + 20,
      o = Buffer.alloc(W * H * 3, 40);
fr.forEach((nm, n) => {
    [[ 0, od + '/' + nm ],
        [ 1, fs.existsSync(nd + '/' + nm) ? nd + '/' + nm : nd + '/klatka' + String(n + 1).padStart(2, '0') + '.3df' ]]
        .forEach(([ t, f ]) => {
            const T = dec(f);
            const ox = (n % K) * C, oy = t * (R * C + 20) + (n / K | 0) * C;
            for (let y = 0; y < C; y++)
                for (let x = 0; x < C; x++) {
                    const q = T.px[(y * T.Hh / C | 0) * T.W + (x * T.W / C | 0)];
                    const bi = ((300 + y) * bg.w + 500 + x) * 3;
                    for (let k = 0; k < 3; k++)
                        o[((oy + y) * W + ox + x) * 3 + k] =
                            Math.min(255, q[0] < 0 ? q[k + 1] * 255 + bg.rgb[bi + k]
                                                   : q[0] * q[k + 1] * 255 + (1 - q[0]) * bg.rgb[bi + k]);
                }
        });
});
fs.writeFileSync(out, L.png({w : W, h : H, rgb : o, a : Buffer.alloc(W * H, 255)}));
