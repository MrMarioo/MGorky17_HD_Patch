// node texture.js smooth.png A.png B.png : paints floor, benches and small fittings, adds shade; A keeps the Meshy colours, B takes colour and brightness of every part from the texture used in the game
const {load, writePng, clamp, step, mix, lum, sample, blur, fbm} = require('./lib.js'), L = require('./layout.js'),
                                                            O = require('./original.js');
const {W, F, PAD, TAU} = L, [ inp, outA, outB ] = process.argv.slice(2);
const t = load(inp), wood = load('wood_src.png'), game = load('../../textures/out_all/ponton.png');
const part = {}, target = O.masks(game.w, game.h);
for (const k in target)
    part[k] = O.stats(game, target[k]);

const each = (name, fn) => {
    const [x0, y0, w, h] = F[name];
    for (let y = -PAD; y < h + PAD; y++)
        for (let x = -PAD; x < w + PAD; x++)
            fn(((y0 + y) * W + x0 + x) * 3, (x + .5) / w, (y + .5) / h);
};
const get = (m, i) => [m[i], m[i + 1], m[i + 2]];
const mean = (m, names, u0 = 0, u1 = 1, v0 = 0, v1 = 1) => {
    const s = [ 0, 0, 0 ];
    let n = 0;
    for (const name of names)
        each(name, (i, u, v) => {
            if (u < u0 || u > u1 || v < v0 || v > v1)
                return;
            n++;
            for (let c = 0; c < 3; c++)
                s[c] += m[i + c];
        });
    return s.map(x => x / n);
};
const TUBES = [ 'tube0', 'tube1' ], BANDS = [ 'band0', 'band1', 'band2', 'band3' ],
      PLANKS = [ 'plank0', 'plank1', 'plank2' ];
const MOTOR = [ 'hoodSide', 'hoodTop', 'shaft', 'rod', 'metal' ];

// Shade on the tube: next to bands and fittings, on the inner wall towards the floor and on the underside.
const SN = 640, WN = 90, shadeTube = side => {
    const g = new Float32Array((SN + 1) * (WN + 1));
    const fit = L.FITTINGS.map(f => ({...f, at : L.frame(...f.place)}));
    for (let j = 0; j <= WN; j++)
        for (let i = 0; i <= SN; i++) {
            const s = side ? L.LOOP - i / SN * L.HALF : i / SN * L.HALF, w = L.fromRow(Math.min(j / WN, 1 - 1e-9)),
                  f = L.frame(s, w), v = Math.sin(w);
            let k = 1;
            for (const b of L.BANDS) {
                let d = Math.abs(s - b.s);
                d = Math.min(d, L.LOOP - d) * f.speed - L.BAND_W / 2;
                k = Math.min(k, 1 - .42 * Math.exp(-Math.max(0, d) / .32));
            }
            for (const q of fit) {
                const r = Math.hypot(...f.p.map((x, e) => x - q.at.p[e]));
                k *= 1 - .4 * Math.exp(-Math.max(0, r - .85) / .3);
            }
            const inside = Math.cos(w) < 0 ? 1 : 0;
            k *= inside ? 1 - .55 * step(-.15, -.95, v) : 1 - .3 * step(-.45, -1, v);
            g[j * (SN + 1) + i] = k;
        }
    return (u, v) => {
        const x = clamp(u, 0, 1) * SN, y = clamp(v, 0, 1) * WN, a = Math.min(SN - 1, x | 0),
              b = Math.min(WN - 1, y | 0), p = x - a, q = y - b, r = b * (SN + 1) + a;
        return mix(mix(g[r], g[r + 1], p), mix(g[r + SN + 1], g[r + SN + 2], p), q);
    };
};
const shades = [ shadeTube(0), shadeTube(1) ];

const A = new Float32Array(W * W * 3), B = new Float32Array(W * W * 3);
const put = (m, i, c, k = 1) => {
    for (let e = 0; e < 3; e++)
        m[i + e] = c[e] * k;
};
// no brighter than the same part in the game
const cap = (c, p) => Math.min(1, p.l / lum(...c));

