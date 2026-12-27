// node lit_diff.js before.raw after.raw - mean colour of two BGRA dumps, by brightness band of the first one
'use strict';
const fs = require('fs');
const a = fs.readFileSync(process.argv[2]);
const b = fs.readFileSync(process.argv[3]);
const BANDS = [ 0, 8, 32, 64, 128, 256 ];
for (let k = 0; k + 1 < BANDS.length; k++) {
    const sa = [ 0, 0, 0 ];
    const sb = [ 0, 0, 0 ];
    let n = 0;
    for (let i = 0; i < a.length; i += 4) {
        const l = (a[i] + a[i + 1] * 2 + a[i + 2]) / 4;
        if (l < BANDS[k] || l >= BANDS[k + 1]) {
            continue;
        }
        for (let c = 0; c < 3; c++) {
            sa[c] += a[i + 2 - c];
            sb[c] += b[i + 2 - c];
        }
        n++;
    }
    const f = s => s.map(v => (v / (n || 1)).toFixed(1).padStart(6)).join('');
    console.log(`${BANDS[k]}-${BANDS[k + 1]}`.padEnd(8), 'before RGB', f(sa), ' after RGB', f(sb),
        ` pixels ${(n / a.length * 400).toFixed(1)}%`);
}
