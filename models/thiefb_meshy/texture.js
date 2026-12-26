// node texture.js meshy.png meshy.obj model.msh out_a.png out_b.png [mask.png] : a = Meshy texture without its grain and painting errors, b = the same with the brightness and colours of the game texture; places are given in model space
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), s = fs.readFileSync('../../tools/g17tex.js', 'utf8');
const readPng = new Function('require',
    s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const [inp, objf, mshf, outA, outB, maskf] = process.argv.slice(2), T = readPng(inp), {w, h} = T, n = w * h, K = 14.35,
                                    Y0 = 13.66;
const pos = new Float32Array(n * 3), used = new Uint8Array(n), V = [], U = [], F = [];
for (const l of fs.readFileSync(objf, 'utf8').split('\n')) {
    const q = l.split(' ');
    if (q[0] === 'v')
        V.push([ +q[1] * K, +q[2] * K + Y0, +q[3] * K ]);
    else if (q[0] === 'vt')
        U.push([ q[1] * w - .5, (1 - q[2]) * h - .5 ]);
    else if (q[0] === 'f')
        F.push(q.slice(1, 4).map(x => parseInt(x) - 1));
}
const up = Int32Array.from(V, (_, i) => i), top = x => {
    while (up[x] !== x)
        x = up[x] = up[up[x]];
    return x;
}, island = new Int32Array(n).fill(-1);
F.forEach(t => {
    up[top(t[0])] = top(t[1]);
    up[top(t[1])] = top(t[2]);
});
for (const t of F) {
    const [a, b, c] = t.map(i => U[i]), D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (!D)
        continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
         y <= Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
             x <= Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
            const p = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D,
                  q = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D, r = 1 - p - q;
            if (p < -.01 || q < -.01 || r < -.01)
                continue;
            const k = y * w + x;
            used[k] = 1;
            island[k] = top(t[0]);
            for (let i = 0; i < 3; i++)
                pos[k * 3 + i] = p * V[t[0]][i] + q * V[t[1]][i] + r * V[t[2]][i];
        }
}
const lum = (d, k) => d[k * 3] * .299 + d[k * 3 + 1] * .587 + d[k * 3 + 2] * .114,
      clamp = x => Math.max(0, Math.min(255, x));
// blur of several channels that ignores texels outside the uv islands
const blur = (d, ch, sig) => {
    const R = Math.ceil(sig * 3),
          g = Array.from({length : 2 * R + 1}, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sig * sig)));
    let a = new Float32Array(n * (ch + 1));
    for (let k = 0; k < n; k++)
        if (used[k]) {
            for (let c = 0; c < ch; c++)
                a[k * (ch + 1) + c] = d[k * ch + c];
            a[k * (ch + 1) + ch] = 1;
        }
    for (const [sx, sy] of [[ 1, 0 ], [ 0, 1 ]]) {
        const o = new Float32Array(a.length);
        for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++)
                for (let i = -R; i <= R; i++) {
                    const X = x + sx * i, Y = y + sy * i;
                    if (X < 0 || Y < 0 || X >= w || Y >= h)
                        continue;
                    for (let c = 0; c <= ch; c++)
                        o[(y * w + x) * (ch + 1) + c] += a[(Y * w + X) * (ch + 1) + c] * g[i + R];
                }
        a = o;
    }
    const o = new Float32Array(n * ch);
    for (let k = 0; k < n; k++)
        for (let c = 0; c < ch; c++)
            o[k * ch + c] = a[k * (ch + 1) + c] / (a[k * (ch + 1) + ch] || 1);
    return o;
};
const low = blur(T.rgb, 3, 2.2), wide = blur(T.rgb, 3, 4);
const M = [ 'skin', 'hands', 'maroon', 'leather', 'wool', 'trousers', 'boots', 'fur', 'metal', 'hair', 'brass' ],
      id = Object.fromEntries(M.map((x, i) => [x, i]));
