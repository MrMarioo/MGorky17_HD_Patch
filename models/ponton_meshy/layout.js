const {clamp} = require('./lib.js');
const W = 2048, PAD = 7, TAU = 2 * Math.PI;

// Outer and inner outline of the original tube seen from above, starboard side, bow to stern (x, z).
const OUTER = [
    [ 0, -31.9 ], [ 6.92, -29.13 ], [ 11.98, -21.57 ], [ 13.83, -5.05 ], [ 11.98, 12.25 ], [ 6.92, 19.8 ], [ 0, 20.03 ]
];
const INNER = [
    [ 0, -22.37 ], [ 3.72, -20.88 ], [ 6.45, -16.81 ], [ 7.45, -5.05 ], [ 6.45, 7.48 ], [ 3.72, 11.55 ], [ 0, 11.63 ]
];
const TOP = -.59, WAIST = -5.6, BOTTOM = -9.54, FLOOR = -9.31;

// Closed natural spline through the points of one side and their mirror images.
const loop = side => side.concat(side.slice(1, -1).reverse().map(([ x, z ]) => [-x, z]));
const middle = loop(OUTER).map((p, i) => p.map((v, k) => (v + loop(INNER)[i][k]) / 2));
const knots = [ 0 ];
middle.forEach((p, i) => {
    const q = middle[(i + 1) % middle.length];
    knots.push(knots[i] + Math.hypot(p[0] - q[0], p[1] - q[1]));
});
const spline = pts => {
    const n = pts.length, h = pts.map((_, i) => knots[i + 1] - knots[i]);
    const curve = [ 0, 1 ].map(k => {
        const m = new Float64Array(n);
        for (let r = 0; r < 200; r++)
            for (let i = 0; i < n; i++) {
                const a = (i + n - 1) % n, b = (i + 1) % n;
                const d = 6 * ((pts[b][k] - pts[i][k]) / h[i] - (pts[i][k] - pts[a][k]) / h[a]);
                m[i] = (d - h[a] * m[a] - h[i] * m[b]) / 2 / (h[a] + h[i]);
            }
        return m;
    });
    return s => {
        s -= Math.floor(s / knots[n]) * knots[n];
        let i = 0;
        while (i < n - 1 && knots[i + 1] <= s)
            i++;
        const j = (i + 1) % n, a = (knots[i + 1] - s) / h[i], b = 1 - a;
        return [ 0, 1 ].map(k => a * pts[i][k] + b * pts[j][k] +
                                 ((a ** 3 - a) * curve[k][i] + (b ** 3 - b) * curve[k][j]) * h[i] ** 2 / 6);
    };
};
const outer = spline(loop(OUTER)), inner = spline(loop(INNER));
const LOOP = knots[knots.length - 1], HALF = LOOP / 2;

