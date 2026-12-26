// node texture.js in.glb in.png out_A.png out_B.png : A = Meshy texture with its smears repaired, wool woven into the blank patches of the coat and a dark lining, B = the same with every material brought to the brightness and hue of the game texture
const fs = require('fs'), SL = require('../../tools/spr_lib.js'), A = require('../../tools/anim_lib.js');
const {loadGlb, readPng, clamp, ramp, sub, cross, len} = require('./common.js');
const [glb, file, outA, outB] = process.argv.slice(2), BACK = -1.35;
const Y = A.load('../orig_all/lamar.msh').flatMap(o => o.verts.map(v => v.p[1])),
      M = loadGlb(glb, Math.min(...Y), Math.max(...Y), BACK);
const png = readPng(file), W = png.w, H = png.h, N = W * H, rgb = Float32Array.from(png.rgb);

// ---- island, place on the body and direction of every texel
const up = Int32Array.from({length : M.P.length}, (_, i) => i), top = x => {
    while (up[x] !== x)
        x = up[x] = up[up[x]];
    return x;
};
M.F.forEach(([ a, b, c ]) => {
    up[top(a)] = top(b);
    up[top(b)] = top(c);
});
const island = new Int32Array(N).fill(-1), place = new Float32Array(N * 3), facing = new Float32Array(N * 3);
for (const t of M.F) {
    const [a, b, c] = t.map(i => [M.T[i][0] * W - .5, M.T[i][1] * H - .5]),
                 D = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
    if (!D)
        continue;
    const P = t.map(i => M.P[i]), id = top(t[0]), n = cross(sub(P[1], P[0]), sub(P[2], P[0])), l = len(n) || 1;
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
            for (let e = 0; e < 3; e++) {
                place[k * 3 + e] = P[0][e] * r + P[1][e] * s + P[2][e] * (1 - r - s);
                facing[k * 3 + e] = n[e] / l;
            }
        }
}
// texels around the islands belong to the closest one
for (let round = 0; round < 6; round++) {
    const list = [];
    for (let y = 1; y < H - 1; y++)
        for (let x = 1; x < W - 1; x++) {
            const k = y * W + x, n = island[k] < 0 ? [ k + 1, k - 1, k + W, k - W ].find(n => island[n] >= 0) : 0;
            if (n)
                list.push(k, n);
        }
    for (let i = 0; i < list.length; i += 2) {
        island[list[i]] = island[list[i + 1]];
        for (let e = 0; e < 3; e++) {
            place[list[i] * 3 + e] = place[list[i + 1] * 3 + e];
            facing[list[i] * 3 + e] = facing[list[i + 1] * 3 + e];
        }
    }
}

// weighted Gaussian blur of a map with ch channels, computed along rows and then along columns
const blur = (src, ch, sigma, weight) => {
    const R = Math.ceil(sigma * 2.5),
          g = Array.from({length : R * 2 + 1}, (_, i) => Math.exp(-((i - R) ** 2) / (2 * sigma * sigma)));
    let a = new Float32Array(N * ch), w = Float32Array.from(weight);
    for (let k = 0; k < N; k++)
        for (let e = 0; e < ch; e++)
            a[k * ch + e] = src[k * ch + e] * w[k];
    for (const step of [1, W]) {
        const b = new Float32Array(N * ch), v = new Float32Array(N);
        for (let y = 0; y < H; y++)
            for (let x = 0; x < W; x++) {
                const k = y * W + x, c = step === 1 ? x : y;
                for (let i = Math.max(-R, -c); i <= Math.min(R, W - 1 - c); i++) {
                    const n = k + i * step;
                    if (!w[n])
                        continue;
                    v[k] += w[n] * g[i + R];
                    for (let e = 0; e < ch; e++)
                        b[k * ch + e] += a[n * ch + e] * g[i + R];
                }
            }
        a = b;
        w = v;
    }
    for (let k = 0; k < N; k++)
        for (let e = 0; e < ch; e++)
            a[k * ch + e] = w[k] > 1e-6 ? a[k * ch + e] / w[k] : src[k * ch + e];
    return a;
};
const light = (a, k) => .3 * a[k * 3] + .59 * a[k * 3 + 1] + .11 * a[k * 3 + 2];
const inside = Float32Array.from(island, x => x < 0 ? 0 : 1);

