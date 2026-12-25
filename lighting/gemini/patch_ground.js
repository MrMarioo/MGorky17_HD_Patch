const fs = require('fs'), L = require('../../tools/spr_lib.js'), K = require('../camera.js');
const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const H = rd(__dirname + '/hd_2880.png'), W = 2880, Hh = 2160, w = 960, h = 720,
      b = fs.readFileSync(__dirname + '/../gpu/_tr_v4.g17l'), n = b.readUInt32LE(b.length - 3 * 64 - 4),
      h0 = b.length - 3 * 64 - 4 - w * h * 5;
const R = [ 600, 60, 890, 350 ];
const blur = (a, W, H, r) => {
    for (let p = 0; p < 2; p++)
        for (const v of [0, 1]) {
            const o = new Float32Array(a.length), n = v ? H : W, m = v ? W : H, st = v ? W : 1, ls = v ? 1 : W;
            for (let l = 0; l < m; l++) {
                let t = 0;
                for (let i = -r; i <= r; i++)
                    t += a[l * ls + Math.max(0, Math.min(n - 1, i)) * st];
                for (let i = 0; i < n; i++) {
                    o[l * ls + i * st] = t / (2 * r + 1);
                    t += a[l * ls + Math.min(n - 1, i + r + 1) * st] - a[l * ls + Math.max(0, i - r) * st];
                }
            }
            a = o;
        }
    return a;
};
const g = new Float32Array(w * h);
for (let y = R[1]; y < R[3]; y++)
    for (let x = R[0]; x < R[2]; x++) {
        const d = b.readFloatLE(h0 + (y * w + x) * 4);
        if (d && Math.abs(K.unproj(x, y, K.zc(d))[2] + 152) < 6)
            g[y * w + x] = 1;
    }
for (let y = R[1]; y < R[3]; y++)
    for (let x = R[0]; x < R[2]; x++) {
        const e = Math.min(1, (x - R[0]) / 15, (R[2] - x) / 15, (y - R[1]) / 15, (R[3] - y) / 15);
        g[y * w + x] *= e;
    }
const G = blur(g, w, h, 1);
const lum = new Float32Array(W * Hh);
for (let i = 0; i < W * Hh; i++)
    lum[i] = .3 * H.rgb[i * 3] + .59 * H.rgb[i * 3 + 1] + .11 * H.rgb[i * 3 + 2];
const X0 = R[0] * 3 - 60, Y0 = R[1] * 3 - 60, cw = (R[2] - R[0]) * 3 + 120, ch = (R[3] - R[1]) * 3 + 120,
      A = new Float32Array(cw * ch), B = new Float32Array(cw * ch);
for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
        const X = Math.min(W - 1, x + X0), Y = Math.min(Hh - 1, y + Y0),
              q = g[(Y / 3 | 0) * w + (X / 3 | 0)] > 0 ? 1 : 0;
        A[y * cw + x] = lum[Y * W + X] * q;
        B[y * cw + x] = q;
    }
const A2 = blur(A, cw, ch, 14), B2 = blur(B, cw, ch, 14);
const DA = [ 430, 165, 610, 265 ], S = 132, st = S / 2;
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mean = [ 0, 0, 0 ];
let mn = 0;
for (let y = DA[1] * 3; y < DA[3] * 3; y++)
    for (let x = DA[0] * 3; x < DA[2] * 3; x++) {
        for (let c = 0; c < 3; c++)
            mean[c] += H.rgb[(y * W + x) * 3 + c];
        mn++;
    }
for (let c = 0; c < 3; c++)
    mean[c] /= mn;