// Colours of the tube in the game without the painted bands, benches and valves, slightly blurred.
const paint = (() => {
    const {w, h} = game, ok = new Uint8Array(w * h);
    const toPlan = (x, y) => [((x + .5) / w - .5) * 28, (.4125 - (y + .5) / h) / .01842];
    const ovals = [ 1, .16 ].map(q => Array.from({length : 120}, (_, i) => {
        const a = L.inner(i / 120 * L.LOOP), b = L.outer(i / 120 * L.LOOP);
        return a.map((v, k) => v + (b[k] - v) * q);
    }));
    const valves = L.FITTINGS.map(f => L.tube(...f.place));
    const inOval = (x, z, l) => {
        let c = false;
        for (let i = 0; i < l.length; i++) {
            const a = l[i], b = l[(i + 1) % l.length];
            if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0])
                c = !c;
        }
        return c;
    };
    const grown = blur(Float32Array.from(target.pasy, (v, i) => v || target.silnik[i]), w, h, 1, 4);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const [px, pz] = toPlan(x, y), i = y * w + x,
                       valve = valves.some(p => Math.hypot(px - p[0], (pz - p[2]) * .8) < 1.5);
            ok[i] = !valve && grown[i] < .04 && inOval(px, pz, ovals[0]) && !inOval(px, pz, ovals[1]);
        }
    const far = blur(game.rgb, w, h, 3, 40, 24, ok), near = blur(game.rgb, w, h, 3, 9, 6, ok),
          weight = blur(ok, w, h, 1, 9, 6);
    const rgb = near.map((v, i) => mix(far[i], v, step(.02, .2, weight[i / 3 | 0])));
    return {w, h, rgb};
})();
// The section is spread over the painted ring, so the steep sides get patches instead of streaks.
const outline = new Map();
const painted = (s, w) => {
    if (!outline.has(s))
        outline.set(s, [ L.inner(s), L.outer(s) ]);
    const x = Math.abs(Math.sin(w / 2)), [ a, b ] = outline.get(s),
          k = clamp(1 - Math.asin(x) / (Math.PI / 2), .05, .95);
    const p = a.map((v, i) => v + (b[i] - v) * k);
    return sample(paint, (.5 + p[0] / 28) * paint.w, (.4125 - p[1] * .01842) * paint.h);
};

const soft = {};
for (const [n, name] of TUBES.entries()) {
    const [x0, y0, w, h] = F[name], X = x0 - PAD, Y = y0 - PAD, fw = w + 2 * PAD, fh = h + 2 * PAD,
                      m = new Float32Array(fw * fh * 3);
    for (let y = 0; y < fh; y++)
        m.set(t.rgb.subarray(((Y + y) * W + X) * 3, ((Y + y) * W + X + fw) * 3), y * fw * 3);
    soft[name] = {m : blur(m, fw, fh, 3, 46), at : i => ((((i / 3 / W) | 0) - Y) * fw + i / 3 % W - X) * 3, side : n};
}
// No stains on the two large patches, where they would look like writing.
const PATCHES = [ [ 1660, 130, 1836, 232 ], [ 1660, 750, 1836, 860 ] ];
const onPatch = i => {
    const x = i / 3 % W, y = i / 3 / W;
    return PATCHES.some(([ x0, y0, x1, y1 ]) => x > x0 && x < x1 && y > y0 && y < y1);
};
const seen = [ 0, 1, .02, .8 ], tubeA = mean(t.rgb, TUBES, ...seen), kA = cap(tubeA, part.burta);
for (const name of TUBES) {
    const q = soft[name];
    each(name, (i, u, v) => {
        const low = get(q.m, q.at(i)), raw = get(t.rgb, i),
              c = raw.map(x => x * Math.min(1, 1.2 * (lum(...low) + 4) / (lum(...raw) + 4)));
        const n = q.side * 50, grime = .9 + .2 * fbm(u * 150, v * 44, 200 + n, 4),
              where = step(.52, .66, fbm(u * 22, v * 6.5, 240 + n, 3));
        const speck = onPatch(i) ? 1 : 1 - .26 * where * step(.62, .8, fbm(u * 260, v * 77, 220 + n, 3));
        const k = shades[q.side](u, v) * grime * speck;
        put(A, i, c, k * kA);
        const g = painted(u * L.HALF * (q.side ? -1 : 1), L.fromRow(clamp(v, 0, 1 - 1e-6))),
              l = Math.min(1.4, (lum(...c) + 4) / (lum(...low) + 4));
        // own colour of patches and stains is kept in part
        put(B, i, g.map((x, e) => x * mix(l, Math.min(1.45, (c[e] + 4) / (low[e] + 4)), .55)), k);
    });
}
{
    const b = mean(B, TUBES, ...seen), k = part.burta.rgb.map((x, c) => x / b[c]);
    for (const name of TUBES)
        each(name, i => put(B, i, get(B, i).map((x, c) => x * k[c])));
}