// ---- smears: small spots of a foreign material, filled from the texels around them
const middle = new Map(), lists = new Map();
for (let k = 0; k < N; k += 3)
    if (island[k] >= 0) {
        if (!lists.has(island[k]))
            lists.set(island[k], []);
        lists.get(island[k]).push(light(rgb, k));
    }
lists.forEach((l, id) => middle.set(id, l.sort((a, b) => a - b)[l.length >> 1]));
const spot = new Uint8Array(N), spots = (tone, least, most, test) => {
    const seen = new Uint8Array(N);
    let count = 0;
    for (let s = 0; s < N; s++) {
        if (seen[s] || island[s] < 0 || !test(s))
            continue;
        const list = [ s ];
        seen[s] = 1;
        for (let i = 0; i < list.length; i++)
            for (const n of [list[i] + 1, list[i] - 1, list[i] + W, list[i] - W])
                if (n >= 0 && n < N && !seen[n] && island[n] === island[s] && test(n)) {
                    seen[n] = 1;
                    list.push(n);
                }
        if (list.length >= least && list.length <= most) {
            count += list.length;
            list.forEach(k => spot[k] = tone);
        }
    }
    return count;
};
// mean of the 5 x 5 texels of the same island
const near = new Float32Array(N * 3);
for (let k = W * 2; k < N - W * 2; k++) {
    let n = 0;
    if (island[k] >= 0)
        for (let y = -2; y <= 2; y++)
            for (let x = -2; x <= 2; x++) {
                const q = k + y * W + x;
                if (island[q] !== island[k])
                    continue;
                n++;
                for (let e = 0; e < 3; e++)
                    near[k * 3 + e] += rgb[q * 3 + e];
            }
    for (let e = 0; e < 3; e++)
        near[k * 3 + e] /= n || 1;
}
const at = (k, e) => place[k * 3 + e], red = (m, k) => m[k * 3] - m[k * 3 + 2];
const TONES = [ null, [ 24, 21, 19 ], [ 72, 61, 45 ], [ 62, 48, 36 ] ], [ BOOT ] = TONES.slice(1);
const counts = [
    spots(1, 60, 1e9,
        k => at(k, 1) < (middle.get(island[k]) < 40 ? -3.5 : -4.7) && at(k, 1) > -8 && light(near, k) > 40 &&
             red(near, k) > 7),
    spots(2, 60, 4000, k => at(k, 1) > -4.1 && at(k, 1) < 1.5 && light(near, k) < 40 && middle.get(island[k]) > 74),
    spots(3, 2, 260,
        k => at(k, 1) > 10.8 && at(k, 1) < 13.4 && Math.abs(at(k, 0)) > .9 && light(rgb, k) > 105 && red(rgb, k) < 34 &&
             middle.get(island[k]) < 70)
];
console.log('smears: boots, trousers, collar', counts.join(' '));
const grow = m => {
    for (let r = 0; r < 4; r++)
        for (const k of [...m.keys()].filter(k => m[k]))
            for (const n of [k + 1, k - 1, k + W, k - W])
                if (island[n] === island[k] && !m[n])
                    m[n] = m[k];
};
grow(spot);
const good = Float32Array.from(inside, (x, k) => spot[k] ? 0 : x);

// ---- wool: detail of a plain part of the coat, laid over the patches that Meshy left blank
const [X0, Y0, X1, Y1] = [ 664, 712, 1112, 864 ], fold = (x, a, b) => {
    const n = b - a, m = x % (2 * n);
    return a + (m < n ? m : 2 * n - 1 - m);
};
const soft = blur(rgb, 3, 3.5, good), grain = new Float32Array(N);
for (let k = 0; k < N; k++)
    grain[k] = Math.abs(light(rgb, k) - light(soft, k)) / Math.max(8, light(soft, k));
