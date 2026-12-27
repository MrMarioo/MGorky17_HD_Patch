// node walls.js SCRATCH : w_front, w_right, w_back and w_left.png (rim, square tiles, plates) and w_bolts.png from the baked views; the four baked walls are used as one strip around the basin, so no place repeats
const L = require('./layout.js'), {writePng, loadFloat, clamp, smooth, lum, sample, blur, random} = require('./lib.js');
const dir = process.argv[2], S = {};
// vertical grout lines of the baked walls, in pixels
const COLS = {
    front : [
        20, 72, 155, 228, 297, 364, 430, 495, 562, 632, 703, 770, 835, 900, 965, 1040, 1110, 1182, 1250, 1318, 1382,
        1447, 1512, 1577, 1647, 1708, 1775, 1840, 1890
    ],
    right : [ 32, 105, 165, 228, 295, 360, 425, 515, 575, 635, 707 ],
    back : [
        20, 70, 135, 200, 263, 333, 397, 463, 529, 595, 662, 728, 798, 870, 945, 1007, 1072, 1137, 1205, 1277, 1345,
        1413, 1482, 1545, 1613, 1682, 1755, 1835, 1890
    ],
    left : [ 35, 107, 163, 220, 283, 345, 397, 447, 515, 575, 635, 707 ]
};
// horizontal ones; the row between SKIP and SKIP + 1 is left out, because the GLB has nine rows of flatter tiles
const LINES = [ 60, 122, 185, 280, 368, 427, 475, 530, 580, 634 ], SKIP = 7;
const list = (face, a, b) => Array.from({length : b - a + 1}, (_, i) => [face, a + i]);
const CELLS = {
    front : list('front', 2, 25),
    right : [...list('front', 26, 27), ...list('right', 0, 9), ...list('back', 0, 1) ],
    back : list('back', 2, 25),
    left : [...list('back', 26, 27), ...list('left', 0, 10), ...list('front', 0, 0) ]
};
const TILE_Y = [ 60, 634 ];

// darkest smooth path near a straight line; along: number of steps, at(step, position) = luminance
const trace = (n, nominal, reach, at) => {
    const N = 2 * reach + 1, cost = new Float32Array(n * N), from = new Int8Array(n * N);
    for (let i = 0; i < n; i++)
        for (let j = 0; j < N; j++) {
            let best = 0, step = 0;
            if (i) {
                best = 1e9;
                for (const s of [0, -1, 1]) {
                    if (j + s < 0 || j + s >= N)
                        continue;
                    const c = cost[(i - 1) * N + j + s] + Math.abs(s) * 60;
                    if (c < best) {
                        best = c;
                        step = s;
                    }
                }
            }
            cost[i * N + j] = best + at(i, nominal + j - reach) + (j - reach) ** 2 * .25;
            from[i * N + j] = step;
        }
    let j = 0;
    for (let k = 1; k < N; k++)
        if (cost[(n - 1) * N + k] < cost[(n - 1) * N + j])
            j = k;
    const out = new Float32Array(n);
    for (let i = n - 1; i >= 0; i--) {
        out[i] = nominal + j - reach + .5;
        j += from[i * N + j];
    }
    return out;
};
// closing along y: removes dark horizontal lines thinner than R * 2 px, keeps vertical streaks
const closing = (t, R) => {
    let m = t.m;
    for (const pick of [Math.max, Math.min]) {
        const o = new Float32Array(m.length);
        for (let y = 0; y < t.h; y++)
            for (let x = 0; x < t.w * 3; x++) {
                let v = m[y * t.w * 3 + x];
                for (let q = -R; q <= R; q++)
                    v = pick(v, m[clamp(y + q, TILE_Y[0] + 2, TILE_Y[1] - 3) * t.w * 3 + x]);
                o[y * t.w * 3 + x] = v;
            }
        m = o;
    }
    return m;
};

