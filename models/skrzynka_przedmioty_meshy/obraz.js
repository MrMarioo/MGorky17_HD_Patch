const fs = require('fs'), lib = fs.readFileSync('../../tools/g17tex.js', 'utf8'),
      SL = require('../../tools/spr_lib.js');
const readPng = new Function('require',
    lib.slice(0, lib.indexOf('// ---------- commands')).replace("'use strict';", '') + ';return readPng;')(require);
const save = (f, w, h, rgb) => fs.writeFileSync(f, SL.png({w, h, rgb, a : Buffer.alloc(w * h, 255)}));
// bilinear sample at pixel coordinates, clamped to the picture
const sample = (m, x, y) => {
    x = Math.max(0, Math.min(m.w - 1.001, x - .5));
    y = Math.max(0, Math.min(m.h - 1.001, y - .5));
    const a = Math.floor(x), b = Math.floor(y), fx = x - a, fy = y - b, k = (b * m.w + a) * 3, r = m.rgb, d = m.w * 3;
    return [ 0, 1, 2 ].map(g => (r[k + g] * (1 - fx) + r[k + 3 + g] * fx) * (1 - fy) +
                                (r[k + d + g] * (1 - fx) + r[k + d + 3 + g] * fx) * fy);
};
module.exports = {
    readPng,
    save,
    sample
};
