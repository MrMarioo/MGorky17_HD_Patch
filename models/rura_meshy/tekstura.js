// node tekstura.js DIR out.png : composes the atlas of both pipes from the clean concrete: outer walls with a chipped edge and a scrap of paper, darker inner walls and two strips of broken concrete with gravel; DIR/scrap.png marks the paper
const A = require('../../tools/anim_lib.js'),
      {load, save, blur, sample, lum, smooth, clamp, unweave} = require('./lib.js');
const {W, GUT, WALL, OUTER, INNER, BREAK} = require('./uklad.js'), {pipes, hash, TAU} = require('./rim.js'),
                                   papier = require('./papier.js');
const [dir, out] = process.argv.slice(2), P = pipes(), old = A.load('../orig_all/rura.msh');
const clean = load(dir + '/clean.png'), plain = load(dir + '/plain.png'), raw = load(dir + '/wall.png'),
      cover = load(dir + '/wall_ok.png').c, disc = load(dir + '/disc.png'), rim = load(dir + '/rim.png'),
      rimOk = load(dir + '/rim_ok.png').c[1];
unweave(disc);
const BASE = 1043, UNIT = WALL / TAU, SCRAP_X = 992;
// turn and direction of the concrete on each wall, so that no two walls show the same picture
const LOOK = {
    outer : [ {src : clean, turn : 33.5, dir : 1}, {src : plain, turn : -62, dir : -1} ],
    inner : [ {src : plain, turn : 100, dir : -1}, {src : plain, turn : 215, dir : 1} ]
};
// the second scrap is the first one turned upside down with a part torn off (rows of the unrolled wall above tear)
const PAPER =
    [ {size : 1.15, tilt : 0, tear : 0, mid : 529}, {size : 1.35, tilt : Math.PI - .22, tear : 497, mid : 556} ];
const o = {
    w : W,
    h : W,
    c : [ 0, 1, 2 ].map(() => new Float32Array(W * W))
};
const scrap = new Float32Array(W * W);
const put = (x, y, v) => v.forEach((q, k) => o.c[k][y * W + x] = q);
const rnd = (i, s) => (hash(i, s) + 1) / 2;
const wave = (x, seed) => {
    const i = Math.floor(x), f = smooth(x - i, 0, 1);
    return rnd(i, seed) * (1 - f) + rnd(i + 1, seed) * f;
};

const over = (s, f) => {
    const w = s.x1 - s.x0;
    for (let y = s.y0 - GUT; y < s.y1 + GUT; y++)
        for (let x = s.x0 - (s.x0 % (W / 2)); x < s.x0 - (s.x0 % (W / 2)) + w + 2 * (s.x0 % (W / 2)); x++) {
            const u = (x + .5 - s.x0) / w;
            f(x, y, u - Math.floor(u), clamp((y + .5 - s.y0) / (s.y1 - s.y0), 0, 1));
        }
};

// broken concrete: the pocked bottom of the Meshy pipe with stones, in the average colour of its broken edge
const edgeMean = [ 0, 0, 0 ];
let edgeCount = 0;
for (let i = 40 * rim.w; i < 92 * rim.w; i++)
    if (rimOk[i] > 250) {
        edgeCount++;
        edgeMean.forEach((_, k) => edgeMean[k] += rim.c[k][i]);
    }
