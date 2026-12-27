// node render.js ICON : renders the new model in the pose of the old icon -> spr/, hdi/ and render/ICON.png
// Small icon = the same 3x picture scaled down, with the 1-bit alpha of the game.
'use strict';
const fs = require('fs'), S = require('./scene.js'), D = require('./draw.js');
const icon = process.argv[2], K = 3, {W, H} = D;
const q = JSON.parse(fs.readFileSync(`${__dirname}/poses/${icon}.json`, 'utf8'));
const extra = require('./settings.js').adjust[icon] || {};
const spr = S.SL.read(fs.readFileSync(`${S.ROOT}icons/orig/icons__${icon}.spr`)), old = S.SL.img(spr.fr[0]);
Object.assign(q, extra.pose);
const ref = D.frameOf(S.load(icon, 'old', 64), q.frames), parts = S.load(icon, 'new', 1024);
const light = {
    ...D.LIGHT,
    ...extra.light
};

function fitInside(box) {
    const m = .6, k = Math.min(extra.grow || 1, (W - 2 * m) / (box[2] - box[0]), (H - 2 * m) / (box[3] - box[1]));
    const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2, hw = (box[2] - box[0]) / 2 * k,
          hh = (box[3] - box[1]) / 2 * k;
    const nx = Math.min(W - m - hw, Math.max(m + hw, cx)), ny = Math.min(H - m - hh, Math.max(m + hh, cy));
    q.s *= k;
    q.ox = nx + (q.ox - cx) * k;
    q.oy = ny + (q.oy - cy) * k;
}

fitInside(D.render(parts, q, ref, 1, 1, light).box);
const big = D.render(parts, q, ref, K, 4, light);

const lum = (r, g, b) => .3 * r + .59 * g + .11 * b;
let a = 0, an = 0, b = 0, bn = 0;
for (let i = 0; i < W * H; i++)
    if (old.a[i]) {
        a += lum(old.rgb[i * 3], old.rgb[i * 3 + 1], old.rgb[i * 3 + 2]) / 255;
        an++;
    }
for (let i = 0; i < big.w * big.h; i++) {
    b += lum(big.p[i * 4], big.p[i * 4 + 1], big.p[i * 4 + 2]);
    bn += big.p[i * 4 + 3];
}
const before = b / bn, want = Math.max(a / an * 1.1, .22),
      gain = Math.min(1.35, Math.max(.75, want / before)) * (extra.gain || 1);
for (let i = 0; i < big.w * big.h; i++)
    for (let k = 0; k < 3; k++) {
        const A = big.p[i * 4 + 3];
        if (A)
            big.p[i * 4 + k] = Math.min(1, big.p[i * 4 + k] / A * gain) * A;
    }

function shrink(p, w, h, k) {
    const o = new Float32Array(w * h * 4);
    for (let y = 0; y < h * k; y++)
        for (let x = 0; x < w * k; x++)
            for (let c = 0; c < 4; c++)
                o[(Math.floor(y / k) * w + Math.floor(x / k)) * 4 + c] += p[(y * w * k + x) * 4 + c] / k / k;
    return o;
}

function sharpen(p, w, h, power) {
    const o = Float32Array.from(p);
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            const i = (y * w + x) * 4, A = p[i + 3];
            if (A < .5)
                continue;
            for (let k = 0; k < 3; k++) {
                let t = 0, n = 0;
                for (const [u, v] of [[ 1, 0 ], [ -1, 0 ], [ 0, 1 ], [ 0, -1 ]]) {
                    const X = x + u, Y = y + v, j = (Y * w + X) * 4;
                    if (X < 0 || Y < 0 || X >= w || Y >= h || p[j + 3] < .5)
                        continue;
                    t += p[j + k] / p[j + 3];
                    n++;
                }
                const c = p[i + k] / A;
                if (n)
                    o[i + k] = Math.min(1, Math.max(0, c + power * (c - t / n))) * A;
            }
        }
    return o;
}

