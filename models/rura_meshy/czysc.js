// node czysc.js DIR : turns the unrolled Meshy wall (wall.png) into plain concrete: softens the weave, fills the notches and the place under the paper with concrete from another place of the wall; writes clean.png (with the crack) and plain.png (without it)
const {load, save, blur, lum, smooth, unweave} = require('./lib.js');
const dir = process.argv[2], m = load(dir + '/wall.png'), ok = load(dir + '/wall_ok.png').c, {w, h} = m, n = w * h;
// rows of the wall that hold whole concrete; above lies the rounded broken edge
const TOP = 74, BOTTOM = 1044, RING = 12;
const NOTCHES = [
    [ [ 770, 0 ], [ 824, 66 ], [ 984, 338 ], [ 1005, 356 ], [ 1026, 338 ], [ 1172, 92 ], [ 1240, 0 ] ],
    [
        [ 1325, 0 ], [ 1425, 235 ], [ 1466, 395 ], [ 1494, 414 ], [ 1520, 395 ], [ 1586, 245 ], [ 1690, 98 ],
        [ 1770, 0 ]
    ]
];
const inside = (p, x, y) => {
    let r = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++)
        if (p[i][1] > y !== p[j][1] > y && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0])
            r = !r;
    return r;
};
const each = f => {
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
            f(y * w + x, x, y);
};
const grow = (mask, r) => {
    const o = Uint8Array.from(mask), D = [];
    for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++)
            if (dx * dx + dy * dy <= r * r)
                D.push([ dx, dy ]);
    each((i, x, y) => {
        if (mask[i])
            for (const [dx, dy] of D)
                if (y + dy >= 0 && y + dy < h)
                    o[(y + dy) * w + (x + dx + w) % w] = 1;
    });
    return o;
};

const good = new Uint8Array(n);
each((i, x, y) => good[i] = ok[1][i] > 250 && y >= TOP && y < BOTTOM);
const near = unweave(m, good);

const holes = NOTCHES.map(p => {
    const k = new Uint8Array(n);
    each((i, x, y) => k[i] = y >= TOP && inside(p, x, y));
    return k;
});
const paper = new Uint8Array(n);
each((i, x, y) => paper[i] =
         x > 890 && x < 1100 && y > 430 && y < 625 && ok[0][i] > 60 || (x > 915 && x < 1050 && y > 560 && y < 690));
holes.push(grow(paper, 14));
const crack = new Uint8Array(n), light = near.map((p, c) => blur(p, w, h, 14, good));
each((i, x, y) => crack[i] = (x > 1868 || x < 372) && y > 222 && y < 274 &&
                             lum(...near.map(p => p[i])) < lum(...light.map(p => p[i])) - 13);
const line = grow(crack, 6);

