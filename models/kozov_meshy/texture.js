// node texture.js model.msh meshy.png outA.png outB.png : A = Meshy colours with the letters on the shirt removed, B = every material except the face in the mean colour of the texture used by the game
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), A = require('../../tools/anim_lib.js'),
      {readPng} = require('../../tools/pngread.js'), {colours} = require('./colour.js');
const [msh, inp, outA, outB] = process.argv.slice(2), t = readPng(inp), CH = t.ch || 3, N = t.w;
const rgb = Buffer.alloc(N * N * 3);
for (let i = 0; i < N * N; i++)
    for (let k = 0; k < 3; k++)
        rgb[i * 3 + k] = t.px[i * CH + k];
const save = (f, px) => fs.writeFileSync(f, SL.png({w : N, h : N, rgb : px, a : Buffer.alloc(N * N, 255)}));

// letters inside two white stripes: grey closing (maximum, then minimum) of each channel in their boxes
function close(x0, y0, x1, y1, R) {
    const X = x0 - 2 * R, Y = y0 - 2 * R, w = x1 - x0 + 4 * R, h = y1 - y0 + 4 * R;
    for (let k = 0; k < 3; k++) {
        let a = Array.from({length : w * h}, (_, i) => rgb[((Y + (i / w | 0)) * N + X + i % w) * 3 + k]);
        for (const best of [Math.max, Math.min])
            a = a.map((_, i) => {
                let v = a[i];
                for (let dy = -R; dy <= R; dy++)
                    for (let dx = -R; dx <= R; dx++) {
                        const x = i % w + dx, y = (i / w | 0) + dy;
                        if (x >= 0 && y >= 0 && x < w && y < h && dx * dx + dy * dy <= R * R + 1)
                            v = best(v, a[y * w + x]);
                    }
                return v;
            });
        for (let y = y0; y < y1; y++)
            for (let x = x0; x < x1; x++)
                rgb[(y * N + x) * 3 + k] = a[(y - Y) * w + x - X];
    }
}

close(848, 374, 863, 427, 4);
close(871, 388, 888, 409, 4);
// two stray strokes on the shirt: rows between the clean ones above and below
const bridge = (x0, x1, y0, y1) => {
    for (let x = x0; x < x1; x++)
        for (let y = y0 + 1; y < y1; y++)
            for (let k = 0; k < 3; k++) {
                const f = (y - y0) / (y1 - y0);
                rgb[(y * N + x) * 3 + k] = rgb[(y0 * N + x) * 3 + k] * (1 - f) + rgb[(y1 * N + x) * 3 + k] * f;
            }
};
bridge(788, 808, 398, 405);
bridge(891, 905, 393, 399);
save(outA, rgb);

