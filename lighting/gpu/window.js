const fs = require('fs'), L = require('../../tools/spr_lib.js');
const s = fs.readFileSync(__dirname + '/../../tools/g17tex.js', 'utf8'),
      rd = new Function('require',
          s.slice(0, s.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const a = process.argv.slice(2);
if (a[0] === '--png') {
    const b = fs.readFileSync(a[1]), r = Buffer.alloc(640 * 480 * 3);
    for (let i = 0; i < 640 * 480; i++) {
        const c = b.readUInt16LE(i * 2);
        r[i * 3] = (c >> 11) * 255 / 31;
        r[i * 3 + 1] = (c >> 5 & 63) * 255 / 63;
        r[i * 3 + 2] = (c & 31) * 255 / 31;
    }
    fs.writeFileSync(a[2], L.png({w : 640, h : 480, rgb : r, a : Buffer.alloc(640 * 480, 255)}));
} else {
    const im = rd(a[0]), sx = +a[1], sy = +a[2], o = Buffer.alloc(640 * 480 * 2);
    for (let y = 0; y < 480; y++)
        for (let x = 0; x < 640; x++) {
            const i = ((y + sy) * im.w + x + sx) * 3, r = im.rgb[i], g = im.rgb[i + 1], b = im.rgb[i + 2];
            o.writeUInt16LE((r >> 3) << 11 | (g >> 2) << 5 | b >> 3, (y * 640 + x) * 2);
        }
    fs.writeFileSync(a[3], o);
}
