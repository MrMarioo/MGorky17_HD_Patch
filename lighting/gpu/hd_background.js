// node hd_background.js picture.png level.g17h - packs an HD background (3x the original) for hd_background.h
'use strict';
const fs = require('fs');
const {readPng} = require('../../tools/pngread.js');

const SCALE = 3;

// The game cuts its background to RGB565 while loading; this is the mean of what is left of v after that, so the HD background keeps the game's brightness.
function asGame(v, bits) {
    const step = 256 >> bits;
    const kept = (v - (step - 1) / 2) * 255 / (256 - step);
    return Math.max(0, Math.min(255, Math.round(kept)));
}

const [, , input, output] = process.argv;
const im = readPng(input);
if (im.w % SCALE || im.h % SCALE) {
    throw new Error(`${input}: ${im.w}x${im.h} does not divide by ${SCALE}`);
}
const five = Uint8Array.from({length : 256}, (_, v) => asGame(v, 5));
const six = Uint8Array.from({length : 256}, (_, v) => asGame(v, 6));
const count = im.w * im.h;
const out = Buffer.alloc(16 + count * 4);
out.write('G17H', 0);
out.writeInt32LE(im.w, 4);
out.writeInt32LE(im.h, 8);
out.writeInt32LE(SCALE, 12);
for (let i = 0; i < count; i++) {
    out[16 + i * 4] = five[im.px[i * 3 + 2]];
    out[17 + i * 4] = six[im.px[i * 3 + 1]];
    out[18 + i * 4] = five[im.px[i * 3]];
    out[19 + i * 4] = 255;
}
fs.writeFileSync(output, out);
console.log(output, `${im.w}x${im.h}`, out.length, 'B');
