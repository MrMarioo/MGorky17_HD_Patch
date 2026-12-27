// node finish.js in.glb smoothed.png A.png B.png : adds the shade of the folds and the hem; A keeps the Meshy colours, B takes brightness and tint from the texture used in the game
const {readPng, writePng, lum} = require('./image.js'), L = require('./layout.js'), {W, SHEET_H, ARC, EDGE_Y} = L;
const [glb, inp, outA, outB] = process.argv.slice(2), t = readPng(inp), S = require('./surface.js')(glb);
const old = readPng('../../textures/out_all/trupiarka.png'), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const step = (x, a, b) => {
    const v = clamp((x - a) / (b - a), 0, 1);
    return v * v * (3 - 2 * v);
};

// How deep every place lies below the cloth around it, in units, on a grid of G pixels.
const G = 4, gw = W / G, gh = SHEET_H / G, where = Array.from({length : gw * gh}, (_, i) => {
    const c = L.toCloth((i % gw + .5) * G, ((i / gw | 0) + .5) * G), o = L.place(...c);
    if (!o)
        return [ c[0], S.top(...c), c[1] ];
    if (o.t > L.reach(o.s))
        return null;
    return S.position(o.s, o.t < ARC ? o.t / ARC : 1 + (o.t - ARC) / (EDGE_Y - L.hem(o.s)));
});
const average = r => {
    let s = where.map(p => p ? [...p, 1 ] : [ 0, 0, 0, 0 ]);
    for (const [d, len, stride, lines, R] of [[ 1, gw, gw, gh, r * L.SX / G ], [ gw, gh, 1, gw, r * L.SZ / G ]]) {
        const n = Math.ceil(R * 2), o = new Array(s.length);
        for (let l = 0; l < lines; l++)
            for (let i = 0; i < len; i++) {
                const v = [ 0, 0, 0, 0 ];
                for (let j = Math.max(0, i - n); j <= Math.min(len - 1, i + n); j++) {
                    const g = Math.exp(-((i - j) ** 2) / 2 / R / R), q = s[l * stride + j * d];
                    for (let k = 0; k < 4; k++)
                        v[k] += g * q[k];
                }
                o[l * stride + i * d] = v;
            }
        s = o;
    }
    return s.map(v => v[3] ? v.slice(0, 3).map(x => x / v[3]) : null);
};
const depth = r => {
    const a = average(r), o = new Float32Array(gw * gh);
    for (let y = 1; y < gh - 1; y++)
        for (let x = 1; x < gw - 1; x++) {
            const i = y * gw + x, p = where[i], c = [ i - 1, i + 1, i - gw, i + gw ].map(k => where[k]);
            if (!p || c.some(q => !q))
                continue;
            const u = c[1].map((v, k) => v - c[0][k]), v = c[3].map((q, k) => q - c[2][k]);
            const n = [ v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0] ];
            const l = Math.hypot(...n) || 1;
            o[i] = n.reduce((s, q, k) => s + q / l * (a[i][k] - p[k]), 0);
        }
    // the cells next to the hem repeat their neighbours
    for (let n = 0; n < 4; n++)
        for (let y = 1; y < gh - 1; y++)
            for (let x = 1; x < gw - 1; x++) {
                const i = y * gw + x;
                if (!o[i])
                    o[i] = (o[i - 1] + o[i + 1] + o[i - gw] + o[i + gw]) /
                           Math.max(1, [ i - 1, i + 1, i - gw, i + gw ].filter(k => o[k]).length);
            }
    return o;
};
const small = depth(.55), large = depth(1.7), fold = small.map((v, i) => 1.6 * v + .9 * large[i]);
{
    // Takes out what every place at this distance from the table edge has in common: the roundness of the edge itself.
    const far = where.map((_, i) => {
        const [x, z] = L.toCloth((i % gw + .5) * G, ((i / gw | 0) + .5) * G), o = L.place(x, z);
        return o ? o.t : -Math.min(x - L.X[0], L.X[1] - x, z - L.Z[0], L.Z[1] - z);
    });
    const bin = d => Math.round(clamp(d + 4, 0, 16) * 4), sum = new Float64Array(70), n = new Float64Array(70);
    where.forEach((p, i) => {
        if (p) {
            sum[bin(far[i])] += fold[i];
            n[bin(far[i])]++;
        }
    });
    where.forEach((p, i) => {
        fold[i] -= n[bin(far[i])] ? sum[bin(far[i])] / n[bin(far[i])] : 0;
        const o = far[i] > 0 && L.place(...L.toCloth((i % gw + .5) * G, ((i / gw | 0) + .5) * G));
        if (!o)
            return;
        const k = step(S.inside(o.s), .5, 4), f = clamp((o.t - ARC) / (EDGE_Y - L.hem(o.s)), 0, 1);
        fold[i] = fold[i] * k - .38 * S.gathers(o.s, f);
    });
}
const shade = (x, y) => {
    const X = clamp(x / G - .5, 0, gw - 1.001), Y = clamp(y / G - .5, 0, gh - 1.001), i = X | 0, j = Y | 0, a = X - i,
          b = Y - j;
    const at = (p, q) => fold[q * gw + p];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
};