edgeMean.forEach((_, k) => edgeMean[k] /= edgeCount);
const PX = 1024 / (2 * P[0].R), LANE = 660 / PX, TURN = .5;
const gravel = (i, x, y) => {
    // x runs along the broken edge, y across the wall, both in units of the game
    const lane = Math.floor(x / LANE), at = x - lane * LANE, px = [ 0, 0, 0 ];
    const pick = (n, t) => {
        const a = 182 + t * PX, b = 215 + (n % 6) * 104 + y * PX;
        return sample(disc, i ? b : a, i ? a : b);
    };
    const g = smooth(at, LANE - TURN, LANE), p = pick(lane, at);
    const q = g ? pick(lane + 1, at - LANE + 0) : p;
    return px.map((_, k) => p[k] * (1 - g) + q[k] * g);
};
const strips = BREAK.map((s, i) => {
    const L = P[i].length, CELL = .3, nx = Math.round(L / CELL), cw = L / nx, w = W, h = s.y1 - s.y0 + 2 * GUT,
          m = {w, h, c : [ 0, 1, 2 ].map(() => new Float32Array(w * h))};
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const u = (x + .5 - s.x0) / (s.x1 - s.x0), X = (u - Math.floor(u)) * L, Y = (y + .5 - GUT) / (h - 2 * GUT);
            // the end of the strip fades into its beginning
            const g = smooth(X, L - .6, L);
            let v = gravel(i, X, Y);
            if (g) {
                const e = gravel(i, X - L + LANE * 6, Y);
                v = v.map((q, k) => q * (1 - g) + e[k] * g);
            }
            let near = 9, id = 0, second = 9;
            const cx = Math.floor(X / cw), cy = Math.floor(Y / CELL);
            for (let b = -1; b < 2; b++)
                for (let a = -1; a < 2; a++) {
                    const n = ((cx + a + nx) % nx) * 16 + cy + b + 2 + i * 9001;
                    const dx = X - (cx + a + .15 + .7 * rnd(n, 21)) * cw,
                          dy = Y - (cy + b + .15 + .7 * rnd(n, 22)) * CELL;
                    const t = rnd(n, 23) * TAU, r = .07 + .13 * rnd(n, 24) ** 2;
                    const d = Math.hypot(dx * Math.cos(t) + dy * Math.sin(t),
                                  (dy * Math.cos(t) - dx * Math.sin(t)) * (1.1 + .7 * rnd(n, 25))) /
                              r;
                    if (d < near) {
                        second = near;
                        near = d;
                        id = n;
                    } else if (d < second)
                        second = d;
                }
            const some = rnd(id, 26) > .42, stone = some ? smooth(near, 1.1, .8) : 0,
                  ring = some ? smooth(Math.abs(near - 1.08), .3, 0) : 0;
            const shade = .8 + .5 * rnd(id, 27), tone = (1 + stone * (shade - 1)) * (1 - .2 * ring);
            v.forEach((q, k) => m.c[k][y * w + x] = q * tone);
        }
    const mean = m.c.map(p => p.reduce((a, b) => a + b) / p.length), l = lum(...mean);
    m.c.forEach((p, k) => p.forEach((q, n) => p[n] = edgeMean[k] + (q * edgeMean[k] / mean[k] - edgeMean[k]) * 1.25));
    return m;
});
BREAK.forEach((s, i) => over(s, (x, y) => put(x, y, strips[i].c.map(p => p[(y - s.y0 + GUT) * W + x]))));

const concrete = (l, a, h) => {
    const x = ((l.dir * (a - l.turn * TAU / 360)) / TAU + .5) * WALL, s = [ 0, 0, 0 ];
    for (const d of [-.45, 0, .45])
        sample(l.src, x, BASE - h + d).forEach((v, k) => s[k] += v / 3);
    return s;
};

const mask = Float32Array.from(cover[0], (v, i) => {
    const x = i % WALL, y = i / WALL | 0;
    return x > 890 && x < 1100 && y > 430 && y < 625 && v > 127 ? 1 : 0;
});
const inPaper = Uint8Array.from(mask), base = raw.c.map(p => blur(p, raw.w, raw.h, 9, inPaper)),
      fine = raw.c.map(p => blur(p, raw.w, raw.h, 1, inPaper));
// the scrap stays blank: small dark blocks left by Meshy are flattened to the tone around them
const sheet = {
    w : raw.w,
    h : raw.h,
    c : raw.c.map((p, k) => p.map((v, i) => {
        if (!inPaper[i])
            return base[k][i];
        const drop = lum(...base.map(b => b[i])) - lum(...fine.map(b => b[i])), g = smooth(drop, 14, 34);
        return (fine[k][i] + (v - fine[k][i]) * .5) * (1 - g) + base[k][i] * .97 * g;
    }))
};
const one = p => ({w : raw.w, h : raw.h, c : [ p ]});
const cut = PAPER.map(({tear}) => {
    const left = mask.map((v, i) => {
        const x = i % WALL, edge = tear + 16 * wave(x / 23, 61) + 7 * wave(x / 6, 62) - .12 * (x - SCRAP_X);
        return tear && (i / WALL | 0) < edge ? 0 : v;
    });
    return {alpha : one(blur(left, raw.w, raw.h, .9)), shadow : one(blur(left, raw.w, raw.h, 9))};
});

