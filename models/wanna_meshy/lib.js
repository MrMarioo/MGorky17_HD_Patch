const fs = require('fs'), path = require('path'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync(path.join(__dirname, '../../tools/g17tex.js'), 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);

const writePng = (file, w, h, rgb) => {
    const px = Buffer.alloc(w * h * 3);
    for (let i = 0; i < px.length; i++)
        px[i] = Math.max(0, Math.min(255, Math.round(rgb[i])));
    fs.writeFileSync(file, SL.png({w, h, rgb : px, a : Buffer.alloc(w * h, 255)}));
};

const loadFloat = file => {
    const t = readPng(file);
    return {w : t.w, h : t.h, m : Float32Array.from(t.rgb)};
};

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

const smooth = (x, lo, hi) => {
    const t = clamp((x - lo) / (hi - lo), 0, 1);
    return t * t * (3 - 2 * t);
};

const lum = (m, i) => .299 * m[i * 3] + .587 * m[i * 3 + 1] + .114 * m[i * 3 + 2];

// bilinear sample with repeated edges; x and y are continuous pixel coordinates (centre of the first pixel is .5)
const sample = (t, x, y, out) => {
    const c = t.m.length / t.w / t.h;
    const fx = clamp(x - .5, 0, t.w - 1), fy = clamp(y - .5, 0, t.h - 1);
    const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(t.w - 1, x0 + 1), y1 = Math.min(t.h - 1, y0 + 1);
    const a = fx - x0, b = fy - y0;
    for (let k = 0; k < c; k++) {
        const p = t.m[(y0 * t.w + x0) * c + k] * (1 - a) + t.m[(y0 * t.w + x1) * c + k] * a;
        const q = t.m[(y1 * t.w + x0) * c + k] * (1 - a) + t.m[(y1 * t.w + x1) * c + k] * a;
        out[k] = p * (1 - b) + q * b;
    }
    return out;
};

// separable Gaussian blur of an image with c channels, edges repeated
const blur = (m, w, h, c, sigma) => {
    const R = Math.max(1, Math.ceil(sigma * 2.6)), k = [];
    let sum = 0;
    for (let i = -R; i <= R; i++) {
        k.push(Math.exp(-i * i / 2 / sigma / sigma));
        sum += k[k.length - 1];
    }
    const pass = (s, len, step, lines, lineStep) => {
        const d = new Float32Array(s.length);
        for (let l = 0; l < lines; l++)
            for (let i = 0; i < len; i++)
                for (let g = 0; g < c; g++) {
                    let a = 0;
                    for (let q = -R; q <= R; q++)
                        a += s[(l * lineStep + clamp(i + q, 0, len - 1) * step) * c + g] * k[q + R];
                    d[(l * lineStep + i * step) * c + g] = a / sum;
                }
        return d;
    };
    return pass(pass(m, w, 1, h, w), h, w, w, 1);
};

// repeatable random numbers, 0..1
const random = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
};

// Rolling guidance filter: drops everything smaller than SIG, then restores the outlines of the larger shapes; KEEP of
// the removed detail comes back.
const unweave = (m, w, h, SIG, RANGE, KEEP) => {
    const R = Math.ceil(SIG * 1.8), near = [], N = 2048, STEP = 48 * RANGE * RANGE / N;
    const fall = Float32Array.from({length : N}, (_, i) => Math.exp(-i * STEP / 6 / RANGE / RANGE));
    for (let y = -R; y <= R; y++)
        for (let x = -R; x <= R; x++)
            if (x * x + y * y <= R * R)
                near.push([ x, y, Math.exp(-(x * x + y * y) / 2 / SIG / SIG) ]);
    let guide = new Float32Array(m.length);
    for (let n = 0; n < 4; n++) {
        const o = new Float32Array(m.length);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
                const k = (y * w + x) * 3, g0 = guide[k], g1 = guide[k + 1], g2 = guide[k + 2];
                let sw = 0, r = 0, g = 0, b = 0;
                for (let i = 0; i < near.length; i++) {
                    const e = near[i], xx = x + e[0], yy = y + e[1];
                    if (xx < 0 || yy < 0 || xx >= w || yy >= h)
                        continue;
                    const q = (yy * w + xx) * 3, a = guide[q] - g0, c = guide[q + 1] - g1, d = guide[q + 2] - g2;
                    const l = (a * a + c * c + d * d) / STEP | 0;
                    if (l >= N)
                        continue;
                    const s = e[2] * fall[l];
                    sw += s;
                    r += m[q] * s;
                    g += m[q + 1] * s;
                    b += m[q + 2] * s;
                }
                o[k] = r / sw;
                o[k + 1] = g / sw;
                o[k + 2] = b / sw;
            }
        guide = o;
    }
    return guide.map((x, i) => x + KEEP * (m[i] - x));
};

module.exports = {
    readPng,
    writePng,
    loadFloat,
    clamp,
    smooth,
    lum,
    sample,
    blur,
    unweave,
    random
};