for (const name of Object.keys(COLS)) {
    const t = S[name] = loadFloat(`${dir}/s_${name}.png`), xs = COLS[name], h = TILE_Y[1] - TILE_Y[0];
    const l = new Float32Array(t.w * t.h).map((_, i) => lum(t.m, i));
    t.cols = xs.map((x, i) => i && i < xs.length - 1 ? trace(h, x, 9, (y, p) => l[(y + TILE_Y[0]) * t.w + p])
                                                     : new Float32Array(h).fill(x + (i ? -2 : 2)));
    const x0 = xs[0], n = xs[xs.length - 1] - x0;
    t.rows = LINES.map((y, i) => i && i < LINES.length - 1 ? trace(n, y, 9, (x, p) => l[p * t.w + x + x0])
                                                           : new Float32Array(n).fill(y + (i ? -2 : 2)));
    t.x0 = x0;
    const c = {w : t.w, h : t.h, m : closing(t, 5)};
    t.tile = {w : t.w, h : t.h, m : blur(c.m, t.w, t.h, 3, .8).map((v, i) => v * .85 + t.m[i] * .15)};
}
const cut = LINES.slice(1, -2).map((_, i) => {
    let s = 0, n = 0;
    for (const t of Object.values(S))
        for (let x = 0; x < t.rows[0].length; x++) {
            const a = Math.round(t.rows[i + 1][x]) - 5, b = Math.round(t.rows[i + 2][x]) + 5;
            for (let g = 0; g < 3; g++)
                s += Math.abs(t.m[(a * t.w + x + t.x0) * 3 + g] - t.m[(b * t.w + x + t.x0) * 3 + g]);
            n += 3;
        }
    return (s / n).toFixed(1);
});
console.log('niezgodnosc po pominieciu rzedu', cut.map((x, i) => `${i + 1}:${x}`).join(' '));

const src = [ 0, 0, 0 ], tmp = [ 0, 0, 0 ];
// colour of a tile; s, t: place inside the tile 0..1
const tileAt = (cell, row, s, t) => {
    const f = S[cell[0]], c = cell[1], r = row < SKIP ? row : row + 1, h = TILE_Y[1] - TILE_Y[0];
    const inset = .07, u = inset + s * (1 - 2 * inset), v = inset + t * (1 - 2 * inset);
    let x = COLS[cell[0]][c] * (1 - u) + COLS[cell[0]][c + 1] * u, y = LINES[r] * (1 - v) + LINES[r + 1] * v;
    for (let i = 0; i < 3; i++) {
        const yi = clamp(Math.round(y) - TILE_Y[0], 0, h - 1);
        x = f.cols[c][yi] * (1 - u) + f.cols[c + 1][yi] * u;
        const xi = clamp(Math.round(x) - f.x0, 0, f.rows[0].length - 1);
        y = f.rows[r][xi] * (1 - v) + f.rows[r + 1][xi] * v;
    }
    return sample(f.tile, x, y, src);
};

// One strip out of the same band of all walls; joints are blended over FADE px.
const strip = (parts, y0, y1, FADE) => {
    const h = y1 - y0, w = parts.reduce((a, p) => a + p[2] - p[1], 0) - FADE * parts.length,
          m = new Float32Array(w * h * 3);
    const sum = new Float32Array(w);
    let at = 0;
    for (const [face, a, b] of parts) {
        for (let x = 0; x < b - a; x++) {
            const X = (at + x) % w, k = Math.min(1, (x + .5) / FADE, (b - a - x - .5) / FADE);
            sum[X] += k;
            for (let y = 0; y < h; y++)
                for (let g = 0; g < 3; g++)
                    m[(y * w + X) * 3 + g] += k * S[face].m[((y0 + y) * S[face].w + a + x) * 3 + g];
        }
        at += b - a - FADE;
    }
    for (let i = 0; i < m.length; i++)
        m[i] /= sum[(i / 3 | 0) % w];
    return {w, h, m};
};
// Paints over the bolts of the plates: tones from both sides, fine detail from the metal beside them.
const BOLTS = {
    front : [ 66, 176, 284, 389, 505, 615, 725, 845, 952, 1061, 1183, 1292, 1400, 1517, 1623, 1729, 1842 ],
    back : [ 66, 180, 286, 392, 508, 616, 728, 846, 958, 1064, 1185, 1294, 1403, 1519, 1624, 1731, 1843 ]
};
const BOLT_Y = 683, HIDE = 34;
for (const [face, xs] of Object.entries(BOLTS)) {
    const t = S[face], copy = Float32Array.from(t.m), soft = blur(copy, t.w, t.h, 3, 4);
    xs.forEach((bx, i) => {
        const step = bx + 100 > 1880 ? -55 : 55;
        for (let y = -HIDE; y <= HIDE; y++)
            for (let x = -HIDE; x <= HIDE; x++) {
                const k = 1 - smooth(Math.hypot(x, y), HIDE - 7, HIDE), p = ((BOLT_Y + y) * t.w + bx + x) * 3;
                if (k <= 0 || bx + x < 18 || bx + x > 1892)
                    continue;
                const q = (BOLT_Y + y) * t.w, l = clamp(bx - 40, 22, 1888), r = clamp(bx + 40, 22, 1888);
                const e = (bx + x - l) / (r - l), f = p + step * 3;
                for (let g = 0; g < 3; g++) {
                    const base = soft[(q + l) * 3 + g] * (1 - e) + soft[(q + r) * 3 + g] * e;
                    t.m[p + g] += k * (base + copy[f + g] - soft[f + g] - copy[p + g]);
                }
            }
    });
}
const rim =
    strip([ [ 'front', 14, 1896 ], [ 'right', 24, 714 ], [ 'back', 14, 1896 ], [ 'left', 26, 718 ] ], 14, 56, 26);
