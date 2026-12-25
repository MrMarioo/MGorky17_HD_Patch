// Level depth: 'zbc1', u32 width, u32 height, words: 0x8000|n = repeat the next value n times, 0xC000|n = n literal values.
const fs = require('fs');
exports.load = f => {
    const b = fs.readFileSync(f), w = b.readUInt32LE(4), h = b.readUInt32LE(8), z = new Uint16Array(w * h);
    let o = 12, i = 0;
    while (o + 1 < b.length && i < w * h) {
        const c = b.readUInt16LE(o);
        o += 2;
        const n = c & 0x3fff;
        if ((c & 0xc000) === 0xc000) {
            for (let k = 0; k < n; k++, o += 2)
                z[i++] = b.readUInt16LE(o);
        } else if (c & 0x8000) {
            z.fill(b.readUInt16LE(o), i, i + n);
            i += n;
            o += 2;
        } else {
            throw Error('slowo ' + c.toString(16) + ' @' + o);
        }
    }
    return {w, h, z, i, reszta : b.length - o};
};
if (require.main === module) {
    const L = require('../tools/spr_lib.js'), q = exports.load(process.argv[2]);
    let a = 65535, b = 0;
    for (const v of q.z) {
        a = Math.min(a, v);
        b = Math.max(b, v);
    }
    console.log(q.w, q.h, 'pikseli', q.i, 'z', q.w * q.h, 'reszta', q.reszta, 'zakres', a, b);
    const r = Buffer.alloc(q.w * q.h * 3);
    const s = [...q.z ].sort((x, y) => x - y), lo = s[s.length * .01 | 0], hi = s[s.length * .99 | 0];
    q.z.forEach((v, i) => { r.fill(Math.max(0, Math.min(255, (v - lo) / (hi - lo) * 255)), i * 3, i * 3 + 3); });
    fs.writeFileSync(process.argv[3], L.png({w : q.w, h : q.h, rgb : r, a : Buffer.alloc(q.w * q.h, 255)}));
}
