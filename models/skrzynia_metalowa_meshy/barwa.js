// node barwa.js in.png reference.png model.msh out.png [CONTRAST 0..1] [TINT 0..1] : gives the texture the brightness distribution of the reference and the colour the reference has at the same place of each wall
const fs = require('fs'), A = require('../../tools/anim_lib.js'), SL = require('../../tools/spr_lib.js');
const src = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    src.slice(0, src.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [inp, ref, model, out, contrast = '.85', tint = '.8'] = process.argv.slice(2), K = +contrast, Q = +tint;
const a = readPng(inp), b = readPng(ref), O = A.load(model);
const lum = (t, i) => .299 * t.rgb[i * 3] + .587 * t.rgb[i * 3 + 1] + .114 * t.rgb[i * 3 + 2];
const clamp = (x, m) => Math.max(0, Math.min(m, Math.round(x)));

const all = O.flatMap(o => o.verts.map(v => v.p));
const lo = [ 0, 1, 2 ].map(k => all.reduce((m, p) => Math.min(m, p[k]), 1e9));
const hi = [ 0, 1, 2 ].map(k => all.reduce((m, p) => Math.max(m, p[k]), -1e9));

// Pixel of the reference for a point of the model; in the original one wall shows the whole texture.
const wall = p => {
    const t = p.map((x, k) => (x - lo[k]) / (hi[k] - lo[k])), d = t.map(x => Math.abs(x - .5));
    const top = d[1] > d[0] && d[1] > d[2];
    const u = top || d[2] > d[0] ? t[0] : t[2], v = top ? t[2] : 1 - t[1];
    return clamp(v * b.h, b.h - 1) * b.w + clamp(u * b.w, b.w - 1);
};

const used = new Uint8Array(a.w * a.h), at = new Int32Array(a.w * a.h).fill(-1), MARGIN = 3;
for (const o of O)
    for (const f of o.faces) {
        const [p, q, r] = f.map(i => [o.verts[i].uv[0] * a.w, o.verts[i].uv[1] * a.h]), P = f.map(i => o.verts[i].p);
        const D = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]);
        if (Math.abs(D) < 1e-9)
            continue;
        const x0 = Math.max(0, Math.floor(Math.min(p[0], q[0], r[0])) - MARGIN);
        const x1 = Math.min(a.w - 1, Math.max(p[0], q[0], r[0]) + MARGIN);
        const y0 = Math.max(0, Math.floor(Math.min(p[1], q[1], r[1])) - MARGIN);
        const y1 = Math.min(a.h - 1, Math.max(p[1], q[1], r[1]) + MARGIN);
        for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
                const u = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / D;
                const v = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / D;
                const inside = u >= 0 && v >= 0 && u + v <= 1, k = y * a.w + x;
                if (inside || at[k] < 0)
                    at[k] = wall([ 0, 1, 2 ].map(c => u * P[0][c] + v * P[1][c] + (1 - u - v) * P[2][c]));
                if (inside)
                    used[k] = 1;
            }
    }

const cdf = (t, mask) => {
    const h = new Float64Array(256);
    let n = 0, s = 0;
    for (let i = 0; i < t.w * t.h; i++)
        if (!mask || mask[i]) {
            h[Math.round(lum(t, i))]++;
            n++;
        }
    return h.map(x => (s += x) / n);
};
const ca = cdf(a, used), cb = cdf(b), map = new Float64Array(256);
for (let k = 0, j = 0; k < 256; k++) {
    while (j < 255 && cb[j] < ca[k])
        j++;
    map[k] = j;
}
const curve = map.map((_, k) => {
    const w = map.slice(Math.max(0, k - 4), k + 5);
    return w.reduce((x, y) => x + y) / w.length;
});

const blur = (t, R) => [0, 1, 2].map(c => {
    let s = Float32Array.from({length : t.w * t.h}, (_, i) => t.rgb[i * 3 + c]);
    for (const [dx, len, step, lines] of [[ 1, t.w, t.w, t.h ], [ t.w, t.h, 1, t.w ]]) {
        const d = new Float32Array(t.w * t.h);
        for (let l = 0; l < lines; l++)
            for (let i = 0; i < len; i++) {
                let sum = 0, n = 0;
                for (let j = Math.max(0, i - R); j <= Math.min(len - 1, i + R); j++) {
                    sum += s[l * step + j * dx];
                    n++;
                }
                d[l * step + i * dx] = sum / n;
            }
        s = d;
    }
    return s;
});
const soft = blur(b, 5);

const px = Buffer.alloc(a.w * a.h * 3);
let s0 = 0, s1 = 0, n = 0;
for (let i = 0; i < a.w * a.h; i++) {
    const l = lum(a, i), t = l * (1 - K) + curve[Math.round(l)] * K, k = at[i];
    const g = k < 0 ? 0 : .299 * soft[0][k] + .587 * soft[1][k] + .114 * soft[2][k];
    for (let c = 0; c < 3; c++) {
        const own = l > 1 ? a.rgb[i * 3 + c] * t / l : t;
        px[i * 3 + c] = clamp(g > 1 ? own * (1 - Q) + soft[c][k] * t / g * Q : own, 255);
    }
    if (used[i]) {
        s0 += l;
        s1 += .299 * px[i * 3] + .587 * px[i * 3 + 1] + .114 * px[i * 3 + 2];
        n++;
    }
}
fs.writeFileSync(out, SL.png({w : a.w, h : a.h, rgb : px, a : Buffer.alloc(a.w * a.h, 255)}));
console.log(out, 'jasnosc uzywanej czesci', (s0 / n).toFixed(1), '->', (s1 / n).toFixed(1));
