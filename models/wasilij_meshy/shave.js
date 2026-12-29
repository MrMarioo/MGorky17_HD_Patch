// node shave.js model.msh in.png out.png [preview.png [shown.msh]] - turns the beard of bt into skin and keeps the moustache
const fs = require('fs'), H = require('./head_view.js');
const [mf, tf, out, pv, sm] = process.argv.slice(2), S = 2048;
const o = H.load(mf), t = H.readPng(tf), X = H.texels(o, S, 13.6), T = t.rgb, set = H.headFaces(o),
      FX = H.texels({...o, faces : o.faces.filter((_, i) => set.has(i))}, S, 13.6);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => {
    const q = clamp((x - a) / (b - a));
    return q * q * (3 - 2 * q);
};
const hash = (x, y, z) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const noise = (x, y, z) => {
    const i = [ x, y, z ].map(Math.floor), f = [ x - i[0], y - i[1], z - i[2] ].map(q => q * q * (3 - 2 * q));
    let r = 0;
    for (let k = 0; k < 8; k++) {
        const a = k & 1, b = k >> 1 & 1, c = k >> 2;
        r += hash(i[0] + a, i[1] + b, i[2] + c) * (a ? f[0] : 1 - f[0]) * (b ? f[1] : 1 - f[1]) * (c ? f[2] : 1 - f[2]);
    }
    return r * 2 - 1;
};
// signed distance to a polygon in the front view, negative inside; x is mirrored
const MOUSTACHE = [
    [ -.1, 15.76 ], [ .2, 15.75 ], [ .34, 15.67 ], [ .5, 15.5 ], [ .63, 15.3 ], [ .71, 15.08 ], [ .68, 14.93 ],
    [ .58, 14.95 ], [ .5, 15.08 ], [ .36, 15.2 ], [ -.1, 15.22 ]
];
const dist = (P, x, y) => {
    let d = 1e9, s = 1;
    P.forEach((a, i) => {
        const b = P[(i + 1) % P.length], e = [ b[0] - a[0], b[1] - a[1] ], w = [ x - a[0], y - a[1] ],
              q = clamp((w[0] * e[0] + w[1] * e[1]) / (e[0] * e[0] + e[1] * e[1]));
        d = Math.min(d, Math.hypot(w[0] - e[0] * q, w[1] - e[1] * q));
        if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
            s = -s;
    });
    return d * s;
};
const blur = (src, ch, r) => {
    const tmp = new Float32Array(S * S * ch), res = new Float32Array(S * S * ch), w1 = new Float32Array(S * S),
          w2 = new Float32Array(S * S);
    for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++)
            for (let d = -r; d <= r; d++) {
                const j = y * S + x + d;
                if (x + d < 0 || x + d >= S || !X.on[j])
                    continue;
                w1[y * S + x]++;
                for (let k = 0; k < ch; k++)
                    tmp[(y * S + x) * ch + k] += src[j * ch + k];
            }
    for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
            const i = y * S + x;
            if (!X.on[i])
                continue;
            for (let d = -r; d <= r; d++) {
                const j = i + d * S;
                if (y + d < 0 || y + d >= S)
                    continue;
                w2[i] += w1[j];
                for (let k = 0; k < ch; k++)
                    res[i * ch + k] += tmp[j * ch + k];
            }
            for (let k = 0; k < ch; k++)
                res[i * ch + k] /= w2[i] || 1;
        }
    return res;
};
const B = blur(T, 3, 4), red = i => (B[i * 3] - B[i * 3 + 2]) / (B[i * 3] + 1);
const face = i => FX.on[i] && X.pos[i * 3 + 1] < 16.6 && X.pos[i * 3 + 1] > 14 && X.pos[i * 3 + 2] > -2.15 &&
                  Math.abs(X.pos[i * 3]) < 1.4;
