// node atlas.js DIR out.png : cuts boards out of the views made by wypal.js and lays them out as three walls, a lid and a strip for the inner faces of the frame
const {W, D, B, N, TOP, SIZE, PANELS, REVEAL, px, plank} = require('./uklad.js'),
                                                  {readPng, save, sample} = require('./obraz.js');
const [dir, out] = process.argv.slice(2), V = Object.fromEntries([ 'front', 'back', 'left', 'right', 'top',
    'bottom' ].map(n => [n, readPng(`${dir}/w_${n}.png`)]));

// covers the big nails with wood from further along the same board; detale.js puts nails back at regular places
for (const [n, x, y, r, dx] of [[ 'front', 1572, 178, 34, -90 ], [ 'front', 1655, 172, 26, -170 ],
         [ 'front', 103, 2387, 34, 90 ], [ 'front', 1575, 2364, 34, -90 ], [ 'back', 115, 180, 36, 90 ],
         [ 'back', 1592, 177, 38, -95 ], [ 'back', 113, 2368, 34, 90 ], [ 'back', 1588, 2387, 34, -90 ]]) {
    const m = V[n], src = Buffer.from(m.rgb);
    for (let b = -r; b <= r; b++)
        for (let a = -r; a <= r; a++) {
            const e = Math.min(1, (r - Math.hypot(a, b)) / 8);
            if (e <= 0 || x + a >= m.w)
                continue;
            for (let g = 0; g < 3; g++) {
                const k = ((y + b) * m.w + x + a) * 3 + g;
                m.rgb[k] = Math.round(src[k] * (1 - e) + src[k + dx * 3] * e);
            }
        }
}

const im = Buffer.alloc(W * W * 3), PAD = 6;
// rect in the view: x0,y0,x1,y1; turn = the grain of the source runs the other way
const patch = (put, [ n, r, o = {} ], [ s0, t0, s1, t1 ], box) => {
    for (let y = box[1]; y < box[3]; y++)
        for (let x = box[0]; x < box[2]; x++) {
            const c = [ 0, 0, 0 ];
            let hit = 0;
            for (let q = 0; q < 4; q++) {
                const p = put(x + .25 + .5 * (q & 1), y + .25 + .5 * (q >> 1));
                if (p[0] < s0 || p[0] >= s1 || p[1] < t0 || p[1] >= t1)
                    continue;
                let a = (p[0] - s0) / (s1 - s0), b = (p[1] - t0) / (t1 - t0);
                if (o.turn)
                    [a, b] = [ b, a ];
                if (o.fx)
                    a = 1 - a;
                if (o.fy)
                    b = 1 - b;
                sample(V[n], r[0] + a * (r[2] - r[0]), r[1] + b * (r[3] - r[1])).forEach((v, g) => c[g] += v);
                hit++;
            }
            if (hit > 1)
                c.forEach((v, g) => im[(y * W + x) * 3 + g] = Math.round(v / hit));
        }
};
const wall = (name, top, bottom, left, right, planks) => {
    const P = PANELS[name], w = SIZE * D, h = P.h * D,
          box = [ P.x - PAD, P.y - PAD, P.x + (P.swap ? h : w) + PAD, P.y + (P.swap ? w : h) + PAD ].map(Math.round);
    const clamp = (x, m) => Math.max(0, Math.min(m - 1e-6, x));
    const put = (x, y) => {
        const a = (x - P.x) / D, b = (y - P.y) / D;
        return P.swap ? [ clamp(b, SIZE), clamp(a, P.h) ] : [ clamp(a, SIZE), clamp(b, P.h) ];
    };
    const pitch = (P.h - 2 * B) / N;
    planks.forEach((p, i) => patch(put, p, [ B, B + i * pitch, SIZE - B, B + (i + 1) * pitch ], box));
    patch(put, left, [ 0, B, B, P.h - B ], box);
    patch(put, right, [ SIZE - B, B, SIZE, P.h - B ], box);
    patch(put, top, [ 0, 0, SIZE, B ], box);
    patch(put, bottom, [ 0, P.h - B, SIZE, P.h ], box);
};

const ROWS =
    [ [ 272, 562 ], [ 592, 812 ], [ 852, 1098 ], [ 1146, 1372 ], [ 1416, 1672 ], [ 1716, 1950 ], [ 1994, 2266 ] ];
const row = (n, i, o) => [n, [ 206, ROWS[i][0], 1494, ROWS[i][1] ], o],
      part = (n, y, o) => [n, [ 206, y, 1494, y + 168 ], o];
const post = (n, x, o) => [n, [ x, 290, x + 180, 2250 ], o], TOPB = [ 14, 66, 1680, 242 ],
      LOWB = [ 14, 2310, 1680, 2490 ];
wall('A', [ 'front', TOPB ], [ 'front', LOWB ], post('front', 9), post('front', 1504),
    ROWS.map((_, i) => row('front', i)));
wall('B', [ 'back', TOPB ], [ 'back', LOWB ], post('back', 9), post('back', 1504), [
    [ 'top', [ 204, 34, 1474, 290 ] ], ...[1, 2, 3, 4, 5].map(i => row('back', i)), [ 'bottom', [ 200, 26, 1488, 284 ] ]
]);
wall('C', [ 'back', LOWB, {fx : 1} ], [ 'front', TOPB, {fx : 1} ], post('back', 1504, {fy : 1}),
    post('front', 1504, {fy : 1}), [
        row('back', 5, {fx : 1}), row('front', 1, {fx : 1}), row('back', 3, {fx : 1}),
        [ 'left', [ 40, 300, 296, 1620 ], {turn : 1} ], row('front', 5, {fx : 1}), row('back', 2, {fx : 1, fy : 1}),
        row('front', 2, {fx : 1})
    ]);
const strip = (n, x, y, o) => [n, [ x, y, x + 168, y + 1318 ], {turn : 1, ...o}];
wall('L', [ 'bottom', [ 8, 16, 1684, 203 ] ], [ 'bottom', [ 8, 105, 1684, 292 ], {fx : 1} ],
    [ 'top', [ 204, 18, 1474, 205 ], {turn : 1} ], [ 'top', [ 204, 112, 1474, 299 ], {turn : 1, fx : 1} ], [
        strip('left', 24, 270), part('back', 1450, {fx : 1}), strip('right', 140, 900),
        part('front', 890, {fx : 1, fy : 1}), strip('left', 140, 920, {fx : 1}), part('back', 880, {fy : 1}),
        strip('right', 24, 270)
    ]);
patch((x, y) => [Math.max(0, Math.min(REVEAL.depth - 1e-6, (x - REVEAL.x) / D)),
          Math.max(0, Math.min(REVEAL.len - 1e-6, (y - REVEAL.y) / D))],
    [ 'left', [ 60, 270, 150, 2240 ] ], [ 0, 0, REVEAL.depth, REVEAL.len ],
    [ REVEAL.x - PAD, REVEAL.y - PAD, REVEAL.x + REVEAL.depth * D + PAD, REVEAL.y + REVEAL.len * D + PAD ].map(
        Math.round));
save(out, W, W, im);
const e = Object.values(PANELS).map(p => [p.x + (p.swap ? p.h : SIZE) * D, p.y + (p.swap ? SIZE : p.h) * D]);
if (Math.max(...e.flat()) > W - 4 || REVEAL.y + REVEAL.len * D > PANELS.C.y - 4)
    throw Error('atlas za maly');
console.log('atlas', W, 'pikseli na jednostke', D, 'szczelina',
    (plank(TOP, 1)[0] - plank(TOP, 0)[0] - plank(TOP, 0)[1]).toFixed(3));