let cls = new Uint8Array(n);
for (let k = 0; k < n; k++) {
    if (!used[k])
        continue;
    const [x, y, z] = pos.subarray(k * 3, k * 3 + 3), [ r, g, b ] = wide.subarray(k * 3, k * 3 + 3),
                 L = r * .299 + g * .587 + b * .114, ax = Math.abs(x);
    let m;
    if (ax > 4.5 && y < 14.35 && y > 11)
        m = 'hands';
    else if (y > 25.5 || y > 24.6 && z > 2.75)
        m = 'leather';
    else if (y > 23.4 && ax < 2 || y > 21.4 && ax < .98 && z > -1.2 && L > 72 && r > g * 1.2 && b > g * .6)
        m = r < g * 1.27 && L > 105 ? 'fur' : L < 62 && r < g * 1.42 && (z < 2 || ax > 1) ? 'hair' : 'skin';
    else if (y < 3.85)
        m = 'boots';
    else if (r > g * 1.24 && b > g * .86)
        m = 'maroon';
    else if (y < 14.3 ||
             y < 15.8 && ax < 3.6 && !(r > g * 1.31 && y > 14.95) && !(z > 1.8 && ax < .8 && L > 95) && b < g * .8)
        m = 'trousers';
    else if (y < 16.3 && ax < .8 && z > 1.8 && L > 95)
        m = 'brass';
    else if (b < g * .74 && r > g * 1.12)
        m = 'leather';
    else
        m = 'wool';
    if (y < 23.4 && L > 125 && r < g * 1.12 && b > g * .85 && m !== 'skin' && m !== 'hands' &&
        (y < 4.2 || y > 20.4 && z > 1 || z < -2.4 || m === 'maroon'))
        m = 'metal';
    cls[k] = id[m];
}
for (let it = 0; it < 3; it++) {
    const o = cls.slice(), R = 3;
    for (let y = R; y < h - R; y++)
        for (let x = R; x < w - R; x++) {
            const k = y * w + x;
            if (!used[k])
                continue;
            const c = new Uint16Array(M.length);
            for (let j = -R; j <= R; j++)
                for (let i = -R; i <= R; i++)
                    if (used[k + j * w + i])
                        c[cls[k + j * w + i]]++;
            o[k] = c.indexOf(Math.max(...c));
        }
    cls = o;
}
const out = new Float32Array(n * 3), KEEP = {
    skin : .3,
    hands : .3,
    metal : .8,
    brass : .8
};
for (let k = 0; k < n; k++)
    for (let c = 0; c < 3; c++)
        out[k * 3 + c] = low[k * 3 + c] + (KEEP[M[cls[k]]] ?? .5) * (T.rgb[k * 3 + c] - low[k * 3 + c]);
const mix = (k, C, a) => C.forEach((x, c) => out[k * 3 + c] += (x - out[k * 3 + c]) * a),
      step = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
