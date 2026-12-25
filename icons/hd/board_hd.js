const fs = require('fs'), L = require('../../tools/spr_lib.js');
const rd = n => {
    const b = fs.readFileSync('hdi/' + n + '.hdi');
    let o = 44;
    const k = b.readUInt32LE(4), f = [];
    for (let i = 0; i < k; i++) {
        const w = b.readUInt32LE(o), h = b.readUInt32LE(o + 4), s = b.readUInt32LE(o + 8);
        o += 12;
        f.push({w : w * s, h : h * s, d : b.subarray(o, o + w * h * s * s * 4)});
        o += w * h * s * s * 4;
    }
    return f;
};
const [out, ...it] = process.argv.slice(2), W = 1880;
let X = 10, Y = 0, rh = 0;
const pl = [];
for (const t of it) {
    if (t === '+') {
        X = 10;
        Y += rh + 12;
        rh = 0;
        continue;
    }
    const [n, f] = t.split(':'), h = rd(n)[+f],
              m = L.img(L.read(fs.readFileSync('../../game_tests/dat_n/' + n + '.spr')).fr[+f]);
    if (X + h.w > W - 6) {
        X = 10;
        Y += rh + 12;
        rh = 0;
    }
    pl.push([ X, Y, h, m ]);
    X += h.w + 14;
    rh = Math.max(rh, h.h);
}
const H0 = Y + rh + 50, H = H0 * 2, R = Buffer.alloc(W * H * 3, 44);
for (const [x0, y0, h, m] of pl) {
    for (let y = 0; y < h.h; y++)
        for (let x = 0; x < h.w; x++) {
            const fx = (x + .5) / 3 - .5, fy = (y + .5) / 3 - .5, ix = Math.floor(fx), iy = Math.floor(fy);
            const c = [ 0, 0, 0 ];
            for (let a = 0; a < 2; a++)
                for (let b = 0; b < 2; b++) {
                    const u = Math.min(m.w - 1, Math.max(0, ix + a)), v = Math.min(m.h - 1, Math.max(0, iy + b)),
                          w = (a ? fx - ix : 1 - fx + ix) * (b ? fy - iy : 1 - fy + iy), i = v * m.w + u;
                    for (let e = 0; e < 3; e++)
                        c[e] += w * (m.a[i] ? m.rgb[i * 3 + e] : 44);
                }
            const p = ((y0 + 40 + y) * W + x0 + x) * 3, q = p + H0 * W * 3, j = (y * h.w + x) * 4, A = h.d[j + 3] / 255;
            for (let e = 0; e < 3; e++) {
                R[p + e] = c[e];
                R[q + e] = 44 * (1 - A) + h.d[j + 2 - e] * A;
            }
        }
}
fs.writeFileSync(out, L.png({w : W, h : H, rgb : R, a : Buffer.alloc(W * H, 255)}));
console.log(W, H, H0);
