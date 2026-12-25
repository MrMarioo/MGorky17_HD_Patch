const fs = require('fs'), L = require('../../tools/spr_lib.js'), t = fs.readFileSync('../../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          t.slice(0, t.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const S = rd('s.png'), B = rd('../tlo_heavy/o.png'), W = S.w, H = S.h;
const X = [ 545, 757, 971, 1183, 1396, 1609 ].map(x => x - 320), Y = [ 5, 156, 307, 457, 608, 758, 908 ];
const T = [];
const add = (r, cs) => cs.forEach(c => T.push([ c, r ]));
add(1, [ 2 ]);
add(2, [ 1, 2, 3 ]);
add(3, [ 1, 2, 3, 4 ]);
add(4, [ 0, 1, 2, 3 ]);
add(5, [ 0, 1, 2 ]);
let best = [ 1e18 ];
const bg = (x, y, sx, sy, k) => {
    const u = Math.min(B.w - 1, Math.max(0, (x / 3 | 0) + sx)), v = Math.min(B.h - 1, Math.max(0, (y / 3 | 0) + sy));
    return B.rgb[(v * B.w + u) * 3 + k];
};
for (let sx = 60; sx <= 74; sx++)
    for (let sy = -3; sy <= 6; sy++) {
        let e = 0;
        for (let y = 930; y < 1200; y += 9)
            for (let x = 1300; x < 1900; x += 9)
                e += Math.abs(S.rgb[(y * W + x) * 3 + 1] - bg(x, y, sx, sy, 1));
        if (e < best[0])
            best = [ e, sx, sy ];
    }
const [, sx, sy] = best;
console.log('przewiniecie', sx, sy, 'blad', (best[0] / 2010).toFixed(1));
const fit = [ 0, 1, 2 ].map(k => {
    let P = [];
    for (const [c, r] of T)
        for (let y = Y[r] + 6; y < Y[r + 1] - 6; y += 4)
            for (let x = X[c] + 6; x < X[c + 1] - 6; x += 4)
                P.push([ bg(x, y, sx, sy, k), S.rgb[(y * W + x) * 3 + k] ]);
    let a = .5, b = 0;
    for (let it = 0; it < 20; it++) {
        const Q = P.filter(p => Math.abs(p[1] - a * p[0] - b) < (it < 3 ? 60 : 22));
        let n = Q.length, x = 0, y = 0, xx = 0, xy = 0;
        for (const p of Q) {
            x += p[0];
            y += p[1];
            xx += p[0] * p[0];
            xy += p[0] * p[1];
        }
        a = (n * xy - x * y) / (n * xx - x * x);
        b = (y - a * x) / n;
    }
    return [ a, b ];
});
console.log(fit.map(f => f.map(v => v.toFixed(2)).join('*B+')).join(' | '));
const base = Buffer.from(S.rgb);
base.mask = new Uint8Array(W * H);
const err = new Float32Array(W * H).fill(99);
for (const [c, r] of T)
    for (let y = Y[r]; y <= Y[r + 1]; y++)
        for (let x = X[c]; x <= X[c + 1]; x++) {
            const i = (y * W + x) * 3;
            let e = 0;
            for (let k = 0; k < 3; k++)
                e += Math.abs(S.rgb[i + k] - fit[k][0] * bg(x, y, sx, sy, k) - fit[k][1]);
            err[y * W + x] = e / 3;
        }
for (const [c, r] of T)
    for (let y = Y[r]; y <= Y[r + 1]; y++)
        for (let x = X[c]; x <= X[c + 1]; x++) {
            let e = 0, n = 0;
            for (let v = -4; v <= 4; v += 2)
                for (let u = -4; u <= 4; u += 2) {
                    const q = err[(y + v) * W + x + u];
                    if (q === 99)
                        continue;
                    e += q;
                    n++;
                }
            e /= n;
            if (e < 10) {
                base.mask[y * W + x] = 1;
                const i = (y * W + x) * 3;
                for (let k = 0; k < 3; k++)
                    base[i + k] = bg(x, y, sx, sy, k);
            }
        }
const has = (c, r) => T.some(q => q[0] === c && q[1] === r);
const draw = (mode, g, f) => {
    const o = Buffer.from(base), px = (x, y) => {
        if (!base.mask[y * W + x])
            return;
        const i = (y * W + x) * 3;
        o[i] = 0x28;
        o[i + 1] = 0xC8;
        o[i + 2] = 0x3C;
    };
    const q = g * 3;
    for (const [c, r] of T)
        for (let y = Y[r]; y < Y[r + 1]; y++)
            for (let x = X[c]; x < X[c + 1]; x++) {
                const l = x - X[c] < q, rr = X[c + 1] - x <= q, u = y - Y[r] < q, d = Y[r + 1] - y <= q;
                if (mode === 'kazde' ? (l || rr || u || d)
                                     : ((l && !has(c - 1, r)) || (rr && !has(c + 1, r)) || (u && !has(c, r - 1)) ||
                                           (d && !has(c, r + 1)) || (l && u && !has(c - 1, r - 1)) ||
                                           (rr && u && !has(c + 1, r - 1)) || (l && d && !has(c - 1, r + 1)) ||
                                           (rr && d && !has(c + 1, r + 1))))
                    px(x, y);
            }
    fs.writeFileSync(f, L.png({w : W, h : H, rgb : o, a : Buffer.alloc(W * H, 255)}));
};
draw('kazde', 2.6, 'a.png');
draw('obrys', 3.5, 'b.png');