const STUDS = [ [ -3.65, 12.95, 1.2, .35 ], [ 4.52, 20.98, -.17, .2 ], [ -4.41, 21.5, -.2, .2 ] ];
let collar = 0, studs = 0;
for (let k = 0; k < n; k++) {
    if (!used[k])
        continue;
    const [x, y, z] = pos.subarray(k * 3, k * 3 + 3), mx = x / K, my = (y - Y0) / K,
                 [ r, g, b ] = low.subarray(k * 3, k * 3 + 3);
    // skin colour spilled on the wool collar
    if (Math.abs(mx) > .068 && my > .628 && my < .7 && r > g * 1.2 && r > 85 && b > g * .66) {
        const q = 30 + (lum(T.rgb, k) - lum(low, k)) * .6;
        mix(k, [ q, q, q * .96 ], 1);
        cls[k] = id.wool;
        collar++;
    }
    // studs of the holster and of both arm pockets: too small for the classes
    if (STUDS.some(q => Math.hypot(x - q[0], y - q[1], z - q[2]) < q[3]) && lum(out, k) > 80) {
        cls[k] = id.metal;
        studs++;
    }
    if (M[cls[k]] === 'metal') {
        const q = 62 + lum(out, k) * .33;
        mix(k, [ q, q * .99, q * .95 ], .92);
    }
    if (z < 1.6 || y < 23.5)
        continue;
    // white eyes: darker whites, iris and pupil; the slit is a tilted ellipse
    for (const [cx, cy, tilt] of [[ -.035, .7728, -.09 ], [ .0334, .7725, .07 ]]) {
        const u = mx - cx, v = my - cy - u * tilt, e = (u / .0175) ** 2 + (v / .0044) ** 2;
        if (e < 1.25) {
            const q = Math.min(150, lum(out, k)) * .9, d = Math.hypot(u, v), a = step(1.25, .7, e);
            mix(k, [ q, q * .9, q * .82 ], a);
            mix(k, [ 62, 42, 22 ], a * step(.0072, .0055, d));
            mix(k, [ 14, 10, 8 ], a * step(.0036, .0024, d));
        }
    }
    // scar through the brow on the right side of his face, as in the portrait
    const t = (.8165 - my) / (.8165 - .7795);
    if (t > 0 && t < 1) {
        const d = Math.abs(mx + .0305 + .0085 * t),
              wd = .0005 + .0042 * Math.pow(t, 1.3) * (t > .86 ? (1 - t) / .14 : 1);
        mix(k, [ 128, 74, 56 ], .55 * step(wd + .0028, wd, d));
        mix(k, [ 84, 27, 20 ], step(wd + .0009, wd * .6, d));
    }
}
console.log('collar texels', collar, 'stud texels', studs,
    M.map((m, i) => m + ' ' + cls.reduce((a, x, k) => a + (used[k] && x === i), 0)).join(', '));
// b: mean and spread of the game texture measured by regions.js; the face stays brighter than the hands like in the original
const mean = m => {
    const q = [ 0, 0, 0, 0, 0 ];
    for (let k = 0; k < n; k++)
        if (used[k] && M[cls[k]] === m) {
            const L = lum(out, k);
            [0, 1, 2].forEach(c => q[c] += out[k * 3 + c]);
            q[3] += L * L;
            q[4]++;
        }
    const C = q.slice(0, 3).map(x => x / q[4]), L = C[0] * .299 + C[1] * .587 + C[2] * .114;
    return [ C, Math.sqrt(q[3] / q[4] - L * L), L ];
};
const GAME = {
    maroon : [ [ 42, 22, 21 ], 13 ],
    leather : [ [ 58, 41, 17 ], 15 ],
    wool : [ [ 28, 31, 28 ], 24 ],
    trousers : [ [ 30, 24, 8 ], 10 ],
    boots : [ [ 28, 18, 7 ], 15 ]
};
const GAIN = {
    skin : [ .855, .845, .81 ],
    hands : [ .58, .54, .48 ],
    fur : [ .62, .6, .57 ],
    metal : [ .85, .85, .85 ],
    hair : [ .75, .72, .68 ],
    brass : [ .75, .7, .62 ]
};
const lin = new Float32Array(n * 6), par = M.map(m => {
    if (!GAME[m])
        return [...GAIN[m], 0, 0, 0 ];
    const [C, sd, L] = mean(m), [ G, gs ] = GAME[m], k = Math.min(1, gs / sd);
    console.log(m, 'mean', C.map(x => x.toFixed(0)).join(), 'spread', sd.toFixed(0), '->', G.join(), gs);
    return [ k, k, k, ...C.map((x, c) => G[c] - x * k) ];
});
for (let k = 0; k < n; k++)
    lin.set(par[cls[k]], k * 6);
