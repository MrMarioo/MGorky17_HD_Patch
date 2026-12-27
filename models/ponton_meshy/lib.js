const fs = require('fs'), path = require('path'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync(path.join(__dirname, '../../tools/g17tex.js'), 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, k) => a + (b - a) * k;
const step = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
};
const lum = (r, g, b) => .299 * r + .587 * g + .114 * b;

const writePng = (file, w, h, rgb) => {
    const px = Buffer.alloc(w * h * 3);
    for (let i = 0; i < px.length; i++)
        px[i] = clamp(Math.round(rgb[i]), 0, 255);
    fs.writeFileSync(file, SL.png({w, h, rgb : px, a : Buffer.alloc(w * h, 255)}));
};
const load = file => {
    const t = readPng(file);
    return {w : t.w, h : t.h, rgb : Float32Array.from(t.rgb)};
};

// bilinear sample at pixel coordinates, edges repeated
const sample = (m, x, y) => {
    x = clamp(x - .5, 0, m.w - 1.001);
    y = clamp(y - .5, 0, m.h - 1.001);
    const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b, k = (b * m.w + a) * 3, d = m.w * 3, r = m.rgb;
    return [ 0, 1, 2 ].map(g => mix(mix(r[k + g], r[k + 3 + g], u), mix(r[k + d + g], r[k + d + 3 + g], u), v));
};

// separable Gaussian blur of n interleaved channels; pixels with ok = 0 do not count
const blur = (s, w, h, n, sx, sy = sx, ok = null) => {
    let v = new Float32Array(w * h * (n + 1));
    for (let i = 0; i < w * h; i++) {
        const k = ok ? ok[i] : 1;
        for (let c = 0; c < n; c++)
            v[i * (n + 1) + c] = s[i * n + c] * k;
        v[i * (n + 1) + n] = k;
    }
    const m = n + 1;
    for (const [len, lines, dx, dl, sigma] of [[ w, h, 1, w, sx ], [ h, w, w, 1, sy ]]) {
        const R = Math.ceil(sigma * 2.6),
              K = Array.from({length : 2 * R + 1}, (_, i) => Math.exp(-((i - R) ** 2) / 2 / sigma ** 2));
        const d = new Float32Array(v.length), sum = new Float64Array(m);
        for (let l = 0; l < lines; l++)
            for (let i = 0; i < len; i++) {
                sum.fill(0);
                for (let q = Math.max(-R, -i); q <= Math.min(R, len - 1 - i); q++) {
                    const at = (l * dl + (i + q) * dx) * m, g = K[q + R];
                    for (let c = 0; c < m; c++)
                        sum[c] += v[at + c] * g;
                }
                d.set(sum, (l * dl + i * dx) * m);
            }
        v = d;
    }
    const o = new Float32Array(w * h * n);
    for (let i = 0; i < w * h; i++)
        for (let c = 0; c < n; c++)
            o[i * n + c] = v[i * m + n] > 1e-9 ? v[i * m + c] / v[i * m + n] : 0;
    return o;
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
// sum of n octaves of noise, 0..1
const fbm = (x, y, s, n = 4) => {
    let r = 0, k = .5, sum = 0;
    for (let i = 0; i < n; i++, k /= 2, x *= 2.03, y *= 2.03) {
        r += k * noise(x, y, s + i);
        sum += k;
    }
    return r / sum;
};
module.exports = {
    readPng,
    writePng,
    load,
    clamp,
    mix,
    step,
    lum,
    sample,
    blur,
    fbm
};