// Hem: a turned edge with a sunken seam; distances in units from the lowest edge.
const hem = (s, d) => {
    const seam = .12 * Math.exp(-(((d - .62) / .06) ** 2)) * (.75 + .25 * Math.sin(s * 40));
    return 1 - seam - .1 * step(.75 - d, 0, .75);
};
const red = (r, g, b) => r - (g + b) / 2;

const A = Buffer.from(t.rgb), N = SHEET_H * W, sheet = new Uint8Array(N), depthOf = new Float32Array(N);
for (let y = 0; y < SHEET_H; y++)
    for (let x = 0; x < W; x++) {
        const i = y * W + x, o = L.place(...L.toCloth(x + .5, y + .5)), d = o ? L.reach(o.s) - o.t : 99;
        sheet[i] = d >= 0;
        const f = depthOf[i] = d >= 0 ? shade(x + .5, y + .5) : 0;
        const k = (1 - .3 * step(f, .02, .5)) * (d < 3 ? hem(o.s, Math.max(0, d)) : 1);
        for (let c = 0; c < 3; c++)
            A[i * 3 + c] = Math.round(t.rgb[i * 3 + c] * k);
    }

// Average colour of the original cloth for every brightness, and its cool or warm lean from place to place.
const cloth = [], tint = Array.from({length : 256}, () => [0, 0, 0, 0]);
for (let i = 0; i < old.w * old.h; i++) {
    const p = [ old.rgb[i * 3], old.rgb[i * 3 + 1], old.rgb[i * 3 + 2] ], l = lum(...p);
    if (l > 70 && red(...p) < 25) {
        cloth.push(l);
        const b = tint[Math.round(l)];
        p.forEach((v, k) => b[k] += v);
        b[3]++;
    }
}
cloth.sort((a, b) => a - b);
const lean = Array.from({length : 256}, (_, l) => {
    const s = [ 0, 0, 0 ];
    for (let k = Math.max(75, l - 14); k <= Math.max(89, l + 14); k++)
        if (k < 256 && tint[k][3])
            tint[k].slice(0, 3).forEach((v, c) => s[c] += v);
    const g = lum(...s) || 1;
    return s.map(v => v / g);
});
const oldPlace = (x, z) => {
    const v = x < L.X[0]   ? .78 + .022 * (L.X[0] - x)
              : x > L.X[1] ? .25 - .022 * (x - L.X[1])
                           : .516 - (x - 1.44) * .0149;
    const u = z > L.Z[1] ? .215 - .0224 * (z - L.Z[1]) : z < L.Z[0] ? .79 + .0224 * (L.Z[0] - z) : .502 - z * .0352;
    return [ clamp(u, .02, .98), clamp(v, .02, .98) ];
};
const Q = 64, cool = Float32Array.from({length : Q * Q}, (_, i) => {
    let s = 0, n = 0;
    const cx = (i % Q + .5) * old.w / Q, cy = ((i / Q | 0) + .5) * old.h / Q;
    for (let y = -28; y <= 28; y += 2)
        for (let x = -28; x <= 28; x += 2) {
            const k = (clamp(cy + y | 0, 0, old.h - 1) * old.w + clamp(cx + x | 0, 0, old.w - 1)) * 3;
            const p = [ old.rgb[k], old.rgb[k + 1], old.rgb[k + 2] ], l = lum(...p);
            if (l > 70 && red(...p) < 25) {
                s += (p[2] - p[0]) / l;
                n++;
            }
        }
    return n ? s / n : .04;
});
const coolAt = (x, z) => {
    const [u, v] = oldPlace(x, z), X = clamp(u * Q - .5, 0, Q - 1.001), Y = clamp(v * Q - .5, 0, Q - 1.001), i = X | 0,
              j = Y | 0, a = X - i, b = Y - j;
    const at = (p, q) => cool[q * Q + p];
    return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
};