// material of every texel: by the place on the figure, cloth and leather told apart by the ratio of red to green
const NONE = 0, UNIFORM = 1, VEST = 2, BAG = 3, POUCH = 4, BOOT = 5, HAND = 6, SKIN = 7, SHIRT = 8;
const kind = new Uint8Array(N * N);
const place = (ob, x, y, z) => {
    const ax = Math.abs(x);
    if (ob >= 2 && ob <= 5)
        return ob < 4 ? POUCH : BAG;
    if (ob === 1)
        return UNIFORM;
    if (y > 17.5 && ax > 11.2)
        return HAND;
    if (y > 25 || y > 22 && ax < 1.7 && Math.hypot(x, z + 1) < 2.2)
        return SKIN;
    if (z > -.5 && ax < 1.2 && y > 20.9)
        return SHIRT;
    if (y < 4.6)
        return BOOT;
    return ax < 3.6 && y > 15 && y < 23 ? VEST : UNIFORM;
};
A.load(msh).forEach((o, ob) => {
    if (!ob)
        return;
    for (const f of o.faces) {
        const v = f.map(i => o.verts[i]), [ a, b, c ] = v.map(q => q.uv.map(x => x * N - .5)),
              D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
        if (!D)
            continue;
        const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])) - 1),
              x1 = Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0])) + 1),
              y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])) - 1),
              y1 = Math.min(N - 1, Math.ceil(Math.max(a[1], b[1], c[1])) + 1);
        for (let y = y0; y <= y1; y++)
            for (let x = x0; x <= x1; x++) {
                const p = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D,
                      q = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D, r = 1 - p - q;
                if (p < 0 || q < 0 || r < 0)
                    continue;
                kind[y * N + x] = place(ob, p * v[0].p[0] + q * v[1].p[0] + r * v[2].p[0],
                    p * v[0].p[1] + q * v[1].p[1] + r * v[2].p[1], p * v[0].p[2] + q * v[1].p[2] + r * v[2].p[2]);
            }
    }
});
for (let pass = 0; pass < 8; pass++) {
    const old = kind.slice();
    for (let y = 1; y < N - 1; y++)
        for (let x = 1; x < N - 1; x++) {
            const i = y * N + x;
            if (!old[i])
                kind[i] = old[i - 1] || old[i + 1] || old[i - N] || old[i + N];
        }
}
// mean red, green and blue of the neighbourhood of the same material
const R0 = 5, local = i => {
    const s = [ 0, 0, 0, 0 ], x = i % N, y = i / N | 0;
    for (let v = Math.max(0, y - R0); v <= Math.min(N - 1, y + R0); v += 2)
        for (let u = Math.max(0, x - R0); u <= Math.min(N - 1, x + R0); u += 2) {
            const j = v * N + u;
            if (kind[j] !== kind[i])
                continue;
            for (let k = 0; k < 3; k++)
                s[k] += rgb[j * 3 + k];
            s[3]++;
        }
    return s;
};
const refined = kind.slice();
for (let i = 0; i < N * N; i++) {
    const m = kind[i];
    if (m !== VEST && m !== BOOT && m !== HAND && m !== SHIRT && m !== SKIN)
        continue;
    const [r, g, b, n] = local(i), green = n && g > r * .95 && g > b * 1.2;
    if (green)
        refined[i] = UNIFORM;
    else if (m === SHIRT && r > b * 1.12)
        refined[i] = r > 110 * n ? SKIN : VEST;
}

const game = colours('../raw_all/gfx_3d/kozov.msh', '../../textures/out_all/kozow.png'), own = colours(msh, outA),
      grey = c => c[0] * .299 + c[1] * .587 + c[2] * .114;
// never brighter than Meshy, not darker than "floor" of it, so that the stitching stays visible
const toward = (m, hue, floor) => {
    const g = Math.max(floor, Math.min(1, grey(game[m]) / grey(own[m]))),
          c = own[m].map((x, k) => x * (1 - hue) + game[m][k] * grey(own[m]) / grey(game[m]) * hue),
          s = grey(own[m]) / grey(c);
    return c.map((x, k) => x * s / own[m][k] * g);
};
const gain = [];
gain[UNIFORM] = toward('mundur', .4, .5);
gain[VEST] = toward('kamizelka', .5, .5);
gain[BAG] = toward('torby', .5, .5);
gain[POUCH] = toward('ladownice', .5, .45);
gain[BOOT] = toward('buty', .5, .5);
gain[HAND] = toward('dlonie', 0, .5);
gain[SHIRT] = [ .85, .85, .72 ];
// bright grey texels are metal: darkened like their material, but not tinted
const B = Buffer.from(rgb);
for (let i = 0; i < N * N; i++) {
    const m = refined[i], g = gain[m];
    if (!g)
        continue;
    const [r, q, b] = rgb.subarray(i * 3, i * 3 + 3), low = Math.min(r, q, b), spread = Math.max(r, q, b) - low,
                 metal = m === SHIRT || m === HAND
                             ? 0
                             : Math.max(0, Math.min(1, (low - 95) / 40)) * Math.max(0, Math.min(1, (60 - spread) / 25)),
                 even = grey(g);
    for (let k = 0; k < 3; k++)
        B[i * 3 + k] = rgb[i * 3 + k] * Math.min(1, g[k] * (1 - metal) + even * metal);
}
save(outB, B);
[, 'mundur', 'kamizelka', 'torby', 'ladownice', 'buty', 'dlonie', , 'podkoszulek'].forEach(
    (n, k) => console.log(n.padEnd(12), gain[k].map(x => x.toFixed(2)).join(' ')));
