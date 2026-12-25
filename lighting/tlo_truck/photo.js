const fs = require('fs'), L = require('../../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
let q = 17;
const rn =
          () => {
              q = (q * 1103515245 + 12345) & 0x7fffffff;
              return q / 0x7fffffff;
          },
      ga = () => rn() + rn() + rn() + rn() - 2, cl = v => Math.max(0, Math.min(255, v)),
      wr = (f, w, h, d) =>
          fs.writeFileSync(f, L.png({w, h, rgb : Buffer.from(d.map(cl)), a : Buffer.alloc(w * h, 255)}));
const bl = (d, w, h, r) => {
    let a = Float32Array.from(d);
    for (let p = 0; p < 3; p++)
        for (const ho of [1, 0]) {
            const o = new Float32Array(a.length), n = ho ? w : h, m = ho ? h : w, st = ho ? 3 : w * 3,
                  ls = ho ? w * 3 : 3;
            for (let l = 0; l < m; l++)
                for (let c = 0; c < 3; c++) {
                    const b = l * ls + c;
                    let t = 0;
                    for (let i = -r; i <= r; i++)
                        t += a[b + Math.max(0, Math.min(n - 1, i)) * st];
                    for (let i = 0; i < n; i++) {
                        o[b + i * st] = t / (2 * r + 1);
                        t += a[b + Math.min(n - 1, i + r + 1) * st] - a[b + Math.max(0, i - r) * st];
                    }
                }
            a = o;
        }
    return a;
};
const [m, ...a] = process.argv.slice(2);
if (m === 'szum') {
    const i = rd(a[0]), d = Float32Array.from(i.rgb);
    for (let p = 0; p < i.w * i.h; p++) {
        const g = ga() * +a[2];
        for (let c = 0; c < 3; c++)
            d[p * 3 + c] += g * (.35 + d[p * 3 + c] / 160);
    }
    wr(a[1], i.w, i.h, d);
} else {
    const o = rd(a[0]), g = rd(a[1]), {w, h} = o, k = +a[3], z = +a[4], lo = bl(o.rgb, w, h, 10),
          lg = bl(g.rgb, w, h, 10), d = new Float32Array(w * h * 3);
    const n = new Float32Array(w * h * 3);
    for (let p = 0; p < w * h; p++)
        n[p * 3] = n[p * 3 + 1] = n[p * 3 + 2] = ga();
    const nb = bl(n, w, h, 1);
    for (let p = 0; p < w * h; p++) {
        const zz = (n[p * 3] * .5 + nb[p * 3] * 2) * z;
        for (let c = 0; c < 3; c++) {
            const i = p * 3 + c, ho = o.rgb[i] - lo[i], hg = g.rgb[i] - lg[i];
            d[i] = lo[i] + hg * k + ho * (1 - k) + zz * (.3 + lo[i] / 110);
        }
    }
    wr(a[2], w, h, d);
}
