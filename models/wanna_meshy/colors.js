// node colors.js in.png game_texture.png out.png : gives tiles, plates, rim and liquid the brightness distribution and the colours of the same parts of the texture in the game
const L = require('./layout.js'), A = require('../../tools/anim_lib.js'),
      {writePng, loadFloat, clamp, lum, sample} = require('./lib.js');
const [inp, ref, out] = process.argv.slice(2);
// How much of the brightness and of the tint is taken over. The liquid takes less: in the game it is mostly the white
// painted body, and a full match would turn the dark liquid around the skeleton into fog.
const TAKE = {
    tile : [ .85, .85 ],
    plate : [ .85, .85 ],
    rim : [ .75, .7 ],
    liquid : [ .3, .5 ]
};
const a = loadFloat(inp), b = loadFloat(ref), {BOX, PAD, W} = L, GROUPS = [ 'tile', 'plate', 'rim', 'liquid' ],
      BINS = 24;

const collect = () => Object.fromEntries(GROUPS.map(g => [g, []]));
const was = collect(), now = collect(), rgb = [ 0, 0, 0 ];
// The original has no separate rim: its outer strip of the top, as wide as the new rim, stands for it.
const BAND = -2.2;
for (const o of A.load('../orig_all/wanna.msh'))
    for (const f of o.faces) {
        const v = f.map(i => o.verts[i]), p = v.map(x => [x.uv[0] * b.w, x.uv[1] * b.h]);
        const low = v.every(x => x.p[1] < BOX.y[0] + .01);
        const D = (p[1][1] - p[2][1]) * (p[0][0] - p[2][0]) + (p[2][0] - p[1][0]) * (p[0][1] - p[2][1]);
        if (low || Math.abs(D) < 1e-9)
            continue;
        const wall = [ 0, 2 ].some(k => v.every(x => Math.abs(x.p[k] - v[0].p[k]) < 1e-3 &&
                                                     Math.min(Math.abs(x.p[k] - BOX[k ? 'z' : 'x'][0]),
                                                         Math.abs(x.p[k] - BOX[k ? 'z' : 'x'][1])) < .01));
        for (let y = Math.floor(Math.min(...p.map(q => q[1]))); y <= Math.max(...p.map(q => q[1])); y++)
            for (let x = Math.floor(Math.min(...p.map(q => q[0]))); x <= Math.max(...p.map(q => q[0])); x++) {
                const i = ((p[1][1] - p[2][1]) * (x + .5 - p[2][0]) + (p[2][0] - p[1][0]) * (y + .5 - p[2][1])) / D;
                const j = ((p[2][1] - p[0][1]) * (x + .5 - p[2][0]) + (p[0][0] - p[2][0]) * (y + .5 - p[2][1])) / D;
                if (Math.min(i, j, 1 - i - j) < 0)
                    continue;
                const P = [ 0, 1, 2 ].map(k => i * v[0].p[k] + j * v[1].p[k] + (1 - i - j) * v[2].p[k]);
                const edge = Math.min(P[0] - BOX.x[0], BOX.x[1] - P[0], P[2] - BOX.z[0], BOX.z[1] - P[2]);
                const g = wall ? (P[1] < BAND ? 'plate' : 'tile') : edge < L.RIM_IN ? 'rim' : 'liquid';
                was[g].push([...sample(b, x + .5, y + .5, rgb) ]);
            }
    }

