// node texture.js in.glb in.png out_A.png out_B.png : A = Meshy texture with the woven grain toned down and the eyes painted in, B = the same with every material brought to the brightness and hue of the game texture
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), A = require('../../tools/anim_lib.js');
const {loadGlb, readPng, clamp, ramp, sub, dot, times, len} = require('./common.js');
const [glb, file, outA, outB] = process.argv.slice(2);
const Y = A.load('../orig_all/thiefa.msh')[0].verts.map(v => v.p[1]), M = loadGlb(glb, Math.min(...Y), Math.max(...Y));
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
                 l = .3 * r + .59 * g + .11 * b, red = r / Math.max(4, g), ax = Math.abs(x);
    if (ax > 4.4 && y < 15.2) {
        const skin = ramp((red - 1.28) / .1) * ramp((l - 75) / 40) * ramp((15 - y) / .3);
        return {hand : skin, fur : 1 - skin};
    }
    if (y < 6.4) {
        const boot = ramp((6 - y) / .3);
        return {boot, trousers : 1 - boot};
    }
    if (y < 14 && ax < 4.4) {
        const cloth = y < 9.3 ? 1 : ramp((red - 1.62) / .2) * (1 - ramp((l - 60) / 25)),
              fur = (1 - cloth) * ramp((l - 60) / 30);
        return {trousers : cloth, fur, leather : 1 - cloth - fur};
    }
    if (y > 22 && ax < 1.9 && (y > 24.2 || z > .2)) {
        const shirt = ramp((l - 165) / 30) * ramp((1.22 - red) / .08) * ramp((23.4 - y) / .3),
              skin = (1 - shirt) * ramp((red - 1.27) / .1) * ramp((25.5 - y) / .2) * ramp((z - .1) / .3),
              hat = ramp((y - 23.9) / .4) * (1 - skin - shirt), light = ramp((l - 60) / 30);
        const rest = 1 - shirt - skin - hat;
        return {
            shirt,
            face : skin,
            'hat fur' : hat * light,
            hat : hat * (1 - light),
            fur : rest * light,
            leather : rest * (1 - light)
        };
    }
    if (y > 24.6)
        return {hat : 1};
    const fur = ramp((l - 60) / 30);
    return {fur, leather : 1 - fur};
};

// Meshy left one eye without an iris and the other one squinting
const EYES = [ {white : [ -.56, 24.735, .15, .075 ], iris : -.465}, {white : [ .555, 24.735, .13, .075 ], iris : .46} ];
const paintEye = (p, c) => {
    if (p[2] < .9)
        return c;
    for (const {white, iris} of EYES) {
        if (Math.abs(p[0] - iris) > .4 || Math.abs(p[1] - white[1]) > .2)
            continue;
        const v = (p[1] - white[1]) / white[3], w = 1 - ramp((Math.hypot((p[0] - white[0]) / white[2], v) - .8) / .3),
              shade = 1 - .45 * ramp((v + .1) / 1);
        c = c.map((x, k) => x + ([ 150, 134, 118 ][k] * shade - x) * w);
        const d = Math.hypot(p[0] - iris, p[1] - white[1] - .008), open = 1 - ramp((Math.abs(v) - .85) / .3),
              i = (1 - ramp((d - .07) / .025)) * open;
        const tone = d < .034 ? [ 10, 8, 8 ] : [ 58, 38, 24 ].map(x => x * (1.25 - .5 * ramp((v + .6) / 1.2)));
        c = c.map((x, k) => x + (tone[k] - x) * i);
        const spark = 1 - ramp((Math.hypot(p[0] - iris + .03, p[1] - white[1] - .035) - .008) / .012);
        c = c.map(x => x + (165 - x) * spark * .8);
    }
    return c;
};

// Meshy smeared fur from the cuff onto the leather above it
const ELBOW = [ 3.97, 18.5, -.75 ],
      ALONG = times(sub([ 5.4, 14.95, .35 ], ELBOW), 1 / len(sub([ 5.4, 14.95, .35 ], ELBOW)));
const paintSleeve = (p, c, light) => {
    if (Math.abs(p[0]) < 3.2 || p[1] > 17.5)
        return c;
    const q = sub([ Math.abs(p[0]), p[1], p[2] ], ELBOW), h = dot(q, ALONG), r = len(sub(q, times(ALONG, h)));
    const w = h < 2 ? 0 : ramp((light - 52) / 12) * (1 - ramp((h - (r < .88 ? 3.14 : 3.06)) / .04));
    return c.map((x, k) => x + ([ 52, 36, 23 ][k] * (.8 + .2 * x / 130) - x) * w);
};

// gain per material: mean colour of the game texture over the mean colour of the Meshy one (colours.js)
const GAIN = {
    leather : [ .86, .74, .66 ],
    fur : [ .88, .81, .74 ],
    'hat fur' : [ .8, .71, .63 ],
    hat : [ 1.02, 1.02, .95 ],
    face : [ .8, .76, .66 ],
    hand : [ .77, .68, .5 ],
    trousers : [ .6, .46, .45 ],
    boot : [ .5, .38, .35 ],
    shirt : [ .72, .76, .76 ]
};
const a = Buffer.alloc(N * 3), b = Buffer.alloc(N * 3);
for (let k = 0; k < N; k++) {
    let c = [...rgb.subarray(k * 3, k * 3 + 3) ], g = GAIN.leather;
    if (island[k] >= 0) {
        const m = materials(k), keep = .35 + .65 * Math.max(m.face || 0, m.hand || 0);
        const p = [...place.subarray(k * 3, k * 3 + 3) ],
              light = .3 * soft[k * 3] + .59 * soft[k * 3 + 1] + .11 * soft[k * 3 + 2];
        c = paintSleeve(p, paintEye(p, c.map((x, e) => soft[k * 3 + e] + (x - soft[k * 3 + e]) * keep)), light);
        g = [ 0, 1, 2 ].map(e => Object.entries(m).reduce((s, [ n, w ]) => s + GAIN[n][e] * w, 0));
    }
    for (let e = 0; e < 3; e++) {
        a[k * 3 + e] = clamp(Math.round(c[e]), 0, 255);
        b[k * 3 + e] = clamp(Math.round(c[e] * g[e]), 0, 255);
    }
}
for (const [f, d] of [[ outA, a ], [ outB, b ]])
    fs.writeFileSync(f, SL.png({w : W, h : H, rgb : d, a : Buffer.alloc(N, 255)}));
