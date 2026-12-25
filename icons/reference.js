const fs = require('fs'), L = require('../tools/spr_lib.js');
const [a, x0, y0, x1, y1, o] = process.argv.slice(2);
const s = fs.readFileSync('build_icons.js', 'utf8');
const F = new Function(
    'require', s.slice(0, s.indexOf('const bbox=')).replace("'use strict';", '') + ';return{readPng,cell};')(require);
const I = F.cell(F.readPng('nowe_png/' + a), +x0, +y0, +x1, +y1, true);
const m = {
    w : I.w,
    h : I.h,
    rgb : Buffer.alloc(I.w * I.h * 3),
    a : Buffer.alloc(I.w * I.h, 255)
};
for (let i = 0; i < I.w * I.h; i++)
    for (let k = 0; k < 3; k++)
        m.rgb[i * 3 + k] = Math.round(Math.min(1, I.p[i * 4 + k] + 30 / 255 * (1 - I.p[i * 4 + 3])) * 255);
fs.writeFileSync(o, L.png(m));
