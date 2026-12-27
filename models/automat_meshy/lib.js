const fs = require('fs'), SL = require('../../tools/spr_lib.js'),
      src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const save = (f, w, h, rgb) => fs.writeFileSync(f, SL.png({w, h, rgb, a : Buffer.alloc(w * h, 255)}));
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, k) => a + (b - a) * k;
const step = (a, b, x) => {
    x = clamp((x - a) / (b - a));
    return x * x * (3 - 2 * x);
};
const lum = c => .299 * c[0] + .587 * c[1] + .114 * c[2];
const random = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const hash = (x, y, s) => {
    let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0;
    h = Math.imul(h ^ h >>> 13, 1103515245);
    return ((h ^ h >>> 16) >>> 0) / 4294967296;
};
const noise = (x, y, s) => {
    const a = Math.floor(x), b = Math.floor(y), u = step(0, 1, x - a), v = step(0, 1, y - b);
    return mix(mix(hash(a, b, s), hash(a + 1, b, s), u), mix(hash(a, b + 1, s), hash(a + 1, b + 1, s), u), v);
};
const fbm = (x, y, s, n = 4) => {
    let r = 0, k = .5, sum = 0;
    for (let i = 0; i < n; i++, k /= 2, x *= 2.03, y *= 2.03) {
        r += k * noise(x, y, s + i);
        sum += k;
    }
    return r / sum;
};
// bilinear sample at pixel coordinates, clamped to the picture
const sample = (m, x, y) => {
    x = clamp(x - .5, 0, m.w - 1.001);
    y = clamp(y - .5, 0, m.h - 1.001);
    const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, k = (b * m.w + a) * 3, d = m.w * 3, r = m.rgb;
    return [ 0, 1, 2 ].map(g => mix(mix(r[k + g], r[k + 3 + g], u), mix(r[k + d + g], r[k + d + 3 + g], u), v));
};
// separable gaussian blur of n interleaved channels
const blur = (s, w, h, n, sigma) => {
    const R = Math.ceil(sigma * 2.5),
          K = Array.from({length : 2 * R + 1}, (_, i) => Math.exp(-((i - R) ** 2) / 2 / sigma ** 2)),
          sum = K.reduce((a, b) => a + b);
    for (const [len, lines, dx, dl] of [[ w, h, 1, w ], [ h, w, w, 1 ]]) {
        const d = new Float32Array(s.length);
        for (let l = 0; l < lines; l++)
            for (let i = 0; i < len; i++)
                for (let c = 0; c < n; c++) {
                    let a = 0;
                    for (let q = -R; q <= R; q++)
                        a += s[(l * dl + clamp(i + q, 0, len - 1) * dx) * n + c] * K[q + R];
                    d[(l * dl + i * dx) * n + c] = a / sum;
                }
        s = d;
    }
    return s;
};
// signed distance to a closed polygon, negative inside
const polygon = P => (x, y) => {
    let d = 1e9, inside = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
        const [ax, ay] = P[j], [ bx, by ] = P[i], ex = bx - ax, ey = by - ay,
                   k = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey));
        d = Math.min(d, Math.hypot(x - ax - ex * k, y - ay - ey * k));
        if (ay > y !== by > y && x < (bx - ax) * (y - ay) / (by - ay) + ax)
            inside = !inside;
    }
    return inside ? -d : d;
};
module.exports = {
    readPng,
    save,
    clamp,
    mix,
    step,
    lum,
    random,
    noise,
    fbm,
    sample,
    blur,
    polygon
};
