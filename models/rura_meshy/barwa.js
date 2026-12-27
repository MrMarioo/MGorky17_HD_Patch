// node barwa.js DIR in.png out.png [CONTRAST 0..1] [TINT 0..1] : gives the texture the brightness distribution of the one now in the game, its average colour and, softly, the colour it has at the same place of each wall
const A = require('../../tools/anim_lib.js'), {load, save, blur, lum, smooth, clamp} = require('./lib.js');
const {W, GUT, OUTER, INNER} = require('./uklad.js'), {pipes, TAU} = require('./rim.js'), {used} = require('./mask.js'),
                      papier = require('./papier.js');
const [dir, inp, out, contrast = '.85', tint = '.55'] = process.argv.slice(2), K = +contrast, Q = +tint;
const a = load(inp), b = load('../../textures/out_all/duza_rura.png'), scrap = load(dir + '/scrap.png').c[0];
const old = A.load('../orig_all/rura.msh'), P = pipes(), FADE = .3;
const now = used(A.load('_z_cap.msh'), a.w, a.h), was = used(old, b.w, b.h);
const tone = (m, i) => lum(m.c[0][i], m.c[1][i], m.c[2][i]);

const stats = (m, mask) => {
    const h = new Float64Array(256), sum = [ 0, 0, 0 ];
    let n = 0;
    for (let i = 0; i < m.w * m.h; i++)
        if (mask[i]) {
            h[Math.round(tone(m, i))]++;
            n++;
            sum.forEach((_, k) => sum[k] += m.c[k][i]);
        }
    let s = 0;
    return {cdf : h.map(x => (s += x) / n), mean : sum.map(x => x / n)};
};
const sa = stats(a, now), sb = stats(b, was), map = new Float64Array(256);
for (let k = 0, j = 0; k < 256; k++) {
    while (j < 255 && sb.cdf[j] < sa.cdf[k])
        j++;
    map[k] = j;
}
const curve = map.map((_, k) => {
    const w = map.slice(Math.max(0, k - 6), k + 7);
    return w.reduce((x, y) => x + y) / w.length;
});
const gain = sb.mean.map((x, k) => x / lum(...sb.mean) / (sa.mean[k] / lum(...sa.mean)));

const [bx0, by0, bx1, by1] = papier.BOX.map(x => x * b.w), bare = new Uint8Array(b.w * b.h);
for (let i = 0; i < bare.length; i++) {
    const x = i % b.w, y = i / b.w | 0;
    bare[i] = !(x > bx0 && x < bx1 && y > by0 && y < by1);
}
const wide = b.c.map(p => blur(p, b.w, b.h, 34, bare)), base = lum(...sb.mean);
const at = (u, v) => {
    const i = clamp(Math.round(v * b.h), 0, b.h - 1) * b.w + clamp(Math.round(u * b.w), 0, b.w - 1),
          c = wide.map(p => p[i]), l = lum(...c);
    return c.map(x => x / l);
};
// colour of the original at an azimuth and height; its texture has a visible seam, which is blended away here
const places = P.map((p, i) => {
    const seen = new Map();
    for (const v of old[i].verts) {
        const d = v.p.map((x, k) => x - p.c[k]), dot = e => d[0] * e[0] + d[1] * e[1] + d[2] * e[2];
        const x = dot(p.ex), z = dot(p.ez), h = dot(p.up);
        if (Math.hypot(x, z) > 4.4)
            seen.set(v.uv.map(q => q.toFixed(4)).join(), [ (Math.atan2(x, z) + TAU) % TAU, v.uv[0], h, v.uv[1] ]);
    }
    const V = [...seen.values() ], low = V.filter(v => v[2] < .2), first = low.reduce((m, v) => v[1] > m[1] ? v : m);
    const last = low.reduce((m, v) => v[1] < m[1] ? v : m), top = V.reduce((m, v) => v[2] > m[2] ? v : m),
          cut = first[0];
    const u = t => first[1] + (last[1] - first[1]) * t / TAU, v0 = low.reduce((s, v) => s + v[3], 0) / low.length;
    return (az, h) => {
        const v = v0 + (top[3] - v0) * h / top[2], t = ((az - cut) % TAU + TAU) % TAU, c = at(u(t), v);
        const near = t < FADE ? [ t, t + TAU ] : t > TAU - FADE ? [ TAU - t, t - TAU ] : null;
        if (!near)
            return c;
        const g = .5 + .5 * smooth(near[0], 0, FADE), e = at(u(near[1]), v);
        return c.map((x, k) => x * g + e[k] * (1 - g));
    };
});

const share = new Float32Array(W * W), hue = [ 0, 1, 2 ].map(() => new Float32Array(W * W));
[OUTER, INNER].forEach(l => l.forEach((s, i) => {
    const p = P[i], pad = s.x0 % (W / 2);
    for (let y = s.y0 - GUT; y < s.y1 + GUT; y++)
        for (let x = s.x0 - pad; x < s.x1 + pad; x++) {
            const c = places[i]((x + .5 - s.x0) / (s.x1 - s.x0) * TAU + p.seam,
                (1 - clamp((y + .5 - s.y0) / (s.y1 - s.y0), 0, 1)) * p.full);
            share[y * W + x] = Q;
            c.forEach((v, k) => hue[k][y * W + x] = v);
        }
}));
const o = {
    w : a.w,
    h : a.h,
    c : a.c.map(p => new Float32Array(p.length))
};
for (let i = 0; i < W * W; i++) {
    const l = Math.max(1, tone(a, i)), t = l * (1 - K) * base / lum(...sa.mean) + curve[Math.round(l)] * K,
          q = share[i] * (1 - scrap[i] / 255);
    const own = a.c.map((p, k) => p[i] * gain[k] / l), e = lum(...own);
    own.forEach((v, k) => o.c[k][i] = t * (v / e * (1 - q) + hue[k][i] * q));
}
save(out, o);
const f = m => m.map(x => x.toFixed(1)).join(' ');
console.log('srednia RGB: w grze', f(sb.mean), '| A', f(sa.mean), '| B', f(stats(load(out), now).mean));