// Bands: worn edges, darker towards the tube.
{
    const c = mean(t.rgb, BANDS, 0, .8, .1, .9), k = cap(c, part.pasy), kB = part.pasy.rgb.map((x, e) => x / c[e]);
    for (const [n, name] of BANDS.entries())
        each(name, (i, u, v) => {
            const e = Math.min(v, 1 - v), shade = .55 + .45 * step(0, .1, e), w = L.fromRow(clamp(u, 0, 1 - 1e-6));
            const low = Math.cos(w) < 0 ? 1 - .5 * step(-.15, -.95, Math.sin(w)) : 1;
            const p = get(t.rgb, i), l = lum(...p), top = l > 90 ? (90 + (l - 90) * .45) / l : 1;
            const dirt = .86 + .28 * fbm(u * 26, v * 4, 40 + n);
            put(A, i, p, k * shade * low * top * dirt);
            put(B, i, p.map((x, q) => x * kB[q]), shade * low * top * dirt);
        });
    const b = mean(B, BANDS, 0, .75, .07, .93), z = part.pasy.rgb.map((x, e) => x / b[e]);
    for (const name of BANDS)
        each(name, i => put(B, i, get(B, i).map((x, e) => x * z[e])));
}

// Floor: ribs along the boat, brown dirt between them and shade along the tube.
{
    const RIB = .62, box = L.FLOOR_BOX, tint = [ [ 1.02, 1, .94 ], part.podloga.rgb.map(x => x / part.podloga.l) ];
    const field = [ A, B ], open = new Uint8Array(W * W),
          edge = Array.from({length : 160}, (_, q) => L.inner(q / 160 * L.LOOP));
    each('floor', (i, u, v) => {
        const z = mix(...box.z, u), x = mix(...box.x, v), r = (x / RIB + 100) % 1, a = Math.abs(r - .5) * 2;
        const rib = 1.18 - .75 * step(.62, .95, a) + .22 * Math.exp(-(((r - .3) / .1) ** 2));
        const dirt = fbm(z * .45, x * .45, 7, 5), worn = fbm(z * 2.6, x * 1.1, 21, 4), dust = step(.52, .75, dirt);
        const c = rib * (.72 + .55 * worn) * (1 - .25 * dust) + .42 * dust * (.7 + .6 * fbm(z * 5, x * 5, 33, 3));
        let p = null, d = 1e9;
        for (const q of edge) {
            const e = Math.hypot(q[0] - x, q[1] - z);
            if (e < d) {
                d = e;
                p = q;
            }
        }
        const mid = [ 0, -5.4 ], out = Math.hypot(x - mid[0], z - mid[1]) > Math.hypot(p[0] - mid[0], p[1] - mid[1]);
        open[(i / 3)] = !out;
        const shade = out ? .45 : .45 + .55 * step(0, 3, d);
        const under =
            L.PLANKS.reduce((k, q) => k * (1 - .35 * Math.exp(-(((z - (q[0][2] + q[1][2]) / 2) / 1.6) ** 2))), 1);
        field.forEach(
            (m, n) => put(m, i, tint[n].map((y, e) => y * mix(1, [ 1.06, 1, .9 ][e], .6 * dust)), c * shade * under));
    });
    // only the part between the inner walls of the tube is seen
    field.forEach(m => {
        let sum = 0, n = 0;
        each('floor', i => {
            if (!open[i / 3])
                return;
            sum += lum(...get(m, i));
            n++;
        });
        const k = part.podloga.l * n / sum;
        each('floor', i => put(m, i, get(m, i), k));
    });
}

// Benches: worn boards; the outer strips of the field are the edges of the board.
{
    const TAN = [ 119, 103, 79 ], H = wood.h / 3;
    PLANKS.forEach((name, n) => {
        const plain = blur(wood.rgb, wood.w, wood.h, 3, 1.2, .8);
        each(name, (i, u, v) => {
            const x = clamp(u) * wood.w, y = (n + clamp(v, .01, .99)) * H, fine = sample(wood, x, y);
            const q = (Math.min(wood.h - 1, y | 0) * wood.w + Math.min(wood.w - 1, x | 0)) * 3,
                  c = get(plain, q).map((p, e) => p + .55 * (fine[e] - p));
            const edge = Math.min(v, 1 - v) * 3.31, shade = edge < .45
                                                                ? .62
                                                                : 1 - .25 * Math.exp(-(((edge - .47) / .03) ** 2)) +
                                                                      .1 * Math.exp(-(((edge - .6) / .07) ** 2));
            const end = Math.min(u, 1 - u) * 17.54, wet = 1 - .3 * step(2.2, .4, end),
                  wear = .85 + .3 * fbm(u * 9, v * 1.4, 60 + n, 3);
            put(A, i, c, shade * wet * wear);
        });
    });
    const c = mean(A, PLANKS, .05, .95, .16, .84), to = [ TAN, part.deski.rgb ];
    PLANKS.forEach(name => each(name, i => {
        const p = get(A, i), l = lum(...p) / lum(...c),
              grey = to.map(q => q.map((x, e) => mix(x * l, x * p[e] / c[e], .5)));
        put(A, i, grey[0], cap(TAN, part.deski));
        put(B, i, grey[1]);
    }));
}

