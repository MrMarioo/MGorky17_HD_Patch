// node shift.js before.raw after.raw - mean difference of two 1920x1440 dumps for shifts of -2..2 pixels; the smallest one is the true offset
'use strict';
const fs = require('fs');
const a = fs.readFileSync(process.argv[2]);
const b = fs.readFileSync(process.argv[3]);
const W = 1920;
const H = 1440;
for (let dy = -2; dy <= 2; dy++) {
    const row = [];
    for (let dx = -2; dx <= 2; dx++) {
        let sum = 0;
        let n = 0;
        for (let y = 8; y < H - 8; y += 2) {
            for (let x = 8; x < W - 8; x += 2) {
                sum += Math.abs(a[(y * W + x) * 4 + 1] - b[((y + dy) * W + x + dx) * 4 + 1]);
                n++;
            }
        }
        row.push((sum / n).toFixed(3));
    }
    console.log(`dy ${dy}:`, row.join('  '), ' (dx -2..2)');
}
