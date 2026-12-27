// node faithful.js NAME... - src_png + ai -> out\NAME.png, a 3x background that shrinks back to the original, and maps\NAME.png, where the AI was kept (white)
'use strict';
const fs = require('fs');
const zlib = require('zlib');

const SCALE = 3;
const ROUNDS = 6;
const TOLERANCE = 2.5;
const GRAIN = 1.6;
const MIX = 0.8;
const WRONG_FROM = 0.115;
const WRONG_TO = 0.18;
const NOISE_FROM = 1.3;
const NOISE_TO = 3;

const {readPng} = require("../../tools/pngread.js");

function load(file) {
    const p = readPng(file);
    const src = p.px;
    const n = p.w * p.h;
    const ch = src.length / n;
    const v = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
        for (let c = 0; c < 3; c++) {
            v[i * 3 + c] = src[i * ch + c];
        }
    }
    return {w : p.w, h : p.h, v};
}

function kernel(x) {
    const a = Math.abs(x);
    if (a < 1) {
        return 1.5 * a * a * a - 2.5 * a * a + 1;
    }
    return a < 2 ? -0.5 * a * a * a + 2.5 * a * a - 4 * a + 2 : 0;
}

function weights(from, to) {
    const step = from / to;
    const wide = Math.max(1, step);
    const list = [];
    for (let i = 0; i < to; i++) {
        const mid = (i + 0.5) * step - 0.5;
        const row = [];
        let sum = 0;
        for (let k = Math.floor(mid - 2 * wide) + 1; k <= Math.floor(mid + 2 * wide); k++) {
            const f = kernel((k - mid) / wide);
            row.push([ Math.min(from - 1, Math.max(0, k)), f ]);
            sum += f;
        }
        list.push(row.map(([ k, f ]) => [k, f / sum]));
    }
    return list;
}

function resize(img, w, h) {
    const wx = weights(img.w, w);
    const wy = weights(img.h, h);
    const mid = new Float32Array(w * img.h * 3);
    for (let y = 0; y < img.h; y++) {
        for (let x = 0; x < w; x++) {
            for (const [k, f] of wx[x]) {
                const s = (y * img.w + k) * 3;
                const d = (y * w + x) * 3;
                mid[d] += img.v[s] * f;
                mid[d + 1] += img.v[s + 1] * f;
                mid[d + 2] += img.v[s + 2] * f;
            }
        }
    }
    const out = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) {
        for (const [k, f] of wy[y]) {
            const s = k * w * 3;
            const d = y * w * 3;
            for (let i = 0; i < w * 3; i++) {
                out[d + i] += mid[s + i] * f;
            }
        }
    }
    return {w, h, v : out};
}

function shrink(img) {
    const w = img.w / SCALE;
    const h = img.h / SCALE;
    const v = new Float32Array(w * h * 3);
    for (let y = 0; y < img.h; y++) {
        for (let x = 0; x < img.w; x++) {
            const d = (Math.floor(y / SCALE) * w + Math.floor(x / SCALE)) * 3;
            const s = (y * img.w + x) * 3;
            for (let c = 0; c < 3; c++) {
                v[d + c] += img.v[s + c] / (SCALE * SCALE);
            }
        }
    }
    return {w, h, v};
}

function residual(src, img) {
    const small = shrink(img);
    let sum = 0;
    let over = 0;
    const v = small.v.map((x, i) => {
        const r = src.v[i] - x;
        const a = Math.abs(r);
        sum += a;
        over += a > 8 ? 1 : 0;
        return Math.sign(r) * Math.max(0, a - TOLERANCE);
    });
    return {w : src.w, h : src.h, v, mean : sum / v.length, over : over / v.length * 100};
}

function chunk(type, data) {
    const b = Buffer.alloc(data.length + 12);
    b.writeUInt32BE(data.length, 0);
    b.write(type, 4, 'latin1');
    data.copy(b, 8);
    b.writeUInt32BE(crc(b.subarray(4, data.length + 8)), data.length + 8);
    return b;
}

const table = Array.from({length : 256}, (_, n) => {
    for (let k = 0; k < 8; k++) {
        n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1;
    }
    return n >>> 0;
});