// Brightness for B: order of the places by painted tone and depth of the folds, spread like the cloth of the original.
const MEAN = 160, tone = new Float32Array(N), stain = new Float32Array(N), order = [];
for (let i = 0; i < N; i++) {
    const p = [ t.rgb[i * 3], t.rgb[i * 3 + 1], t.rgb[i * 3 + 2] ];
    stain[i] = step(red(...p), 22, 60);
    const o = L.place(...L.toCloth(i % W + .5, (i / W | 0) + .5)), l = lum(...p);
    tone[i] = MEAN + (l - MEAN) * (o ? .35 + .65 * step(S.inside(o.s), 2, 6) : 1) - 62 * depthOf[i];
    if (sheet[i] && stain[i] < .1 && i % 7 === 0)
        order.push(tone[i]);
}
order.sort((a, b) => a - b);
const TOP = 236, curve = new Float32Array(1024);
curve.forEach((_, i) => {
    let a = 0, b = order.length;
    while (a < b) {
        const m = a + b >> 1;
        if (order[m] < i / 4)
            a = m + 1;
        else
            b = m;
    }
    const l = cloth[Math.min(cloth.length - 1, Math.floor(a / order.length * cloth.length))];
    curve[i] = l > 215 ? 215 + (TOP - 215) * Math.tanh((l - 215) / (TOP - 215)) : l;
});
const even = curve.map((_, i) => {
    let s = 0, n = 0;
    for (let k = Math.max(0, i - 16); k <= Math.min(1023, i + 16); k++) {
        s += curve[k];
        n++;
    }
    return s / n;
});
const calm = S.blurSheet(tone, W, SHEET_H, 3, 3), B = Buffer.from(A);
for (let y = 0; y < SHEET_H; y++)
    for (let x = 0; x < W; x++) {
        const i = y * W + x, c = L.toCloth(x + .5, y + .5), o = L.place(...c), d = o ? L.reach(o.s) - o.t : 99;
        const p = [ t.rgb[i * 3], t.rgb[i * 3 + 1], t.rgb[i * 3 + 2] ], l0 = Math.max(1, lum(...p));
        const l =
            (even[Math.round(clamp(calm[i], 0, 255) * 4)] + tone[i] - calm[i]) * (d < 3 ? hem(o.s, Math.max(0, d)) : 1);
        const k = lean[Math.round(clamp(l, 0, 255))], cold = (coolAt(...c) - .04) * step(238 - l, 0, 90) * .75,
              yellow = (red(...p) - 14) / l0;
        const white =
            [ k[0] - .55 * cold + .35 * yellow, k[1] - .05 * cold, k[2] + .85 * cold - .6 * yellow ].map(v => v * l);
        const dry = .5 + .32 * step(l0, 38, 95),
              blood = p.map((v, e) => v * [ 1, .86, .86 ][e] * dry * (1 - .3 * step(depthOf[i], .02, .5)));
        for (let e = 0; e < 3; e++)
            B[i * 3 + e] = clamp(Math.round(white[e] + (blood[e] - white[e]) * stain[i]), 0, 245);
    }

// Legs of B: the dark iron of the original, collars as worn metal.
for (let i = N; i < W * W; i++) {
    const p = [ A[i * 3], A[i * 3 + 1], A[i * 3 + 2] ], l = lum(...p), v = l < 90 ? l * .36 : 32 + (l - 90) * .5;
    [1.05, .985, .97].forEach(
        (k, e) => B[i * 3 + e] = Math.round(clamp((p[e] * .5 / Math.max(1, l) + k * .5) * v, 0, 255)));
}
// Dark cloth for the board under the sheet (see dark in assemble.js).
for (let y = 0; y < 80; y++)
    for (let x = W - 80; x < W; x++)
        for (let e = 0; e < 3; e++) {
            A[(y * W + x) * 3 + e] = [ 62, 57, 53 ][e];
            B[(y * W + x) * 3 + e] = [ 58, 58, 64 ][e];
        }
writePng(outA, W, W, A);
writePng(outB, W, W, B);
if (process.argv[6]) {
    const px = Buffer.alloc(gw * gh * 3);
    fold.forEach((v, i) => px.fill(clamp(128 + v * 160, 0, 255), i * 3, i * 3 + 3));
    writePng(process.argv[6], gw, gh, px);
}
