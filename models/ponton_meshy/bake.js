// node bake.js in.glb texture4096.png out.png : colours of the Meshy dinghy (tube, bands, motor) in the fields of layout.js
const {load, writePng, clamp, step, sample, mix} = require('./lib.js'), L = require('./layout.js'),
                                            {W, PAD, F, TAU} = L;
const [glb, texture, out] = process.argv.slice(2), t = load(texture), cast = require('./raycast.js')(glb);
const px = new Float32Array(W * W * 3);
let missed = 0;
const ray = (o, d) => {
    const h = cast(o, d);
    if (!h) {
        missed++;
        return null;
    }
    return sample(t, h.u * t.w, h.v * t.h);
};

// Middle line of the Meshy tube (x, z), bow to stern: quarter of an ellipse, straight side, rounded corner.
// The Meshy bow points to +x.
const BOW = {
    x : .5,
    a : .29,
    b : .305
},
      CORNER = {
          x : -.42,
          z : .065,
          r : .24
      };
const line = [];
for (let i = 0; i < 200; i++) {
    const w = i / 200 * Math.PI / 2;
    line.push([ BOW.x + BOW.a * Math.cos(w), BOW.b * Math.sin(w) ]);
}
for (let i = 0; i < 200; i++)
    line.push([ BOW.x + (CORNER.x - BOW.x) * i / 200, BOW.b ]);
for (let i = 0; i <= 200; i++) {
    const w = i / 200 * Math.PI / 2;
    line.push([ CORNER.x - CORNER.r * Math.sin(w), CORNER.z + CORNER.r * Math.cos(w) ]);
}
line.push([ CORNER.x - CORNER.r, 0 ]);
const far = [ 0 ];
for (let i = 1; i < line.length; i++)
    far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
const straight = x => far[200] + BOW.x - x;
// Places of the bands on that line; beyond END the Meshy tube has a notch for the motor.
const BANDS_G = [ 0, straight(.457), straight(.059), straight(-.297) ], HALF_BAND = .062, END = 1.655;
const at = s => {
    const g = clamp(Math.abs(s), 0, far[far.length - 1] - 1e-6);
    let a = 0, b = far.length - 1;
    while (b - a > 1) {
        const m = a + b >> 1;
        if (far[m] <= g)
            a = m;
        else
            b = m;
    }
    const k = (g - far[a]) / (far[b] - far[a]), p = line[a].map((v, i) => mix(v, line[b][i], k));
    const d = [ line[b][0] - line[a][0], line[b][1] - line[a][1] ], l = Math.hypot(...d);
    const n = [ -d[1] / l, d[0] / l ];
    const sign = s < 0 ? -1 : 1;
    // outward is away from the middle of the boat
    const o = n[0] * (p[0] - .1) + n[1] * p[1] > 0 ? 1 : -1;
    return {p : [ p[0], p[1] * sign ], n : [ n[0] * o, n[1] * o * sign ]};
};
// The lower inner side of the Meshy tube is blurred and covered by its floor: the part above it is repeated mirrored.
const LOW0 = 170 / 180 * Math.PI, LOW1 = 284 / 180 * Math.PI;
const round = w => {
    w -= Math.floor(w / TAU) * TAU;
    return w > LOW0 && w < LOW1 ? LOW0 - (w - LOW0) : w;
};
const tube = (s, w0) => {
    const c = at(s), w = round(w0), u = Math.cos(w) * .137 * 1.32, v = Math.sin(w) * .157 * 1.32;
    const d = [ c.n[0] * u, v, c.n[1] * u ];
    return ray([ c.p[0] + d[0], .005 + d[1], c.p[1] + d[2] ], d.map(x => -x));
};

