// node texture.js model.msh in.png out_A.png out_B.png : A = Meshy texture without the letter on the necklace, B = colours of the clothes matched to the original
const fs = require('fs'), A = require('../../tools/anim_lib.js'), {readPng} = require('../../tools/pngread.js'),
      SL = require('../../tools/spr_lib.js');
const [mf, inp, outA, outB] = process.argv.slice(2), t = readPng(inp), W = t.w, H = t.h, px = Buffer.from(t.px);
const o = A.load(mf).sort((a, b) => b.verts.length - a.verts.length)[0];
const sm = (x, a, b) => {
    const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return u * u * (3 - 2 * u);
};
const save = (f, rgb) => fs.writeFileSync(f, SL.png({w : W, h : H, rgb, a : Buffer.alloc(W * H, 255)}));
const lum = (r, g, b) => .299 * r + .587 * g + .114 * b;

// position on the model for every texel, spread into the gutters
const pos = new Float32Array(W * H * 3), has = new Uint8Array(W * H), out = new Uint8Array(W * H);
for (const f of o.faces) {
    const [a, b, c] = f.map(i => o.verts[i]), U = [ a, b, c ].map(v => [v.uv[0] * W, v.uv[1] * H]);
    const ar = (U[1][0] - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (U[1][1] - U[0][1]);
    if (Math.abs(ar) < 1e-6)
        continue;
    const e = b.p.map((v, k) => v - a.p[k]), g = c.p.map((v, k) => v - a.p[k]);
    const outward = (e[1] * g[2] - e[2] * g[1]) * a.p[0] + (e[0] * g[1] - e[1] * g[0]) * (a.p[2] + 1.2) > 0 ? 1 : 0;
    const lim = k => [Math.floor(Math.min(...U.map(u => u[k]))), Math.ceil(Math.max(...U.map(u => u[k])))];
    const [x0, x1] = lim(0), [ y0, y1 ] = lim(1);
    for (let y = Math.max(0, y0); y <= Math.min(H - 1, y1); y++)
        for (let x = Math.max(0, x0); x <= Math.min(W - 1, x1); x++) {
            const X = x + .5, Y = y + .5;
            const q = ((X - U[0][0]) * (U[2][1] - U[0][1]) - (U[2][0] - U[0][0]) * (Y - U[0][1])) / ar;
            const r = ((U[1][0] - U[0][0]) * (Y - U[0][1]) - (X - U[0][0]) * (U[1][1] - U[0][1])) / ar;
            if (q < -.01 || r < -.01 || q + r > 1.01)
                continue;
            for (let k = 0; k < 3; k++)
                pos[(y * W + x) * 3 + k] = a.p[k] * (1 - q - r) + b.p[k] * q + c.p[k] * r;
            has[y * W + x] = 1;
            out[y * W + x] = outward;
        }
}
let front = [];
for (let i = 0; i < W * H; i++)
    if (has[i])
        front.push(i);
const real = Uint8Array.from(has);
while (front.length) {
    const nx = [];
    for (const i of front) {
        const x = i % W, y = (i - x) / W;
        for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y ? i - W : -1, y < H - 1 ? i + W : -1])
            if (j >= 0 && !has[j]) {
                has[j] = 1;
                out[j] = out[i];
                pos.copyWithin(j * 3, i * 3, i * 3 + 3);
                nx.push(j);
            }
    }
    front = nx;
}

// letter-shaped pendant: painted over with the black of the shirt; the sign on the zip slider loses its contrast
let pend = 0;
const slider = [ [], 0 ];
for (let i = 0; i < W * H; i++) {
    const [x, y, z] = pos.subarray(i * 3, i * 3 + 3);
    if (z < 0 || Math.abs(x) > .3)
        continue;
    if (Math.hypot(x + .03, y - 21.14) < .15) {
        slider[0].push(i);
        slider[1] += lum(...px.subarray(i * 3, i * 3 + 3));
    } else if (Math.abs(x) < .27 && y > 21.4 && y < 21.99 && lum(...px.subarray(i * 3, i * 3 + 3)) > 9) {
        const n = ((i * 2654435761 >>> 0) % 7) - 3;
        for (let k = 0; k < 3; k++)
            px[i * 3 + k] = Math.max(0, 7 - k + n);
        pend++;
    }
}
const grey = slider[1] / slider[0].length;
for (const i of slider[0])
    for (let k = 0; k < 3; k++)
        px[i * 3 + k] = Math.round(grey + (px[i * 3 + k] - grey) * .2);