const rough = blur(grain, 1, 6, good), wool = [ 0, 0, 0 ];
for (let y = Y0; y < Y1; y++)
    for (let x = X0; x < X1; x++)
        for (let e = 0; e < 3; e++)
            wool[e] += rgb[(y * W + x) * 3 + e] / (Y1 - Y0) / (X1 - X0);
const isCoat = k => {
    const [r, g, b] = soft.subarray(k * 3, k * 3 + 3), l = light(soft, k);
    return ramp((l - 18) / 8) * ramp((85 - l) / 12) * ramp((r / Math.max(4, g) - 1.19) / .05) * ramp((r - b - 9) / 5);
};
// skin of the breeches: close to the axis of a leg and turned away from it
const isLeg = k => {
    const [x, y, z] = place.subarray(k * 3, k * 3 + 3), dx = x - Math.sign(x) * 1.7, dz = z + 1.45,
                 d = Math.hypot(dx, dz) || 1;
    return y < 2.4 && d < 1.85 && Math.hypot(x, z - BACK) < 3.05 &&
           facing[k * 3] * dx + facing[k * 3 + 2] * dz > .1 * d;
};
// the inner side of the skirt looks towards the legs or down
const isLining = k => {
    const [x, y, z] = place.subarray(k * 3, k * 3 + 3), [ nx, ny, nz ] = facing.subarray(k * 3, k * 3 + 3),
                 r = Math.hypot(x, z - BACK) || 1, out = (nx * x + nz * (z - BACK)) / r;
    return y > -1.5 && y < 3 && Math.hypot(x, z - BACK) < 3.6
               ? Math.max(ramp((-out - .05) / .2), ramp((-ny - .75) / .15))
               : 0;
};
if (process.env.STATS)
    for (const [n, x0, x1, y0, y1, z0, z1] of [
             [ 'back', -1, 1, 4, 8, -5, -2.4 ], [ 'side', 2.2, 3.2, 3, 8, -2, -.8 ], [ 'chest', -2, 2, 9, 11, 0, 2 ]]) {
        const l = [];
        for (let k = 0; k < N; k++)
            if (island[k] >= 0 && at(k, 0) > x0 && at(k, 0) < x1 && at(k, 1) > y0 && at(k, 1) < y1 && at(k, 2) > z0 &&
                at(k, 2) < z1)
                l.push(rough[k]);
        l.sort((a, b) => a - b);
        console.log(n, l.length, [ .1, .3, .5, .7, .9 ].map(q => l[l.length * q | 0].toFixed(3)).join(' '));
    }
const LINING = [ 31, 25, 21 ];
const a = new Float32Array(N * 3), share = new Float32Array(N), wooly = Float32Array.from(grain, (_, k) => {
    const y = at(k, 1);
    return island[k] < 0 || y < -1.4 || y > 13 || isLeg(k) ? 0 : isCoat(k) * ramp((.11 - rough[k]) / .04);
});
const patch = blur(wooly, 1, 2.5, inside), broad = blur(rgb, 3, 12, good);
// shadow baked under the arms, on the sides of the coat: it shows when an arm goes up
const shadow = blur(Float32Array.from(grain, (_, k) => {
    const x = Math.abs(at(k, 0)), y = at(k, 1);
    return island[k] < 0 || isLeg(k) ? 0
                                     : isCoat(k) * ramp((x - 2) / .3) * ramp((3 - x) / .1) * ramp((y - 2) / 2) *
                                           ramp((9.9 - y) / .5) * ramp((facing[k * 3] * Math.sign(at(k, 0)) - .3) / .4);
}), 1, 4, inside);
for (let k = 0; k < N; k++) {
    const x = k % W, y = k / W | 0, q = fold(y, Y0, Y1) * W + fold(x, X0, X1), y0 = at(k, 1);
    let c = [...rgb.subarray(k * 3, k * 3 + 3) ];
    if (island[k] >= 0) {
        if (spot[k])
            c = c.map((_, e) => TONES[spot[k]][e] * (.4 + .6 * rgb[q * 3 + e] / soft[q * 3 + e]));
        const coat = isLeg(k) ? 0 : isCoat(k), line = coat * isLining(k), w = patch[k] * (1 - line);
        const lift = 1 + (clamp(.9 * light(wool, 0) / Math.max(8, light(broad, k)), 1, 1.8) - 1) * shadow[k];
        c = c.map(v => v * lift);
        c = c.map((v, e) => {
            const base = soft[k * 3 + e] * .2 + wool[e] * .72;
            v += (base * rgb[q * 3 + e] / soft[q * 3 + e] - v) * w;
            return v + (LINING[e] * (.8 + .2 * clamp(light(soft, k) / 45, 0, 1.5)) - v) * line;
        });
        // the reddish blank strips inside the boots
        const l = .3 * c[0] + .59 * c[1] + .11 * c[2],
              boot = ramp((-4.6 - y0) / .1) * ramp((y0 + 8.3) / .3) * ramp((c[0] - c[2] - 7) / 5);
        c = c.map((v, e) => v + (BOOT[e] * clamp(l / 21, .5, 2) - v) * boot);
        share[k] = Math.max(w, line);
    }
    a.set(c, k * 3);
}
if (process.env.DEBUG)
    fs.writeFileSync(process.env.DEBUG, SL.png({
        w : W,
        h : H,
        rgb : Buffer.from(a.map((v, i) => clamp(i % 3 === 0 && spot[i / 3 | 0] ? 255
                                                : i % 3 === 2                  ? v + share[i / 3 | 0] * 200
                                                                               : v,
                                    0, 255))),
        a : Buffer.alloc(N, 255)
    }));