// Plain worn metal for bracket, propeller and skeg.
{
    const c = mean(t.rgb, [ 'shaft' ]);
    each('metal', (i, u, v) => {
        const k = .55 + .6 * fbm(u * 12, v * 9, 80, 5), rust = step(.56, .72, fbm(u * 5, v * 4, 90, 4));
        t.rgb.set(c.map((x, e) => x * k * mix(1, [ 1.05, .78, .55 ][e], rust)), i);
    });
    const m = mean(t.rgb, MOTOR), k = cap(m, part.silnik), z = part.silnik.rgb.map((x, e) => x / m[e]);
    for (const name of MOTOR)
        each(name, (i, u, v) => {
            const p = get(t.rgb, i), l = lum(...p), top = l > 130 ? (130 + (l - 130) * .4) / l : 1;
            const low = name === 'hoodSide' ? 1 - .3 * step(.8, 1, v) : 1, dirt = .84 + .32 * fbm(u * 7, v * 5, 100, 4);
            put(A, i, p, k * top * low * dirt);
            put(B, i, p.map((x, e) => x * z[e]), top * low * dirt);
        });
    for (const M of [A, B]) {
        const f = M === A ? cap(mean(M, MOTOR), part.silnik) : part.silnik.l / lum(...mean(M, MOTOR));
        for (const name of MOTOR)
            each(name, i => put(M, i, get(M, i), Math.min(f, 1.3)));
    }
}

// Valve seen from above: rim, groove and a cap with a slot, oblong grip in the same style, tiller handle in ribbed rubber.
const dark = [ mean(A, BANDS, 0, .75, .1, .9), mean(B, BANDS, 0, .75, .1, .9) ];
const small = (name, fn) => each(name, (i, u, v) => {
    const k = fn(u, v);
    put(A, i, dark[0], k);
    put(B, i, dark[1], k);
});
small('valve', (u, v) => {
    const x = (u - .5) * 2, y = (v - .5) * 2, r = Math.hypot(x, y), g = .75 + .5 * fbm(u * 14, v * 14, 120, 4);
    const ring = .8 + .55 * Math.exp(-(((r - .86) / .05) ** 2)) - .5 * Math.exp(-(((r - .62) / .06) ** 2)) +
                 .7 * Math.exp(-(((r - .45) / .05) ** 2));
    return g * (ring - (r < .34 && Math.abs(y) < .07 ? .5 : 0));
});
small('grip', (u, v) => {
    const x = Math.max(0, Math.abs(u - .5) * 2 - .5) / .5, y = Math.abs(v - .5) * 2, r = Math.hypot(x, y);
    const g = .75 + .5 * fbm(u * 18, v * 9, 130, 4);
    return g * (.85 + .5 * Math.exp(-(((r - .9) / .06) ** 2)) - .5 * Math.exp(-(((r - .66) / .07) ** 2)) +
                   .45 * Math.exp(-(((r - .46) / .07) ** 2)));
});
small('handle',
    (u, v) => (.7 + .4 * fbm(u * 10, v * 8, 140, 4)) * (1 - .45 * step(.55, .9, Math.abs((u * 11) % 1 - .5) * 2)));

// Lifts the parts that lost light to dirt and shade: only what is seen from above counts, and the game stays the limit.
const LIFT = [ [ BANDS, 1.08, 1.08 ], [ PLANKS, 1, 1.06 ], [ MOTOR, 1, 1.04 ], [ TUBES, 1, .985 ] ];
for (const [names, a, b] of LIFT)
    for (const name of names)
        each(name, i => {
            put(A, i, get(A, i), a);
            put(B, i, get(B, i), b);
        });

for (const [m, out] of [[ A, outA ], [ B, outB ]]) {
    for (let i = 0; i < m.length; i++)
        m[i] = m[i] > 190 ? 190 + 45 * (1 - Math.exp(-(m[i] - 190) / 45)) : m[i];
    writePng(out, W, W, m);
}
