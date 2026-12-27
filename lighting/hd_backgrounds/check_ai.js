// node check_ai.js - compares every ai\*.png, shrunk 4x, with its original and lists the broken ones
'use strict';
const fs = require('fs');
const {readPng} = require('../../tools/pngread.js');

function meanError(name) {
    const src = readPng(`src_png/${name}`);
    const ai = readPng(`ai/${name}`);
    if (ai.w !== src.w * 4 || ai.h !== src.h * 4) {
        return Infinity;
    }
    const small = new Float32Array(src.px.length);
    for (let y = 0; y < ai.h; y++) {
        for (let x = 0; x < ai.w; x++) {
            const d = ((y >> 2) * src.w + (x >> 2)) * 3;
            const s = (y * ai.w + x) * 3;
            for (let c = 0; c < 3; c++) {
                small[d + c] += ai.px[s + c] / 16;
            }
        }
    }
    // The worst 80x80 tile: a lost card leaves single tiles black.
    let worst = 0;
    for (let ty = 0; ty < src.h; ty += 80) {
        for (let tx = 0; tx < src.w; tx += 80) {
            let sum = 0;
            let n = 0;
            for (let y = ty; y < Math.min(src.h, ty + 80); y++) {
                for (let x = tx; x < Math.min(src.w, tx + 80); x++) {
                    for (let c = 0; c < 3; c++) {
                        const i = (y * src.w + x) * 3 + c;
                        sum += Math.abs(small[i] - src.px[i]);
                        n++;
                    }
                }
            }
            worst = Math.max(worst, sum / n);
        }
    }
    return worst;
}

const names = process.argv.length > 2 ? process.argv.slice(2) : fs.readdirSync('src_png');
for (const n of names) {
    let e = Infinity;
    try {
        e = meanError(n);
    } catch (x) {
        console.log(n, x.message);
    }
    console.log(e < 25 ? 'ok ' : 'BAD', e.toFixed(2), n);
}
