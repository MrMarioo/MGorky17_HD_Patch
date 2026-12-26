// node texture.js in.glb in.png out_A.png out_B.png : A = Meshy texture with the woven grain toned down and the hair bands green again, B = the same with every material brought to the brightness and hue of the game texture
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), A = require('../../tools/anim_lib.js');
const {loadGlb, readPng, clamp, ramp} = require('./common.js');
const [glb, file, outA, outB] = process.argv.slice(2);
const Y = A.load('../orig_all/girl.msh')[0].verts.map(v => v.p[1]), M = loadGlb(glb, Math.min(...Y), Math.max(...Y));
const png = readPng(file), W = png.w, H = png.h, N = W * H, rgb = Float32Array.from(png.rgb);

const up = Int32Array.from({length : M.P.length}, (_, i) => i), top = x => {
    while (up[x] !== x)
        x = up[x] = up[up[x]];
    return x;
};
M.F.forEach(([ a, b, c ]) => {
    up[top(a)] = top(b);
    up[top(b)] = top(c);
});
const island = new Int32Array(N).fill(-1), place = new Float32Array(N * 3);
for (const t of M.F) {
    const q = t.map(i => [M.T[i][0] * W - .5, M.T[i][1] * H - .5]), [ a, b, c ] = q,
          D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (!D)
        continue;
    const P = t.map(i => M.P[i]), id = top(t[0]);
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
         y <= Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++)
        for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
             x <= Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
            const r = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / D,
                  s = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / D;
            if (r < -.05 || s < -.05 || r + s > 1.05)
                continue;
            const k = y * W + x;
            island[k] = id;
            for (let e = 0; e < 3; e++)
                place[k * 3 + e] = P[0][e] * r + P[1][e] * s + P[2][e] * (1 - r - s);
        }
}
// texels around the islands belong to the closest one
for (let round = 0; round < 6; round++) {
    const add = [];
    for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
            const k = y * W + x;
            if (island[k] < 0)
                for (const [dx, dy] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
                    const n = (y + dy) * W + x + dx;
                    if (x + dx >= 0 && x + dx < W && y + dy >= 0 && y + dy < H && island[n] >= 0) {
                        add.push(k, n);
                        break;
                    }
                }
        }
    for (let i = 0; i < add.length; i += 2) {
        island[add[i]] = island[add[i + 1]];
        for (let e = 0; e < 3; e++)
            place[add[i] * 3 + e] = place[add[i + 1] * 3 + e];
    }
}

const R = 5, SIG = 2, kernel = [];
for (let y = -R; y <= R; y++)
    for (let x = -R; x <= R; x++)
        kernel.push([ x, y, Math.exp(-(x * x + y * y) / (2 * SIG * SIG)) ]);
const soft = new Float32Array(N * 3);
for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
        const k = y * W + x, id = island[k];
        let r = 0, g = 0, b = 0, w = 0;
        if (id >= 0)
            for (const [dx, dy, e] of kernel) {
                const u = x + dx, v = y + dy, n = v * W + u;
                if (u < 0 || v < 0 || u >= W || v >= H || island[n] !== id)
                    continue;
                r += rgb[n * 3] * e;
                g += rgb[n * 3 + 1] * e;
                b += rgb[n * 3 + 2] * e;
                w += e;
            }
        const s = w ? [ r / w, g / w, b / w ] : rgb.subarray(k * 3, k * 3 + 3);
        soft[k * 3] = s[0];
        soft[k * 3 + 1] = s[1];
        soft[k * 3 + 2] = s[2];
    }

