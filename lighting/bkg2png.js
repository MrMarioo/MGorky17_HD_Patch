const fs = require('fs'), L = require('../tools/spr_lib.js'), b = fs.readFileSync(process.argv[2]),
      n = b.readUInt32LE(8), W = b.readUInt32LE(12), H = b.readUInt32LE(16), O = Buffer.alloc(W * H * 3);
for (let i = 0; i < n; i++) {
    const [x, y, w, h, o] = [ 0, 4, 8, 12, 16 ].map(k => b.readUInt32LE(20 + i * 20 + k));
    for (let v = 0; v < h; v++)
        for (let u = 0; u < w; u++) {
            if (x + u >= W || y + v >= H)
                continue;
            const p = b.readUInt16LE(o + (v * w + u) * 2), j = ((y + v) * W + x + u) * 3;
            O[j] = (p >> 11) * 255 / 31;
            O[j + 1] = (p >> 5 & 63) * 255 / 63;
            O[j + 2] = (p & 31) * 255 / 31;
        }
}
fs.writeFileSync(process.argv[3], L.png({w : W, h : H, rgb : O, a : Buffer.alloc(W * H, 255)}));
console.log(W, H, n);
