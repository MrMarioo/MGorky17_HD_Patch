// node check.js NAME... - reads the saved out\NAME.png again, compares it with the original and lists the spots worth a look
'use strict';
const {readPng} = require('../../tools/pngread.js');

const SCALE = 3;
const CROP_W = 220;
const CROP_H = 150;
const SPOTS = 4;

function shrink(p, scale) {
    const w = p.w / scale;
    const h = p.h / scale;
    const v = new Float32Array(w * h * 3);
    for (let y = 0; y < p.h; y++) {
        for (let x = 0; x < p.w; x++) {
            const d = (Math.floor(y / scale) * w + Math.floor(x / scale)) * 3;
            const s = (y * p.w + x) * 3;
            v[d] += p.px[s] / (scale * scale);
            v[d + 1] += p.px[s + 1] / (scale * scale);
            v[d + 2] += p.px[s + 2] / (scale * scale);
        }
    }
    return v;
}

function check(name) {
    const src = readPng(`src_png/${name}.png`);
    const out = readPng(`out/${name}.png`);
    if (out.w !== src.w * SCALE || out.h !== src.h * SCALE) {
        throw Error(`${name}: wrong size ${out.w}x${out.h}`);
    }
    const small = shrink(out, SCALE);
    const ai = shrink(readPng(`ai/${name}.png`), 4);
    const cell = 10;
    const cw = Math.ceil(src.w / cell);
    const ch = Math.ceil(src.h / cell);
    const heat = new Float32Array(cw * ch);
    let sum = 0;
    let max = 0;
    let over = 0;
    for (let y = 0; y < src.h; y++) {
        for (let x = 0; x < src.w; x++) {
            for (let c = 0; c < 3; c++) {
                const i = (y * src.w + x) * 3 + c;
                const e = Math.abs(src.px[i] - small[i]);
                sum += e;
                max = Math.max(max, e);
                over += e > 8 ? 1 : 0;
                heat[Math.floor(y / cell) * cw + Math.floor(x / cell)] += Math.abs(src.px[i] - ai[i]);
            }
        }
    }
    const spots = [];
    const w = CROP_W / cell;
    const h = CROP_H / cell;
    while (spots.length < SPOTS) {
        let best = -1;
        let at = null;
        for (let y = 0; y + h <= src.h / cell; y++) {
            for (let x = 0; x + w <= src.w / cell; x++) {
                let s = 0;
                for (let j = 0; j < h; j++) {
                    for (let i = 0; i < w; i++) {
                        s += heat[(y + j) * cw + x + i];
                    }
                }
                if (s > best) {
                    best = s;
                    at = [ x, y ];
                }
            }
        }
        spots.push(`${at[0] * cell},${at[1] * cell}`);
        for (let j = 0; j < h; j++) {
            for (let i = 0; i < w; i++) {
                heat[(at[1] + j) * cw + at[0] + i] = 0;
            }
        }
    }
    const n = src.px.length;
    const ok = max <= 16 && sum / n < 2.5;
    console.log(`${name}|${ok ? 'OK' : 'CHECK'}|mean ${(sum / n).toFixed(2)}|max ${max.toFixed(1)}|over 8: ${
        (over / n * 100).toFixed(3)}%|${spots.join(';')}`);
}

process.argv.slice(2).forEach(check);