// share of every material at a texel, from its place on the body and its softened colour
const materials = k => {
    const [x, y, z] = place.subarray(k * 3, k * 3 + 3), [ r, g, b ] = soft.subarray(k * 3, k * 3 + 3),
                 l = .3 * r + .59 * g + .11 * b, green = g / Math.max(4, r), blue = b / Math.max(4, r),
                 ax = Math.abs(x);
    const knit = ramp((green - .9) / .05) * ramp((.8 - blue) / .06);
    if (y > 19.6 && (y > 20.9 || ax > 2.9) && (y > 21 || knit < .5)) {
        const eye = z > 2 && Math.abs(y - 23.65) < .3 && Math.abs(ax - .75) < .5 ? ramp((blue - .74) / .06) : 0,
              band = y > 23.4 && ax > 2 && ax < 3.4 ? ramp((blue - .75) / .25) : 0,
              ear = ax > 1.6 && ax < 2.6 && y > 22.6 && y < 24.1 && z > -.55 && z < .7,
              front = z > 1.5 && y < 24.5 && ax < 1.5,
              hair = (1 - band) * (ax > 2.6   ? 1
                                      : front ? 0
                                              : ramp(((ear ? .56 : .66) - green) / .07));
        return {band, hair, eye, skin : 1 - band - hair - eye};
    }
    if (y < 11.2 && y > 5 && (y > 9 ? ax < 4 : ax > 4) && blue > .8 && l < 125)
        return {skirt : 1};
    if (y > 9.4 || ax > 4 && y > 5) {
        const vest = ax > 4 ? 0 : knit, shirt = (1 - vest) * ramp((blue - .7) / .05) * (y < 11.2 && ax > 4 ? 0 : 1);
        return {vest, shirt, skin : 1 - vest - shirt};
    }
    if (y > -.1)
        return blue > .84 || l < 110 ? {skirt : 1}
                                     : {skirt : ramp((blue - .72) / .1), skin : 1 - ramp((blue - .72) / .1)};
    if (y > -1 && l < 125 && green > .82)
        return {skirt : 1};
    const shoe = ramp((95 - l) / 25) * ramp((-3.4 - y) / .3),
          sock = (1 - shoe) * ramp((blue - .73) / .05) * ramp(((x > 0 ? -.9 : -2.6) - y) / .3);
    return {shoe, sock, skin : 1 - shoe - sock};
};

// gain per material: mean colour of the game texture over the mean colour of the Meshy one (colours.js), never brighter than Meshy
const GAIN = {
    hair : [ 0.8, 0.3, 0.14 ],
    band : [ 1, 1, 1 ],
    face : [ .94, .87, .62 ],
    eye : [ .92, .92, .9 ],
    limb : [ .95, .92, .73 ],
    vest : [ .64, 1.16, 1.08 ],
    shirt : [ 0.83, 0.97, 1 ],
    skirt : [ 0.94, 1, 1.09 ],
    sock : [ 0.91, 1.02, 1.1 ],
    shoe : [ 0.42, 0.4, 0.38 ]
};
const a = Buffer.alloc(N * 3), b = Buffer.alloc(N * 3);
for (let k = 0; k < N; k++) {
    let c = [...rgb.subarray(k * 3, k * 3 + 3) ], g = GAIN.skirt;
    if (island[k] >= 0) {
        const m = materials(k), s = [...soft.subarray(k * 3, k * 3 + 3) ],
              light = q => .3 * q[0] + .59 * q[1] + .11 * q[2], step = light(c) - light(s), grain = m.skin ? .25 : .4,
              keep = m.hair > .5 ? 1 : grain + (1 - grain) * ramp((Math.abs(step) - 12) / 16);
        c = c.map((x, e) => s[e] + (x - s[e]) * keep);
        // bright specks in the hair, and hair bands that Meshy made blue
        if (m.hair > .5 && step > 26)
            c = s.map(x => x * 1.1);
        if (m.band) {
            const l = Math.min(1.6, light(c) / 80);
            c = c.map((x, e) => x + ([ 38, 98, 44 ][e] * l - x) * m.band);
        }
        g = [ 0, 1, 2 ].map(
            e => Object.entries(m).reduce(
                (t, [ n, w ]) => t + GAIN[n === 'skin' ? (place[k * 3 + 1] > 19.4 ? 'face' : 'limb') : n][e] * w, 0));
    }
    for (let e = 0; e < 3; e++) {
        a[k * 3 + e] = clamp(Math.round(c[e]), 0, 255);
        b[k * 3 + e] = clamp(Math.round(c[e] * g[e]), 0, 255);
    }
}
for (const [f, d] of [[ outA, a ], [ outB, b ]])
    fs.writeFileSync(f, SL.png({w : W, h : H, rgb : d, a : Buffer.alloc(N, 255)}));