function crc(b) {
    let c = 0xFFFFFFFF;
    for (const x of b) {
        c = table[(c ^ x) & 255] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
}

function save(file, img) {
    const raw = Buffer.alloc((img.w * 3 + 1) * img.h);
    for (let y = 0; y < img.h; y++) {
        for (let i = 0; i < img.w * 3; i++) {
            raw[y * (img.w * 3 + 1) + 1 + i] = Math.max(0, Math.min(255, Math.round(img.v[y * img.w * 3 + i])));
        }
    }
    const head = Buffer.alloc(13);
    head.writeUInt32BE(img.w, 0);
    head.writeUInt32BE(img.h, 4);
    head[8] = 8;
    head[9] = 2;
    const sign = Buffer.from([ 137, 80, 78, 71, 13, 10, 26, 10 ]);
    const data = zlib.deflateSync(raw, {level : 2});
    fs.writeFileSync(
        file, Buffer.concat([ sign, chunk('IHDR', head), chunk('IDAT', data), chunk('IEND', Buffer.alloc(0)) ]));
}

function blur(v, w, h, sigma) {
    const R = Math.ceil(3 * sigma);
    const k = [];
    let sum = 0;
    for (let i = -R; i <= R; i++) {
        k.push(Math.exp(-i * i / (2 * sigma * sigma)));
        sum += k[i + R];
    }
    const mid = new Float32Array(w * h);
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let c = 0;
            for (let i = -R; i <= R; i++) {
                c += v[y * w + Math.min(w - 1, Math.max(0, x + i))] * k[i + R];
            }
            mid[y * w + x] = c / sum;
        }
    }
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            let c = 0;
            for (let i = -R; i <= R; i++) {
                c += mid[Math.min(h - 1, Math.max(0, y + i)) * w + x] * k[i + R];
            }
            out[y * w + x] = c / sum;
        }
    }
    return out;
}

function detail(img, scale) {
    const w = img.w / scale;
    const h = img.h / scale;
    const v = new Float32Array(w * h);
    for (let y = 0; y < img.h; y++) {
        for (let x = 0; x < img.w; x++) {
            const s = (y * img.w + x) * 3;
            const lum = img.v[s] * 0.299 + img.v[s + 1] * 0.587 + img.v[s + 2] * 0.114;
            v[Math.floor(y / scale) * w + Math.floor(x / scale)] += lum / (scale * scale);
        }
    }
    const base = blur(v, w, h, 2);
    return v.map((x, i) => x - base[i]);
}

// How much of the AI image to use per source pixel: 0 where it redrew a fine pattern instead of following it.
function trust(src, ai) {
    const a = detail(src, 1);
    const b = detail(ai, ai.w / src.w);
    const power = blur(a.map(x => x * x), src.w, src.h, 4);
    const error = blur(a.map((x, i) => (x - b[i]) * (x - b[i])), src.w, src.h, 4);
    const ramp = (x, from, to) => {
        const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
        return t * t * (3 - 2 * t);
    };
    const v = power.map((p, i) => {
        const wrong = ramp(error[i] / (p + 0.5), WRONG_FROM, WRONG_TO);
        return 1 - wrong * ramp(Math.sqrt(error[i]), NOISE_FROM, NOISE_TO);
    });
    return blur(v, src.w, src.h, 2);
}

function build(name) {
    const src = load(`src_png/${name}.png`);
    const big = load(`ai/${name}.png`);
    const W = src.w * SCALE;
    const H = src.h * SCALE;
    const keep = trust(src, big);
    const img = resize(src, W, H);
    const ai = resize(big, W, H);
    const map = {w : src.w, h : src.h, v : new Float32Array(src.w * src.h * 3)};
    keep.forEach((k, i) => map.v.fill(k, i * 3, i * 3 + 3));
    const mix = resize(map, W, H);
    for (let i = 0; i < img.v.length; i++) {
        img.v[i] += (ai.v[i] - img.v[i]) * MIX * Math.min(1, Math.max(0, mix.v[i]));
    }
    for (let r = 0; r < ROUNDS; r++) {
        const up = resize(residual(src, img), W, H);
        for (let i = 0; i < img.v.length; i++) {
            img.v[i] = Math.min(255, Math.max(0, img.v[i] + up.v[i]));
        }
    }
    let seed = 17;
    for (let i = 0; i < img.v.length; i += 3) {
        seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
        const lum = (img.v[i] + img.v[i + 1] + img.v[i + 2]) / 3;
        const g = ((seed >>> 16) / 65535 - 0.5) * 2 * GRAIN * Math.min(1, lum / 40);
        img.v[i] += g;
        img.v[i + 1] += g;
        img.v[i + 2] += g;
    }
    save(`out/${name}.png`, img);
    map.v = map.v.map(x => x * 255);
    save(`maps/${name}.png`, map);
    const without = keep.reduce((n, k) => n + (k < 0.5 ? 1 : 0), 0) / keep.length * 100;
    console.log(name, `${W}x${H}`, `without AI: ${without.toFixed(1)}%`);
}

process.argv.slice(2).forEach(build);
