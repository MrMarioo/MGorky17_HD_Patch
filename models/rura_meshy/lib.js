const fs = require('fs'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
exports.readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const clamp = exports.clamp = (x, a, b) => Math.max(a, Math.min(b, x));
exports.smooth = (x, a, b) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
};
exports.lum = (r, g, b) => .299 * r + .587 * g + .114 * b;
// picture as three float planes
exports.load = f => {
    const t = exports.readPng(f), n = t.w * t.h;
    return {w : t.w, h : t.h, c : [ 0, 1, 2 ].map(k => Float32Array.from({length : n}, (_, i) => t.rgb[i * 3 + k]))};
};
exports.save = (f, m) => {
    const n = m.w * m.h, rgb = Buffer.alloc(n * 3);
    for (let i = 0; i < n; i++)
        for (let k = 0; k < 3; k++)
            rgb[i * 3 + k] = clamp(Math.round(m.c[k][i]), 0, 255);
    fs.writeFileSync(f, SL.png({w : m.w, h : m.h, rgb, a : Buffer.alloc(n, 255)}));
};
// Gaussian blur, periodic in x; pixels with ok = 0 do not count
exports.blur = (p, w, h, sigma, ok) => {
    const R = Math.ceil(sigma * 2.6),
          k = Array.from({length : 2 * R + 1}, (_, i) => Math.exp(-((i - R) ** 2) / 2 / sigma ** 2));
    let v = Float32Array.from(p, (x, i) => !ok || ok[i] ? x : 0),
        g = Float32Array.from(p, (_, i) => !ok || ok[i] ? 1 : 0);
    for (const across of [true, false]) {
        const a = new Float32Array(w * h), b = new Float32Array(w * h);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                let s = 0, n = 0;
                for (let q = -R; q <= R; q++) {
                    const yy = across ? y : y + q;
                    if (yy < 0 || yy >= h)
                        continue;
                    const i = yy * w + (across ? (x + q + w) % w : x);
                    s += v[i] * k[q + R];
                    n += g[i] * k[q + R];
                }
                a[y * w + x] = s;
                b[y * w + x] = n;
            }
        v = a;
        g = b;
    }
    return v.map((x, i) => g[i] > 1e-6 ? x / g[i] : 0);
};
// tones down the weave of 2-3 pixels that Meshy puts on every surface; pits and stones stay
exports.unweave = (m, ok) => {
    const {w, h} = m, near = m.c.map(p => exports.blur(p, w, h, 1.1, ok)),
              far = m.c.map(p => exports.blur(p, w, h, 5, ok));
    for (let i = 0; i < w * h; i++) {
        const step = exports.lum(...near.map(p => p[i])) - exports.lum(...far.map(p => p[i]));
        const keep = .35 + .5 * exports.smooth(Math.abs(step), 8, 28);
        for (let c = 0; c < 3; c++)
            m.c[c][i] = near[c][i] + (m.c[c][i] - near[c][i]) * keep;
    }
    return near;
};
// bilinear sample, periodic in x
exports.sample = (m, x, y) => {
    x -= .5;
    y = clamp(y - .5, 0, m.h - 1.001);
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, W = m.w;
    const a = ((x0 % W) + W) % W, b = (a + 1) % W, r0 = y0 * W, r1 = r0 + W;
    return m.c.map(
        p => (p[r0 + a] * (1 - fx) + p[r0 + b] * fx) * (1 - fy) + (p[r1 + a] * (1 - fx) + p[r1 + b] * fx) * fy);
};
