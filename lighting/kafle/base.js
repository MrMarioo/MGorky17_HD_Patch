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
            let gr = 0, m = 0;
            for (let v = -3; v <= 3; v += 3)
                for (let u = -3; u <= 3; u += 3) {
                    const j = ((y + v) * W + x + u) * 3;
                    gr += S.rgb[j + 1] - Math.max(S.rgb[j], S.rgb[j + 2]);
                    m++;
                }
            gr /= m;
            const i = (y * W + x) * 3;
            if (e < 10) {
                base.mask[y * W + x] = 1;
                for (let k = 0; k < 3; k++)
                    base[i + k] = bg(x, y, sx, sy, k);
            } else if (gr > 13) {
                base.mask[y * W + x] = 1;
                for (let k = 0; k < 3; k++)
                    base[i + k] = Math.max(0, Math.min(255, (S.rgb[i + k] - fit[k][1]) / fit[k][0]));
            }
        }
const has = (c, r) => T.some(q => q[0] === c && q[1] === r);

const smooth = (a, b, x) => {
    x = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
};
const draw = (kind, f) => {
    const o = Buffer.from(base);
    for (const [c, r] of T)
        for (let y = Y[r]; y < Y[r + 1]; y++)
            for (let x = X[c]; x < X[c + 1]; x++) {
                if (!base.mask[y * W + x])
                    continue;
                const l = (x - X[c]) / 3, q = (X[c + 1] - 1 - x) / 3, u = (y - Y[r]) / 3, d = (Y[r + 1] - 1 - y) / 3;
                let D = 99;
                if (!has(c - 1, r))
                    D = Math.min(D, l);
                if (!has(c + 1, r))
                    D = Math.min(D, q);
                if (!has(c, r - 1))
                    D = Math.min(D, u);
                if (!has(c, r + 1))
                    D = Math.min(D, d);
                for (const [dc, dr, a, b] of [[ -1, -1, l, u ], [ 1, -1, q, u ], [ -1, 1, l, d ], [ 1, 1, q, d ]])
                    if (!has(c + dc, r + dr))
                        D = Math.min(D, Math.hypot(a, b));
                const ex = Math.min(l, q), ey = Math.min(u, d);
                let al = 0, C = [ 96, 150, 92 ];
                if (kind === 'A')
                    al = Math.max(.72 * (1 - smooth(1.4, 2.4, D)), .34 * Math.pow(Math.max(0, 1 - D / 13), 2));
                if (kind === 'B') {
                    al = Math.max(.72 * (1 - smooth(1.4, 2.4, D)), .30 * Math.pow(Math.max(0, 1 - D / 11), 2));
                    if (D > 6 && ((ex < .5 && ey < 4) || (ey < .5 && ex < 4)))
                        al = Math.max(al, .5);
                }
                if (kind === 'C') {
                    const a = Math.max(ex, ey), m = Math.min(ex, ey) - 2;
                    if (m >= 0 && m < 1.4 && a < 13)
                        al = .7 * (1 - smooth(8, 13, a));
                }
                const i = (y * W + x) * 3;
                for (let k = 0; k < 3; k++)
                    o[i + k] = Math.round(o[i + k] * (1 - al) + C[k] * al);
            }
    fs.writeFileSync(f, L.png({w : W, h : H, rgb : o, a : Buffer.alloc(W * H, 255)}));
};
fs.writeFileSync('baza.rgb', base);
fs.writeFileSync('baza.mask', base.mask);
console.log(W, H);