const plate = strip([ [ 'front', 24, 1886 ], [ 'right', 36, 704 ], [ 'back', 24, 1886 ] ], 641, 718, 40);

const around = Object.values(L.WALLS).reduce((s, f) => s + f.len, 0), rand = random(7);
const noise = (w, h, sigma, r) => {
    const m = new Float32Array(w * h).map(() => r() - .5), b = blur(m, w, h, 1, sigma);
    const d = Math.sqrt(b.reduce((s, x) => s + x * x, 0) / b.length);
    return b.map(x => x / d);
};
// Damaged tiles: some are cracked from edge to edge, some have a chipped corner. Points are in units inside the tile.
const damage = (cols, pw, ph) => {
    const D = new Map();
    for (let i = 0; i < cols * L.ROWS; i++) {
        const luck = rand(), d = {lines : [], chips : []};
        if (luck < .06) {
            const flat = rand() < .4, a = .2 + .6 * rand(), b = clamp(a + (rand() - .5) * .7, .12, .88), N = 5;
            const p = Array.from({length : N + 1}, (_, k) => {
                const t = k / N, o = a + (b - a) * t + (k && k < N ? (rand() - .5) * .2 : 0);
                return flat ? [ t * pw, o * ph ] : [ o * pw, t * ph ];
            });
            for (let k = 0; k < N; k++)
                d.lines.push([ p[k], p[k + 1] ]);
            if (rand() < .5) {
                const e = p[2 + (rand() < .5 ? 0 : 1)];
                d.lines.push([ e, flat ? [ e[0] + .25, rand() < .5 ? 0 : ph ] : [ rand() < .5 ? 0 : pw, e[1] + .25 ] ]);
            }
        } else if (luck < .11)
            d.chips.push([ rand() < .5 ? 0 : pw, rand() < .5 ? 0 : ph, .2 + .28 * rand() ]);
        if (luck < .11)
            D.set(i, d);
    }
    return D;
};
const toLine = (x, y, [ a, b ]) => {
    const dx = b[0] - a[0], dy = b[1] - a[1],
          t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1);
    return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
};
let start = 0;
for (const [name, f] of Object.entries(L.WALLS)) {
    const {w, hgt : h} = f, m = new Float32Array(w * h * 3), SS = 3;
    const fine = noise(w, h, 1.1, rand), slow = noise(w, h, 5, rand);
    const rows = L.RIM_LOW - L.BAND_TOP, pitch = [ f.len / f.cols, rows / L.ROWS ],
          bolt = f.len / f.plates / L.PLATE_BOLTS;
    const broken = damage(f.cols, ...pitch);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const k = y * w + x, sum = [ 0, 0, 0 ];
            for (let e = 0; e < SS * SS; e++) {
                const a = (x + (e % SS + .5) / SS) / w * (f.len + 2 * L.RIM_OUT) - L.RIM_OUT;
                const b = L.BOX.y[1] - (y + ((e / SS | 0) + .5) / SS) / h * L.high;
                let c;
                if (b > L.RIM_LOW)
                    c = sample(rim, ((start + a) / around + 1) % 1 * rim.w,
                        (L.BOX.y[1] - b) / (L.BOX.y[1] - L.RIM_LOW) * rim.h, tmp);
                else if (b < L.BAND_TOP)
                    c = sample(plate, ((start + a) / around + 1) % 1 * plate.w,
                        (L.BAND_TOP - b) / (L.BAND_TOP - L.BOX.y[0]) * plate.h, tmp);
                else {
                    const i = clamp(a / pitch[0], 0, f.cols - 1e-6),
                          j = clamp((L.RIM_LOW - b) / pitch[1], 0, L.ROWS - 1e-6);
                    c = tileAt(CELLS[name][Math.floor(i)], Math.floor(j), i % 1, j % 1);
                }
                for (let g = 0; g < 3; g++)
                    sum[g] += c[g] / SS / SS;
            }
            const a = (x + .5) / w * (f.len + 2 * L.RIM_OUT) - L.RIM_OUT, b = L.BOX.y[1] - (y + .5) / h * L.high;
            let v = [ 1, 1, 1 ];
            const dark = (q, tint) => v = v.map((p, g) => p * (1 - q * (1 - tint[g])));
            if (b <= L.RIM_LOW && b >= L.BAND_TOP) {
                // grout: distance to the nearest line in px
                const gap = (p, s) => (p / s - Math.round(p / s)) * s * L.D;
                const gx = gap(a + slow[k] * .007, pitch[0]), gy = gap(L.RIM_LOW - b + slow[k] * .007, pitch[1]);
                const wide = 1.15 + .3 * fine[k] * .5 + .15 * slow[k], d = Math.min(Math.abs(gx), Math.abs(gy));
                dark(clamp(wide + .9 - d, 0, 1) * clamp(.82 + .08 * slow[k], .6, .95), [ .4, .38, .34 ]);
                const lit =
                    Math.max(gx > 0 ? 1 - Math.abs(gx - 3.2) / 1.2 : 0, gy > 0 ? 1 - Math.abs(gy - 3.2) / 1.2 : 0);
                if (d > 2)
                    v = v.map(p => p * (1 + .06 * clamp(lit, 0, 1)));
                const i = clamp(Math.floor(a / pitch[0]), 0, f.cols - 1), j = Math.floor((L.RIM_LOW - b) / pitch[1]);
                const hit = broken.get(j * f.cols + i), tx = a - i * pitch[0], ty = L.RIM_LOW - b - j * pitch[1];
                if (hit) {
                    for (const s of hit.lines)
                        dark(clamp(1.5 - toLine(tx, ty, s) * L.D, 0, 1) * .62, [ .35, .33, .3 ]);
                    for (const [cx, cy, r] of hit.chips) {
                        const q = (r * (1 + .16 * slow[k]) - Math.hypot(tx - cx, ty - cy)) * L.D;
                        dark(clamp(q, 0, 1) * .62, [ .42, .38, .32 ]);
                        if (q > -1.6 && q < 0)
                            v = v.map(p => p * 1.12);
                    }
                }
                dark(.55 * (1 - smooth(L.RIM_LOW - b, 0, .75)), [ .3, .32, .3 ]);
                dark(.35 * (1 - smooth(b - L.BAND_TOP, 0, .3)), [ .3, .3, .3 ]);
            } else if (b < L.BAND_TOP) {
                const plateLen = f.len / f.plates, e = (a / plateLen - Math.round(a / plateLen)) * plateLen * L.D;
                dark(clamp(2 - Math.abs(e), 0, 1) * .8, [ .25, .25, .27 ]);
                if (e > 2 && e < 4)
                    v = v.map(p => p * 1.12);
                const top = (L.BAND_TOP - b) * L.D;
                if (top < 2)
                    v = v.map(p => p * 1.18);
                dark(.4 * smooth(top, 62, 76), [ .4, .4, .4 ]);
                const bx = ((a / bolt - Math.floor(a / bolt)) - .5) * bolt, by = b - (L.BOX.y[0] + L.BAND_TOP) / 2;
                const r = Math.hypot(bx, by + .06);
                dark(.62 * (1 - smooth(r, L.BOLT_R * .95, L.BOLT_R * 1.6)), [ .25, .25, .25 ]);
            } else {
                const e = (b - L.RIM_LOW) * L.D;
                dark(.5 * (1 - smooth(e, 0, 8)), [ .45, .45, .45 ]);
            }
            const n = 1 + .018 * fine[k];
            for (let g = 0; g < 3; g++)
                m[k * 3 + g] = sum[g] * v[g] * n;
        }
    start += f.len;
    writePng(`${dir}/w_${name}.png`, w, h, m);
}

// four bolt heads, each the average of several baked ones
const B = 84, R = 21, heads = new Float32Array(B * 4 * B * 3), baked = {
    front : loadFloat(`${dir}/s_front.png`),
    back : loadFloat(`${dir}/s_back.png`)
};
const all = [...BOLTS.front.map(x => ['front', x]), ...BOLTS.back.map(x => ['back', x]) ];
for (let i = 0; i < 4; i++) {
    const own = all.filter((_, k) => k % 4 === i);
    for (let y = 0; y < B; y++)
        for (let x = 0; x < B; x++)
            for (const [face, bx] of own) {
                const c = sample(
                    baked[face], bx + ((x + .5) / B * 2 - 1) * R + .5, BOLT_Y + ((y + .5) / B * 2 - 1) * R + .5, tmp);
                for (let g = 0; g < 3; g++)
                    heads[(y * B * 4 + i * B + x) * 3 + g] += c[g] / own.length;
            }
}
writePng(`${dir}/w_bolts.png`, B * 4, B, heads);