const chan = [ 0, 1, 2 ].map(c => {
    const a = new Float32Array(W * (DA[3] - DA[1]) * 3);
    for (let i = 0; i < a.length; i++)
        a[i] = H.rgb[(i + DA[1] * 3 * W) * 3 + c];
    return blur(a, W, (DA[3] - DA[1]) * 3, 30);
});
const T = new Float32Array(cw * ch * 3), V = new Float32Array(cw * ch);
for (let ty = -st; ty < ch; ty += st)
    for (let tx = -st; tx < cw; tx += st) {
        const sx = DA[0] * 3 + Math.floor(rnd() * ((DA[2] - DA[0]) * 3 - S)),
              sy = DA[1] * 3 + Math.floor(rnd() * ((DA[3] - DA[1]) * 3 - S));
        for (let y = 0; y < S; y++)
            for (let x = 0; x < S; x++) {
                const X = tx + x, Y = ty + y;
                if (X < 0 || Y < 0 || X >= cw || Y >= ch)
                    continue;
                const k = Math.sin(Math.PI * (x + .5) / S) * Math.sin(Math.PI * (y + .5) / S);
                const p = (sy + y) * W + sx + x, j = (sy + y - DA[1] * 3) * W + sx + x;
                V[Y * cw + X] += k * k;
                for (let c = 0; c < 3; c++)
                    T[(Y * cw + X) * 3 + c] += (H.rgb[p * 3 + c] - chan[c][j]) * k;
            }
    }
const JAS = .62;
const o = Buffer.from(H.rgb);
let np = 0;
for (let y = 0; y < ch; y++)
    for (let x = 0; x < cw; x++) {
        const X = x + X0, Y = y + Y0;
        if (X >= W || Y >= Hh)
            continue;
        const m = G[(Y / 3 | 0) * w + (X / 3 | 0)];
        if (m <= 0)
            continue;
        const l = B2[y * cw + x] > .01 ? A2[y * cw + x] / B2[y * cw + x] : 0;
        let t = Math.max(0, Math.min(1, (34 - l) / 26));
        t = t * t * (3 - 2 * t) * Math.min(1, m * 1.15);
        if (X > 2095 && X < 2185 && Y > 430 && Y < 565) {
            let mx = 0;
            for (let j = -3; j <= 3; j++)
                for (let i = -3; i <= 3; i++)
                    mx = Math.max(mx, lum[(Y + j) * W + X + i]);
            t *= 1 - Math.max(0, Math.min(1, (mx - 9) / 12));
        }
        if (t <= 0)
            continue;
        np++;
        const q = (Y * W + X) * 3, sd = 1 / Math.sqrt(V[y * cw + x] + 1e-6);
        for (let c = 0; c < 3; c++) {
            const v = (mean[c] + T[(y * cw + x) * 3 + c] * sd) * JAS;
            o[q + c] = Math.max(0, Math.min(255, Math.round(H.rgb[q + c] * (1 - t) + Math.max(v, 2) * t)));
        }
    }
fs.writeFileSync(__dirname + '/hd_lata.png', L.png({w : W, h : Hh, rgb : o, a : Buffer.alloc(W * Hh, 255)}));
const O = rd(__dirname + '/../tlo_truck/o.png'), lo = Buffer.from(O.rgb);
for (let y = R[1]; y < R[3]; y++)
    for (let x = R[0]; x < R[2]; x++)
        for (let c = 0; c < 3; c++) {
            let a = 0, z = 0;
            for (let j = 0; j < 3; j++)
                for (let i = 0; i < 3; i++) {
                    const q = ((y * 3 + j) * W + x * 3 + i) * 3 + c;
                    a += o[q];
                    z += H.rgb[q];
                }
            if (a !== z)
                lo[(y * w + x) * 3 + c] =
                    Math.max(0, Math.min(255, Math.round(O.rgb[(y * w + x) * 3 + c] + (a - z) / 9)));
        }
fs.writeFileSync(__dirname + '/o_lata.png', L.png({w, h, rgb : lo, a : Buffer.alloc(w * h, 255)}));
console.log('pikseli laty', np, 'srednia dawcy', mean.map(v => v.toFixed(0)).join());
