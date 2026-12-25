// Usage: node test_gpu_compare.js a.bmp b.bmp [diff.bmp]   (mean, bias, percentiles of the difference; ignores the painted 2D block)
const fs = require('fs'), rd = f => {
    const b = fs.readFileSync(f), w = b.readInt32LE(18), h = Math.abs(b.readInt32LE(22));
    return {w, h, d : b.subarray(54), b};
};
for (const f of process.argv.slice(2, 4))
    if (!fs.existsSync(f)) {
        console.log("BRAK", f);
        process.exit(1);
    }
const A = rd(process.argv[2]), B = rd(process.argv[3]);
if (A.w !== B.w || A.h !== B.h) {
    console.log('rozmiar', A.w, A.h, B.w, B.h);
    process.exit(1);
}
const H = new Array(256).fill(0), bias = [ 0, 0, 0 ];
let s = 0, n = 0, av = 0, cellMax = 0;
const k = A.w / 640, C = 16 * k, cells = new Map(), out = process.argv[4] ? Buffer.from(A.b) : null;
for (let y = 0; y < A.h; y++)
    for (let x = 0; x < A.w; x++) {
        const i = (y * A.w + x) * 4;
        let m = 0;
        const key = ((y / C) | 0) * 1000 + ((x / C) | 0);
        let c = cells.get(key);
        if (!c)
            cells.set(key, c = [ 0, 0, 0, 0 ]);
        for (let j = 0; j < 3; j++) {
            const e = B.d[i + j] - A.d[i + j];
            bias[j] += e;
            c[j] += e;
            s += Math.abs(e);
            av += A.d[i + j];
            if (Math.abs(e) > m)
                m = Math.abs(e);
            if (out)
                out[54 + i + j] = Math.min(255, Math.abs(e) * 8);
        }
        c[3]++;
        H[m]++;
        n++;
    }
for (const [q, c] of cells)
    for (let j = 0; j < 3; j++)
        cellMax = Math.max(cellMax, Math.abs(c[j] / c[3]));
let acc = 0;
const pc = p => {
    acc = 0;
    for (let i = 0; i < 256; i++) {
        acc += H[i];
        if (acc >= n * p)
            return i;
    }
};
console.log(process.argv[2].replace(/^.*[\\/]/, ''),
    `${A.w}x${A.h} srednia jasnosc ${(av / n / 3).toFixed(1)}, srednia |roznica| ${
        (s / n / 3).toFixed(2)}, przesuniecie BGR ${bias.map(v => (v / n).toFixed(2))}, 50/99/99.9% ${pc(.5)}/${
        pc(.99)}/${pc(.999)}, najwieksze przesuniecie pola 16x16 ${cellMax.toFixed(2)}`);
if (out)
    fs.writeFileSync(process.argv[4], out);
