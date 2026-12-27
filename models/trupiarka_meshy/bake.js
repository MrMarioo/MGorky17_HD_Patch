// node bake.js in.glb texture4096.png out.png : colours of the Meshy table on the unfolded sheet and on the four walls of a leg
const {readPng, writePng} = require('./image.js'), L = require('./layout.js'), {W, PARTS, CORNER, ARC, EDGE_Y} = L;
const [glb, texture, out] = process.argv.slice(2), t = readPng(texture), S = require('./surface.js')(glb);
const px = Buffer.alloc(W * W * 3), cast = require('./raycast.js')(glb);
const colour = h => {
    const i = (Math.min(t.h - 1, Math.floor(h.v * t.h)) * t.w + Math.min(t.w - 1, Math.floor(h.u * t.w))) * 3;
    return [ t.rgb[i], t.rgb[i + 1], t.rgb[i + 2], h.island ];
};
const mix = (a, b, k) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * k).concat(k < .5 ? a[3] : b[3]);

// The Meshy corners are loose tips of cloth, so the last stretch of a side and the corner repeat the side mirrored.
const CLEAN = 1.6;
const skirt = (s, q) => {
    const hit = x => {
        const h = S.cast.side(x, q);
        return h ? colour(h) : null;
    };
    const o = L.outline(s), p = PARTS[o.part];
    if (!o.corner) {
        const a = s - p.s, b = p.s + p.len - s;
        return hit(a < CLEAN ? p.s + 2 * CLEAN - a : b < CLEAN ? p.s + p.len - 2 * CLEAN + b : s);
    }
    const a = hit(p.s - 2 * CLEAN - o.k * CORNER), b = hit(p.s + CORNER + 2 * CLEAN + (1 - o.k) * CORNER);
    if (!a || !b)
        return a || b;
    const k = Math.max(0, Math.min(1, (o.k - .25) / .5));
    return mix(a, b, k * k * (3 - 2 * k));
};
const cloth = (x, z) => {
    const o = L.place(x, z);
    if (!o) {
        const h = S.cast.down(x, z);
        return h && colour(h);
    }
    const q = o.t < ARC ? o.t / ARC : 1 + Math.min(1, (o.t - ARC) / (EDGE_Y - L.hem(o.s)));
    return o.t > L.reach(o.s) + 3 ? null : skirt(o.s, q);
};
let holes = 0;
const island = new Int32Array(W * L.SHEET_H).fill(-1);
for (let y = 0; y < L.SHEET_H; y++)
    for (let x = 0; x < W; x++) {
        const l = [ [ .25, .3 ], [ .75, .7 ] ].map(([ a, b ]) => cloth(...L.toCloth(x + a, y + b))).filter(Boolean);
        const c = l.length ? [ 0, 1, 2 ].map(k => l.reduce((s, v) => s + v[k], 0) / l.length) : [ 128, 122, 118 ];
        if (l.length)
            island[y * W + x] = l[0][3];
        const o = L.place(...L.toCloth(x + .5, y + .5));
        holes += !l.length && (!o || o.t < L.reach(o.s));
        c.forEach((v, k) => px[(y * W + x) * 3 + k] = Math.round(v));
    }