const sharp = sharpen(big.p, big.w, big.h, .3), small = sharpen(shrink(big.p, W, H, K), W, H, .3);
const rgb = Buffer.alloc(W * H * 3), mask = Buffer.alloc(W * H);
for (let i = 0; i < W * H; i++) {
    const A = small[i * 4 + 3];
    if (A < .5)
        continue;
    mask[i] = 255;
    for (let k = 0; k < 3; k++)
        rgb[i * 3 + k] = Math.round(Math.min(1, small[i * 4 + k] / A) * 255);
}
const buf = S.SL.write({u4 : spr.u4, fr : [ S.SL.frame({w : W, h : H, rgb, a : mask}, false) ]}), back = S.SL.read(buf);
if (back.fr.length !== 1 || back.fr[0].w !== W || back.fr[0].h !== H)
    throw Error('spr size');

// BGRA, not premultiplied; transparent pixels next to the outline take its colour so that filtering adds no dark edge
const px = Buffer.alloc(big.w * big.h * 4);
for (let i = 0; i < big.w * big.h; i++) {
    const A = sharp[i * 4 + 3];
    if (A < .004)
        continue;
    for (let k = 0; k < 3; k++)
        px[i * 4 + 2 - k] = Math.min(255, Math.round(sharp[i * 4 + k] / A * 255));
    px[i * 4 + 3] = Math.min(255, Math.round(A * 255));
}
const edge = Buffer.from(px);
for (let y = 0; y < big.h; y++)
    for (let x = 0; x < big.w; x++) {
        const i = (y * big.w + x) * 4, t = [ 0, 0, 0 ];
        let n = 0;
        if (px[i + 3])
            continue;
        for (let v = -1; v < 2; v++)
            for (let u = -1; u < 2; u++) {
                const X = x + u, Y = y + v, j = (Y * big.w + X) * 4;
                if (X < 0 || Y < 0 || X >= big.w || Y >= big.h || !px[j + 3])
                    continue;
                n++;
                for (let k = 0; k < 3; k++)
                    t[k] += px[j + k];
            }
        for (let k = 0; n && k < 3; k++)
            edge[i + k] = t[k] / n;
    }
const head = Buffer.alloc(8), id = Buffer.alloc(4), size = Buffer.alloc(12);
head.write('HDI2', 0, 'latin1');
head.writeUInt32LE(1, 4);
id.writeUInt32LE(S.hash(buf));
[W, H, K].forEach((v, i) => size.writeUInt32LE(v, i * 4));
for (const d of ['spr', 'hdi', 'render'])
    fs.mkdirSync(`${__dirname}/${d}`, {recursive : true});
fs.writeFileSync(`${__dirname}/spr/icons__${icon}.spr`, buf);
fs.writeFileSync(`${__dirname}/hdi/${icon}.hdi`, Buffer.concat([ head, buf.subarray(0, 32), id, size, edge ]));

const picture = (w, h, colour, alpha) => {
    const o = {w, h, rgb : Buffer.alloc(w * h * 3), a : Buffer.alloc(w * h)};
    for (let i = 0; i < w * h; i++) {
        o.a[i] = alpha(i);
        for (let k = 0; k < 3; k++)
            o.rgb[i * 3 + k] = colour(i, k);
    }
    return S.SL.png(o);
};
fs.writeFileSync(`${__dirname}/render/${icon}_old.png`, S.SL.png(old));
fs.writeFileSync(
    `${__dirname}/render/${icon}.png`, picture(big.w, big.h, (i, k) => edge[i * 4 + 2 - k], i => edge[i * 4 + 3]));
console.log(icon.padEnd(18), 'brightness old', (a / an * 255).toFixed(0), 'new', (before * 255).toFixed(0), 'gain',
    gain.toFixed(2), 'hash', S.hash(buf).toString(16));