// each(field, fn): pixel of the atlas, its share in the groups and whether it is inside the field
const each = fn => {
    const area = (f, share) => {
        for (let y = -PAD; y < f.hgt + PAD; y++)
            for (let x = -PAD; x < f.w + PAD; x++) {
                const X = f.x + x, Y = f.y + y;
                if (X >= 0 && Y >= 0 && X < W && Y < W)
                    fn(Y * W + X, share(clamp(x, 0, f.w - 1), clamp(y, 0, f.hgt - 1)),
                        x >= 0 && y >= 0 && x < f.w && y < f.hgt);
            }
    };
    const rimLow = Math.round((BOX.y[1] - L.RIM_LOW) * L.D) - 1, plate = Math.round((BOX.y[1] - L.BAND_TOP) * L.D);
    for (const f of Object.values(L.WALLS))
        area(f, (x, y) => y < rimLow ? {rim : 1} : y < plate ? {tile : 1} : {plate : 1});
    area(L.TOP, (x, y) => {
        const k = clamp(Math.min(x, y, L.TOP.w - 1 - x, L.TOP.hgt - 1 - y) - L.FLAT - L.STEEP + 2, 0, 4) / 4;
        return k === 0 ? {rim : 1} : k < 1 ? {rim : 1 - k, liquid : k} : {liquid : 1};
    });
    for (const f of [L.BOTTOM, ...L.BOLTS])
        area(f, () => ({plate : 1}));
};
each((i, share, inside) => {
    for (const [g, k] of Object.entries(share))
        if (inside && k === 1 && i % 3 === 0)
            now[g].push([ a.m[i * 3], a.m[i * 3 + 1], a.m[i * 3 + 2] ]);
});

// mean colour of every brightness class, from the darkest pixels to the brightest
const classes = list => {
    const l = list.map(c => ({c, l : .299 * c[0] + .587 * c[1] + .114 * c[2]})).sort((p, q) => p.l - q.l);
    return Array.from({length : BINS}, (_, i) => {
        const part = l.slice(Math.floor(i * l.length / BINS), Math.floor((i + 1) * l.length / BINS));
        const c = [ 0, 1, 2 ].map(g => part.reduce((s, p) => s + p.c[g], 0) / part.length);
        return {c, l : part.reduce((s, p) => s + p.l, 0) / part.length};
    });
};
const map = {};
for (const g of GROUPS) {
    const n = classes(now[g]), w = classes(was[g]);
    const f = n.map((x, i) => ({
        l : x.l,
        to : w[i].l,
        gain : [ 0, 1, 2 ].map(k => (w[i].c[k] + 2) / (w[i].l + 2) / ((x.c[k] + 2) / (x.l + 2)))
    }));
    const even = (i, get) => [-2, -1, 0, 1, 2].reduce((s, d) => s + get(f[clamp(i + d, 0, BINS - 1)]), 0) / 5;
    map[g] = f.map((x, i) => ({l : x.l, to : x.to, gain : [ 0, 1, 2 ].map(k => even(i, y => y.gain[k]))}));
}
const convert = (g, p) => {
    const [K, Q] = TAKE[g];
    const l = .299 * p[0] + .587 * p[1] + .114 * p[2], t = map[g];
    let i = 0;
    while (i < BINS - 2 && t[i + 1].l < l)
        i++;
    const e = clamp((l - t[i].l) / Math.max(.5, t[i + 1].l - t[i].l), 0, 1);
    // outside the known range the brightness goes on in proportion
    const base = t[i].to * (1 - e) + t[i + 1].to * e, known = clamp(l, t[0].l, t[BINS - 1].l);
    const to = (l * (1 - K) + base * K * (l + 4) / (known + 4)) / Math.max(1, l);
    return p.map((v, k) => v * to * (1 - Q + Q * (t[i].gain[k] * (1 - e) + t[i + 1].gain[k] * e)));
};
const m = Float32Array.from(a.m);
each((i, share) => {
    const p = [ a.m[i * 3], a.m[i * 3 + 1], a.m[i * 3 + 2] ], s = [ 0, 0, 0 ];
    for (const [g, k] of Object.entries(share))
        convert(g, p).forEach((v, c) => s[c] += v * k);
    for (let c = 0; c < 3; c++)
        m[i * 3 + c] = s[c];
});
writePng(out, W, W, m);
for (const g of GROUPS) {
    const mean = l => [0, 1, 2].map(k => (l.reduce((s, c) => s + c[k], 0) / l.length).toFixed(0)).join(' ');
    console.log(g.padEnd(7), 'w grze', mean(was[g]), '| Meshy i obraz', mean(now[g]));
}
