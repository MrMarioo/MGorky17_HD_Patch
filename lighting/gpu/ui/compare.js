// node compare.js a.raw b.raw [diff.ppm] - pixel difference of two dumps, split into panel, item and scene areas
const fs = require('fs');
const rd = f => {
    const b = fs.readFileSync(f);
    return { w: b.readInt32LE(0), h: b.readInt32LE(4), f: b.readInt32LE(8), d: b.subarray(16) }
};
const [a, b] = [ rd(process.argv[2]), rd(process.argv[3]) ];
if (a.w !== b.w || a.h !== b.h)
    throw Error('size');
const pan = fs.readFileSync(__dirname + '/panel.raw');
const R = {
    panel : [ 0, 0, 0, 0 ],
    scena : [ 0, 0, 0, 0 ]
};
const out = process.argv[4] && Buffer.alloc(a.w * a.h * 3);
const k = a.w / 640;
let bb = [ 9999, 9999, -1, -1 ];
for (let y = 0; y < a.h; y++)
    for (let x = 0; x < a.w; x++) {
        const i = (y * a.w + x) * 4;
        let m = 0;
        for (let c = 0; c < 3; c++)
            m = Math.max(m, Math.abs(a.d[i + c] - b.d[i + c]));
        const q = ((y / k | 0) * 640 + (x / k | 0)) * 2;
        const r = pan.readUInt16LE(q) !== 0xF81F ? R.panel : R.scena;
        r[0]++;
        r[1] += m;
        if (m > r[2])
            r[2] = m;
        if (m > 12) {
            r[3]++;
            bb = [
                Math.min(bb[0], x / k | 0), Math.min(bb[1], y / k | 0), Math.max(bb[2], x / k | 0),
                Math.max(bb[3], y / k | 0)
            ];
        }
        if (out)
            out[(y * a.w + x) * 3] = out[(y * a.w + x) * 3 + 1] = out[(y * a.w + x) * 3 + 2] = Math.min(255, m * 8);
    }
for (const n in R)
    console.log(n, 'srednia', (R[n][1] / R[n][0]).toFixed(3), 'max', R[n][2], 'rozne>12:', R[n][3]);
console.log('format', a.f, b.f, a.w + 'x' + a.h, 'obszar', bb.join(','));
if (out)
    fs.writeFileSync(process.argv[4], Buffer.concat([ Buffer.from(`P6 ${a.w} ${a.h} 255\n`), out ]));