// Place along the new loop (0..HALF) to the Meshy line, stretched between the bands.
const stops = L.BANDS.slice(0, 4).map((b, i) => ({s : b.s, g : BANDS_G[i]}));
const toMeshy = s => {
    let i = 3;
    while (i && s < stops[i].s)
        i--;
    const a = stops[i], b = stops[i + 1], h = L.BAND_W / 2 - .05;
    const s0 = a.s + h, s1 = b ? b.s - h : L.HALF, g0 = a.g + HALF_BAND, g1 = b ? b.g - HALF_BAND : END;
    let k = (s - s0) / (s1 - s0);
    if (k < 0)
        k = -k;
    if (k > 1 && b)
        k = 2 - k;
    return g0 + (g1 - g0) * k;
};
// fills a field and the margin around it; fn gets the place in the field, 0..1
const fill = (name, fn) => {
    const [x0, y0, w, h] = F[name];
    for (let y = -PAD; y < h + PAD; y++)
        for (let x = -PAD; x < w + PAD; x++) {
            const c = fn((x + .5) / w, (y + .5) / h);
            if (c)
                px.set(c, ((y0 + y) * W + x0 + x) * 3);
        }
};
for (const sign of [1, -1])
    fill(sign > 0 ? 'tube0' : 'tube1', (u, v) => {
        // past the bow the other side goes on, past the stern both sides are blended
        const s = u * L.HALF, w = L.fromRow(clamp(v, 0, 1 - 1e-6)),
              g = toMeshy(Math.min(L.HALF * 2 - s, Math.max(s, 0)));
        const own = tube(g * (s < 0 ? -sign : sign), w),
              k = .5 * step(L.HALF - 2.2, L.HALF, s) + .5 * step(L.HALF, L.HALF + 2.2, s);
        if (!k || !own)
            return own;
        const other = tube(-g * sign, w);
        return other ? own.map((c, i) => mix(c, other[i], k)) : own;
    });
BANDS_G.forEach((g, i) => fill('band' + i, (u, v) => {
    const w = L.fromRow(clamp(u, 0, 1 - 1e-6)), across = clamp(v, .02, .98) - .5;
    return tube(g + across * .098, w);
}));

// Motor housing: directions from the middle of the box, scaled to the Meshy box.
const HOOD_G = {
    x : [ -.952, -.71 ],
    y : [ .125, .3015 ],
    z : .09
};
const hood = (dx, dy, dz) => {
    // dx = to starboard, dz = to the stern of the new boat, both -1..1, dy = height 0..1
    const mid = [ (HOOD_G.x[0] + HOOD_G.x[1]) / 2, 0, 0 ], hx = (HOOD_G.x[1] - HOOD_G.x[0]) / 2;
    const q = [ mid[0] - dz * hx, HOOD_G.y[0] + dy * (HOOD_G.y[1] - HOOD_G.y[0]), dx * HOOD_G.z ];
    return q;
};
fill('hoodSide', (u, v) => {
    const w = u * TAU, c = Math.cos(w), s = Math.sin(w), k = 1 / Math.max(Math.abs(c), Math.abs(s));
    const y = mix(.97, .03, clamp(v)), p = hood(c * k * 1.6, y, s * k * 1.6), q = hood(c * k * .3, y, s * k * .3);
    return ray(p, q.map((x, i) => x - p[i]));
});
fill('hoodTop', (u, v) => {
    const p = hood((clamp(u) - .5) * 1.56, 2, (clamp(v) - .5) * 1.8);
    return ray(p, [ 0, -1, 0 ]);
});
// Shaft: around the Meshy one, top to bottom.
const SHAFT_G = {
    x : -.845,
    y : [ .1, -.17 ],
    r : .03
};
fill('shaft', (u, v) => {
    const w = u * TAU, d = [ -Math.sin(w), 0, Math.cos(w) ], y = mix(SHAFT_G.y[0], SHAFT_G.y[1], clamp(v));
    return ray([ SHAFT_G.x + d[0] * .06, y, d[2] * .06 ], d.map(x => -x));
});
// Rod: the upper side of one Meshy rod, wrapped around twice.
fill('rod', (u, v) => {
    const x = mix(-.33, -.62, clamp(u)), z = .0085 * Math.sin(v * TAU);
    return ray([ x, .4, z ], [ 0, -1, 0 ]);
});
writePng(out, W, W, px);
console.log('promienie bez trafienia', missed);