OUTER.forEach((s, i) => {
    const p = P[i], look = LOOK.outer[i], scale = UNIT / p.R, spot = papier.find(old[i], p), pap = PAPER[i];
    console.log('obiekt', i, 'papier: kat', (spot.a * 360 / TAU).toFixed(1), 'wysokosc', spot.h.toFixed(2));
    // broken edge as points [along the wall, height]
    const line = p.outer.map(q => [q[0] * p.R, q[1]]), len = TAU * p.R;
    line.push([ len, line[0][1] ]);
    const toEdge = (x, y) => {
        let best = 9;
        for (let k = 1; k < line.length; k++) {
            const [ax, ay] = line[k - 1], [ bx, by ] = line[k];
            if (x < ax - .5 || x > bx + .5)
                continue;
            const t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2), 0, 1);
            best = Math.min(best, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
        }
        return best;
    };
    over(s, (x, y, u, v) => {
        const a = u * TAU, h = (1 - v) * p.full;
        let c = concrete(look, a + p.seam, h * scale);
        const X = a * p.R, d = toEdge(X, h);
        if (d < .5) {
            const q = X * 2.6 + h * 3.1, r = X * 7 - h * 6.3,
                  width = .3 * smooth(wave(q, 71 + i), .35, 1) * (.4 + .6 * wave(r, 73 + i)) + .04 * wave(r * 1.7, 75);
            const g = smooth(d, width + .03, width - .01) * .85, y0 = GUT + 6 + (d * 60 + Math.floor(q) * 13) % 40 | 0;
            const b = strips[i].c.map(m => m[y0 * W + (x * 1.4 + h * 40 | 0) % W]),
                  dark = 1 - .22 * smooth(d, width + .12, width + .03);
            c = c.map((z, k) => z * dark * (1 - g) + b[k] * g);
        }
        const da = a + p.seam - spot.a, dx = (da - TAU * Math.round(da / TAU)) * p.R, dy = spot.h - h;
        if (Math.abs(dx) < 2.6 && dy > -2 && dy < 5) {
            const f = scale / pap.size, cs = Math.cos(pap.tilt), sn = Math.sin(pap.tilt);
            const spotOf = (p, q) => [SCRAP_X + (p * cs + q * sn) * f, pap.mid + (q * cs - p * sn) * f];
            const [sx, sy] = spotOf(dx, dy);
            const al = smooth(sample(cut[i].alpha, sx, sy)[0], .3, .75),
                  sh = sample(cut[i].shadow, ...spotOf(dx - .03, dy - .11))[0];
            const run = (wave(dx * 2.4 + 40, 81 + i) * .6 + wave(dx * 7 + 90, 83 + i) * .4) *
                        smooth(Math.abs(dx - .15), 1.15, .35);
            const drip = run * smooth(dy, .6, 1.3) * smooth(dy, 2.2 + 2.4 * run, 1.2);
            const stain = [ .52, .54, .60 ].map(k => (1 - k * drip) * (1 - .5 * sh));
            c = c.map((z, k) => z * stain[k]);
            if (al > 0)
                sample(sheet, sx, sy).forEach((z, k) => c[k] = c[k] * (1 - al) + z * al);
            scrap[y * W + x] = al * 255;
        }
        put(x, y, c);
    });
});
INNER.forEach((s, i) => {
    const p = P[i], look = LOOK.inner[i];
    over(s, (x, y, u, v) => {
        const c = concrete(look, u * TAU + p.seam, (1 - v) * p.full * UNIT / p.R),
              dark = .86 - .2 * smooth(v, .15, .95);
        put(x, y, c.map(z => z * dark));
    });
});
const spare = [ 0, 1, 2 ].map(k => sample(plain, 300, 500)[k] * .7);
for (let i = 0; i < W * W; i++)
    if (!o.c[0][i] && !o.c[1][i] && !o.c[2][i])
        spare.forEach((v, k) => o.c[k][i] = v);
save(out, o);
save(dir + '/scrap.png', {w : W, h : W, c : [ scrap, scrap, scrap ]});