// the collar colour had leaked onto the back of the neck: painted over with the mean skin colour of the nape
const nape = i => {
    const [x, y, z] = pos.subarray(i * 3, i * 3 + 3), d = Math.hypot(x, z + 1.2);
    return out[i] && y > 23 && y < 24.5 && d < 1.38 && z < 0 ? y : 0;
};
const warm = i => px[i * 3] - px[i * 3 + 2] > 24 && px[i * 3 + 1] > px[i * 3] * .5, mean = [ 0, 0, 0, 0 ];
for (let i = 0; i < W * H; i++)
    if (real[i] && nape(i) > 24 && warm(i)) {
        mean[3]++;
        for (let k = 0; k < 3; k++)
            mean[k] += px[i * 3 + k];
    }
let leak = 0;
for (let i = 0; i < W * H; i++)
    if (nape(i) && (!warm(i) || lum(...px.subarray(i * 3, i * 3 + 3)) > 160)) {
        const n = ((i * 2654435761 >>> 0) % 17) - 8;
        for (let k = 0; k < 3; k++)
            px[i * 3 + k] = Math.round(mean[k] / mean[3] * .85 + n);
        leak++;
    }
// slivers at the edge of the hand islands sample the dark neighbouring island
let edge = 0;
const cold = i => !warm(i) || lum(...px.subarray(i * 3, i * 3 + 3)) < 45;
const hand = i => real[i] && Math.abs(pos[i * 3]) > 12 && pos[i * 3 + 1] > 18, before = Buffer.from(px);
for (let i = 0; i < W * H; i++) {
    if (!hand(i) || !cold(i))
        continue;
    const x = i % W, y = (i - x) / W, c = [ 0, 0, 0, 0 ];
    for (let r = 2; r < 40 && c[3] < 6; r *= 2)
        for (let v = Math.max(0, y - r); v <= Math.min(H - 1, y + r); v++)
            for (let u = Math.max(0, x - r); u <= Math.min(W - 1, x + r); u++) {
                const j = (v * W + u) * 3;
                if (hand(j / 3) && before[j] - before[j + 2] > 24 && before[j + 1] > 60) {
                    c[3]++;
                    for (let k = 0; k < 3; k++)
                        c[k] += before[j + k];
                }
            }
    if (!c[3])
        continue;
    for (let k = 0; k < 3; k++)
        px[i * 3 + k] = Math.round(c[k] / c[3]);
    edge++;
}
save(outA, px);

// B: hue of the original from measure_colour.js, no part gets brighter than in A
const q = Buffer.from(px), n = {};
for (let i = 0; i < W * H; i++) {
    const [x, y] = pos.subarray(i * 3, i * 3 + 2), ax = Math.abs(x), c = [...px.subarray(i * 3, i * 3 + 3) ],
              [ R, G, B ] = c, l = lum(R, G, B);
    let to = c, w = 0;
    if (ax > 11.4 && y > 18 && R - B > 10) {
        to = c.map(v => v * (1 - .11 * sm(ax, 11.4, 12.4)));
        w = sm(R - B, 10, 30);
    } else if (y < 2.6) {
        to = c.map(v => v * .65);
        w = sm(2.6 - y, 0, .5) * (1 - sm(B - R, 6, 14));
    } else if (y < 23.4 || R <= B) {
        if (R > 1.5 * G && R > 1.5 * B && ax < 11) {
            to = [ R * 1.04, G * .35, B * .35 ];
            w = sm(R / (G + 1), 1.5, 2.6);
        } else {
            const j = sm(y, 14.1, 14.6),
                  k = [ [ .97, .76 ], [ 1.03, .95 ], [ 1.74, 1.4 ] ].map(e => e[0] + (e[1] - e[0]) * j);
            const m = c.map((v, z) => v * k[z]), s = (l * (1 - .03 * j)) / Math.max(1, lum(...m));
            to = m.map(v => v * s);
            w = sm(B - R, -2, 9) * (1 - sm(l, 105, 165));
        }
    }
    for (let k = 0; k < 3; k++)
        q[i * 3 + k] = Math.max(0, Math.min(255, Math.round(c[k] + (to[k] - c[k]) * w)));
}
save(outB, q);
console.log('zawieszka, punktow', pend, 'szyja', leak, 'dlonie', edge, 'pokrycie tekstury',
    (real.reduce((s, v) => s + v, 0) / W / H * 100).toFixed(1) + '%');