const grey = i => 1 - smooth(.24, .4, red(i));
if (process.env.STAT) {
    const h = new Array(12).fill(0);
    for (let i = 0; i < S * S; i++)
        if (face(i))
            h[Math.floor(clamp(red(i), 0, .59) * 20)]++;
    console.log('redness histogram', h.join(' '));
}
// skin samples: cheeks, without dark folds
const smp = [];
for (let i = 0; i < S * S; i += 37) {
    const y = X.pos[i * 3 + 1], x = Math.abs(X.pos[i * 3]), l = B[i * 3] + B[i * 3 + 1] + B[i * 3 + 2];
    if (face(i) && red(i) > .37 && l > 255 && l < 420 && y > 15.3 && y < 16.2 && x > .55 && X.pos[i * 3 + 2] > -1.7)
        smp.push([ X.pos[i * 3], y, X.pos[i * 3 + 2], B[i * 3], B[i * 3 + 1], B[i * 3 + 2] ]);
}
const step = Math.max(1, Math.floor(smp.length / 700)), Q = smp.filter((_, i) => i % step === 0);
const mean = [ 3, 4, 5 ].map(k => Q.reduce((s, q) => s + q[k], 0) / Q.length);
console.log('skin samples', Q.length, 'mean', mean.map(Math.round).join(' '));
const O = Buffer.from(T), M = new Float32Array(S * S), K = new Float32Array(S * S);
let n = 0;
for (let i = 0; i < S * S; i++) {
    if (!face(i))
        continue;
    const [x, y, z] = X.pos.subarray(i * 3, i * 3 + 3), ax = Math.abs(x);
    const front = smooth(-1.0, -.7, z), jag = .035 * noise(x * 22, y * 9, z * 22);
    const keep = front * (1 - smooth(-.03, .05, dist(MOUSTACHE, ax, y) + jag));
    const burn = smooth(15.95, 16.2, y + jag * 1.5) * smooth(-.9, -1.2, z), ear = 1 - smooth(-2.12, -2.0, z);
    M[i] = grey(i);
    const high = smooth(15.75, 15.9, y) * smooth(-1.15, -.95, z);
    K[i] = (1 - keep) * (1 - burn) * (1 - ear) * (1 - high);
}
const MW = blur(M.map((m, i) => m * K[i]), 1, 7), MB = M.map((m, i) => {
    const lips = Math.abs(X.pos[i * 3]) < .62 && Math.abs(X.pos[i * 3 + 1] - 15.12) < .2 && X.pos[i * 3 + 2] > -.9;
    return K[i] * (lips ? m : Math.max(m, smooth(.04, .4, MW[i])));
});
for (let i = 0; i < S * S; i++) {
    const m = MB[i];
    if (!face(i) || m < .004)
        continue;
    n++;
    const [x, y, z] = X.pos.subarray(i * 3, i * 3 + 3), c = [ 0, 0, 0 ];
    let w = 0;
    for (const q of Q) {
        const d = (x - q[0]) ** 2 + (y - q[1]) ** 2 + (z - q[2]) ** 2, e = 1 / (d + .05) ** 2;
        w += e;
        c[0] += q[3] * e;
        c[1] += q[4] * e;
        c[2] += q[5] * e;
    }
    const up = X.nrm[i * 3 + 1], ax = Math.abs(x);
    let l = 1 + .08 * noise(x * 6, y * 6, z * 6) + .045 * noise(x * 19, y * 19, z * 19) +
            .07 * noise(x * 48, y * 48, z * 48);
    l *= 1 - .3 * smooth(.15, .95, -up);
    // crease under the lower lip and the cleft of the chin
    l *= 1 - .22 * Math.exp(-(((y - 14.93) / .07) ** 2) - (ax / .33) ** 2) * smooth(-1, -.6, z);
    l *= 1 - .1 * Math.exp(-((ax / .035) ** 2) - ((y - 14.55) / .16) ** 2) * smooth(-1, -.6, z);
    const g = (T[i * 3] + T[i * 3 + 1] + T[i * 3 + 2]) / (B[i * 3] + B[i * 3 + 1] + B[i * 3 + 2] + 1) - 1;
    l *= 1 + .15 * clamp(g, -.2, .2);
    // shadow of shaved stubble
    const st = .06 + .03 * noise(x * 9 + 7, y * 9, z * 9);
    for (let k = 0; k < 3; k++) {
        const s = c[k] / w, v = (s * (1 - st) + (mean[0] + mean[1] + mean[2]) / 3 * .93 * st) * l;
        O[i * 3 + k] = clamp(Math.round(T[i * 3 + k] * (1 - m) + v * m), 0, 255);
    }
}
// repeat the edge colours outside the islands so the mipmaps stay clean
const D = Uint8Array.from(X.on);
for (let r = 0; r < 6; r++) {
    const add = [];
    for (let i = S; i < S * S - S; i++) {
        if (D[i])
            continue;
        const j = [ i - 1, i + 1, i - S, i + S ].find(q => D[q] && (MB[q] > .004 || D[q] === 2));
        if (j !== undefined)
            add.push([ i, j ]);
    }
    for (const [i, j] of add) {
        D[i] = 2;
        O.copyWithin(i * 3, j * 3, j * 3 + 3);
    }
}
fs.writeFileSync(out, H.png({w : S, h : S, rgb : O, a : Buffer.alloc(S * S, 255)}));
console.log('texels changed', n);
if (pv) {
    const shown = sm ? H.load(sm) : o, nt = {w : S, h : S, rgb : O}, at = [ 0, 15.2, -1.2 ];
    H.save(pv, [ [ 0, 0 ], [ .7, 0 ], [ 1.57, 0 ], [ -.7, 0 ], [ .25, -.7 ] ].map(
                   ([ a, b ]) => H.view(shown, nt, a, b, at, 1.75, 640, 1)));
}
