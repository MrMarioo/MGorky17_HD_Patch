// node before_after.js OLD.hdi SHOT.png OUT.png : original, OLD.hdi and the new mouse.hdi over a screenshot of the game,
// drawn as on a 1440 lines high screen with the game set to 2560x1920, then enlarged twice
'use strict';
const fs = require('fs'), path = require('path');
const SL = require('../../tools/spr_lib.js'), {readPng} = require('../../tools/pngread.js');
const {original} = require('./cursor.js');
const [oldFile, shotFile, outFile] = process.argv.slice(2);
const FRAMES = [ 0, 1, 7, 10, 2, 3, 4, 5, 6 ], CELL = 146, ZOOM = 2, S = 4;

function load(file) {
    const b = fs.readFileSync(file), out = [];
    let p = 40;
    for (let i = 0; i < b.readUInt32LE(4); i++) {
        const [w, h, k] = [ 0, 4, 8 ].map(o => b.readUInt32LE(p + o)), n = w * h * k * k * 4;
        out.push({w, h, k, px : b.subarray(p + 12, p + 12 + n)});
        p += 12 + n;
    }
    return out;
}

const plain = SL.read(original()).fr.map(f => {
    const m = SL.img(f), px = Buffer.alloc(m.w * m.h * 4);
    for (let i = 0; i < m.w * m.h; i++)
        px.set([ m.rgb[i * 3 + 2], m.rgb[i * 3 + 1], m.rgb[i * 3], m.a[i] ? 255 : 0 ], i * 4);
    return {w : m.w, h : m.h, k : 1, px};
});

// Bilinear, as the card reads the picture; the original is drawn by the game itself, so it keeps whole pixels.
function texel(f, x, y) {
    const W = f.w * f.k, H = f.h * f.k,
          at = (u, v) => (Math.min(H - 1, Math.max(0, v)) * W + Math.min(W - 1, Math.max(0, u))) * 4;
    if (f.k === 1) {
        const a = at(Math.floor(x), Math.floor(y));
        return [ 0, 1, 2, 3 ].map(c => f.px[a + c]);
    }
    const u = x * f.k - .5, v = y * f.k - .5, i = Math.floor(u), j = Math.floor(v), s = u - i, t = v - j;
    const q = [ at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1) ];
    return [ 0, 1, 2, 3 ].map(c => (f.px[q[0] + c] * (1 - s) + f.px[q[1] + c] * s) * (1 - t) +
                                   (f.px[q[2] + c] * (1 - s) + f.px[q[3] + c] * s) * t);
}

const shot = readPng(shotFile), n = shot.px.length / shot.w / shot.h,
      rows = [ plain, load(oldFile), load(path.join(__dirname, 'mouse.hdi')) ];
const W = FRAMES.length * CELL * ZOOM, H = rows.length * CELL * ZOOM, rgb = Buffer.alloc(W * H * 3);
rows.forEach((set, r) => FRAMES.forEach((f, c) => {
    const pic = set[f], big = CELL * S / 3 | 0, X = 700 + c * 60, Y = 700,
          cell = new Float32Array((big + 2) * (big + 2) * 3);
    const dx = (CELL / 3 - pic.w) / 2 | 0, dy = (CELL / 3 - pic.h) / 2 | 0;
    for (let y = 0; y < big + 2; y++)
        for (let x = 0; x < big + 2; x++) {
            const s = ((Y + (y * 3 / S | 0)) * shot.w + X + (x * 3 / S | 0)) * n, u = (x + .5) / S - dx,
                  v = (y + .5) / S - dy;
            const t = u >= 0 && v >= 0 && u < pic.w && v < pic.h ? texel(pic, u, v) : [ 0, 0, 0, 0 ];
            for (let k = 0; k < 3; k++)
                cell[(y * (big + 2) + x) * 3 + k] = shot.px[s + k] + (t[2 - k] - shot.px[s + k]) * t[3] / 255;
        }
    for (let y = 0; y < CELL * ZOOM; y++)
        for (let x = 0; x < CELL * ZOOM; x++) {
            const u = ((x / ZOOM | 0) + .5) * S / 3 - .5, v = ((y / ZOOM | 0) + .5) * S / 3 - .5;
            const i = Math.max(0, Math.floor(u)), j = Math.max(0, Math.floor(v)), s = u - i, t = v - j, w = big + 2;
            for (let k = 0; k < 3; k++) {
                const g = (a, b) => cell[(b * w + a) * 3 + k];
                rgb[((r * CELL * ZOOM + y) * W + c * CELL * ZOOM + x) * 3 + k] =
                    (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t;
            }
        }
}));
fs.writeFileSync(outFile, SL.png({w : W, h : H, rgb, a : Buffer.alloc(W * H, 255)}));
console.log(`${W}x${H}`);
