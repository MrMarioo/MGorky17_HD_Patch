const fs = require('fs'), L = require('../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../tools/g17tex.js', 'utf8');
const G = new Function('require', s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') +
                                      ';return {readPng,decode3df,parse3df};')(require),
      rd = G.readPng;
const [od, dsc, we, wy] = process.argv.slice(2);
fs.mkdirSync(wy, {recursive : true});
const fr =
    fs.readFileSync(dsc, 'utf8').split(/\r?\n/).filter(l => /\.3df$/i.test(l)).filter((v, i, a) => a.indexOf(v) === i);
const eo = f => {
    const b = fs.readFileSync(f);
    if (G.parse3df(b).fmt !== 'argb4444') {
        const t = G.decode3df(b);
        let q = 0;
        for (let i = 0; i < t.rgb.length; i++)
            q += t.rgb[i] / 255;
        return q / t.rgb.length;
    }
    let p = 0;
    for (let i = 0; i < 4; i++) {
        while (b[p] !== 10)
            p++;
        p++;
    }
    const W = +b.toString('latin1', 0, p).match(/lod range: \d+ (\d+)/)[1];
    let t = 0;
    for (let i = 0; i < W * W; i++) {
        const v = b.readUInt16BE(p + i * 2);
        t += (v >> 12) / 15 * ((v >> 8 & 15) + (v >> 4 & 15) + (v & 15)) / 45;
    }
    return t / (W * W);
};
fr.forEach((nm, n) => {
    const f = 'klatka' + String(n + 1).padStart(2, '0') + '.png', im = rd(we + '/' + f);
    let t = 0;
    for (let i = 0; i < im.w * im.h * 3; i++)
        t += Math.max(0, (im.rgb[i] / 255 - .03) / .97);
    t /= im.w * im.h * 3;
    const o = eo(od + '/' + nm), r = Math.min(1, o / Math.max(t, 1e-6));
    if (r < 1 && process.env.GAMMA) {
        let lo = 1, hi = 8;
        const m = p => {
            let q = 0;
            for (let i = 0; i < im.rgb.length; i++)
                q += Math.max(0, (Math.pow(im.rgb[i] / 255, p) - .03) / .97);
            return q / im.rgb.length;
        };
        for (let it = 0; it < 25; it++) {
            const p = (lo + hi) / 2;
            if (m(p) > o)
                lo = p;
            else
                hi = p;
        }
        const p = (lo + hi) / 2;
        for (let i = 0; i < im.rgb.length; i++)
            im.rgb[i] = Math.round(Math.pow(im.rgb[i] / 255, p) * 255);
    } else if (r < 1)
        for (let i = 0; i < im.rgb.length; i++)
            im.rgb[i] = Math.round(im.rgb[i] * r);
    console.log(f, 'oryg', o.toFixed(4), 'nowa', t.toFixed(4), 'mnoznik', r.toFixed(2));
    fs.writeFileSync(wy + '/' + f, L.png({w : im.w, h : im.h, rgb : im.rgb, a : Buffer.alloc(im.w * im.h, 255)}));
});