// Point of the tube: s = place along the loop (0 = bow, HALF = stern, starboard first), w = angle around the section
// (0 = outer side, PI / 2 = top).
const tube = (s, w) => {
    const o = outer(s), i = inner(s), c = Math.cos(w), v = Math.sin(w);
    return [
        (o[0] + i[0]) / 2 + (o[0] - i[0]) / 2 * c, WAIST + v * (v > 0 ? TOP - WAIST : WAIST - BOTTOM),
        (o[1] + i[1]) / 2 + (o[1] - i[1]) / 2 * c
    ];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => {
    const l = Math.hypot(...a) || 1;
    return a.map(x => x / l);
};
const sub = (a, b) => a.map((x, k) => x - b[k]);
// Point, outward normal, direction along the loop and length of one unit of s there.
const frame = (s, w) => {
    const e = 1e-3, p = tube(s, w), along = sub(tube(s + e, w), tube(s - e, w)),
          round = sub(tube(s, w + e), tube(s, w - e));
    return {p, n : unit(cross(round, along)), t : unit(along), b : unit(round), speed : Math.hypot(...along) / 2 / e};
};
// Place on the tube right above a point of the plan.
const above = (x, z) => {
    let best = null, d = 1e9;
    const look = (s0, s1, w0, w1, n) => {
        for (let i = 0; i <= n; i++)
            for (let j = 0; j <= n; j++) {
                const s = s0 + (s1 - s0) * i / n, w = w0 + (w1 - w0) * j / n, p = tube(s, w),
                      e = Math.hypot(p[0] - x, p[2] - z);
                if (e < d) {
                    d = e;
                    best = [ s, w ];
                }
            }
    };
    look(0, LOOP, 0, Math.PI, 160);
    for (let r = LOOP / 160, q = Math.PI / 160; r > 1e-4; r /= 8, q /= 8)
        look(best[0] - r, best[0] + r, best[1] - q, best[1] + q, 16);
    return best;
};

// Middle of every band on the original (x, z of its top edge) and its width.
const BAND_W = 3.18, side = [ [ 8.69, -19.48 ], [ 10.56, -5.05 ], [ 8.69, 10.43 ] ];
const nearest = ([ x, z ]) => {
    let best = 0, d = 1e9;
    for (let s = 0; s < HALF; s += .01) {
        const p = tube(s, Math.PI / 2), e = Math.hypot(p[0] - x, p[2] - z);
        if (e < d) {
            d = e;
            best = s;
        }
    }
    return best;
};
const right = side.map(nearest);
// art = strip of the texture; the port bands share the strips of the starboard ones
const BANDS = [
    {s : 0, art : 0}, ...right.map((s, i) => ({s, art : i + 1})),
    ...right.map((s, i) => ({s : LOOP - s, art : i + 1, turned : true}))
];
// Height of a band over the tube: the original one is thick on top and thin on the sides.
const bandHeight = w => {
    const v = Math.sin(w);
    return v > 0 ? .18 + .34 * v * v : .18 - .04 * v * v;
};
const HOLD = .16;
// Profile across a band: place across, height (1 = full), share of the texture strip.
const PROFILE = [
    [ -BAND_W / 2, null, 0 ], [ -BAND_W / 2, -.1, .07 ], [ -BAND_W / 2 + HOLD, 0, .13 ], [ 0, 0, .5 ],
    [ BAND_W / 2 - HOLD, 0, .87 ], [ BAND_W / 2, -.1, .93 ], [ BAND_W / 2, null, 1 ]
];

// Texture rows of the tube: equal steps along the section, the hidden underside squeezed.
const SEAM = -75 / 180 * Math.PI, VN = 720, rows = [ 0 ];
for (let i = 0; i < VN; i++) {
    const w = SEAM + (i + .5) / VN * TAU, v = Math.sin(w), k = 4,
          len = Math.hypot(k * v, Math.cos(w) * (v > 0 ? TOP - WAIST : WAIST - BOTTOM));
    const low = clamp((-v - .8) / .15);
    rows.push(rows[i] + len * (1 - .65 * low));
}
const toRow = w => {
    const x = clamp((w - SEAM) / TAU) * VN, i = Math.min(VN - 1, Math.floor(x));
    return (rows[i] + (rows[i + 1] - rows[i]) * (x - i)) / rows[VN];
};
const fromRow = v => {
    const x = v * rows[VN];
    let a = 0, b = VN;
    while (b - a > 1) {
        const m = a + b >> 1;
        if (rows[m] <= x)
            a = m;
        else
            b = m;
    }
    return SEAM + (a + (x - rows[a]) / (rows[b] - rows[a])) / VN * TAU;
};

// Fields of the texture in pixels.
const F = {
    tube0 : [ 8, 8, 2032, 600 ],
    tube1 : [ 8, 624, 2032, 600 ],
    band0 : [ 8, 1240, 1008, 124 ],
    band1 : [ 1032, 1240, 1008, 124 ],
    band2 : [ 8, 1380, 1008, 124 ],
    band3 : [ 1032, 1380, 1008, 124 ],
    floor : [ 8, 1520, 1000, 500 ],
    plank0 : [ 1024, 1520, 620, 116 ],
    plank1 : [ 1024, 1652, 620, 116 ],
    plank2 : [ 1024, 1784, 620, 116 ],
    hoodSide : [ 1024, 1916, 640, 120 ],
    hoodTop : [ 1660, 1520, 184, 184 ],
    shaft : [ 1860, 1520, 180, 280 ],
    valve : [ 1660, 1720, 104, 104 ],
    grip : [ 1680, 1916, 176, 88 ],
    rod : [ 1660, 1840, 184, 60 ],
    metal : [ 1872, 1916, 168, 120 ],
    handle : [ 1860, 1816, 180, 84 ]
};
{
    const l = Object.entries(F);
    l.forEach(([ a, p ], i) => l.slice(i + 1).forEach(([ b, q ]) => {
        const g = PAD * 2;
        if (p[0] < q[0] + q[2] + g && q[0] < p[0] + p[2] + g && p[1] < q[1] + q[3] + g && q[1] < p[1] + p[3] + g)
            throw Error('pola nachodza: ' + a + ' ' + b);
    }));
    if (l.some(([, p ]) => p[0] < PAD || p[1] < PAD || p[0] + p[2] > W - PAD || p[1] + p[3] > W - PAD))
        throw Error('pole poza tekstura');
}
// texture coordinates of a place in a field, both 0..1
const uv = (name, u, v) => {
    const f = F[name];
    return [ (f[0] + u * f[2]) / W, (f[1] + v * f[3]) / W ];
};

// Benches: corners of the original boards (x, y, z) in the order port front, port back, starboard back, starboard front.
const PLANKS = [
    [ [ -8.77, -3.13, -18.82 ], [ -8.77, -2.59, -16.41 ], [ 8.77, -2.17, -16.41 ], [ 8.77, -1.81, -18.82 ] ],
    [ [ -8.77, -2.67, -6.34 ], [ -8.77, -2.64, -3.93 ], [ 8.77, -2.64, -3.93 ], [ 8.77, -2.67, -6.34 ] ],
    [ [ -8.77, -2.19, 7.31 ], [ -8.77, -1.81, 9.72 ], [ 8.77, -1.81, 9.72 ], [ 8.77, -2.19, 7.31 ] ]
];
// Plan of the floor field (x, z): the slab ends inside the tube.
const FLOOR_BOX = {
    x : [ -11, 11 ],
    z : [ -28, 17 ]
};

// Motor: box of the housing, axis of the shaft, ends of the steering rods.
const HOOD = {
    x : 1.91,
    y : [ -.54, 2.7 ],
    z : [ 18.53, 22.35 ]
};
const SHAFT = {
    z : 20.585,
    r : .56,
    y : [ -6.79, .01 ]
};
const RODS = {
    from : [ 0, .99, 11.92 ],
    to : [ .95, .99, 19 ],
    r : .19
};
// Round valves near the ends of the boat and flat grips amidships, places of the painted ones.
const FITTINGS = [ [ 5.96, 13.66 ], [ 5.9, -21.2 ] ]
                     .map(p => [p, 'valve'])
                     .concat([ [ 8.5, -.43 ], [ 8.64, -8.17 ] ].map(p => [p, 'grip']))
                     .flatMap(([ p, kind ]) => [1, -1].map(k => ({kind, place : above(p[0] * k, p[1])})));
module.exports = {
    W,
    PAD,
    TAU,
    TOP,
    WAIST,
    BOTTOM,
    FLOOR,
    LOOP,
    HALF,
    BANDS,
    BAND_W,
    PROFILE,
    PLANKS,
    FLOOR_BOX,
    HOOD,
    SHAFT,
    RODS,
    FITTINGS,
    F,
    SEAM,
    outer,
    inner,
    tube,
    frame,
    bandHeight,
    toRow,
    fromRow,
    uv,
    cross,
    unit,
    sub
};