const taken = new Uint8Array(n);
const fill = (hole, avoid, lift, apart) => {
    const around = grow(hole, RING), bad = new Uint8Array(n), M = [], ring = [];
    each((i, x, y) => {
        bad[i] = !good[i] || avoid[i] || taken[i];
        if (around[i] && y >= TOP && y < BOTTOM) {
            M.push([ x, y ]);
            if (!hole[i])
                ring.push([ x, y ]);
        }
    });
    const clear = Uint8Array.from(good, (x, i) => x && !avoid[i]), low = m.c.map(p => blur(p, w, h, 6, clear));
    const inner = M.filter((_, i) => i % 23 === 0), edge = ring.filter((_, i) => i % 11 === 0);
    let best = [ 1e18 ];
    for (let dy = lift[0]; dy <= lift[1]; dy += 7)
        for (let dx = apart; dx <= w - apart; dx += 7) {
            if (inner.some(([ x, y ]) => y + dy < TOP || y + dy >= BOTTOM || bad[(y + dy) * w + (x + dx) % w]))
                continue;
            const s = [ 0, 0, 0 ], q = [ 0, 0, 0 ];
            for (const [x, y] of edge)
                for (let c = 0; c < 3; c++) {
                    const d = low[c][y * w + x] - low[c][(y + dy) * w + (x + dx) % w];
                    s[c] += d;
                    q[c] += d * d;
                }
            const e = q.reduce((a, b, c) => a + b / edge.length - .7 * (s[c] / edge.length) ** 2, 0);
            if (e < best[0])
                best = [ e, dx, dy ];
        }
    if (best.length < 3)
        throw Error('brak miejsca do skopiowania');
    const [, dx, dy] = best, from = (x, y) => (y + dy) * w + (x + dx) % w;
    // the difference of tone at the edge is spread smoothly over the hole
    const G = 4, gw = w / G, gh = Math.ceil(h / G), kind = new Uint8Array(gw * gh),
          val = [ 0, 1, 2 ].map(() => new Float32Array(gw * gh));
    const cnt = new Float32Array(gw * gh);
    for (const [x, y] of M)
        kind[(y / G | 0) * gw + (x / G | 0)] = 1;
    for (const [x, y] of ring) {
        const k = (y / G | 0) * gw + (x / G | 0);
        if (hole[y * w + x])
            continue;
        cnt[k]++;
        for (let c = 0; c < 3; c++)
            val[c][k] += low[c][y * w + x] - low[c][from(x, y)];
    }
    const cells = [];
    for (let k = 0; k < gw * gh; k++) {
        if (cnt[k] >= G * G / 2) {
            kind[k] = 2;
            val.forEach(v => v[k] /= cnt[k]);
        } else {
            val.forEach(v => v[k] = 0);
            if (kind[k])
                cells.push(k);
        }
    }
    for (let it = 0; it < 1500; it++)
        for (const k of cells) {
            const x = k % gw,
                  N = [ k - gw, k + gw, k - x + (x + 1) % gw, k - x + (x + gw - 1) % gw ].filter(q => kind[q]);
            for (const v of val)
                v[k] += 1.7 * (N.reduce((s, q) => s + v[q], 0) / N.length - v[k]);
        }
    const soft = val.map(v => v.slice()), at = (v, x, y) => {
        const X = (x + .5) / G - .5, Y = (y + .5) / G - .5, x0 = Math.floor(X), y0 = Math.floor(Y);
        let s = 0, t = 0;
        for (const [a, b] of [[ 0, 0 ], [ 1, 0 ], [ 0, 1 ], [ 1, 1 ]]) {
            const k = (y0 + b) * gw + (x0 + a + gw) % gw, g = (a ? X - x0 : 1 - X + x0) * (b ? Y - y0 : 1 - Y + y0);
            if (kind[k]) {
                s += v[k] * g;
                t += g;
            }
        }
        return t ? s / t : 0;
    };
    const near = new Float32Array(n);
    for (const [x, y] of M)
        near[y * w + x] = hole[y * w + x] ? 1 : 0;
    const ramp = blur(near, w, h, RING / 3), src = m.c.map(p => p.slice());
    for (const [x, y] of M) {
        const i = y * w + x, g = hole[i] ? 1 : smooth(ramp[i], .02, .42);
        taken[from(x, y)] = 1;
        for (let c = 0; c < 3; c++)
            m.c[c][i] = src[c][i] * (1 - g) + (src[c][from(x, y)] + at(soft[c], x, y)) * g;
    }
    console.log(
        'uzupelnione', M.length, 'pikseli, przesuniecie', dx, dy, 'niedopasowanie', Math.sqrt(best[0]).toFixed(1));
};
const all = new Uint8Array(n);
each(i => all[i] = holes.some(k => k[i]) || line[i]);
holes.forEach((k, i) => fill(k, all, i < 2 ? [ 0, 210 ] : [ -140, 140 ], 480));
const finish = name => {
    const o = {w, h, c : m.c.map(p => p.slice())};
    each((i, x, y) => {
        const k = Math.max(TOP, Math.min(BOTTOM - 1, y)) * w + x;
        if (k !== i)
            o.c.forEach(p => p[i] = p[k]);
    });
    save(`${dir}/${name}.png`, o);
};
finish('clean');
taken.fill(0);
for (const [a, b] of [[ 1860, 2048 ], [ 0, 190 ], [ 190, 380 ]]) {
    const part = new Uint8Array(n);
    each((i, x) => part[i] = line[i] && x >= a && x < b);
    fill(part, line, [ -60, 140 ], 28);
}
finish('plain');
