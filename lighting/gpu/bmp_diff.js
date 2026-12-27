// node bmp_diff.js A.bmp B.bmp ... (pairs): number of different pixels, largest difference, box
const fs = require('fs'), a = process.argv.slice(2);
for (let i = 0; i + 1 < a.length; i += 2) {
    const A = fs.readFileSync(a[i]), B = fs.readFileSync(a[i + 1]), o = A.readUInt32LE(10), w = A.readInt32LE(18),
          h = Math.abs(A.readInt32LE(22)), b = A.readUInt16LE(28) / 8, st = (w * b + 3) & ~3;
    let n = 0, mx = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, s = 0;
    for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
            let d = 0;
            for (let c = 0; c < 3; c++)
                d = Math.max(d, Math.abs(A[o + y * st + x * b + c] - B[o + y * st + x * b + c]));
            if (d) {
                n++;
                s += d;
                mx = Math.max(mx, d);
                x0 = Math.min(x0, x);
                x1 = Math.max(x1, x);
                y0 = Math.min(y0, h - 1 - y);
                y1 = Math.max(y1, h - 1 - y);
            }
        }
    console.log(a[i].replace(/.*[\\/]/, ''), 'pixels', n, 'max', mx, 'mean', n ? (s / n).toFixed(1) : 0, 'box',
        n ? [ x0, y0, x1, y1 ].join() : '-');
}