// ---- version B: gain per material, mean colour of the game texture over the mean colour of the Meshy one (colours.js); nothing gets lighter
const GAIN = {
    wool : [ 1.03, .93, .85 ],
    cap : [ 1, .82, .62 ],
    skin : [ .82, .75, .69 ],
    palm : [ .78, .75, .64 ],
    breeches : [ .76, .71, .74 ],
    sole : [ .55, .55, .6 ],
    same : [ 1, 1, 1 ]
};
const b = new Float32Array(N * 3), tone = blur(a, 3, 2, inside);
const gains = Float32Array.from(a, () => 1);
for (let k = 0; k < N; k++) {
    if (island[k] < 0)
        continue;
    const [x, y, z] = place.subarray(k * 3, k * 3 + 3), [ r, g, l ] = tone.subarray(k * 3, k * 3 + 3),
                 m = light(tone, k),
                 skin = ramp((r / Math.max(4, g) - 1.2) / .08) * ramp((m - 62) / 25) * ramp((r - l - 28) / 14);
    let use = 'same', w = 1;
    if (y > 12 && y < 15.6 && Math.abs(x) < 1.8 || y < 4.6 && Math.abs(x) > 4.2) {
        use = y > 8 ? 'skin' : 'palm';
        w = skin;
    }
    if (w < .5 || use === 'same') {
        const coat =
            ramp((r / Math.max(4, g) - 1.19) / .05) * ramp((m - 18) / 8) * ramp((88 - m) / 12) * ramp((r - l - 9) / 5);
        if (y < 2.4 && y > -4.8 && m > 40 && Math.abs(x) < 3.6 && (coat < .5 || isLeg(k))) {
            use = 'breeches';
            w = ramp((m - 40) / 12);
        } else if (y < -8.4) {
            use = 'sole';
            w = ramp((-8.4 - y) / .5);
        } else if (y > 15.2) {
            use = 'cap';
            w = coat;
        } else if (y > -1.6) {
            use = 'wool';
            w = coat;
        }
    }
    for (let e = 0; e < 3; e++)
        gains[k * 3 + e] = 1 + (GAIN[use][e] - 1) * w;
}
const even = blur(gains, 3, 1.5, inside);
for (let i = 0; i < N * 3; i++)
    b[i] = a[i] * even[i];
const write = (f, d) =>
    fs.writeFileSync(f, SL.png({w : W, h : H, rgb : Buffer.from(Uint8ClampedArray.from(d)), a : Buffer.alloc(N, 255)}));
write(outA, a);
write(outB, b);