// The pieces of the Meshy texture differ in tint where they meet. Keeps the gradients inside every piece, drops the steps
// between pieces and solves for the colours (screened Poisson equation on a grid of G pixels).
const level = () => {
    const G = 8, gw = W / G, gh = L.SHEET_H / G, n = gw * gh, id = new Int32Array(n), c = new Float64Array(n * 3),
          HOLD = .0006;
    const red = k => px[k] - (px[k + 1] + px[k + 2]) / 2;
    for (let i = 0; i < n; i++) {
        const x0 = i % gw * G, y0 = (i / gw | 0) * G, count = new Map();
        for (let j = 0; j < G * G; j++) {
            const v = island[(y0 + (j / G | 0)) * W + x0 + j % G];
            count.set(v, (count.get(v) || 0) + 1);
        }
        id[i] = [...count ].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
        let m = 0;
        for (let j = 0; j < G * G; j++) {
            const k = (y0 + (j / G | 0)) * W + x0 + j % G;
            if (island[k] !== id[i])
                continue;
            m++;
            for (let e = 0; e < 3; e++)
                c[i * 3 + e] += px[k * 3 + e];
        }
        for (let e = 0; e < 3; e++)
            c[i * 3 + e] /= m;
    }
    const near = Array.from({length : n}, (_, i) => {
        const x = i % gw, y = i / gw | 0;
        return [ x ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, y ? i - gw : -1, y < gh - 1 ? i + gw : -1 ].filter(
            k => k >= 0 && id[k] >= 0);
    });
    const o = new Float64Array(n * 3);
    for (let r = 0; r < 1500; r++)
        for (let odd = 0; odd < 2; odd++)
            for (let i = 0; i < n; i++) {
                if (id[i] < 0 || (i % gw + (i / gw | 0) & 1) !== odd)
                    continue;
                for (let e = 0; e < 3; e++) {
                    let s = 0;
                    for (const k of near[i])
                        s += o[k * 3 + e] + (id[k] === id[i] ? 0 : c[k * 3 + e] - c[i * 3 + e]);
                    o[i * 3 + e] += 1.85 * (s / (near[i].length + HOLD) - o[i * 3 + e]);
                }
            }
    let most = 0;
    for (let y = 0; y < L.SHEET_H; y++)
        for (let x = 0; x < W; x++) {
            const i = y * W + x, X = (x + .5) / G - .5, Y = (y + .5) / G - .5, v = [ 0, 0, 0, 0 ];
            if (island[i] < 0)
                continue;
            for (let q = -1; q <= 2; q++)
                for (let p = -1; p <= 2; p++) {
                    const a = Math.floor(X) + p, b = Math.floor(Y) + q, k = b * gw + a;
                    if (a < 0 || b < 0 || a >= gw || b >= gh || id[k] !== island[i])
                        continue;
                    const g = Math.max(1e-6, (2 - Math.abs(X - a)) * (2 - Math.abs(Y - b)));
                    v[3] += g;
                    for (let e = 0; e < 3; e++)
                        v[e] += g * o[k * 3 + e];
                }
            if (!v[3] || red(i * 3) > 45)
                continue;
            for (let e = 0; e < 3; e++) {
                most = Math.max(most, Math.abs(v[e] / v[3]));
                px[i * 3 + e] = Math.max(0, Math.min(255, Math.round(px[i * 3 + e] + v[e] / v[3])));
            }
        }
    console.log('kawalki tekstury', new Set(id).size, 'najwieksza zmiana', most.toFixed(1));
};
level();

// Heights of the new leg and of the same places on the Meshy leg, whose only pair of collars is used twice.
const HIGH = [
    [ -4.006, -.464 ], [ -3.586, -.434 ], [ -2.5, -.387 ], [ 1.73, -.245 ], [ 1.73, -.241 ], [ 2.17, -.221 ],
    [ 2.17, -.217 ], [ 2.88, -.193 ], [ 2.88, -.189 ], [ 3.32, -.17 ], [ 3.32, -.166 ], [ 6.13, -.06 ], [ 6.13, -.241 ],
    [ 6.57, -.221 ], [ 6.57, -.217 ], [ 7.28, -.193 ], [ 7.28, -.189 ], [ 7.72, -.17 ], [ 7.72, -.166 ],
    [ 12.95, -.035 ]
];
const SIDES = [ [ -.7825, -.2965, -1 ], [ -.7825, .2935, 1 ], [ .7825, -.2965, -1 ], [ .7825, .2935, 1 ] ];
const TOP = 12.923, LOW = -4.006, FOOT = 1.4375, SHAFT = .8;
SIDES.forEach(([ cx, cz, turn ], side) => {
    const f = L.legField(side);
    for (let y = -L.PAD; y < f.h + L.PAD; y++)
        for (let x = -L.PAD; x < f.w + L.PAD; x++) {
            const h = Math.max(LOW + .02, Math.min(TOP, TOP - (x + .5) / f.w * (TOP - LOW)));
            const i =
                HIGH.findIndex((p, k) => HIGH[k + 1] && h >= p[0] && h <= HIGH[k + 1][0] && HIGH[k + 1][0] > p[0]);
            const [a, b] = [ HIGH[i], HIGH[i + 1] ], g = a[1] + (b[1] - a[1]) * (h - a[0]) / (b[0] - a[0]);
            const slope = Math.max(0, Math.min(1, (h + 3.586) / 1.086));
            const wide = FOOT + (SHAFT - FOOT) * slope, wideG = .0675 + (.0345 - .0675) * slope;
            const u = Math.max(-.95, Math.min(.95, ((y + .5) / f.h - .5) * 2 * FOOT / wide)) * wideG;
            const ring = a[1] === -.241 || a[1] === -.189;
            const hit = cast([ cx + u * (ring ? .7 : 1) * turn, g, cz + .12 * turn ], [ 0, 0, -turn ]);
            if (!hit)
                throw Error('noga: brak trafienia');
            const k = ((f.y + y) * W + f.x + x) * 3;
            colour(hit).slice(0, 3).forEach((v, e) => px[k + e] = v);
        }
});
writePng(out, W, W, px);
console.log('dziury', holes);