const soft = blur(lin, 6, 1.2), B = new Float32Array(n * 3);
for (let k = 0; k < n; k++)
    for (let c = 0; c < 3; c++) {
        const x = out[k * 3 + c] * soft[k * 6 + c] + soft[k * 6 + 3 + c];
        // soft floor instead of clipping the darkest folds to black
        B[k * 3 + c] = x > 6 ? x : 6 * Math.exp((x - 6) / 6);
    }
// the simplified triangles reach a few texels outside their uv island: those texels take the colour of the same island
const own = new Int32Array(n).fill(-1), uvKey = (u, v) => Math.fround(u).toFixed(5) + ',' + Math.fround(v).toFixed(5),
      uvIsland = new Map(U.map(([ u, v ], i) => [uvKey((u + .5) / w, (v + .5) / h), top(i)]));
const model = require('../../tools/anim_lib.js').load(mshf).pop();
let patched = 0;
for (const t of model.faces) {
    const q = t.map(i => model.verts[i].uv), id0 = uvIsland.get(uvKey(...q[0])),
          [ a, b, c ] = q.map(([ u, v ]) => [u * w - .5, v * h - .5]),
          D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (!D || id0 === undefined)
        continue;
    const [ea, eb, ec] =
        [ [ b, c ], [ c, a ], [ a, b ] ].map(([ p, r ]) => -1.5 * Math.hypot(p[0] - r[0], p[1] - r[1]) / Math.abs(D));
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 1);
         y <= Math.min(h - 1, Math.ceil(Math.max(a[1], b[1], c[1])) + 1); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 1);
             x <= Math.min(w - 1, Math.ceil(Math.max(a[0], b[0], c[0])) + 1); x++) {
            const k = y * w + x, p = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D,
                  r = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D;
            if (used[k] || own[k] >= 0 || p < ea || r < eb || 1 - p - r < ec)
                continue;
            let best = 1e9;
            for (let j = -12; j <= 12; j++)
                for (let i = -12; i <= 12; i++) {
                    const X = x + i, Y = y + j, m = Y * w + X;
                    if (X >= 0 && Y >= 0 && X < w && Y < h && island[m] === id0 && i * i + j * j < best) {
                        best = i * i + j * j;
                        own[k] = m;
                    }
                }
            patched += own[k] >= 0;
        }
}
console.log('texels patched outside the islands', patched);
// background takes the colour of the nearest island, otherwise the small mip levels bleed
const save = (f, d) => {
    const o = Buffer.alloc(n * 3), src = new Int32Array(n).fill(-1);
    let q = [];
    for (let k = 0; k < n; k++)
        if (used[k] || own[k] >= 0) {
            src[k] = used[k] ? k : own[k];
            q.push(k);
        }
    while (q.length) {
        const e = [];
        for (const k of q)
            for (const [i, ok] of [[ k - 1, k % w ], [ k + 1, k % w < w - 1 ], [ k - w, k >= w ], [ k + w, k < n - w ]])
                if (ok && src[i] < 0) {
                    src[i] = src[k];
                    e.push(i);
                }
        q = e;
    }
    for (let k = 0; k < n; k++)
        for (let c = 0; c < 3; c++)
            o[k * 3 + c] = clamp(Math.round(d[src[k] * 3 + c]));
    fs.writeFileSync(f, SL.png({w, h, rgb : o, a : Buffer.alloc(n, 255)}));
};
save(outA, out);
save(outB, B);
if (maskf) {
    const PAL = [
        [ 255, 180, 140 ], [ 255, 120, 200 ], [ 160, 30, 60 ], [ 150, 90, 20 ], [ 120, 120, 130 ], [ 70, 110, 40 ],
        [ 60, 40, 120 ], [ 255, 255, 255 ], [ 0, 255, 255 ], [ 40, 40, 0 ], [ 255, 230, 0 ]
    ];
    save(maskf, Float32Array.from({length : n * 3}, (_, i) => PAL[cls[i / 3 | 0]][i % 3]));
}
